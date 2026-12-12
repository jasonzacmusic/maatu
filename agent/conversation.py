"""Per-call timing and controls shared by the live voice workers."""

from __future__ import annotations

import asyncio
import json
import logging
import time

from livekit import rtc

logger = logging.getLogger("maatu.agent")


def endpointing(persona, slow=False):
    # Let learners finish a thought. LiveKit learns longer pauses when the
    # learner continues mid-turn or immediately talks over the first reply.
    supported = persona.id.startswith("teacher-") or persona.raw.get("_difficulty_stage") == 1
    floor = 0.8 if slow else 0.56 if supported else 0.36
    return {"mode": "dynamic", "min_delay": floor, "max_delay": 2.0, "alpha": 0.65}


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


def install_controls(ctx, session, persona=None, tts=None):
    """Acknowledge only applied changes. Do not queue stale button presses."""
    latest = ""
    busy = None
    last_action = -1.0
    previous = None

    @session.on("conversation_item_added")
    def remember(ev):
        nonlocal latest
        if getattr(ev.item, "role", None) == "assistant" and ev.item.text_content and not ev.item.interrupted:
            latest = ev.item.text_content

    async def acknowledge(action, ok):
        await ctx.room.local_participant.publish_data(
            json.dumps({"action": action + ("-applied" if ok else "-failed")}),
            reliable=True, topic="maatu.control",
        )

    async def apply(action, spoken=False):
        ok = False
        try:
            slow = action == "slow-down"
            if tts is not None and action != "repeat":
                tts.update_options(pace=max(0.72, persona.pace - 0.18) if slow else persona.pace)
                session.update_options(endpointing_opts=endpointing(persona, slow))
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

    def schedule(action, spoken=False):
        nonlocal busy, last_action, previous
        now = time.monotonic()
        if (busy and not busy.done()) or (previous == action and now - last_action < 0.45):
            return
        previous = action
        last_action = now
        busy = asyncio.create_task(apply(action, spoken))

    @ctx.room.on("data_received")
    def control(packet):
        if packet.topic != "maatu.control":
            return
        try:
            data = json.loads(bytes(packet.data).decode())
        except (UnicodeDecodeError, ValueError):
            return
        if isinstance(data, dict) and data.get("action") in ("slow-down", "normal-pace", "repeat"):
            schedule(data["action"])

    @session.on("user_input_transcribed")
    def spoken_control(ev):
        if tts is None or not ev.is_final:
            return
        text = ev.transcript.lower()
        if any(p in text for p in ("slow down", "speak slowly", "dheere", "nidhaan", "medhuva", "slow aagi")):
            schedule("slow-down", True)
        elif any(p in text for p in ("normal speed", "normal pace", "speak normally")):
            schedule("normal-pace", True)
