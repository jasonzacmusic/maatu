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
        self.assertEqual(policy.min_delay, 0.36)
        policy.on_start_of_speech(1)
        policy.on_end_of_speech(2)
        policy.on_start_of_speech(2.7)
        policy.on_end_of_speech(4)
        self.assertGreater(policy.min_delay, 0.36)
        self.assertEqual(endpointing(p, True)["min_delay"], 0.8)
        self.assertEqual(endpointing(load_persona("teacher-te-l1"))["min_delay"], 0.56)
        self.assertEqual(endpointing(load_persona("hi-auto-d1"))["min_delay"], 0.56)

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
