"use client";

import { useEffect, useRef, useState } from "react";
import { getPrefs, savePrefs, voiceTargets, type VoicePrefs, type Scene, type VoiceTarget } from "@/lib/conversation";
import type { VoiceControl } from "./useMaatuCall";

export function Portrait({ name, size = 52 }: { name: string; size?: number }) {
  const seed = [...name].reduce((v, c) => (31 * v + c.charCodeAt(0)) % 100003, 0);
  const pick = (a: string[], n: number) => a[Math.floor(seed / n) % a.length];
  const bg = pick(["#B8EDDC", "#FFC479", "#CBB9FF", "#98D9F9", "#F9ADAA"], 1),
    skin = pick(["#d59265", "#f0b78b", "#bc744e", "#f6c69e", "#b97751"], 5),
    shirt = pick(["#5f439b", "#2f7478", "#bc4949", "#36518d"], 25);
  const ink = "#241d34";
  return (
    <svg aria-hidden="true" width={size} height={size} viewBox="0 0 80 80" className="mt-portrait">
      <circle cx="40" cy="40" r="40" fill={bg} />
      <path
        fill={ink}
        d={pick(
          [
            "M13 52Q5 4 40 6T68 55L52 66H27Z",
            "M19 44Q7 17 28 12Q62-1 65 31L56 49Z",
            "M18 47Q6 34 15 25Q9 14 25 12Q36 0 47 9Q67 6 65 23Q75 32 61 47Z",
          ],
          100,
        )}
      />
      <path d="M9 81Q17 58 40 59T71 81" fill={shirt} />
      <g fill={skin}>
        <rect x="33" y="49" width="14" height="18" rx="6" />
        <circle cx="20" cy="40" r="6" />
        <circle cx="60" cy="40" r="6" />
        <rect x="20" y="14" width="40" height="45" rx="19" />
      </g>
      <path
        fill={ink}
        d={pick(
          [
            "M17 37Q16 7 41 9T63 35Q50 32 40 19Q35 31 17 37",
            "M18 31Q18 7 45 10Q67 12 61 36L54 24Q36 32 18 31",
            "M17 32Q16 6 41 10T62 33Q48 6 17 32",
          ],
          300,
        )}
      />
      <g fill="none" stroke={ink} strokeWidth="2.5" strokeLinecap="round">
        <path d="M31 37v2m18-2v2M34 47q6 6 12-1" />
        {seed % 3 === 0 && <path d="M22 33h15v5a7.5 7.5 0 0 1-15 0Zm21 0h15v5a7.5 7.5 0 0 1-15 0Zm-6 3h6" />}
      </g>
      {seed % 2 === 0 && <path d="M58 50l3 8 3-8Z" fill="#ffe496" />}
      <path d="M27 62l13 9 13-9" stroke={bg} strokeWidth="3" fill="none" />
    </svg>
  );
}

const scenes = [
  { role: "Cab driver", goal: "Get to a rehearsal on time and agree on a fare.", twist: "The usual road is closed." },
  { role: "Friend at a café", goal: "Make weekend plans over tea.", twist: "One of us has a different plan." },
  { role: "Concert organiser", goal: "Agree on a soundcheck and ask for a piano.", twist: "Only a keyboard is available." },
  { role: "Interviewer", goal: "Introduce myself and describe a project.", twist: "Ask a follow-up about teamwork." },
];

export function SceneBuilder({
  start,
  live = false,
  disabled = false,
}: {
  start: (s: Scene) => void;
  live?: boolean;
  disabled?: boolean;
}) {
  const [s, set] = useState(scenes[0]);
  return (
    <details className="mt-scene">
      <summary>Build a scenario</summary>
      <div className="mt-presets">
        {scenes.map((item) => (
          <button key={item.role} aria-pressed={s.role === item.role} onClick={() => set(item)}>
            {item.role}
          </button>
        ))}
      </div>
      <label>
        Who should I play?
        <input maxLength={55} value={s.role} onChange={(e) => set({ ...s, role: e.target.value })} />
      </label>
      <label>
        Your goal
        <textarea rows={2} maxLength={140} value={s.goal} onChange={(e) => set({ ...s, goal: e.target.value })} />
      </label>
      <label>
        A twist · optional
        <input maxLength={80} value={s.twist} onChange={(e) => set({ ...s, twist: e.target.value })} />
      </label>
      <p>Use fictional details. {live ? "This changes the current role-play." : "Starts a voice call with the companion."}</p>
      <button className="mt-apply" disabled={disabled || !s.role.trim() || !s.goal.trim()} onClick={() => start(s)}>
        {live ? "Play this scene" : "Call and play this scene"} ↗
      </button>
    </details>
  );
}
function Options({ value, change, french }: { value: VoicePrefs; change: (p: VoicePrefs) => void; french?: boolean }) {
  return (
    <div className="mt-pref">
      <label>
        Speaking style
        <select
          value={value.formal ? "formal" : "casual"}
          onChange={(e) => change({ ...value, formal: e.target.value === "formal" })}
        >
          <option value="casual">Everyday · colloquial</option>
          <option value="formal">Formal · professional</option>
        </select>
      </label>
      <p>
        {value.formal
          ? "Full sentences, traditional phrasing and respectful forms of address."
          : "Relaxed with friends, polite with strangers."}
      </p>
      <label>
        Thinking time
        <select
          value={value.patient ? "more" : "auto"}
          onChange={(e) => change({ ...value, patient: e.target.value === "more" })}
        >
          <option value="auto">Adaptive pauses</option>
          <option value="more">Give me more time</option>
        </select>
      </label>
      {french && <p>French pause changes start on your next call.</p>}
      <label>
        Speak the last reply in
        <select value={value.target} onChange={(e) => change({ ...value, target: e.target.value as VoiceTarget })}>
          {Object.entries(voiceTargets).map(([k, v]) => (
            <option value={k} key={k}>
              {v}
            </option>
          ))}
        </select>
      </label>
      <p>Translation plays once. Your lesson language stays the same.</p>
    </div>
  );
}
export function SettingsVoice() {
  const [value, set] = useState(getPrefs);
  const [saved, mark] = useState(true);
  return (
    <div className="mt-pref">
      <h2>Voice preferences</h2>
      <Options
        value={value}
        change={(p) => {
          set(p);
          mark(savePrefs(p));
        }}
      />
      <p role="status">{saved ? "Saved on this device for future calls." : "Storage unavailable. Changes won’t persist."}</p>
    </div>
  );
}

type Send = (action: VoiceControl, payload?: Record<string, unknown>) => Promise<void>;
export function CallTools({
  send,
  ready,
  pending,
  companion,
  french,
  profile,
  name,
  scene,
}: {
  send: Send;
  ready: boolean;
  pending: VoiceControl | null;
  companion: boolean;
  french: boolean;
  profile?: string;
  name: string;
  scene?: Scene;
}) {
  const [value, set] = useState(getPrefs);
  const [edit, update] = useState(value);
  const [storage, mark] = useState(true);
  const panel = useRef<HTMLDialogElement>(null);
  const [role, show] = useState(scene?.role);
  const commit = (p: VoicePrefs) => {
    set(p);
    mark(savePrefs(p));
  };
  const speak = (target: VoiceTarget) => {
    const p = { ...value, target };
    commit(p);
    void send("translate", { target });
  };
  useEffect(() => () => panel.current?.close(), []);
  return (
    <>
      <div className="mt-replay">
        <button disabled={!ready || !!pending} onClick={() => speak(value.target)}>
          {pending === "translate" ? "Translating…" : "Speak in " + voiceTargets[value.target]}
        </button>
        <button
          onClick={() => {
            update(value);
            panel.current?.showModal();
          }}
        >
          Voice &amp; scene
        </button>
      </div>
      {!storage && <p role="alert">Settings could not be stored.</p>}
      <dialog className="mt-sheet" ref={panel}>
        <header>
          <Portrait name={name} size={44} />
          <h2>{name}</h2>
          <button onClick={() => panel.current?.close()} aria-label="Close voice settings">
            ×
          </button>
        </header>
        <p>
          {profile ||
            (role ? "Playing " + role + "." : "Your language companion. Ask for a phrase, a correction or a new role-play.")}
        </p>
        <Options value={edit} change={update} french={french} />
        <button
          disabled={!!pending}
          className="mt-apply"
          onClick={() => {
            if (value.formal !== edit.formal || value.patient !== edit.patient) void send("style", { ...edit });
            commit(edit);
            panel.current?.close();
          }}
        >
          Save preferences
        </button>
        <div className="mt-presets">
          <button
            disabled={!ready || !!pending}
            onClick={() => {
              speak("en");
              panel.current?.close();
            }}
          >
            Speak this in English
          </button>
          {edit.target !== "en" && (
            <button
              disabled={!ready || !!pending}
              onClick={() => {
                speak(edit.target);
                panel.current?.close();
              }}
            >
              Speak in {voiceTargets[edit.target]}
            </button>
          )}
        </div>
        {companion && (
          <SceneBuilder
            live
            disabled={!!pending}
            start={(s) => {
              void send("scene", { scene: s });
              show(s.role);
              panel.current?.close();
            }}
          />
        )}
      </dialog>
    </>
  );
}
