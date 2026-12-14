"""Offline tests: load the pinned plugins, never connect a room or invoke a provider."""
import asyncio
import json
import logging
import sys
import unittest
from pathlib import Path
from types import SimpleNamespace
from unittest.mock import AsyncMock, MagicMock, patch

ROOT = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(ROOT / "agent"))

from livekit.agents.voice.endpointing import create_endpointing
from livekit.agents import AgentSession

with patch("dotenv.load_dotenv", return_value=False):
    import worker

from conversation import endpointing, install_controls
from persona import load_persona

logging.disable(logging.WARNING)


class Events:
    def __init__(self):
        self.handlers = {}

    def on(self, name):
        def subscribe(fn):
            self.handlers[name] = fn
            return fn
        return subscribe


class VoiceTests(unittest.IsolatedAsyncioTestCase):
    async def test_routes(self):
        lessons = [lesson["id"] for unit in json.loads((ROOT / "curriculum.json").read_text())["units"]
                   for lesson in unit["lessons"]]
        ids = [f"{file.stem}-d{stage}" for file in (ROOT / "personas").glob("*.json") for stage in (1, 2, 3)]
        for language in ("kn", "hi", "ta", "ml", "te", "bn"):
            ids += [f"teacher-{language}-{lesson}" for lesson in lessons] + [f"tutor-{language}"]
        self.assertEqual(len(ids), 354)
        for identifier in ids:
            p = load_persona(identifier)
            self.assertTrue(p.system_prompt and p.opening)
            self.assertEqual(p.id, identifier[:-3] if identifier[-3:] in ("-d1", "-d2", "-d3") else identifier)
            model, voice = worker.languages.call_voice(p.language, p.gender, p.voice)
            self.assertTrue(model and voice)
            self.assertEqual(model == "bulbul:v4-flash", "_" in voice)

    async def test_entrypoints(self):
        # Use real session, TTS, STT and VAD constructors. Replace the network
        # boundary before startup. Includes all supported teacher voices.
        for language in ("kn", "hi", "ta", "ml", "te", "bn", "fr"):
            room = Events()
            room.name = f"tutor-{language}__offline"
            ctx = SimpleNamespace(room=room, connect=AsyncMock(),
                                  wait_for_participant=AsyncMock(return_value=SimpleNamespace(metadata="")))
            sessions = []

            async def start(session, **kwargs):
                sessions.append(session)

            with patch.object(worker, "SARVAM_API_KEY", "offline"), patch.object(worker, "GEMINI_API_KEY", "offline"), \
                 patch.object(worker, "BRAIN", "gemini"), patch.object(AgentSession, "start", start), \
                 patch.object(AgentSession, "generate_reply", AsyncMock()):
                await worker.entrypoint(ctx)
                room.handlers["disconnected"]()
            session, = sessions
            self.assertTrue("data_received" in room.handlers)
            if language != "fr":
                self.assertTrue(session.options.interruption["resume_false_interruption"])
                self.assertEqual(session.options.interruption["min_words"], 0)
                self.assertEqual(session.options.endpointing["mode"], "dynamic")
                self.assertEqual(session.tts.sample_rate, 24000)

    async def test_pauses(self):
        p = load_persona("tutor-kn")
        policy = create_endpointing(endpointing(p))
        self.assertEqual(policy.min_delay, 0.55)
        policy.on_start_of_speech(1)
        policy.on_end_of_speech(2)
        policy.on_start_of_speech(2.7)
        policy.on_end_of_speech(4)
        self.assertGreater(policy.min_delay, 0.55)
        self.assertEqual(endpointing(p, True)["min_delay"], 0.95)
        self.assertEqual(endpointing(load_persona("teacher-te-l1"))["min_delay"], 0.75)
        self.assertEqual(endpointing(load_persona("hi-auto-d1"))["min_delay"], 0.75)

    async def test_hesitations(self):
        from dialogue import LearnerTurn, unfinished, preferences, instructions
        from livekit.agents import llm
        for phrase in ("I would like to...", "umm", "actually", "ಒಂದು ನಿಮಿಷ ನಾನು", "mujhe", "நான்", "എനിക്ക്", "আমি একটু", "నేను", "je voudrais"):
            self.assertTrue(unfinished(phrase), phrase)
        for phrase in ("Yes.", "No", "one tea", "umm, two please", "পিয়ানো বাজাই", "I want tea", "merci"):
            self.assertFalse(unfinished(phrase), phrase)
        ctx = llm.ChatContext()
        detector = LearnerTurn()
        ctx.add_message(role="user", content="I mean...")
        self.assertLess(await detector.predict_end_of_turn(ctx), await detector.unlikely_threshold(None))
        ctx.add_message(role="user", content="Three, please.")
        self.assertGreater(await detector.predict_end_of_turn(ctx), await detector.unlikely_threshold(None))
        p = preferences(json.dumps({"formal": True,"patient":True, "scene":{"role":"Friend","goal":"Plan a day trip","twist":"Rain"}}))
        self.assertIn("polished", instructions("Base", p))
        self.assertIn("Rain", instructions("Base", p))
        self.assertIsNone(preferences('{"scene":{"role":"Friend"}}')["scene"])
        self.assertEqual(preferences("[]"), {})
        self.assertEqual(endpointing(load_persona("tutor-bn"),patient=True)["max_delay"],4)
        self.assertEqual(worker.realtime_pauses(p).automatic_activity_detection.silence_duration_ms,1600)

    async def test_live_switches(self):
        room, session = Events(), Events()
        pub = AsyncMock()
        room.local_participant = SimpleNamespace(publish_data=pub)
        session.interrupt = AsyncMock()
        session.say = MagicMock()
        session.generate_reply = MagicMock()
        session.update_options = MagicMock()
        session.current_agent = SimpleNamespace(update_instructions=AsyncMock())
        session.llm = MagicMock()
        p = load_persona("tutor-bn")
        install_controls(SimpleNamespace(room=room),session,p,MagicMock(),base=p.system_prompt)
        async def send(action, **extra):
            room.handlers["data_received"](SimpleNamespace(topic="maatu.control",data=json.dumps({"action":action,**extra}).encode()))
            await asyncio.sleep(0.02)
            return json.loads(pub.call_args.args[0])
        session.handlers["conversation_item_added"](SimpleNamespace(item=SimpleNamespace(role="assistant",text_content="আপনি কেমন আছেন?",interrupted=False)))
        self.assertEqual((await send("style", formal=True,patient=True))["action"],"style-applied")
        self.assertEqual(session.update_options.call_args.kwargs["endpointing_opts"]["min_delay"],1.35)
        with patch("conversation.translate",AsyncMock(return_value="How are you?")), patch("conversation.render_translation", AsyncMock(return_value=[1,2])) as render:
            self.assertEqual((await send("translate",target="en"))["action"],"translate-applied")
            self.assertEqual(session.say.call_args.args[0],"How are you?")
            self.assertEqual([x async for x in session.say.call_args.kwargs["audio"]],[1,2])
            self.assertFalse(session.say.call_args.kwargs["add_to_chat_ctx"])
            self.assertEqual(render.call_args.args[1],"en")
        self.assertEqual((await send("scene",scene={"role":"Concert organiser","goal":"Arrange soundcheck"}))["action"],"scene-applied")
        self.assertIn("Arrange soundcheck",session.current_agent.update_instructions.call_args.args[0])
        session.generate_reply.assert_called_once()
        await asyncio.sleep(.36)
        async def later(*args):
            session.handlers["user_state_changed"](SimpleNamespace(new_state="speaking"))
            return "stale"
        with patch("conversation.translate",later),patch("conversation.render_translation",AsyncMock()) as render:
            self.assertEqual((await send("translate",target="hi"))["action"],"translate-failed")
            render.assert_not_called()

    async def test_translation_audio(self):
        from dialogue import render_translation
        from livekit.plugins import sarvam
        class Stream:
            async def __aenter__(self): return self
            async def __aexit__(self,*exc): pass
            async def __aiter__(self):
                yield SimpleNamespace(frame="PCM")
        with patch.object(sarvam.TTS, "synthesize", return_value=Stream()):
            for lang in ("kn","hi","ta","ml","te","bn","en"):
                self.assertEqual(await render_translation("line",lang,False,"offline"),["PCM"])

    async def test_controls(self):
        room, session = Events(), Events()
        publish = AsyncMock()
        room.local_participant = SimpleNamespace(publish_data=publish)
        session.interrupt = AsyncMock()
        session.say = MagicMock()
        session.generate_reply = MagicMock()
        session.update_options = MagicMock()
        tts = MagicMock()
        p = load_persona("tutor-kn")
        install_controls(SimpleNamespace(room=room), session, p, tts)

        async def send(action):
            room.handlers["data_received"](SimpleNamespace(topic="maatu.control",
                data=json.dumps({"action": action}).encode()))
            await asyncio.sleep(0.01)
            return json.loads(publish.call_args.args[0])["action"]

        session.handlers["conversation_item_added"](SimpleNamespace(
            item=SimpleNamespace(role="assistant", text_content="ನಮಸ್ಕಾರ", interrupted=False)))
        self.assertEqual(await send("repeat"), "repeat-applied")
        session.say.assert_called_once_with("ನಮಸ್ಕಾರ", allow_interruptions=True, add_to_chat_ctx=False)
        session.generate_reply.assert_not_called()
        self.assertEqual(await send("slow-down"), "slow-down-applied")
        self.assertLess(tts.update_options.call_args.kwargs["pace"], p.pace)
        self.assertEqual(await send("normal-pace"), "normal-pace-applied")
        tts.update_options.assert_called_with(pace=p.pace)


if __name__ == "__main__":
    unittest.main(verbosity=2)
