"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import Link from "next/link";
import { apiFetch, isNativeApp } from "@/lib/api";
import CallBackdrop from "./CallBackdrop";
import { BrandMark } from "./BrandMark";
import {CallTools,SettingsVoice,SceneBuilder,Portrait} from "./ConversationTools";
import type {Scene} from "@/lib/conversation";
import { METER_STEPS, useMaatuCall, type Speaker, type Line, type PracticeLine } from "./useMaatuCall";
import { PERSONAS, personaId, type PersonaMeta } from "@/lib/personas.generated";
import { ALL_LESSONS, FRENCH_META, teacherMeta, getDone, markDone, lessonWasMastered, LANG_NAME, type Lesson } from "@/lib/curriculum";
import { ClassroomScreen } from "./ClassroomScreen";
import dynamic from "next/dynamic";
const BuildScreen = dynamic(()=>import("./BuildScreen").then(m=>m.BuildScreen), {
  loading:()=> <div className="p-8" role="status">Opening the sentence builder…</div>,
});
import { SaveButton } from "./SaveButton";
import { AiConsentSheet, useAiConsent } from "./AiConsent";
import { ReportReply } from "./ReportReply";
import { setAiConsent } from "@/lib/ai-consent";
import { countFor } from "@/lib/review";
import type { Gender } from "@/lib/grammar";

import { CourseProgressCard } from "./CourseProgressCard";
import { LessonPreviewScreen } from "./LessonPreviewScreen";
import { LessonResultScreen } from "./LessonResultScreen";
import { clock, withCaption, isControl, isFiller } from "@/lib/turns";
import type {Summary} from "@/lib/assessment";
import { CoachBadge, CoachRail, useLiveCoach, ScoreSummary } from "./LiveCoach";
import {
  C,
  BODY,
  DISPLAY,
  MONO,
  LINE,
  LINE_SOFT,
  SCENARIO_ORDER,
  SCENARIO_TAGLINE,
  SCENARIO_BRIEF,
  DIFFICULTY,
  HOST,
  type Lang,
  type ShopId,
} from "@/lib/maatu-design";

// The Maatu app, Night Bazaar (elevated). A responsive shell: bottom nav on
// mobile, a side rail on desktop. Onboarding, Bazaar hub, scenario pre-call,
// the hero call, debrief, progress, classroom, settings. Every live scenario
// and lesson opens a real voice call; the debrief reads the real coach report.
// No em dashes anywhere.

type Screen =
  | "onboarding"
  | "hub"
  | "scenario"
  | "call"
  | "debrief"
  | "progress"
  | "school"
  | "lessonPreview"
  | "lessonResult"
  | "build"
  | "settings";
type Tab = "hub" | "school" | "build" | "progress" | "settings";
type SessionEnd = {
  room: string | null;
  transcript: Line[];
  rawTranscript?: Line[];
  durationSec: number;
  endedUnexpectedly?: boolean;
  // What the quiet coach scored during the call, carried into the debrief.
  scores?: Promise<Summary>;
};
type DifficultyStage = 1 | 2 | 3;
type LessonResult = { lesson: Lesson; passed: boolean; transcript: Line[] };
type StreetStats = {
  totalSeconds: number;
  thisWeekSeconds: number;
  sessionCount: number;
  nights: number;
  scenarios: { scenario: string; sessions: number; seconds: number }[];
};

const EMPTY_STATS: StreetStats = { totalSeconds: 0, thisWeekSeconds: 0, sessionCount: 0, nights: 0, scenarios: [] };
const LANGS: Lang[] = ["kn", "hi", "ta", "ml", "te", "bn"];

function readStorage(key: string): string | null {
  try {
    return window.localStorage.getItem(key);
  } catch {
    return null;
  }
}

function writeStorage(key: string, value: string): void {
  try {
    window.localStorage.setItem(key, value);
  } catch {
    // Private browsing or full storage must not crash the app.
  }
}

function removeStorage(key: string): void {
  try {
    window.localStorage.removeItem(key);
  } catch {
    // Ignore storage removal errors in restricted environments.
  }
}

function greeting() {
  const hour = new Date().getHours();
  return hour < 5 ? "Still up?" : hour < 12 ? "Good morning" : hour < 17 ? "Good afternoon" : "Good evening";
}

function minutes(seconds: number) {
  return Math.round(seconds / 60);
}
function personaFor(shop: ShopId, lang: Lang): string | null {
  return personaId(shop, lang);
}
function requirePersona(id: string): PersonaMeta {
  const meta = PERSONAS[id];
  if (!meta) throw new Error(`Unknown Maatu persona: ${id}`);
  return meta;
}

// ....................................................... small pieces
function Lamp({ height = 230, rm }: { height?: number; rm?: boolean }) {
  return (
    <div className="absolute inset-x-0 top-0 pointer-events-none" style={{ height, overflow: "hidden" }} aria-hidden="true">
      <div
        className="absolute left-1/2 -translate-x-1/2"
        style={{ top: -70, width: 360, height: height + 90, background: "radial-gradient(180px 140px at 50% 0, rgba(255,179,92,0.30), transparent 70%)" }}
      />
      <div className="absolute left-1/2 -translate-x-1/2" style={{ top: 8, width: 2, height: 34, background: "linear-gradient(#FFB35C, transparent)" }} />
      <div
        className={"absolute left-1/2 -translate-x-1/2 rounded-full" + (rm ? "" : " mt-breathe-lamp")}
        style={{ top: 40, width: 15, height: 15, background: C.sodium, boxShadow: "0 0 30px 8px rgba(255,179,92,0.5)" }}
      />
    </div>
  );
}

function Bars({ color, n = 3, rm }: { color: string; n?: number; rm?: boolean }) {
  return (
    <span className="inline-flex items-end gap-[2px]" style={{ height: 12 }} aria-hidden="true">
      {Array.from({ length: n }).map((_, i) => (
        <span
          key={i}
          className={rm ? "" : "mt-bar"}
          style={{ width: 3, height: "100%", background: color, borderRadius: 2, animationDelay: `${i * 0.15}s` }}
        />
      ))}
    </span>
  );
}

function StreakChip({ streak }: { streak: number }) {
  return (
    <div
      className="flex items-center gap-2 rounded-full"
      style={{ padding: "7px 13px", background: "rgba(255,179,92,0.12)", border: "1px solid rgba(255,179,92,0.26)" }}
    >
      <span style={{ fontFamily: DISPLAY, fontSize: 18, lineHeight: 1, color: C.sodium }}>{streak}</span>
      <span className="text-[11px] font-semibold" style={{ color: C.sodium }}>
        day streak
      </span>
    </div>
  );
}

function difficultyColor(d: string) {
  if (d === "Intermediate") return C.milk;
  if (d === "Teach mode") return C.tube;
  return C.sodium;
}

function progressionLabel(stage: DifficultyStage) {
  if (stage === 1) return "Supported";
  if (stage === 3) return "Challenge";
  return "Everyday";
}

// Nav icons, simple line marks.
function NavIcon({ tab, active }: { tab: Tab; active: boolean }) {
  const s = active ? C.sodium : C.faint;
  if (tab === "hub")
    return (
      <svg width="20" height="20" viewBox="0 0 20 20" fill="none" aria-hidden="true">
        <path d="M3 9.5 10 3l7 6.5" stroke={s} strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round" />
        <path d="M4.8 8.6V16h10.4V8.6" stroke={s} strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round" />
      </svg>
    );
  if (tab === "school")
    return (
      <svg width="20" height="20" viewBox="0 0 20 20" fill="none" aria-hidden="true">
        <path d="M10 3 18 7l-8 4-8-4 8-4Z" stroke={s} strokeWidth="1.6" strokeLinejoin="round" />
        <path d="M5 8.6V13c0 1.2 2.2 2.4 5 2.4s5-1.2 5-2.4V8.6" stroke={s} strokeWidth="1.6" strokeLinecap="round" />
      </svg>
    );
  if (tab === "build")
    return (
      <svg width="20" height="20" viewBox="0 0 20 20" fill="none" aria-hidden="true">
        <rect x="2.5" y="4" width="6" height="5" rx="1.4" stroke={s} strokeWidth="1.6" />
        <rect x="11.5" y="4" width="6" height="5" rx="1.4" stroke={s} strokeWidth="1.6" />
        <rect x="7" y="11" width="6" height="5" rx="1.4" stroke={s} strokeWidth="1.6" />
      </svg>
    );
  if (tab === "progress")
    return (
      <svg width="20" height="20" viewBox="0 0 20 20" fill="none" aria-hidden="true">
        <path d="M3 17h14" stroke={s} strokeWidth="1.7" strokeLinecap="round" />
        <rect x="4.5" y="10" width="3" height="5" rx="1" stroke={s} strokeWidth="1.6" />
        <rect x="12.5" y="6" width="3" height="9" rx="1" stroke={s} strokeWidth="1.6" />
      </svg>
    );
  return (
    <svg width="20" height="20" viewBox="0 0 20 20" fill="none" aria-hidden="true">
      <circle cx="10" cy="10" r="2.6" stroke={s} strokeWidth="1.6" />
      <path d="M10 2.5v2M10 15.5v2M2.5 10h2M15.5 10h2M4.7 4.7l1.4 1.4M13.9 13.9l1.4 1.4M15.3 4.7l-1.4 1.4M6.1 13.9l-1.4 1.4" stroke={s} strokeWidth="1.5" strokeLinecap="round" />
    </svg>
  );
}

function MicIcon({ muted }: { muted: boolean }) {
  const c = muted ? C.faint : C.milk;
  return (
    <svg width="22" height="22" viewBox="0 0 24 24" fill="none" aria-hidden="true">
      <rect x="9" y="3" width="6" height="11" rx="3" fill={c} />
      <path d="M5 11a7 7 0 0 0 14 0" stroke={c} strokeWidth="1.8" strokeLinecap="round" />
      <line x1="12" y1="18" x2="12" y2="21" stroke={c} strokeWidth="1.8" strokeLinecap="round" />
      {muted && <line x1="4.5" y1="4" x2="19.5" y2="20" stroke={C.kumkum} strokeWidth="2" strokeLinecap="round" />}
    </svg>
  );
}

function BackButton({ onClick, label }: { onClick: () => void; label: string }) {
  return (
    <button
      onClick={onClick}
      aria-label={label}
      className="w-10 h-10 rounded-full flex items-center justify-center flex-none focus-visible:outline focus-visible:outline-2"
      style={{ background: "rgba(242,237,226,0.06)", border: `1px solid ${LINE}`, outlineColor: C.sodium }}
    >
      <svg width="14" height="20" viewBox="0 0 14 20" fill="none" aria-hidden="true">
        <path d="M11 3l-7 7 7 7" stroke={C.milk} strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" />
      </svg>
    </button>
  );
}

// ....................................................... ONBOARDING
function Onboarding({ lang, setLang, onEnter, rm }: { lang: Lang; setLang: (l: Lang) => void; onEnter: () => void; rm: boolean }) {
  return (
    <div className="absolute inset-0 overflow-y-auto" style={{ background: C.night }}>
      <div className="welcome relative mx-auto flex min-h-full max-w-[460px] flex-col px-5 pb-5">
        <div className="absolute inset-x-0 top-0 pointer-events-none" style={{ height: 320, background: "radial-gradient(200px 160px at 50% 0, rgba(255,179,92,0.30), transparent 68%)" }} />
        <div className="relative pt-7 text-center">
          <BrandMark size={64} className="inline-block" />
          <h1 className="mx-auto mt-6" style={{ fontFamily: DISPLAY, fontWeight: 500, fontSize: 31, lineHeight: 1.12, color: C.milk, maxWidth: 340 }}>
            Choose your language
          </h1>
          <p className="mx-auto mt-3 text-[14.5px] leading-relaxed" style={{ color: C.muted, maxWidth: 320 }}>
            You can ask for help in English at any time.
          </p>
        </div>

        <div className="relative mt-5">
          <div className="flex flex-col gap-2">
            {LANGS.map((k) => {
              const on = lang === k;
              return (
                <button
                  key={k}
                  onClick={() => setLang(k)}
                  aria-pressed={on}
                  className="flex items-center gap-4 rounded-[15px] px-4 py-2.5 text-left focus-visible:outline focus-visible:outline-2"
                  style={{
                    background: on ? "rgba(255,179,92,0.10)" : C.tar,
                    border: on ? "1px solid rgba(255,179,92,0.40)" : `1px solid ${LINE}`,
                    outlineColor: C.sodium,
                  }}
                >
                  <span
                    className="flex h-10 w-10 items-center justify-center rounded-full text-[12px] font-bold"
                    style={{ background: on ? "rgba(255,179,92,0.14)" : C.elevated, color: on ? C.sodium : C.muted }}
                  >
                    <Portrait name={HOST[k].name} size={40}/>
                  </span>
                  <span className="flex-1">
                    <span className="block text-[16px] font-semibold" style={{ color: C.milk }}>
                      {LANG_NAME[k]}
                    </span>
                    <span className="block text-[12px]" style={{ color: C.muted }}>
                      {HOST[k].name} · {HOST[k].place}
                    </span>
                  </span>
                  {on && (
                    <span className="flex items-center justify-center rounded-full text-[13px] font-bold" style={{ width: 22, height: 22, background: C.sodium, color: C.ink }}>
                      ✓
                    </span>
                  )}
                </button>
              );
            })}
          </div>
        </div>

        <div className="sticky bottom-0 mt-auto bg-night pt-3 pb-2">
          <div className="mb-3.5 flex items-center justify-center gap-2 text-center text-[12.5px]" style={{ color: C.muted }}>
            You can switch languages any time.
          </div>
          <button
            onClick={onEnter}
            className={"w-full rounded-[16px] text-[16px] font-bold focus-visible:outline focus-visible:outline-2" + (rm ? "" : " transition-transform active:scale-[0.99]")}
            style={{ padding: 16, background: C.sodium, color: C.ink, boxShadow: "0 10px 30px rgba(255,179,92,0.28)", outlineColor: C.milk }}
          >
            Continue with {HOST[lang].name}
          </button>
        </div>
      </div>
    </div>
  );
}

// ....................................................... HUB
// Plain names for the scene picker, the same in every language.
const SCENE_NAME: Record<ShopId, string> = {
  auto: "Auto ride",
  chai: "Chai stall",
  market: "Vegetable market",
  gate: "Delivery gate",
  kirana: "Provision store",
  restaurant: "Restaurant",
  neighbour: "Next door",
  clinic: "Clinic",
  pharmacy: "Medical store",
  salon: "Salon",
  landlord: "Landlord",
  phone: "Customer care",
  airport: "Airport check-in",
  music: "Music school",
};

// A scene in the "Act it out" picker. Compact on purpose: fourteen of them have
// to sit in the panel without a long scroll.
function ScenarioCard({
  shop,
  lang,
  onOpen,
  rm,
}: {
  shop: ShopId;
  lang: Lang;
  onOpen: (shop: ShopId) => void;
  rm: boolean;
}) {
  const id = personaFor(shop, lang);
  const p = id ? PERSONAS[id] : null;
  const live = !!p;
  const diff = DIFFICULTY[shop];
  const title = p ? SCENE_NAME[shop] : "Coming soon";
  return (
    <button
      onClick={() => live && onOpen(shop)}
      disabled={!live}
      className={"flex min-h-[64px] items-center gap-2 rounded-[14px] px-2.5 py-2.5 text-left focus-visible:outline focus-visible:outline-2 disabled:cursor-default" + (rm ? "" : " transition-transform active:scale-[0.98]")}
      style={{
        background: C.tar,
        border: live ? `1px solid ${ACT.edge}` : `1px solid ${LINE_SOFT}`,
        opacity: live ? 1 : 0.55,
        outlineColor: ACT.color,
      }}
    >
      {p && <Portrait name={p.name} size={38}/>}
      <span className="min-w-0 flex-1">
        <span className="block text-[14px] font-semibold leading-tight" style={{ color: live ? C.milk : C.muted }}>
          {title}
        </span>
        <span className="mt-0.5 block text-[12.5px] leading-snug" style={{ color: live ? C.muted : C.faint }}>
          {live ? SCENARIO_TAGLINE[shop] : "Opening soon"}
        </span>
        {live && (
          <span className="mt-0.5 block text-[11.5px] font-semibold" style={{ color: difficultyColor(diff) }}>
            {p?.name} · {diff}
          </span>
        )}
      </span>
    </button>
  );
}

// The three ways to practise, each with its own colour and icon. The mint of
// Chat, the marigold of Build and the lilac of Act it out are used only for
// their own mode, so the colour alone tells the learner where they are.
type TalkMode = "chat" | "build" | "act";
const CHAT = { color: "#BFEFDB", soft: "rgba(191,239,219,0.14)", edge: "rgba(191,239,219,0.34)", wash: "rgba(191,239,219,0.10)" };
const BUILD = { color: "#FFB35C", soft: "rgba(255,179,92,0.14)", edge: "rgba(255,179,92,0.38)", wash: "rgba(255,179,92,0.10)" };
const ACT = { color: "#F5C2FF", soft: "rgba(245,194,255,0.14)", edge: "rgba(245,194,255,0.32)", wash: "rgba(245,194,255,0.09)" };
const MODE_HUE: Record<TalkMode, typeof CHAT> = { chat: CHAT, build: BUILD, act: ACT };
const MODE_ORDER: TalkMode[] = ["chat", "build", "act"];
// Kept for the session, so coming back from a scene lands on the scene picker.
let lastTalkMode: TalkMode = "chat";

function ModeIcon({ mode, color }: { mode: TalkMode; color: string }) {
  const p = { stroke: color, strokeWidth: 1.7, strokeLinecap: "round" as const, strokeLinejoin: "round" as const };
  if (mode === "chat")
    return (
      <svg width="24" height="24" viewBox="0 0 24 24" fill="none" aria-hidden="true">
        <path d="M4.5 6.5a3 3 0 0 1 3-3h9a3 3 0 0 1 3 3v6a3 3 0 0 1-3 3H11l-4.5 4v-4h0a3 3 0 0 1-2-2.8v-6.2Z" {...p} />
        <path d="M9 9.5h6M9 12.2h3.5" {...p} />
      </svg>
    );
  if (mode === "build")
    return (
      <svg width="24" height="24" viewBox="0 0 24 24" fill="none" aria-hidden="true">
        <rect x="3" y="4.5" width="8" height="6.5" rx="1.8" {...p} />
        <rect x="13" y="4.5" width="8" height="6.5" rx="1.8" {...p} />
        <rect x="8" y="13.5" width="8" height="6.5" rx="1.8" {...p} />
      </svg>
    );
  return (
    <svg width="24" height="24" viewBox="0 0 24 24" fill="none" aria-hidden="true">
      <circle cx="8.5" cy="8" r="3" {...p} />
      <path d="M3 19c0-3 2.4-5 5.5-5s5.5 2 5.5 5" {...p} />
      <circle cx="16.5" cy="9" r="2.4" {...p} />
      <path d="M15.5 14.2c3.2-.4 5.5 1.3 5.5 4.3" {...p} />
    </svg>
  );
}

function Chevron({ color }: { color: string }) {
  return (
    <svg width="16" height="16" viewBox="0 0 16 16" fill="none" aria-hidden="true" className="flex-none">
      <path d="m6 3 5 5-5 5" stroke={color} strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  );
}

function Hub({
  lang,
  onLanguageChange,
  stats,
  nextLesson,
  completedLessons,
  onScenario,
  onSchool,
  onTutor,
  onScene,
  onFrench,
  onBuild,
  rm,
}: {
  onLanguageChange: (lang: Lang) => void;
  lang: Lang;
  stats: StreetStats;
  nextLesson: { index: number; title: string };
  completedLessons: number;
  difficultyStage: DifficultyStage;
  onScenario: (shop: ShopId) => void;
  onSchool: () => void;
  onTutor: () => void;
  onScene: (scene:Scene)=>void;
  onFrench: () => void;
  onBuild: () => void;
  rm: boolean;
}) {
  const [mode, setModeState] = useState<TalkMode>(lastTalkMode);
  const setMode = (m: TalkMode) => {
    lastTalkMode = m;
    setModeState(m);
  };
  const host = HOST[lang];
  const hue = MODE_HUE[mode];
  const lw = LANG_NAME[lang];
  const copy: Record<TalkMode, { name: string; hint: string }> = {
    chat: { name: "Chat", hint: `Talk freely with ${host.name} on a live call` },
    build: { name: "Build", hint: "Make a sentence piece by piece" },
    act: { name: "Act it out", hint: "Role-play a real-life scene" },
  };
  const onTabKey = (e: React.KeyboardEvent, i: number) => {
    const step = e.key === "ArrowRight" ? 1 : e.key === "ArrowLeft" ? -1 : 0;
    if (!step) return;
    e.preventDefault();
    const next = MODE_ORDER[(i + step + MODE_ORDER.length) % MODE_ORDER.length];
    setMode(next);
    document.getElementById(`talk-tab-${next}`)?.focus();
  };
  const cta = "flex min-h-[52px] w-full items-center justify-center gap-2.5 rounded-[16px] px-6 text-[16px] font-bold focus-visible:outline focus-visible:outline-2 sm:w-auto sm:min-w-[260px]" + (rm ? "" : " transition-transform active:scale-[0.99]");
  return (
    <div className="absolute inset-0 overflow-y-auto" style={{ background: C.night }}>
      <Lamp rm={rm} />
      <div className="relative mx-auto max-w-[920px] px-4 pb-28 pt-6 sm:px-6 sm:pt-12">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div>
            <h1 style={{ fontFamily: DISPLAY, fontWeight: 500, fontSize: 34, lineHeight: 1.02, color: C.milk }}>{greeting()}</h1>
            <label className="mt-2 inline-flex items-center gap-2 text-sm text-muted">
              Practise
              <select className="min-h-11 rounded-xl border border-white/20 bg-tar px-3 font-semibold text-tube"
                aria-label="Practice language" value={lang} onChange={(e) => onLanguageChange(e.target.value as Lang)}>
                {LANGS.map((code) => <option key={code} value={code}>{LANG_NAME[code]}</option>)}
              </select>
            </label>
          </div>
          <StreakChip streak={stats.nights} />
        </div>

        {/* The three choices. One is always selected; its details sit right below. */}
        <div role="tablist" aria-label="How to practise" className="mt-6 grid grid-cols-3 gap-2 sm:gap-3">
          {MODE_ORDER.map((m, i) => {
            const on = mode === m;
            const h = MODE_HUE[m];
            return (
              <button
                key={m}
                id={`talk-tab-${m}`}
                role="tab"
                aria-selected={on}
                aria-controls="talk-panel"
                tabIndex={on ? 0 : -1}
                onClick={() => setMode(m)}
                onKeyDown={(e) => onTabKey(e, i)}
                className={"flex min-h-[84px] flex-col items-center justify-center gap-1.5 rounded-[18px] px-2 py-3 text-center focus-visible:outline focus-visible:outline-2 sm:min-h-[132px] sm:items-start sm:justify-start sm:gap-2 sm:p-4 sm:text-left" + (rm ? "" : " transition-colors")}
                style={{
                  background: on ? h.soft : C.tar,
                  border: `1.5px solid ${on ? h.color : LINE}`,
                  outlineColor: h.color,
                }}
              >
                <span className="flex h-10 w-10 flex-none items-center justify-center rounded-full" style={{ background: on ? h.soft : "rgba(242,237,226,0.05)" }}>
                  <ModeIcon mode={m} color={h.color} />
                </span>
                <span className="text-[15px] font-bold leading-tight sm:text-[17px]" style={{ color: on ? C.milk : C.muted }}>
                  {copy[m].name}
                </span>
                <span className="hidden text-[13px] leading-snug sm:block" style={{ color: on ? C.milk : C.muted, opacity: on ? 0.82 : 1 }}>
                  {copy[m].hint}
                </span>
              </button>
            );
          })}
        </div>

        <div
          key={mode}
          id="talk-panel"
          role="tabpanel"
          aria-labelledby={`talk-tab-${mode}`}
          className="mt-3 rounded-[20px] p-3.5 sm:p-6"
          style={{ background: `linear-gradient(160deg, ${hue.wash}, rgba(22,27,43,0.6))`, border: `1px solid ${hue.edge}`, animation: rm ? undefined : "mtFade 220ms ease both" }}
        >
          {mode === "chat" && (
            <>
              <div className="flex items-center gap-3">
                <span className="flex h-11 w-11 flex-none items-center justify-center rounded-full" style={{ background: CHAT.soft, color: CHAT.color, fontFamily: DISPLAY, fontSize: 21, fontWeight: 600 }} aria-hidden="true">
                  <Portrait name={host.name} size={44}/>
                </span>
                <h2 className="text-[20px] font-bold leading-tight" style={{ color: C.milk }}>Chat with {host.name}</h2>
              </div>
              <p className="mt-3 text-[14.5px] leading-relaxed" style={{ color: C.muted, maxWidth: 560 }}>
                Start in English or {lw}. Ask “How do I order a coffee?” or build a scene. During the call, open Voice &amp; scene to choose a speaking style or translate a reply.
              </p>
              <button onClick={onTutor} className={cta + " mt-5"} style={{ background: CHAT.color, color: C.ink, outlineColor: C.milk }}>
                <svg width="18" height="18" viewBox="0 0 20 20" fill="none" aria-hidden="true">
                  <path d="M6 3.5 8 3l1.6 3.4-1.6 1.3a9 9 0 0 0 4.3 4.3l1.3-1.6L17 12l-.5 2c-.2.8-1 1.3-1.8 1.1A13 13 0 0 1 4.9 5.3C4.7 4.5 5.2 3.7 6 3.5Z" fill={C.ink} />
                </svg>
                Call {host.name}
              </button>
              <SceneBuilder start={onScene}/>
            </>
          )}

          {mode === "build" && (
            <>
              <h2 className="text-[20px] font-bold leading-tight" style={{ color: C.milk }}>Build a sentence</h2>
              <p className="mt-3 text-[14.5px] leading-relaxed" style={{ color: C.muted, maxWidth: 560 }}>
                One sentence sits on screen and you change any part of it: the action, the word, the time, yes or no, telling or asking.
              </p>
              <p className="mt-2 text-[13px]" style={{ color: C.mono }}>
                Change a word, hear the sentence, then try it with your teacher.
              </p>
              <button onClick={onBuild} className={cta + " mt-5"} style={{ background: BUILD.color, color: C.ink, outlineColor: C.milk }}>
                Start building
                <Chevron color={C.ink} />
              </button>
            </>
          )}

          {mode === "act" && (
            <>
              <h2 className="text-[20px] font-bold leading-tight" style={{ color: C.milk }}>Act out a situation</h2>
              <p className="mt-2 text-[14.5px] leading-relaxed" style={{ color: C.muted, maxWidth: 560 }}>
                Pick a scene. The character stays in role, so you practise what you would really say.
              </p>
              <SceneBuilder start={onScene}/>
              <div className="mt-4 grid grid-cols-1 min-[460px]:grid-cols-2 gap-2 md:grid-cols-3 xl:grid-cols-4">
                {SCENARIO_ORDER.map((shop) => (
                  <ScenarioCard key={shop} shop={shop} lang={lang} onOpen={onScenario} rm={rm} />
                ))}
              </div>
            </>
          )}
        </div>

        {/* Smaller ways in. Deliberately quieter than the three above. */}
        <div className="mt-8 text-[12px] font-semibold" style={{ color: C.mono, letterSpacing: 0.4 }}>More ways to practise</div>
        <div className="mt-2 grid gap-2 sm:grid-cols-2">
          <button
            onClick={onFrench}
            className="flex min-h-[56px] items-center gap-3 rounded-[14px] px-3.5 py-2.5 text-left focus-visible:outline focus-visible:outline-2"
            style={{ background: C.base, border: `1px solid ${LINE_SOFT}`, outlineColor: CHAT.color }}
          >
            <Portrait name="Camille" size={38}/>
            <span className="min-w-0 flex-1">
              <span className="block text-[14px] font-semibold leading-tight" style={{ color: C.milk }}>Chat in French with Camille</span>
              <span className="block text-[12px]" style={{ color: C.mono }}>Everyday Paris French</span>
            </span>
            <Chevron color={C.faint} />
          </button>
          <button
            onClick={onSchool}
            className="flex min-h-[56px] items-center gap-3 rounded-[14px] px-3.5 py-2.5 text-left focus-visible:outline focus-visible:outline-2"
            style={{ background: C.base, border: `1px solid ${LINE_SOFT}`, outlineColor: C.sodium }}
          >
            <span className="flex h-9 w-9 flex-none items-center justify-center rounded-full text-[13px] font-bold" style={{ background: "rgba(255,179,92,0.14)", color: C.sodium }} aria-hidden="true">
              {nextLesson.index}
            </span>
            <span className="min-w-0 flex-1">
              <span className="block text-[14px] font-semibold leading-tight" style={{ color: C.milk }}>Beginner course: {nextLesson.title}</span>
              <span className="block text-[12px]" style={{ color: C.mono }}>Lesson {nextLesson.index}, {completedLessons}/{ALL_LESSONS.length} done</span>
            </span>
            <Chevron color={C.faint} />
          </button>
        </div>
      </div>
    </div>
  );
}

// ....................................................... SCENARIO PRE-CALL
function ScenarioDetail({
  meta,
  shop,
  difficultyStage,
  onBack,
  onCall,
  rm,
}: {
  meta: PersonaMeta;
  shop: ShopId;
  difficultyStage: DifficultyStage;
  onBack: () => void;
  onCall: () => void;
  rm: boolean;
}) {
  const diff = DIFFICULTY[shop];
  return (
    <div className="absolute inset-0 overflow-y-auto" style={{ background: C.night }}>
      <div className="relative mx-auto flex min-h-full max-w-[520px] flex-col">
        <div
          className="relative"
          style={{ height: 280, background: "radial-gradient(220px 170px at 68% 24%, rgba(255,179,92,0.32), transparent 70%), repeating-linear-gradient(135deg, rgba(255,179,92,0.07) 0 14px, transparent 14px 28px)" }}
        >
          <div className="absolute left-5 top-14">
            <BackButton onClick={onBack} label="Back to Talk" />
          </div>
          <div
            className="absolute left-1/2 top-[120px] flex -translate-x-1/2 items-center justify-center rounded-full"
            style={{ width: 108, height: 108, background: "radial-gradient(circle at 34% 30%, #FFC888, #E8823C 60%, #B85E24)", boxShadow: "0 0 46px rgba(255,179,92,0.5)", fontFamily: DISPLAY, fontWeight: 600, fontSize: 44, color: "rgba(10,13,22,0.85)" }}
            aria-hidden="true"
          >
            <Portrait name={meta.name} size={108}/>
          </div>
        </div>
        <div className="flex flex-1 flex-col px-7 pb-10 pt-6">
          <span className="self-start rounded-full px-3 py-1.5 text-[11.5px] font-semibold" style={{ color: difficultyColor(diff), background: "rgba(255,179,92,0.12)" }}>
            {diff} · {progressionLabel(difficultyStage)}
          </span>
          <h1 className="mt-3.5" style={{ fontFamily: DISPLAY, fontWeight: 500, fontSize: 30, lineHeight: 1.1, color: C.milk }}>
            {meta.name}
          </h1>
          {meta.character && <p className="my-3 text-base" style={{color:C.tube}}>{meta.character}</p>}
          <div className="text-[14px]" style={{ color: C.muted }}>
            {meta.sceneLabel}
          </div>
          <p className="mt-4 text-[15px] leading-relaxed" style={{ color: C.milk }}>
            {SCENARIO_BRIEF[shop]}
          </p>
          <p className="mt-3 text-[13px] leading-relaxed" style={{ color: C.muted }}>
            {difficultyStage === 1
              ? "You will get shorter turns, extra prompting, and patient repeats."
              : difficultyStage === 3
                ? "Expect faster turns, follow-up questions, and fewer hints."
                : "Expect natural turns with help when you ask for it."}
          </p>
          <button
            onClick={onCall}
            className={"mt-auto flex w-full items-center justify-center gap-2.5 rounded-[16px] text-[17px] font-bold focus-visible:outline focus-visible:outline-2" + (rm ? "" : " transition-transform active:scale-[0.99]")}
            style={{ marginTop: 32, padding: 17, background: C.sodium, color: C.ink, boxShadow: "0 12px 32px rgba(255,179,92,0.30)", outlineColor: C.milk }}
          >
            <svg width="18" height="18" viewBox="0 0 20 20" fill="none" aria-hidden="true">
              <path d="M6 3.5 8 3l1.6 3.4-1.6 1.3a9 9 0 0 0 4.3 4.3l1.3-1.6L17 12l-.5 2c-.2.8-1 1.3-1.8 1.1A13 13 0 0 1 4.9 5.3C4.7 4.5 5.2 3.7 6 3.5Z" fill={C.ink} />
            </svg>
            Call {meta.name}
          </button>
        </div>
      </div>
    </div>
  );
}

// ....................................................... THE CALL
function CallScreen({
  meta,
  lang,
  difficultyStage,
  captionsDefault,
  gender,
  onEnd,
  onBack,
  rm,
  practice = null,
}: {
  meta: PersonaMeta;
  lang: Lang;
  difficultyStage: DifficultyStage;
  captionsDefault: boolean;
  gender: Gender;
  onEnd: (payload: SessionEnd) => void;
  onBack: () => void;
  rm: boolean;
  practice?: PracticeLine | null;
}) {
  // The quiet coach: on for every scene and for Chat, off for a structured
  // lesson (the teacher there corrects out loud, so two voices would collide)
  // and off for French, which the coach has no vetted tables for.
  const coachOn = meta.scenario !== "class" && meta.id !== "tutor-fr";
  const brief = practice?.scene ? [practice.scene.role,practice.scene.goal].join(" · ") : SCENARIO_BRIEF[meta.shop as ShopId] ?? null;
  const coach = useLiveCoach(lang, gender, coachOn ? brief : null, coachOn, practice?.target);
  const call = useMaatuCall(meta.id, difficultyStage, practice, coachOn ? coach.push : undefined);
  const [caps, setCaps] = useState(captionsDefault);
  const [coachOpen, setCoachOpen] = useState(false);
  const captions = useRef<HTMLDivElement>(null);
  const follow = useRef(true);
  const [sec, setSec] = useState(0);
  const [noShow, setNoShow] = useState(false);

  const endedRef = useRef(false);

  useEffect(() => {
    call.connect();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // If nobody answers within 25 seconds of going live, say so instead of
  // leaving the learner on a silent call (the agent brain may be offline).
  useEffect(() => {
    if (call.phase !== "live" || call.characterHeard) {
      setNoShow(false);
      return;
    }
    const t = setTimeout(() => setNoShow(true), 25000);
    return () => clearTimeout(t);
  }, [call.phase, call.characterHeard]);

  useEffect(() => {
    if (call.phase !== "live") return;
    const t = setInterval(() => setSec((x) => x + 1), 1000);
    return () => clearInterval(t);
  }, [call.phase]);

  useEffect(() => {
    const el = captions.current;
    if (el && follow.current) el.scrollTop = el.scrollHeight;
  }, [call.transcript, call.caption, caps, coachOpen]);

  const endCall = async () => {
    if (endedRef.current) return;
    endedRef.current = true;
    const room = call.roomName;
    await call.hangUp();
    onEnd({
      room,
      transcript: call.recordDisplayTranscript(),
      rawTranscript: call.recordTranscript(),
      durationSec: sec,
      endedUnexpectedly: call.endedUnexpectedly,
      scores: coachOn ? coach.finish() : undefined,
    });
  };

  // A dropped connection (network blip, agent offline, token expiry) must not
  // strand the learner on a dead call screen: route out with what we have.
  useEffect(() => {
    if (call.phase !== "ended" || endedRef.current) return;
    endedRef.current = true;
    onEnd({
      room: call.roomName,
      transcript: call.recordDisplayTranscript(),
      rawTranscript: call.recordTranscript(),
      durationSec: sec,
      endedUnexpectedly: call.endedUnexpectedly,
      scores: coachOn ? coach.finish() : undefined,
    });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [call.phase]);

  const mm = Math.floor(sec / 60);
  const ss = String(sec % 60).padStart(2, "0");
  const active: Speaker = call.phase === "live" ? call.speaker : null;
  const isClass = meta.scenario === "class" || meta.scenario === "tutor";

  const partial = call.caption;
  const recent = caps ? withCaption(call.transcript,partial) : [];
  const problem = call.error ?? call.connectionIssue ?? call.micIssue ??
    (noShow && !call.characterHeard ? `No answer from ${meta.name}. Try calling again.` : null);
  const statusLine = call.phase === "error" ? "Call unavailable"
    : call.phase !== "live" ? "Connecting"
    : call.connectionIssue ? "Reconnecting"
    : active === "character" ? `${meta.name} is speaking`
    : call.muted ? "Mic off"
    : active === "learner" ? "Listening to you"
    : call.thinking ? `${meta.name} is thinking`
    : call.characterHeard ? "Your turn" : "Waiting for an answer";

  return (
    <div className={"absolute inset-0 overflow-hidden" + (rm ? " mt-noanim" : "")} style={{ background: C.night }}>
      <CallBackdrop scenario={meta.scenario} />
      <div className="absolute inset-x-0 top-0 pointer-events-none" style={{ height: 420, background: "radial-gradient(220px 200px at 50% 8%, rgba(255,179,92,0.24), transparent 68%)" }} aria-hidden="true" />

      <div className={"relative mx-auto grid h-full grid-rows-[minmax(0,1fr)] gap-0 lg:gap-6 lg:px-6" + (coachOn ? " max-w-[680px] lg:max-w-[1040px] lg:grid-cols-[minmax(0,440px)_minmax(0,1fr)]" : " max-w-[680px]")}>
      <div className="call-column relative flex h-full min-h-0 min-w-0 flex-col">
        {/* header */}
        <div className="call-header flex shrink-0 items-center justify-between px-4">
          <span className="flex items-center gap-2 text-[13px]" style={{ color: C.muted }}>
            <button
              onClick={call.characterHeard || call.transcript.length ? endCall : onBack}
              aria-label="Leave the call"
              className="inline-flex min-h-11 items-center gap-1.5 rounded-full px-3.5 py-2 text-[13px] font-semibold focus-visible:outline focus-visible:outline-2"
              style={{ background: "rgba(242,237,226,0.08)", border: `1px solid ${LINE}`, color: C.milk, outlineColor: C.sodium }}
            >
              ‹ Leave
            </button>
            <span className="hidden max-w-48 truncate lg:inline">{isClass ? meta.sceneLabel : `${meta.name} · ${meta.sceneLabel.split(",")[0]}`}</span>
          </span>
          <span className="inline-flex items-center gap-2">
            {coachOn && <span className="lg:hidden"><CoachBadge coach={coach} open={coachOpen} onClick={() => setCoachOpen(!coachOpen)} /></span>}
            <span className="inline-flex items-center gap-2 text-[12.5px] font-semibold" style={{ color: "#ff9b8e" }}>
              <span className={"rounded-full" + (rm ? "" : " mt-dotflash")} style={{ width: 7, height: 7, background: C.kumkum }} />
              <span style={{ fontFamily: MONO }}>
                {mm}:{ss}
              </span>
            </span>
          </span>
        </div>

        <div className="call-presence">
          <div className="call-monogram"><Portrait name={meta.name} size={68}/></div>
          <div>
            <h1>{meta.name} <span>{meta.languageName}</span></h1>
            <div role="status" className="flex items-center gap-2 text-sm" style={{ color: active === "character" ? C.sodium : C.tube }}>
              {active && <Bars color={active === "character" ? C.sodium : C.tube} rm={rm} />}
              {statusLine}
            </div>
          </div>
        </div>

        <div className="relative min-h-0 flex-1">
          <div ref={captions} role="log" aria-label="Conversation" aria-live="polite"
            onScroll={(event) => {
              const el = event.currentTarget;
              follow.current = el.scrollHeight - el.scrollTop - el.clientHeight < 48;
            }}
            className="call-captions">
            {!recent.length && !problem && (
              <div className="call-starter">
                {practice?.scene ? <><strong>{practice.scene.role}</strong><p>{practice.scene.goal}</p></> : practice ? <><strong>{practice.target}</strong><p>{practice.en}</p></> :
                  !caps ? "Captions are off. Tap Aa to see the conversation." :
                  meta.scenario === "tutor" ? <>Try asking <strong>“How do I introduce myself in {meta.languageName}?”</strong></> :
                  isClass ? "Listen to the first example, then try it out loud." : "Listen for the first question. You can answer in your own words."}
              </div>
            )}
            {recent.map((line, i) => (
              <div key={i} className="call-line" data-mine={line.who === "learner"}>
                <span>{line.who === "learner" ? "You" : meta.name} {line.at!=null&&<time>{clock(line.at)}</time>} {line.who==="learner"&&isControl(line.text)&&<small>Call control</small>}</span>
                <p>{line.text === "Romanization unavailable" ? "Caption unavailable" : line.text}</p>
              </div>
            ))}
          </div>
          {coachOn && coachOpen && (
            <dialog aria-label="Quiet coach" className="qc-dialog" ref={el=>{if(el&&!el.open)el.showModal()}} onClose={()=>setCoachOpen(false)}>
              <button className="qc-badge" onClick={()=>setCoachOpen(false)}>‹ Back to call</button>
              <CoachRail coach={coach} lang={lang} name={meta.name} compact />
            </dialog>
          )}
        </div>

        {(problem || call.controlError) && <p role="alert" className="mx-5 mb-2 text-center text-sm text-[#ffc2b6]">{problem ?? call.controlError}</p>}
        {(call.phase === "error" || noShow) && (
          <button className="call-retry" onClick={() => { setNoShow(false); setSec(0); coach.reset(); void call.connect(); }}>Call again</button>
        )}
        {call.needsAudioUnlock && <button className="call-retry" onClick={call.unlockAudio}>Tap to hear {meta.name}</button>}

        {/* your microphone: live level, a loud warning when nothing arrives, and a picker */}
        {call.phase === "live" && !call.muted && (
          <div className="call-input px-6 pb-2">
            {call.micSilent && (
              <div className="mb-2 rounded-[14px] px-4 py-3 text-[13px] leading-snug" role="alert" style={{ background: "rgba(232,80,58,0.14)", border: "1px solid rgba(232,80,58,0.45)", color: "#FFC2B6" }}>
                No input detected yet. Check your mic if you’re speaking.
              </div>
            )}
            <div className="flex items-center gap-2.5 rounded-full px-3 py-2" style={{ background: "rgba(242,237,226,0.05)", border: `1px solid ${call.micSilent ? "rgba(232,80,58,0.5)" : LINE}` }}>
              <span className="text-[14px]" aria-hidden="true">🎙</span>
              <span role="img" className="flex h-3 flex-none items-end gap-[2px]" aria-label={call.micLevel > 0.04 ? "Microphone picking up sound" : "No sound from your microphone"}>
                {METER_STEPS.map((t) => (
                  <span key={t} style={{ width: 3, height: `${40 + t * 60}%`, borderRadius: 2, background: call.micLevel >= t ? C.tube : "rgba(242,237,226,0.15)", transition: "background 80ms linear" }} />
                ))}
              </span>
              {call.mics.length > 0 ? (
                <select
                  value={call.micId ?? ""}
                  onChange={(e) => void call.switchMic(e.target.value)}
                  aria-label="Microphone"
                  className="min-h-7 min-w-0 flex-1 truncate bg-transparent text-[13px] focus-visible:outline-2"
                  style={{ color: C.muted }}
                >
                  {call.mics.map((m) => (
                    <option key={m.id} value={m.id} style={{ color: "#111" }}>
                      {m.label}
                    </option>
                  ))}
                </select>
              ) : (
                <span className="text-[12.5px]" style={{ color: C.muted }}>Your microphone</span>
              )}
            </div>
          </div>
        )}

        {call.phase === "live" && (
          <div className="call-actions">
            <button disabled={!call.characterHeard || !!call.pendingControl} onClick={() => void call.requestControl("repeat")}>
              <svg aria-hidden="true" viewBox="0 0 24 24"><path d="M4 10a8 8 0 1 1 1 7M4 4v6h6"/></svg>
              {call.pendingControl === "repeat" ? "Requesting..." : "Say it again"}
            </button>
            <button aria-pressed={call.slowerPace} disabled={!call.characterHeard || !!call.pendingControl}
              onClick={() => void call.requestControl(call.slowerPace ? "normal-pace" : "slow-down")}>
              <svg aria-hidden="true" viewBox="0 0 24 24"><circle cx="12" cy="12" r="9"/><path d="M12 7v5l4 2"/></svg>
              {(call.pendingControl==="slow-down" || call.pendingControl==="normal-pace") ? "Changing..." : call.slowerPace ? "Normal pace" : "Slow down"}
            </button>
          </div>
        )}

        {call.phase==="live" && <CallTools name={meta.name} profile={meta.character} scene={practice?.scene} companion={meta.id.startsWith("tutor-")} french={meta.id==="tutor-fr"} send={call.requestControl} pending={call.pendingControl} ready={call.characterHeard}/>}
        {/* controls */}
        <div className="call-buttons flex shrink-0 items-center justify-center gap-6">
          <button
            onClick={call.toggleMute}
            disabled={call.phase !== "live"}
            aria-label={call.muted ? "Unmute" : "Mute"}
            aria-pressed={call.muted}
            className="flex items-center justify-center rounded-full focus-visible:outline focus-visible:outline-2 disabled:opacity-40"
            style={{ width: 60, height: 60, background: C.tar, border: `1px solid ${LINE}`, outlineColor: C.tube }}
          >
            <MicIcon muted={call.muted} />
          </button>
          <button
            onClick={call.phase === "error" || call.phase === "connecting" ? onBack : endCall}
            aria-label="Hang up"
            className="flex items-center justify-center rounded-full focus-visible:outline focus-visible:outline-2"
            style={{ width: 76, height: 76, background: C.kumkum, boxShadow: "0 12px 34px rgba(232,80,58,0.4)", outlineColor: C.milk }}
          >
            <svg width="30" height="30" viewBox="0 0 24 24" fill="none" aria-hidden="true" style={{ transform: "rotate(135deg)" }}>
              <path d="M6 3.5 8 3l1.6 3.4-1.6 1.3a9 9 0 0 0 4.3 4.3l1.3-1.6L17 12l-.5 2c-.2.8-1 1.3-1.8 1.1A13 13 0 0 1 4.9 5.3C4.7 4.5 5.2 3.7 6 3.5Z" fill={C.onKumkum} />
            </svg>
          </button>
          <button
            onClick={() => { follow.current = true; setCaps(!caps); setCoachOpen(false); }}
            aria-label="Captions"
            aria-pressed={caps}
            className="flex items-center justify-center rounded-full focus-visible:outline focus-visible:outline-2"
            style={{ width: 60, height: 60, background: C.tar, border: `1px solid ${LINE}`, outlineColor: C.tube }}
          >
            <span className="text-[16px] font-bold" style={{ color: caps ? C.sodium : C.faint, borderBottom: caps ? `2px solid ${C.sodium}` : "2px solid transparent", lineHeight: 1.15 }}>
              Aa
            </span>
          </button>
        </div>
      </div>

      {/* desktop: the coach lives on the right, beside the call, all the time */}
      {coachOn && (
        <div className="hidden min-h-0 py-6 lg:flex lg:flex-col">
          <CoachRail coach={coach} lang={lang} name={meta.name} />
        </div>
      )}
      </div>
    </div>
  );
}

// ....................................................... THE DEBRIEF
type Report = {
  headline: string;
  strength: string;
  duration_min: number;
  takeaways: { you: string; native: string; why: string }[];
  words: [string, string][];
  transcript: [string, string][];
  coach_audio_b64?: string | null;
};

function DebriefScreen({
  meta,
  session,
  userId,
  onReportReady,
  onHub,
  onAgain,
  onStudio,
  backLabel = "Back to Talk",
}: {
  meta: PersonaMeta;
  session: SessionEnd | null;
  userId: string;
  onReportReady: () => void;
  onHub: () => void;
  onAgain: () => void;
  onStudio: (text: string) => void;
  backLabel?: string;
}) {
  const french = meta.id === "tutor-fr";
  const hasSpeech = session?.transcript.some((line) => line.who === "learner");
  const [scores,setScores]=useState<Summary|null>(null);
  useEffect(()=>{
    let active=true;
    setScores(null);
    session?.scores?.then(s=>{if(active)setScores(s)});
    return ()=>{active=false};
  },[session]);
  const [report, setReport] = useState<Report | null>(null);
  const [status, setStatus] = useState<"pending" | "ready" | "none">("pending");
  const [playing, setPlaying] = useState(false);
  const [persisted, setPersisted] = useState(true);
  const audioRef = useRef<HTMLAudioElement | null>(null);

  useEffect(() => {
    const learnerLines = session?.transcript.filter(l => l.who === "learner" && !isControl(l.text) && !isFiller(l.text)).length ?? 0;
    if (french || !session || !session.room || learnerLines < 1) {
      setStatus("none");
      return;
    }
    let alive = true;
    (async () => {
      await Promise.resolve();
      if (!alive) return;
      try {
        const res = await apiFetch("/api/report", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            room: session.room,
            userId,
            personaId: meta.id,
            durationSec: session.durationSec,
            transcript: session.transcript.map((line, i) => line.text === "Romanization unavailable" ? session.rawTranscript?.[i] ?? line : line),
          }),
        });
        const data = await res.json();
        if (!alive) return;
        if (data.status === "ready" && data.report) {
          setReport(data.report);
          setPersisted(data.persisted !== false);
          setStatus("ready");
          onReportReady();
        } else {
          setStatus("none");
        }
      } catch {
        if (alive) setStatus("none");
      }
    })();
    return () => {
      alive = false;
    };
  }, [session, meta.id, userId, onReportReady, french]);

  const toggleAudio = () => {
    const el = audioRef.current;
    if (!el) return;
    if (playing) {
      el.pause();
      setPlaying(false);
    } else {
      el.play().then(() => setPlaying(true)).catch(() => setPlaying(false));
    }
  };

  return (
    <div className="absolute inset-0 overflow-y-auto" style={{ background: C.night }}>
      <div className="absolute inset-x-0 top-0 pointer-events-none" style={{ height: 260, background: "radial-gradient(180px 130px at 50% 0, rgba(191,239,219,0.20), transparent 70%)" }} aria-hidden="true" />
      <div className="relative mx-auto max-w-[560px] px-6 pb-28 pt-16">
        {session?.endedUnexpectedly && (
          <div className="mb-4 rounded-[14px] px-4 py-3 text-[13px] font-semibold" style={{ background: "rgba(232,80,58,0.12)", border: "1px solid rgba(232,80,58,0.30)", color: C.onKumkum }}>
            The call was interrupted. Your transcript is safe.
          </div>
        )}
        {!persisted && (
          <div className="mb-4 rounded-[14px] px-4 py-3 text-[13px] font-semibold" style={{ background: "rgba(255,179,92,0.12)", border: "1px solid rgba(255,179,92,0.30)", color: C.sodium }}>
            Your coach notes are ready, but they could not be saved to progress.
          </div>
        )}
        <div className="text-center">
          {status === "ready" && report?.coach_audio_b64 && (
            <button
              onClick={toggleAudio}
              className="inline-flex items-center gap-2.5 rounded-full focus-visible:outline focus-visible:outline-2"
              style={{ padding: "8px 15px", background: "rgba(191,239,219,0.10)", border: "1px solid rgba(191,239,219,0.28)", outlineColor: C.tube }}
            >
              {/* eslint-disable-next-line jsx-a11y/media-has-caption */}
              <audio ref={audioRef} src={`data:audio/wav;base64,${report.coach_audio_b64}`} onEnded={() => setPlaying(false)} />
              <Bars color={C.tube} />
              <span className="text-[12px] font-semibold" style={{ color: C.tube }}>
                {playing ? "Coach is speaking" : "Play coach summary"}
              </span>
            </button>
          )}
          <h1 className="mx-auto mt-4" style={{ fontFamily: DISPLAY, fontWeight: 500, fontSize: 28, lineHeight: 1.12, color: C.milk, maxWidth: 380 }}>
            {status === "none" ? (hasSpeech ? "Review your conversation" : "No speech captured") : report ? report.headline : "You did it. That was a real conversation."}
          </h1>
          <p className="mt-1.5 text-[14px]" style={{ color: C.muted }}>
            {report ? `${report.duration_min} min with ${meta.name}. Here is how it went.` : `${meta.name}, ${meta.sceneLabel.split(",")[0].toLowerCase()}`}
          </p>
          {status === "ready" && report && !report.coach_audio_b64 && (
            <p className="mt-2 text-[12.5px]" style={{ color: C.mono }}>
              The audio summary is unavailable. Your written coach notes are complete.
            </p>
          )}
        </div>

        {session?.scores && <div className="mt-5">
          {!scores?<p role="status">Finishing the last checks…</p>:
          scores.spoken+scores.excluded>0?<ScoreSummary scores={scores} final/>:
          <p>There were no complete practice replies to assess.</p>}
        </div>}

        {status === "pending" && (
          <div className="mt-6 flex flex-col gap-3">
            {[70, 100, 45].map((w, i) => (
              <div key={i} className="mt-skeleton h-3.5 rounded-full" style={{ width: `${w}%` }} />
            ))}
          </div>
        )}

        {status === "none" && (
          <div className="mt-6 rounded-[16px] p-5 text-[14px] leading-relaxed" style={{ background: C.tar, border: `1px solid ${LINE}`, color: C.milk }}>
            {!hasSpeech ? "Check your microphone and try a short answer on your next call." :
              french ? "Read through your French and try saying one reply again from memory." :
              "The coach notes are unavailable. You can still read your conversation here."}
            {!!session?.transcript.length && (
              <div className="mt-4 flex flex-col gap-3 break-words">
                {session.transcript.map((line, i) => (
                  <p key={i}><strong style={{ color: line.who === "learner" ? C.tube : C.sodium }}>
                    {line.at!=null?clock(line.at)+" · ":""}{line.who === "learner" ? "You" : meta.name}
                  </strong> {line.text}</p>
                ))}
              </div>
            )}
          </div>
        )}

        {status === "ready" && report && (
          <div className="mt-6 flex flex-col gap-3">
            {report.strength && (
              <div className="rounded-[16px] p-4" style={{ background: C.tar, border: "1px solid rgba(191,239,219,0.20)" }}>
                <div className="mb-2 text-[12px] font-bold" style={{ color: C.tube }}>
                  WENT WELL
                </div>
                <div className="text-[14.5px] leading-relaxed" style={{ color: C.milk }}>
                  {report.strength}
                </div>
              </div>
            )}
            {report.takeaways.map((t, i) => (
              <div key={i} className="rounded-[16px] p-4" style={{ background: C.tar, border: "1px solid rgba(255,179,92,0.22)" }}>
                <div className="mb-2 text-[12px] font-bold" style={{ color: C.sodium }}>
                  TRY NEXT TIME
                </div>
                <div className="text-[13.5px]" style={{ color: C.muted }}>
                  {t.you}
                </div>
                <div className="mt-0.5 text-[15px] font-medium" style={{ color: C.milk }}>
                  ↳ {t.native}
                </div>
                {t.why && (
                  <div className="mt-1 text-[12.5px]" style={{ color: C.mono }}>
                    {t.why}
                  </div>
                )}
                <button type="button" onClick={() => onStudio(t.native)} className="mt-2 text-[12.5px] font-semibold focus-visible:outline focus-visible:outline-2" style={{ color: C.tube, outlineColor: C.tube }}>
                  Practise this in the Studio ›
                </button>
              </div>
            ))}
            {report.words.length > 0 && (
              <div className="rounded-[16px] p-4" style={{ background: C.tar, border: `1px solid ${LINE}` }}>
                <div className="mb-2.5 text-[12px] font-bold" style={{ color: C.muted }}>
                  PHRASES TO KEEP
                </div>
                <div className="flex flex-col gap-2">
                  {report.words.map(([w, m], i) => (
                    <div key={i} className="flex items-center justify-between gap-3 text-sm">
                      <span><strong style={{ color: C.tube }}>{w}</strong> · {m}</span>
                      {w && m && <SaveButton lang={meta.language} target={w} en={m} />}
                    </div>
                  ))}
                </div>
              </div>
            )}
            {report.transcript.length > 0 && (
              <details className="rounded-[16px] px-4 py-3" style={{ background: "rgba(242,237,226,0.04)", border: `1px solid ${LINE_SOFT}` }}>
                <summary className="flex cursor-pointer list-none items-center justify-between text-[13px] font-semibold" style={{ color: C.muted }}>
                  Transcript
                  <span aria-hidden="true">▾</span>
                </summary>
                <div className="mt-3 flex flex-col gap-2 pb-1">
                  {report.transcript.map(([who, text], i) => (
                    <div key={i} className="text-[12.5px] leading-snug">
                      <span className="font-bold" style={{ color: who === "you" ? C.tube : C.sodium }}>
                        {session?.transcript[i]?.at!=null ? clock(session.transcript[i].at!)+" · " : ""}{who === "you" ? "You " : meta.name+" "}
                      </span>
                      <span style={{ color: "rgba(242,237,226,0.62)" }}>{text}</span>
                    </div>
                  ))}
                </div>
              </details>
            )}
          </div>
        )}

        <div className="mt-6 flex flex-col gap-3">
          <button onClick={onAgain} className="rounded-[16px] py-3.5 text-[15px] font-bold focus-visible:outline focus-visible:outline-2" style={{ background: C.sodium, color: C.ink, outlineColor: C.tube }}>
            Practice again
          </button>
          <button onClick={onHub} className="rounded-[16px] py-3.5 text-[15px] font-semibold focus-visible:outline focus-visible:outline-2" style={{ background: "transparent", color: C.milk, border: `1px solid ${LINE}`, outlineColor: C.tube }}>
            {backLabel}
          </button>
          <ReportReply persona={meta.id} room={session?.room} transcript={session?.transcript} />
        </div>
      </div>
    </div>
  );
}

// ....................................................... PROGRESS
function StatTile({ value, label }: { value: number | string; label: string }) {
  return (
    <div className="rounded-[16px] p-4" style={{ background: C.tar, border: `1px solid ${LINE}` }}>
      <div style={{ fontFamily: DISPLAY, fontWeight: 500, fontSize: 40, lineHeight: 1, color: C.sodium }}>{value}</div>
      <div className="mt-1.5 text-[12px]" style={{ color: C.muted }}>
        {label}
      </div>
    </div>
  );
}

function StudioStats({ lang }: { lang: Lang }) {
  const [v, setV] = useState({ heard: 0, checked: 0, saved: 0, due: 0 });
  useEffect(() => {
    const n = (k: string) => Number(window.localStorage.getItem(k) || 0) || 0;
    const r = countFor(lang);
    setV({ heard: n("maatu-studio-heard"), checked: n("maatu-studio-checked"), saved: r.saved, due: r.due });
  }, [lang]);
  return (
    <div className="mt-3 grid grid-cols-2 gap-3 sm:grid-cols-4">
      <StatTile value={v.heard} label="studio lines heard" />
      <StatTile value={v.checked} label="lines checked" />
      <StatTile value={v.saved} label="saved for review" />
      <StatTile value={v.due} label="due to review now" />
    </div>
  );
}

function ProgressScreen({ stats, loading, lang, onSchool }: { stats: StreetStats; loading: boolean; lang: Lang; onSchool: () => void }) {
  const hasSessions = stats.sessionCount > 0;
  return (
    <div className="absolute inset-0 overflow-y-auto" style={{ background: C.night }}>
      <div className="relative mx-auto max-w-[760px] px-6 pb-28 pt-16 lg:pt-14">
        <h1 style={{ fontFamily: DISPLAY, fontWeight: 500, fontSize: 30, lineHeight: 1.05, color: C.milk }}>Your progress</h1>
        <div className="mt-1 text-[13px]" style={{ color: C.muted }}>
          Your completed lessons and real speaking history.
        </div>

        <CourseProgressCard activeLanguage={lang} onOpenCourse={onSchool} />

        <div className="mb-3 mt-7">
          <div className="text-[16px] font-bold" style={{ color: C.milk }}>Conversation practice</div>
          <div className="mt-0.5 text-[12px]" style={{ color: C.muted }}>Only completed calls are counted here.</div>
        </div>

        {loading ? (
          <div className="grid grid-cols-2 gap-3">
            {[0, 1, 2, 3].map((i) => (
              <div key={i} className="mt-skeleton rounded-[16px]" style={{ height: 96 }} />
            ))}
          </div>
        ) : !hasSessions ? (
          <div className="rounded-[16px] p-6 text-center" style={{ background: C.tar, border: `1px solid ${LINE}` }}>
            <div className="mx-auto rounded-[13px]" style={{ width: 44, height: 44, border: "1px dashed rgba(255,179,92,0.4)" }} />
            <div className="mt-3.5 text-[15px] font-semibold" style={{ color: C.milk }}>
              No calls yet
            </div>
            <div className="mx-auto mt-1.5 text-[13.5px] leading-relaxed" style={{ color: C.muted, maxWidth: 260 }}>
              Your first one is the bravest. Once you talk, your minutes, nights and places will appear here.
            </div>
          </div>
        ) : (
          <>
            <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
              <StatTile value={minutes(stats.totalSeconds)} label="minutes spoken" />
              <StatTile value={stats.sessionCount} label={stats.sessionCount === 1 ? "conversation" : "conversations"} />
              <StatTile value={stats.nights} label={stats.nights === 1 ? "night spoken" : "nights spoken"} />
              <StatTile value={minutes(stats.thisWeekSeconds)} label="minutes this week" />
            </div>
            <StudioStats lang={lang} />
            <div className="mt-4 rounded-[16px] p-5" style={{ background: C.tar, border: `1px solid ${LINE}` }}>
              <div className="text-[12px] font-bold" style={{ letterSpacing: 1, color: C.muted }}>
                PLACES PRACTICED
              </div>
              <div className="mt-3 flex flex-col gap-2">
                {stats.scenarios.map((s) => (
                  <div key={s.scenario} className="flex items-center justify-between rounded-[12px] px-3.5 py-2.5" style={{ background: "rgba(242,237,226,0.04)" }}>
                    <span className="text-[13.5px] font-semibold capitalize" style={{ color: C.milk }}>
                      {s.scenario}
                    </span>
                    <span className="text-[12.5px]" style={{ color: C.tube }}>
                      {s.sessions} {s.sessions === 1 ? "call" : "calls"} · {minutes(s.seconds)} min
                    </span>
                  </div>
                ))}
              </div>
            </div>
          </>
        )}
      </div>
    </div>
  );
}

// ....................................................... SETTINGS
function Row({ label, sub, children }: { label: string; sub?: string; children: React.ReactNode }) {
  return (
    <div className="flex items-center justify-between gap-4 rounded-[14px] px-4 py-3.5" style={{ background: C.tar, border: `1px solid ${LINE}` }}>
      <div>
        <div className="text-[15px] font-medium" style={{ color: C.milk }}>
          {label}
        </div>
        {sub && (
          <div className="mt-0.5 text-[12px]" style={{ color: C.muted }}>
            {sub}
          </div>
        )}
      </div>
      {children}
    </div>
  );
}

function Toggle({ on, onClick, label }: { on: boolean; onClick: () => void; label: string }) {
  return (
    <button
      onClick={onClick}
      role="switch"
      aria-checked={on}
      aria-label={label}
      className="relative flex-none rounded-full focus-visible:outline focus-visible:outline-2"
      style={{ width: 48, height: 28, background: on ? C.sodium : C.elevated, border: on ? "none" : `1px solid ${LINE}`, outlineColor: C.tube }}
    >
      <span className="absolute rounded-full" style={{ top: 3, [on ? "right" : "left"]: 3, width: 22, height: 22, background: on ? C.ink : C.faint } as React.CSSProperties} />
    </button>
  );
}

function SettingsScreen({
  lang,
  setLang,
  caps,
  setCaps,
  rm,
  setRm,
  canInstall,
  onInstall,
  onClearHistory,
}: {
  lang: Lang;
  setLang: (l: Lang) => void;
  caps: boolean;
  setCaps: (v: boolean) => void;
  rm: boolean;
  setRm: (v: boolean) => void;
  canInstall: boolean;
  onInstall: () => void;
  onClearHistory: () => void;
}) {
  const [confirmClear, setConfirmClear] = useState(false);
  const [cleared, setCleared] = useState(false);
  const native = isNativeApp();
  const aiAllowed = useAiConsent();
  return (
    <div className="absolute inset-0 overflow-y-auto" style={{ background: C.night }}>
      <div className="relative mx-auto max-w-[560px] px-6 pb-28 pt-16 lg:pt-14">
        <h1 style={{ fontFamily: DISPLAY, fontWeight: 500, fontSize: 30, lineHeight: 1.05, color: C.milk }}>Settings</h1>

        <div className="mt-5 flex flex-col gap-3">
          <div className="rounded-[14px] p-4" style={{ background: C.tar, border: `1px solid ${LINE}` }}>
            <div className="mb-3 text-[15px] font-medium" style={{ color: C.milk }}>
              Language
            </div>
            <div className="grid grid-cols-2 gap-2 min-[440px]:grid-cols-3">
              {LANGS.map((k) => {
                const on = lang === k;
                return (
                  <button
                    key={k}
                    onClick={() => setLang(k)}
                    aria-pressed={on}
                    className="flex-1 rounded-[12px] py-2.5 text-[14px] font-semibold focus-visible:outline focus-visible:outline-2"
                    style={{ background: on ? "rgba(255,179,92,0.14)" : C.base, color: on ? C.sodium : C.muted, border: on ? "1px solid rgba(255,179,92,0.4)" : `1px solid ${LINE}`, outlineColor: C.sodium }}
                  >
                    {LANG_NAME[k]}
                  </button>
                );
              })}
            </div>
          </div>

          <SettingsVoice/>
          <Row label="Captions" sub="Show romanized captions during a call">
            <Toggle on={caps} onClick={() => setCaps(!caps)} label="Captions" />
          </Row>
          <Row label="Reduce motion" sub="Calm the lamp glow and animations">
            <Toggle on={rm} onClick={() => setRm(!rm)} label="Reduce motion" />
          </Row>

          {native && (
            <Row label="AI voice services" sub="Send your speech and sentences to LiveKit, Sarvam AI and Google Gemini for replies">
              <Toggle on={aiAllowed} onClick={() => setAiConsent(!aiAllowed)} label="AI voice services" />
            </Row>
          )}
          <Row label="Clear local practice data" sub="Removes saved phrases and completed lessons on this device; keeps settings">
            {confirmClear ? (
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => {
                    onClearHistory();
                    setConfirmClear(false);
                    setCleared(true);
                  }}
                  className="rounded-[10px] px-3 py-1.5 text-[12.5px] font-semibold"
                  style={{ background: C.kumkum, color: C.milk }}
                >
                  Confirm
                </button>
                <button
                  type="button"
                  onClick={() => setConfirmClear(false)}
                  className="rounded-[10px] px-3 py-1.5 text-[12.5px] font-semibold"
                  style={{ background: C.base, color: C.muted, border: `1px solid ${LINE}` }}
                >
                  Cancel
                </button>
              </div>
            ) : (
              <button
                type="button"
                onClick={() => {
                  setCleared(false);
                  setConfirmClear(true);
                }}
                className="rounded-[10px] px-3 py-1.5 text-[12.5px] font-semibold focus-visible:outline focus-visible:outline-2"
                style={{ background: C.base, color: C.muted, border: `1px solid ${LINE}`, outlineColor: C.sodium }}
              >
                {cleared ? "Cleared" : "Clear"}
              </button>
            )}
          </Row>

          {!native && !canInstall && <details className="mt-scene">
            <summary>Install Maatu</summary>
            <p>On iPhone or iPad, open in Safari and choose Share → Add to Home Screen.</p>
            <p>On Android, open the browser menu and choose Install app or Add to Home screen.</p>
            <p>On Windows, open Maatu in Edge and choose Apps → Install this site as an app.</p>
            <p>Live conversations need an internet connection and microphone access.</p>
          </details>}
          {!native && canInstall && (
            <button
              onClick={onInstall}
              className="mt-1 rounded-[14px] py-3.5 text-[15px] font-bold focus-visible:outline focus-visible:outline-2"
              style={{ background: C.sodium, color: C.ink, outlineColor: C.tube }}
            >
              Install Maatu on this device
            </button>
          )}

          <ReportReply />
          <div className="mt-2 flex items-center justify-center gap-4 text-[12.5px]" style={{ color: C.muted }}>
            <Link href="/privacy" className="underline underline-offset-4">
              Privacy Policy
            </Link>
            <span aria-hidden="true">·</span>
            <Link href="/support" className="underline underline-offset-4">
              Support
            </Link>
            <span aria-hidden="true">·</span>
            <Link href="/about" className="underline underline-offset-4">
              About
            </Link>
          </div>

          <div className="mt-1 text-center text-[12px]" style={{ color: C.faint }}>
            <span style={{ fontFamily: MONO }}>Maatu · private voice learning</span>
          </div>
        </div>
      </div>
    </div>
  );
}

// ....................................................... NAV SHELL
const TABS: { tab: Tab; label: string }[] = [
  { tab: "hub", label: "Talk" },
  { tab: "build", label: "Build" },
  { tab: "school", label: "Course" },
  { tab: "progress", label: "Progress" },
  { tab: "settings", label: "Settings" },
];

function SideRail({ active, go, lang }: { active: Tab; go: (t: Tab) => void; lang: Lang }) {
  return (
    <aside className="hidden lg:flex" style={{ width: 236, flex: "none", background: C.base, borderRight: `1px solid ${LINE_SOFT}` }}>
      <div className="flex w-full flex-col px-5 py-7">
        <div className="mb-9 flex items-center gap-3">
          <BrandMark size={38} />
          <span style={{ fontFamily: DISPLAY, fontWeight: 500, fontSize: 20, color: C.milk }}>Maatu</span>
        </div>
        <nav aria-label="Main navigation" className="flex flex-col">
        {TABS.map(({ tab, label }) => {
          const on = active === tab;
          return (
            <button
              key={tab}
              onClick={() => go(tab)}
              aria-current={on ? "page" : undefined}
              className="mb-1.5 flex items-center gap-3 rounded-[13px] px-3.5 py-3 text-left text-[15px] font-semibold focus-visible:outline focus-visible:outline-2"
              style={{ background: on ? "rgba(255,179,92,0.12)" : "transparent", color: on ? C.sodium : C.muted, outlineColor: C.sodium }}
            >
              <NavIcon tab={tab} active={on} />
              {label}
            </button>
          );
        })}
        </nav>
        <div className="mt-auto flex items-center gap-3 rounded-[13px] p-3" style={{ background: C.tar }}>
          <div className="rounded-full" style={{ width: 34, height: 34, background: "radial-gradient(circle at 30% 30%, #FFB35C, #E8503A)" }} />
          <div>
            <div className="text-[13.5px] font-semibold" style={{ color: C.milk }}>
              {HOST[lang].name}
            </div>
            <div className="text-[11px]" style={{ color: C.mono }}>
              {LANG_NAME[lang]} · learner
            </div>
          </div>
        </div>
      </div>
    </aside>
  );
}

function BottomNav({ active, go }: { active: Tab; go: (t: Tab) => void }) {
  return (
    <nav
      aria-label="Main navigation"
      className="absolute inset-x-0 bottom-0 z-20 flex justify-around lg:hidden"
      style={{ background: "rgba(10,13,22,0.86)", backdropFilter: "blur(16px)", borderTop: `1px solid ${LINE_SOFT}`, padding: "12px 8px calc(env(safe-area-inset-bottom) + 14px)" }}
    >
      {TABS.map(({ tab, label }) => {
        const on = active === tab;
        return (
          <button key={tab} onClick={() => go(tab)} aria-current={on ? "page" : undefined} className="flex min-h-11 min-w-11 flex-col items-center justify-center gap-1 focus-visible:outline focus-visible:outline-2" style={{ color: on ? C.sodium : C.faint, outlineColor: C.sodium }}>
            <NavIcon tab={tab} active={on} />
            <span className="text-[10.5px]" style={{ fontWeight: on ? 600 : 400 }}>
              {label}
            </span>
          </button>
        );
      })}
    </nav>
  );
}

// ....................................................... APP SHELL
export default function MaatuApp() {
  const [screen, setScreen] = useState<Screen>("hub");
  const [ready, setReady] = useState(false);
  const [lang, setLangState] = useState<Lang>("kn");
  const [activePersona, setActivePersona] = useState<string>("kn-auto");
  const [pendingShop, setPendingShop] = useState<ShopId | null>(null);
  const [tutorOrigin, setTutorOrigin] = useState<Screen>("hub");
  const [pendingLessonId, setPendingLessonId] = useState("l1");
  const [lastSession, setLastSession] = useState<SessionEnd | null>(null);
  const [lastLessonResult, setLastLessonResult] = useState<LessonResult | null>(null);
  const [studioSeed, setStudioSeed] = useState<{ text: string; nonce: number } | null>(null);
  const [rm, setRm] = useState(false);
  const [caps, setCaps] = useState(true);
  // The learner's own gender, set in Build and remembered; Hindi needs it and
  // the live coach is told it for every language.
  const [gender, setGender] = useState<Gender>("m");
  const [userId, setUserId] = useState("");
  const [stats, setStats] = useState<StreetStats>(EMPTY_STATS);
  const [statsLoading, setStatsLoading] = useState(true);
  const installEvt = useRef<{ prompt: () => void } | null>(null);
  const [canInstall, setCanInstall] = useState(false);
  const [online, setOnline] = useState(true);

  useEffect(() => {
    setOnline(navigator.onLine);
    const onOnline = () => setOnline(true);
    const onOffline = () => setOnline(false);
    window.addEventListener("online", onOnline);
    window.addEventListener("offline", onOffline);
    return () => {
      window.removeEventListener("online", onOnline);
      window.removeEventListener("offline", onOffline);
    };
  }, []);

  // First run: no stored language means show onboarding.
  useEffect(() => {
    const storedMotion = readStorage("maatu-reduce-motion");
    const prefersReduced = typeof window.matchMedia === "function" && window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    setRm(storedMotion === null ? prefersReduced : storedMotion === "true");
    setCaps(readStorage("maatu-captions") !== "false");
    const storedGender = readStorage("maatu-gender");
    if (storedGender === "f" || storedGender === "m") setGender(storedGender);
    const storedLang = readStorage("maatu-lang") as Lang | null;
    // Deep links: /?lang=te&mode=build opens straight into a language and a
    // mode (build, scenes, course, chat). The address is tidied afterwards.
    const params = new URLSearchParams(window.location.search);
    const linkLang = params.get("lang") as Lang | null;
    const linkMode = params.get("mode");
    const lang0 = linkLang && LANGS.includes(linkLang) ? linkLang : storedLang && LANGS.includes(storedLang) ? storedLang : null;
    if (lang0) {
      setLangState(lang0);
      writeStorage("maatu-lang", lang0);
      if (linkMode === "scenes") lastTalkMode = "act";
      else if (linkMode === "chat") lastTalkMode = "chat";
      setScreen(linkMode === "build" ? "build" : linkMode === "course" ? "school" : "hub");
    } else {
      setScreen("onboarding");
    }
    if (linkLang || linkMode) window.history.replaceState(null, "", window.location.pathname);
    const key = "maatu-user-id";
    let id = readStorage(key);
    if (!id) {
      id = typeof crypto.randomUUID === "function" ? crypto.randomUUID() : `maatu-${Date.now()}-${Math.random().toString(36).slice(2)}`;
      writeStorage(key, id);
    }
    setUserId(id);
    setReady(true);
  }, []);

  useEffect(() => {
    const handler = (e: Event) => {
      e.preventDefault();
      installEvt.current = e as unknown as { prompt: () => void };
      setCanInstall(true);
    };
    window.addEventListener("beforeinstallprompt", handler);
    return () => window.removeEventListener("beforeinstallprompt", handler);
  }, []);

  const setLang = useCallback((l: Lang) => {
    setLangState(l);
    writeStorage("maatu-lang", l);
  }, []);

  const setCaptions = useCallback((value: boolean) => {
    setCaps(value);
    writeStorage("maatu-captions", String(value));
  }, []);

  const setReducedMotion = useCallback((value: boolean) => {
    setRm(value);
    writeStorage("maatu-reduce-motion", String(value));
  }, []);

  const clearLocalHistory = useCallback(() => {
    for (const k of LANGS) removeStorage(`maatu-done-${k}`);
    removeStorage("maatu-review-cards");
    removeStorage("maatu-studio-fixes");
    removeStorage("maatu-studio-checked");
    removeStorage("maatu-studio-heard");
    const freshId = typeof crypto.randomUUID === "function" ? crypto.randomUUID() : `maatu-${Date.now()}-${Math.random().toString(36).slice(2)}`;
    writeStorage("maatu-user-id", freshId);
    setUserId(freshId);
    setStats(EMPTY_STATS);
    statsAt.current = 0;
  }, []);

  const statsAt = useRef(0);
  const loadStats = useCallback(async (refresh = false) => {
    if (!userId || (!refresh && Date.now() - statsAt.current < 30 * 60_000)) return;
    statsAt.current = Date.now();
    setStatsLoading(true);
    try {
      const response = await apiFetch(`/api/stats?userId=${encodeURIComponent(userId)}`, { cache: "no-store" });
      if (!response.ok) throw new Error("stats unavailable");
      setStats(await response.json());
    } catch {
      statsAt.current = 0;
    } finally {
      setStatsLoading(false);
    }
  }, [userId]);

  useEffect(() => {
    if (screen === "hub" || screen === "progress") void loadStats();
  }, [screen, loadStats]);

  const handleReportReady = useCallback(() => {
    void loadStats(true);
  }, [loadStats]);

  const openScenario = useCallback(
    (shop: ShopId) => {
      const p = personaFor(shop, lang);
      if (!p) return;
      setActivePersona(p);
      setPendingShop(shop);
      setScreen("scenario");
    },
    [lang],
  );

  const openLesson = useCallback((lessonId: string) => {
    setPendingLessonId(lessonId);
    setScreen("lessonPreview");
  }, []);

  const startLesson = useCallback((lessonId: string) => {
    setPendingLessonId(lessonId);
    setActivePersona(`teacher-${lang}-${lessonId}`);
    setScreen("call");
  }, [lang]);

  // Free talk is reachable from both the hub and the classroom, so remember
  // where it started and go back there when the call ends.
  const [practiceLine, setPracticeLine] = useState<PracticeLine | null>(null);
  const startTutor = useCallback((line?: PracticeLine, french = false) => {
    setPracticeLine(line && (line.target || line.scene) ? line : null);
    setTutorOrigin(screen === "school" ? "school" : screen === "build" ? "build" : "hub");
    setActivePersona(french ? "tutor-fr" : `tutor-${lang}`);
    setScreen("call");
  }, [lang, screen]);

  const isClassroom = activePersona.startsWith("teacher-") || activePersona.startsWith("tutor-");
  const meta: PersonaMeta = isClassroom
    ? activePersona === "tutor-fr"
      ? FRENCH_META
      : activePersona.startsWith("tutor-")
      ? teacherMeta(lang, null)
      : teacherMeta(lang, activePersona.split("-").slice(2).join("-"))
    : requirePersona(activePersona);

  const handleCallEnd = useCallback(
    (payload: SessionEnd) => {
      if (activePersona.startsWith("teacher-")) {
        const lessonId = activePersona.split("-").slice(2).join("-");
        const lesson = ALL_LESSONS.find((item) => item.id === lessonId);
        const raw = payload.rawTranscript ?? [];
        const assessmentTranscript = Array.from(
          { length: Math.max(payload.transcript.length, raw.length) },
          (_, index) => {
            const displayLine = payload.transcript[index];
            const rawLine = raw[index];
            return {
              who: displayLine?.who ?? rawLine?.who ?? "learner",
              text: displayLine?.text===rawLine?.text ? displayLine?.text??"" : `${displayLine?.text ?? ""} ${rawLine?.text ?? ""}`.trim(),
            };
          },
        );
        const passed = lesson
          ? lessonWasMastered(assessmentTranscript, lesson, lang)
          : false;
        if (passed) markDone(lang, lessonId);
        if (lesson) setLastLessonResult({ lesson, passed, transcript: payload.transcript });
        setScreen(lesson ? "lessonResult" : "school");
      } else {
        setLastSession(payload);
        setScreen("debrief");
      }
    },
    [activePersona, lang],
  );

  // Next lesson label for the course-first home card.
  const done = ready ? getDone(lang) : new Set<string>();
  const completedLessonCount = ALL_LESSONS.filter((lesson) => done.has(lesson.id)).length;
  const difficultyStage: DifficultyStage = completedLessonCount < 6 ? 1 : completedLessonCount < 12 ? 2 : 3;
  const nextIndex = ALL_LESSONS.findIndex((lesson) => !done.has(lesson.id));
  const nextLessonItem = nextIndex >= 0 ? ALL_LESSONS[nextIndex] : ALL_LESSONS[0];
  const nextLesson = { index: nextIndex >= 0 ? nextIndex + 1 : 1, title: nextLessonItem.title };
  const pendingLesson = ALL_LESSONS.find((lesson) => lesson.id === pendingLessonId) ?? ALL_LESSONS[0];

  const immersive = screen === "onboarding" || screen === "scenario" || screen === "call" || screen === "debrief" || screen === "lessonPreview" || screen === "lessonResult";
  const activeTab: Tab = (["hub", "school", "build", "progress", "settings"].includes(screen) ? screen : "hub") as Tab;
  const goTab = (t: Tab) => { setStudioSeed(null); setScreen(t); };

  // Android's Back button (MainActivity asks here first): step up one screen,
  // and only leave the app from Talk. True means handled.
  useEffect(() => {
    const host = window as unknown as { maatuBack?: () => boolean };
    host.maatuBack = () => {
      const dialog = document.querySelector<HTMLDialogElement>("dialog[open]");
      if (dialog) dialog.close();
      else if (screen === "call") document.querySelector<HTMLButtonElement>('[aria-label="Leave the call"]')?.click();
      else if (screen === "lessonPreview" || screen === "lessonResult") setScreen("school");
      else if (screen === "hub" || screen === "onboarding") return false;
      else setScreen("hub");
      return true;
    };
    return () => { delete host.maatuBack; };
  }, [screen]);

  const doInstall = () => {
    installEvt.current?.prompt();
    setCanInstall(false);
  };

  return (
    <div className={"mt-app relative flex h-dvh w-full overflow-hidden" + (rm ? " mt-noanim" : "")} style={{ background: C.night, fontFamily: BODY }}>
      {!immersive && <SideRail active={activeTab} go={goTab} lang={lang} />}

      <main className="relative flex-1 overflow-hidden">
        {!online && (
          <div
            role="status"
            aria-live="polite"
            className="absolute inset-x-0 top-0 z-30 px-4 py-2 text-center text-[12.5px] font-medium"
            style={{ background: "rgba(232,80,58,0.92)", color: C.milk }}
          >
            You are offline. Sentence building still works; live voice calls and audio need an internet connection.
          </div>
        )}
        <div key={screen} className="absolute inset-0" style={{ animation: rm ? undefined : "mtFade 420ms ease both" }}>
          {!ready ? null : screen === "onboarding" ? (
            <Onboarding
              lang={lang}
              setLang={setLang}
              onEnter={() => {
                setLang(lang);
                setScreen("hub");
              }}
              rm={rm}
            />
          ) : screen === "hub" ? (
            <Hub lang={lang} onLanguageChange={setLang} stats={stats} nextLesson={nextLesson} completedLessons={completedLessonCount} difficultyStage={difficultyStage} onScenario={openScenario} onSchool={() => setScreen("school")} onTutor={() => startTutor()} onScene={scene=>startTutor({target:"",en:"",scene})} onFrench={() => startTutor(undefined, true)} onBuild={() => setScreen("build")} rm={rm} />
          ) : screen === "lessonPreview" ? (
            <LessonPreviewScreen lang={lang} lesson={pendingLesson} onBack={() => setScreen("school")} onStart={() => startLesson(pendingLesson.id)} />
          ) : screen === "scenario" && pendingShop ? (
            <ScenarioDetail meta={meta} shop={pendingShop} difficultyStage={difficultyStage} onBack={() => setScreen("hub")} onCall={() => setScreen("call")} rm={rm} />
          ) : screen === "call" ? (
            <CallScreen meta={meta} lang={lang} difficultyStage={difficultyStage} captionsDefault={caps} gender={gender} onEnd={handleCallEnd} onBack={() => setScreen(activePersona.startsWith("teacher-") ? "lessonPreview" : activePersona.startsWith("tutor-") ? tutorOrigin : "hub")} rm={rm} practice={activePersona.startsWith("tutor-") ? practiceLine : null} />
          ) : screen === "lessonResult" && lastLessonResult ? (
            <LessonResultScreen
              lang={lang}
              lesson={lastLessonResult.lesson}
              passed={lastLessonResult.passed}
              transcript={lastLessonResult.transcript}
              onCourse={() => setScreen("school")}
              onOpenLesson={openLesson}
              onRetry={() => startLesson(lastLessonResult.lesson.id)}
            />
          ) : screen === "debrief" ? (
            <DebriefScreen meta={meta} session={lastSession} userId={userId} onReportReady={handleReportReady} onHub={() => setScreen(activePersona.startsWith("tutor-") ? tutorOrigin : "hub")} onAgain={() => setScreen("call")} onStudio={(text) => { setStudioSeed({ text, nonce: Date.now() }); setScreen("build"); }} backLabel={activePersona.startsWith("tutor-") && tutorOrigin === "build" ? "Back to Build" : activePersona.startsWith("tutor-") && tutorOrigin === "school" ? "Back to the course" : "Back to Talk"} />
          ) : screen === "progress" ? (
            <ProgressScreen stats={stats} loading={statsLoading} lang={lang} onSchool={() => setScreen("school")} />
          ) : screen === "school" ? (
            <ClassroomScreen lang={lang} onLanguageChange={setLang} onTutor={() => startTutor()} onLesson={openLesson} onBuild={() => setScreen("build")} />
          ) : screen === "build" ? (
            <BuildScreen onGenderChange={setGender} lang={lang} onLanguageChange={setLang} seed={studioSeed} rm={rm} onTalk={(line, french) => startTutor(line, french)} />
          ) : screen === "settings" ? (
            <SettingsScreen lang={lang} setLang={setLang} caps={caps} setCaps={setCaptions} rm={rm} setRm={setReducedMotion} canInstall={canInstall} onInstall={doInstall} onClearHistory={clearLocalHistory} />
          ) : null}
        </div>

        {!immersive && <BottomNav active={activeTab} go={goTab} />}
        <AiConsentSheet ready={ready && screen !== "onboarding"} />
      </main>
    </div>
  );
}
