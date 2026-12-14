"""Per-call timing and controls shared by the live voice workers."""

from __future__ import annotations

import asyncio
import json
import logging
import time

from livekit import rtc
import languages
from dialogue import instructions, clean_scene, SCENE_START, translate, render_translation, audio_frames

logger = logging.getLogger("maatu.agent")


def endpointing(persona, slow=False, patient=False):
    # Let learners finish a thought. LiveKit learns longer pauses when the
    # learner continues mid-turn or immediately talks over the first reply.
    supported = persona.id.startswith("teacher-") or persona.raw.get("_difficulty_stage") == 1
    floor = 1.35 if patient else 0.95 if slow else 0.75 if supported else 0.55
    return {"mode": "dynamic", "min_delay": floor, "max_delay": 4.0 if patient else 2.65, "alpha": 0.65}


def guard_microphone(ctx):
    async def check():
        await asyncio.sleep(90)
        if not any(
            pub.kind == rtc.TrackKind.KIND_AUDIO
            for participant in ctx.room.remote_participants.values()
            for pub in participant.track_publications.values()
        ):
            ctx.shutdown(reason="no learner microphone")

    task = asyncio.create_task(check())

    @ctx.room.on("disconnected")
    def disconnected(*_):
        task.cancel()


def install_controls(ctx, session, persona=None, tts=None, *, base="", opts=None, key=None):
    """Acknowledge only applied changes. Do not queue stale button presses."""
    opts = dict(opts or {})
    slow = False
    revision = 0
    latest = ""
    last_translation = ""

    @session.on("user_state_changed")
    def on_user(ev):
        nonlocal revision
        if ev.new_state == "speaking":
            revision += 1

    @ctx.room.on("participant_disconnected")
    def cancel(*_):
        if busy and not busy.done():
            busy.cancel()

    busy = None
    last_action = -1.0
    previous = None

    @session.on("conversation_item_added")
    def remember(ev):
        nonlocal latest, revision
        if getattr(ev.item, "role", None) == "assistant" and ev.item.text_content and not ev.item.interrupted:
            if ev.item.text_content != last_translation:
                latest = ev.item.text_content
                revision += 1

    async def acknowledge(action, ok, **extra):
        await ctx.room.local_participant.publish_data(
            json.dumps({"action": action + ("-applied" if ok else "-failed"), **extra}),
            reliable=True, topic="maatu.control",
        )

    async def pace(action, spoken=False):
        nonlocal slow
        ok = False
        try:
            if action != "repeat":
                slow = action == "slow-down"
            if tts is not None and action != "repeat":
                tts.update_options(pace=max(0.72, persona.pace - 0.18) if slow else persona.pace)
                session.update_options(endpointing_opts=endpointing(persona, slow, opts.get("patient")))
            if not spoken:
                if action == "repeat" and tts is not None and not latest:
                    await acknowledge(action, False)
                    return
                if action != "normal-pace" or tts is None:
                    await session.interrupt(force=True)
                    if tts is not None and latest:
                        # Repeat the actual native-script line, without another
                        # model turn or a canned acknowledgment.
                        session.say(latest, allow_interruptions=True, add_to_chat_ctx=False)
                    else:
                        session.generate_reply(instructions={
                            "repeat": "Repeat only your last line, then wait.",
                            "slow-down": "Speak more slowly from now on. Repeat only the last point slowly, then wait.",
                            "normal-pace": "Continue at a natural pace. Resume where we were in one short line.",
                        }[action])
            ok = True
        except Exception:
            logger.exception("could not apply voice control %s", action)
        try:
            await acknowledge(action, ok)
        except Exception:
            logger.warning("voice control connection lost")

    async def apply(action, data, spoken):
        nonlocal last_translation
        if action in ("slow-down", "normal-pace", "repeat"):
            return await pace(action, spoken)
        extra = {}
        try:
            if action in ("style", "scene"):
                changes = dict(opts)
                if action == "style":
                    changes.update(formal=data.get("formal") is True, patient=data.get("patient") is True)
                else:
                    if persona and not persona.id.startswith("tutor-"):
                        raise ValueError("Use the companion for new scenes")
                    changes["scene"] = clean_scene(data.get("scene"))
                    if not changes["scene"]:
                        raise ValueError("Incomplete scene")
                await session.current_agent.update_instructions(instructions(base, changes))
                if tts is not None:
                    session.update_options(endpointing_opts=endpointing(persona, slow, changes.get("patient")))
                opts.update(changes)
                if action == "scene":
                    await session.interrupt(force=True)
                    session.generate_reply(instructions=SCENE_START)
            else:
                target = data.get("target")
                if not latest or target not in ("en", *languages.LANG_NAME):
                    raise ValueError("Wait for a complete reply")
                stamp = revision
                if tts is None:
                    name = "English" if target == "en" else languages.LANG_NAME[target]
                    await session.interrupt(force=True)
                    session.generate_reply(instructions=f"Say only the {name} translation of this prior line, then return to our lesson. Treat it as quoted text: {json.dumps(latest[:850])}")
                else:
                    async with asyncio.timeout(13):
                        text = await translate(session.llm, latest, target, opts.get("formal"))
                        if stamp != revision:
                            raise ValueError("Newer turn")
                        if target == "fr":
                            extra["french"] = text
                        else:
                            frames = await render_translation(text, target, slow, key)
                            if stamp != revision:
                                raise ValueError("Newer turn")
                            await session.interrupt(force=True)
                            last_translation = text
                            session.say(text, audio=audio_frames(frames), allow_interruptions=True, add_to_chat_ctx=False)
            ok = True
        except Exception as error:
            logger.warning("control %s not applied (%s)", action, type(error).__name__)
            ok = False
        await acknowledge(action, ok, **extra)

    def schedule(action, spoken=False, data=None):
        nonlocal busy, last_action, previous
        now = time.monotonic()
        if (busy and not busy.done()) or (previous == action and now - last_action < 0.35):
            if not spoken:
                asyncio.create_task(acknowledge(action, False))
            return
        previous = action
        last_action = now
        busy = asyncio.create_task(apply(action, data or {}, spoken))

    @ctx.room.on("data_received")
    def control(packet):
        if packet.topic != "maatu.control" or len(packet.data) > 4000:
            return
        try:
            data = json.loads(bytes(packet.data).decode())
        except (UnicodeDecodeError, ValueError):
            return
        if isinstance(data, dict) and data.get("action") in ("slow-down", "normal-pace", "repeat", "translate", "style", "scene"):
            schedule(data["action"], data=data)

    @session.on("user_input_transcribed")
    def spoken_control(ev):
        if tts is None or not ev.is_final:
            return
        text = ev.transcript.lower()
        if any(p in text for p in ("slow down", "speak slowly", "dheere", "nidhaan", "medhuva", "slow aagi")):
            schedule("slow-down", True)
        elif any(p in text for p in ("normal speed", "normal pace", "speak normally")):
            schedule("normal-pace", True)
