"use client";

import { apiFetch, isNativeApp } from "@/lib/api";
import { AI_DECLINED, askAiConsent } from "@/lib/ai-consent";
import { TurnLog,type Attempt,type Line } from "@/lib/turns";
import { romanizeDisplay } from "@/lib/romanize-client";
import type { Participant, RemoteTrack, Room, TranscriptionSegment } from "livekit-client";
import { useCallback, useEffect, useRef, useState } from "react";

// The call library is about a third of the app's code. It loads when a call
// screen opens, not on first paint, so the app opens fast on a phone.
type LiveKit = typeof import("livekit-client");
let livekit: Promise<LiveKit> | null = null;
let LK: LiveKit | null = null;
function loadLiveKit(): Promise<LiveKit> {
  livekit ??= import("livekit-client").then((mod) => (LK = mod));
  return livekit;
}

// Drives one live Maatu call: mints a token, joins the LiveKit room, publishes
// the mic, plays the character's audio, reports who is speaking, and surfaces
// live romanized captions plus the running transcript. No em dashes anywhere.

const micBlocked = () => isNativeApp()
  ? "Your microphone is off for Maatu. Allow it in your phone settings, then tap the mic button."
  : "Your microphone is blocked. Allow the mic for this site in your browser settings, then tap the mic button.";

export type CallPhase = "idle" | "connecting" | "live" | "ended" | "error";
import {getPrefs, type Scene} from "@/lib/conversation";
export type VoiceControl = "style" | "translate" | "scene" | "slow-down" | "normal-pace" | "repeat";
export type Speaker = "character" | "learner" | null;
export type { Line } from "@/lib/turns";

// The mic meter's bar thresholds, shared with the call screen.
export const METER_STEPS = [0.05, 0.15, 0.3, 0.5, 0.7];

export interface MaatuCall {
  phase: CallPhase;
  error: string | null;
  muted: boolean;
  micIssue: string | null;
  speaker: Speaker;
  caption: Line | null;
  transcript: Line[];
  characterHeard: boolean;
  thinking: boolean;
  roomName: string | null;
  needsAudioUnlock: boolean;
  slowerPace: boolean;
  connectionIssue: string | null;
  endedUnexpectedly: boolean;
  connect: () => Promise<void>;
  hangUp: () => Promise<void>;
  toggleMute: () => Promise<void>;
  unlockAudio: () => Promise<void>;
  requestControl: (action: VoiceControl, payload?:Record<string,unknown>) => Promise<void>;
  pendingControl: VoiceControl | null;
  controlError: string | null;
  // The learner's own microphone: live level (0 to 1), whether any sound has
  // reached it lately, the mics on this device, and a way to switch.
  micLevel: number;
  micSilent: boolean;
  mics: { id: string; label: string }[];
  micId: string | null;
  switchMic: (id: string) => Promise<void>;
  // Snapshot for records at hang-up time: the raw transcript keeps every final
  // line exactly as transcribed, so the lesson pass check can never be broken
  // by a romanization failure.
  recordTranscript: () => Line[];
  recordDisplayTranscript: () => Line[];
}

// A sentence built in the Build tab that the companion should drill out loud.
export type PracticeLine = { target: string; en: string; scene?:Scene };

export function useMaatuCall(
  persona: string,
  difficultyStage: 1 | 2 | 3 = 2,
  practice: PracticeLine | null = null,
  // Called once per finished thing the learner says, with the romanized text.
  // The live coach listens here; the call itself is untouched.
  onLearnerLine?: (turn:Attempt) => void,
): MaatuCall {
  const [phase, setPhase] = useState<CallPhase>("idle");
  const [error, setError] = useState<string | null>(null);
  const [muted, setMuted] = useState(false);
  const [micIssue, setMicIssue] = useState<string | null>(null);
  const [speaker, setSpeaker] = useState<Speaker>(null);
  const [caption, setCaption] = useState<Line | null>(null);
  const [transcript, setTranscript] = useState<Line[]>([]);
  const [thinking, setThinking] = useState(false);
  const [characterHeard, setCharacterHeard] = useState(false);
  const [roomName, setRoomName] = useState<string | null>(null);
  const [needsAudioUnlock, setNeedsAudioUnlock] = useState(false);
  const [slowerPace, setSlowerPace] = useState(false);
  const [connectionIssue, setConnectionIssue] = useState<string | null>(null);
  const [endedUnexpectedly, setEndedUnexpectedly] = useState(false);

  const [pendingControl, setPendingControl] = useState<VoiceControl | null>(null);
  const [controlError, setControlError] = useState<string | null>(null);
  const controlActive=useRef<VoiceControl|null>(null);
  const frenchPlayback=useRef<SpeechSynthesisUtterance|null>(null);
  const controlTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const attempt = useRef<AbortController | null>(null);
  const roomRef = useRef<Room | null>(null);
  // Start fetching the call library as soon as the call screen opens.
  useEffect(() => {
    void loadLiveKit().catch(() => { livekit = null; });
  }, []);
  // Held in a ref so a changing callback never tears down a live call.
  const learnerLineRef = useRef(onLearnerLine);
  learnerLineRef.current = onLearnerLine;
  const audioElRef = useRef<HTMLAudioElement | null>(null);
  const log=useRef<TurnLog|null>(null);
  const micConfirmed=useRef(false);
  const partnerTalking=useRef(false);
  const lastPartner=useRef(0);

  const ensureAudioEl = useCallback(() => {
    if (typeof document === "undefined") return null;
    if (!audioElRef.current) {
      const el = document.createElement("audio");
      el.autoplay = true;
      el.setAttribute("playsinline", "true");
      (el as HTMLAudioElement & { playsInline: boolean }).playsInline = true;
      el.style.display = "none";
      document.body.appendChild(el);
      audioElRef.current = el;
    }
    return audioElRef.current;
  }, []);

  const unlockAudio = useCallback(async () => {
    const room = roomRef.current;
    try {
      if (room) await room.startAudio();
      await audioElRef.current?.play();
      setNeedsAudioUnlock(room ? !room.canPlaybackAudio : false);
    } catch {
      setNeedsAudioUnlock(true);
    }
  }, []);

  // ................................................ microphone meter
  const [micLevel, setMicLevel] = useState(0);
  const [micSilent, setMicSilent] = useState(false);
  const [mics, setMics] = useState<{ id: string; label: string }[]>([]);
  const [micId, setMicId] = useState<string | null>(null);
  const meterRef = useRef<{ ctx: AudioContext; timer: ReturnType<typeof setInterval> } | null>(null);
  const lastSoundRef = useRef(0);

  const stopMeter = useCallback(() => {
    if (meterRef.current) {
      clearInterval(meterRef.current.timer);
      void meterRef.current.ctx.close().catch(() => undefined);
      meterRef.current = null;
    }
    setMicLevel(0);
  }, []);

  const releaseRoom = useCallback(() => {
    if(frenchPlayback.current){ speechSynthesis.cancel();frenchPlayback.current=null; }
    controlActive.current=null;
    attempt.current?.abort();
    attempt.current = null;
    if (controlTimer.current) clearTimeout(controlTimer.current);
    const room = roomRef.current;
    roomRef.current = null;
    stopMeter();
    audioElRef.current?.pause();
    audioElRef.current?.remove();
    audioElRef.current = null;
    if (room) {
      room.removeAllListeners();
      room.localParticipant.audioTrackPublications.forEach((pub) => pub.track?.stop());
      void room.disconnect().catch(() => undefined);
    }
  }, [stopMeter]);

  const hangUp = useCallback(async () => {
    log.current?.flush();
    releaseRoom();
    setSpeaker(null);
    setPhase("ended");
  }, [releaseRoom]);

  const startMeter = useCallback(
    (room: Room) => {
      stopMeter();
      if (!LK || roomRef.current !== room) return;
      setMicSilent(false);
      micConfirmed.current=false;
      const pub = room.localParticipant.getTrackPublication(LK.Track.Source.Microphone);
      const media = pub?.track?.mediaStreamTrack;
      if (!media || typeof AudioContext === "undefined") return;
      try {
        const ctx = new AudioContext();
        const src = ctx.createMediaStreamSource(new MediaStream([media]));
        const analyser = ctx.createAnalyser();
        analyser.fftSize = 512;
        src.connect(analyser);
        const buf = new Float32Array(analyser.fftSize);
        lastSoundRef.current = Date.now();
        const started = Date.now();
        const timer = setInterval(() => {
          analyser.getFloatTimeDomainData(buf);
          let sum = 0;
          for (let i = 0; i < buf.length; i += 1) sum += buf[i] * buf[i];
          const level = Math.min(1, Math.sqrt(sum / buf.length) * 8);
          // Publish only the meter step the bars can show, so the call screen
          // redraws when a bar changes instead of eight times a second.
          const step = METER_STEPS.filter((t) => level >= t).pop() ?? 0;
          setMicLevel(step);
          if (level > 0.04) lastSoundRef.current = Date.now();
          // A quiet learner may be listening. Silence alone after a successful
          // transcript is not proof of a broken mic. Still flag lost tracks.
          const noSignal=!micConfirmed.current && !partnerTalking.current && ctx.state==="running" &&
            Date.now()-Math.max(started,lastSoundRef.current,lastPartner.current)>15000;
          setMicSilent(media.readyState==="ended"||media.muted||noSignal);
        }, 120);
        meterRef.current = { ctx, timer };
      } catch {
        // meter is a convenience; the call still works without it
      }
    },
    [stopMeter],
  );

  const refreshMics = useCallback(async (room: Room) => {
    try {
      const { Room } = await loadLiveKit();
      const list = (await Room.getLocalDevices("audioinput")).filter((d) => d.deviceId);
      if (roomRef.current !== room) return;
      const mapped = list.map((d, i) => ({ id: d.deviceId, label: d.label || `Microphone ${i + 1}` }));
      setMics(mapped);
      let active = room.getActiveDevice("audioinput") ?? null;
      if (active === "default") active = list.find((d) => d.deviceId !== "default" && d.groupId === list.find((x) => x.deviceId === "default")?.groupId)?.deviceId ?? active;
      setMicId(active);
      // Studio Macs often default to a routing or virtual device that carries
      // no voice (Sangam, BlackHole, Loopback, Zoom, Teams, capture cards).
      // With no remembered choice, move to the first real microphone.
      let stored: string | null = null;
      try {
        stored = window.localStorage.getItem("maatu-mic");
      } catch {
        stored = null;
      }
      const label = (list.find((d) => d.deviceId === active)?.label ?? list.find((d) => d.deviceId === "default")?.label ?? "").toLowerCase();
      const virtual = /sangam|blackhole|loopback|soundflower|aggregate|zoom|teams|telestream|obs|camo|virtual|nph default|cam link|display|monitor|benq/;
      if (!mapped.some((m) => m.id === stored) && virtual.test(label)) {
        const real = mapped.find((m) => m.id !== "default" && m.id !== "communications" && !virtual.test(m.label.toLowerCase()));
        if (real) {
          await room.switchActiveDevice("audioinput", real.id);
          setMicId(real.id);
          startMeter(room);
        }
      }
    } catch {
      setMics([]);
    }
  }, [startMeter]);

  const switchMic = useCallback(
    async (id: string) => {
      const room = roomRef.current;
      if (!room) return;
      try {
        if (!await room.switchActiveDevice("audioinput", id)) throw new Error("Input unavailable");
        if (roomRef.current !== room) return;
        setMicIssue(null);
        setMicId(id);
        try {
          window.localStorage.setItem("maatu-mic", id);
        } catch {
          // remembering the choice is a convenience
        }
        setMicSilent(false);
        startMeter(room);
      } catch {
        setMicIssue("That microphone could not be opened. Try another one.");
      }
    },
    [startMeter],
  );

  const connect = useCallback(async () => {
    releaseRoom();
    const controller = new AbortController();
    attempt.current = controller;
    const current = () => attempt.current === controller;
    setPhase("connecting");
    setRoomName(null);
    setSpeaker(null);
    setNeedsAudioUnlock(false);
    setPendingControl(null);
    setControlError(null);
    setMicSilent(false);
    setMuted(false);
    setError(null);
    setTranscript([]);
    setCaption(null);
    setSlowerPace(false);
    setCharacterHeard(false);
    setThinking(false);
    setMicIssue(null);
    setConnectionIssue(null);
    setEndedUnexpectedly(false);
    const book=new TurnLog(turn=>learnerLineRef.current?.(turn));
    log.current=book;
    if (isNativeApp() && !(await askAiConsent())) {
      if (!current()) return;
      setError(AI_DECLINED);
      setPhase("error");
      return;
    }
    if (!current()) return;
    let connectedAt=Date.now();
    partnerTalking.current=false;
    lastPartner.current=0;
    try {
      const callPersona =
        persona.startsWith("teacher-") || persona.startsWith("tutor-")
          ? persona
          : `${persona}-d${difficultyStage}`;
      const res = await apiFetch("/api/token", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ ...getPrefs(),scene:practice?.scene,persona: callPersona, practice: practice?.target, practiceEn: practice?.en }),
        signal: AbortSignal.any([controller.signal, AbortSignal.timeout(12000)]),
      });
      if (!current()) return;
      if (!res.ok) {
        const body = await res.json().catch(() => ({}));
        throw new Error(body.error ?? "Could not reach the character.");
      }
      const { token, url, room: roomId } = await res.json();
      if (!current()) return;
      setRoomName(roomId);

      let storedMic: string | null = null;
      try {
        storedMic = window.localStorage.getItem("maatu-mic");
      } catch {
        storedMic = null;
      }
      const { Room, RoomEvent, Track } = await loadLiveKit();
      if (!current()) return;
      const room = new Room({
        adaptiveStream: true, dynacast: true,
        audioCaptureDefaults: {
          deviceId: storedMic || undefined,
          echoCancellation: true, noiseSuppression: true, autoGainControl: true,
        },
      });
      roomRef.current = room;

      room.on(RoomEvent.TrackSubscribed, (track: RemoteTrack) => {
        const el = ensureAudioEl();
        if (track.kind === Track.Kind.Audio && el) {
          track.attach(el);
          el.play().catch(() => { if (current()) setNeedsAudioUnlock(true); });
        }
      });
      room.on(RoomEvent.AudioPlaybackStatusChanged, () => {
        setNeedsAudioUnlock(!room.canPlaybackAudio);
      });
      room.on(RoomEvent.DataReceived, (payload, _participant, _kind, topic) => {
        if (topic !== "maatu.control") return;
        try {
          const message = JSON.parse(new TextDecoder().decode(payload));
          if (!current() || !/^(slow-down|normal-pace|repeat|translate|style|scene)-(applied|failed)$/.test(message?.action)) return;
          if(controlActive.current && !message.action.startsWith(controlActive.current+"-"))return;
          controlActive.current=null;
          if (controlTimer.current) clearTimeout(controlTimer.current);
          setPendingControl(null);
          setControlError(message.action.endsWith("-failed") ? message.action==="style-failed"?"Could not change this call. Try again next call.":"Wait for a full reply, then try again." : null);
          if(message.action==="translate-applied" && typeof message.french==="string") {
            const text=message.french.slice(0,1200);
            const fallback=()=>setControlError("French voice unavailable. "+text);
            if(!("speechSynthesis" in window))return fallback();
            const voices=speechSynthesis.getVoices(),voice=voices.find(v=>v.lang.startsWith("fr"));
            if(!voice && voices.length)return fallback();
            const u=new SpeechSynthesisUtterance(text);u.lang="fr-FR";if(voice)u.voice=voice;
            frenchPlayback.current=u;
            u.onend=()=>{frenchPlayback.current=null};
            u.onerror=()=>{if(frenchPlayback.current===u&&current())fallback();frenchPlayback.current=null};
            speechSynthesis.speak(u);
          }
          if (message.action === "slow-down-applied") setSlowerPace(true);
          if (message.action === "normal-pace-applied") setSlowerPace(false);
        } catch {
          // Ignore malformed or unrelated control packets.
        }
      });
      room.on(RoomEvent.ParticipantAttributesChanged, (changed, participant) => {
        if (participant.isAgent && "lk.agent.state" in changed) setThinking(changed["lk.agent.state"] === "thinking");
      });
      room.on(RoomEvent.ActiveSpeakersChanged, (speakers) => {
        partnerTalking.current=speakers.some(sp=>!sp.isLocal);
        if(partnerTalking.current || !speakers.length)lastPartner.current=Date.now();
        if (speakers.length === 0) setSpeaker(null);
        else if (speakers.some((sp) => !sp.isLocal)) { setSpeaker("character"); setCharacterHeard(true); }
        else setSpeaker("learner");
      });
      room.on(RoomEvent.Reconnecting, () => {
        setConnectionIssue("Connection lost. Reconnecting now...");
      });
      room.on(RoomEvent.Reconnected, () => {
        setConnectionIssue(null);
      });
      room.on(
        RoomEvent.TranscriptionReceived,
        (segments: TranscriptionSegment[], participant?: Participant) => {
          if (!current() || !participant) return;
          const who: "character" | "learner" = participant.isLocal ? "learner" : "character";
          if (who === "character") setCharacterHeard(true);
          else {micConfirmed.current=true; setMicSilent(false);}
          for (const seg of segments) {
            if (!seg.text?.trim()) continue;
            const raw = seg.text.trim();
            const key = seg.id ? who + ":" + seg.id : seg.endTime ? `${who}-${seg.startTime}-${seg.endTime}-${raw}` : "";
            if (book.has(key)) continue;
            const text = romanizeDisplay(raw);
            if (!seg.final) {
              setCaption({ who, text });
              continue;
            }
            setCaption(null);
            book.add(who,key,text,raw,Math.max(0,Math.floor((Date.now()-connectedAt)/1000)));
            setTranscript([...book.lines]);
          }
        },
      );
      room.on(RoomEvent.Disconnected, () => {
        if (current()) {
          book.flush();
          roomRef.current = null;
          releaseRoom();
          setSpeaker(null);
          setConnectionIssue("The call dropped. Your transcript is safe.");
          setEndedUnexpectedly(true);
          setPhase("ended");
        }
      });

      await room.connect(url, token);
      connectedAt=Date.now();
      if (!current()) { await room.disconnect(); return; }
      ensureAudioEl();
      // Unlock remote audio playback within the tap that started the call.
      try {
        await room.startAudio();
      } catch {
        // fall back to the tap-to-hear prompt
      }
      if (!current()) return;
      setNeedsAudioUnlock(!room.canPlaybackAudio);
      setPhase("live");
      try {
        await room.localParticipant.setMicrophoneEnabled(true);
        if (!current()) {
          room.localParticipant.audioTrackPublications.forEach((pub) => pub.track?.stop());
          await room.disconnect();
          return;
        }
        setMuted(false);
        startMeter(room);
        void refreshMics(room);
      } catch {
        if (!current()) return;
        // Mic denied or unavailable: they can still listen. Not fatal.
        setMuted(true);
        setMicIssue(micBlocked());
      }
    } catch {
      if (!current()) return;
      releaseRoom();
      setError("Could not start the call. Check your connection and try again.");
      setConnectionIssue(null);
      setPhase("error");
    }
  }, [releaseRoom, persona, difficultyStage, ensureAudioEl, practice, startMeter, refreshMics]);

  const toggleMute = useCallback(async () => {
    const room = roomRef.current;
    if (!room) return;
    const next = !muted;
    try {
      await room.localParticipant.setMicrophoneEnabled(!next);
      setMuted(next);
      setMicIssue(null);
      if (!next) { startMeter(room); void refreshMics(room); }
      else stopMeter();
    } catch {
      setMuted(true);
      setMicIssue(micBlocked());
    }
  }, [muted, startMeter, stopMeter, refreshMics]);

  const recordTranscript = useCallback(() => [...(log.current?.raw??[])], []);
  const recordDisplayTranscript = useCallback(() => [...(log.current?.lines??[])], []);

  const requestControl = useCallback(async (action: VoiceControl, data:Record<string,unknown>={}) => {
    const room = roomRef.current;
    if (!room || pendingControl || controlActive.current) return;
    controlActive.current=action;
    setPendingControl(action);
    setControlError(null);
    const failed = () => {
      if (roomRef.current !== room) return;
      controlActive.current=null;
      setPendingControl(null);
      setControlError("No response. Try again or ask out loud.");
    };
    controlTimer.current = setTimeout(failed, action==="translate"?15500:6500);
    try {
      const payload = new TextEncoder().encode(JSON.stringify({ ...data, action }));
      await room.localParticipant.publishData(payload, { reliable: true, topic: "maatu.control" });
    } catch {
      if (controlTimer.current) clearTimeout(controlTimer.current);
      failed();
    }
  }, [pendingControl]);

  useEffect(() => releaseRoom, [releaseRoom]);

  return {
    phase,
    error,
    muted,
    micIssue,
    speaker,
    caption,
    transcript,
    characterHeard,
    thinking,
    roomName,
    needsAudioUnlock,
    slowerPace,
    connectionIssue,
    endedUnexpectedly,
    connect,
    hangUp,
    toggleMute,
    unlockAudio,
    requestControl,
    pendingControl,
    controlError,
    micLevel,
    micSilent,
    mics,
    micId,
    switchMic,
    recordTranscript,
    recordDisplayTranscript,
  };
}
