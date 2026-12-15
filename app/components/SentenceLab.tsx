"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { apiFetch } from "@/lib/api";
import { OBJECTS, adjById, verbById, QUANTITIES, DIRECTIONS, QUESTION_WORDS, type Gender } from "@/lib/grammar";
import { C, HOST, LINE, LINE_SOFT, MONO, type Lang } from "@/lib/maatu-design";
import {
  buildPath,
  CAT_ORDER,
  HOW_TO_SAY,
  LADDER,
  objectEnglish,
  objectsFor,
  PATH_LANGS,
  VERB_TILES,
  WHEN_TILES,
  VERB_GROUPS,
  whenAllowed,
  WHO_TILES,
  type Part,
  type PathLang,
  type Role,
} from "@/lib/sentence-path";
import { LILAC, Lit, SaveButton, SKY, CopyButton } from "./studio-bits";
import { SHAPES, shapeById, type ShapeChoice, type ShapeId, type Slot } from "@/lib/shapes";
import {
  AdjectivePalette,
  DirectionPalette,
  PlacePalette,
  QuantityPalette,
  QuestionWordPalette,
  SubjectPalette,
} from "./WordPalettes";
import { SITUATIONS, situationById, situationWords, type Line, type LineSpec } from "@/lib/situations";
import { buildLine, conversationAround, fullChoice, relatedTo } from "@/lib/related";
import {
  actionOf,
  asLanguage,
  changeAction,
  changeObject,
  example,
  fits,
  matchingObjects,
  pairsWords,
  slotFor,
  slots,
} from "@/lib/builder";
import { MaatuArt } from "./MaatuArt";

const ROLE: Record<Role, { color: string; rgb: string; label: string }> = {
  who: { color: C.tube, rgb: "191,239,219", label: "who" },
  action: { color: C.sodium, rgb: "255,179,92", label: "action" },
  what: { color: LILAC, rgb: "245,194,255", label: "what" },
  when: { color: SKY, rgb: "159,211,255", label: "when" },
  helper: { color: C.muted, rgb: "154,164,192", label: "helper" },
};

// ............................................................ voice
// Indian languages speak through the Sarvam teacher voices (/api/say). French
// uses the device's own French voice; if there is none, say so plainly.
function useVoice(slow: boolean) {
  const speakingFrench = useRef(false);
  const request = useRef<AbortController | null>(null);
  const cache = useRef<Map<string, string>>(new Map());
  const audio = useRef<HTMLAudioElement | null>(null);
  const [playing, setPlaying] = useState<string | null>(null);
  const [loading, setLoading] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const stop = useCallback(() => {
    request.current?.abort();
    setLoading(null);
    audio.current?.pause();
    if (request.current && "speechSynthesis" in window && speakingFrench.current) window.speechSynthesis.cancel();
    speakingFrench.current = false;
    setPlaying(null);
  }, []);

  const speak = useCallback(
    async (text: string, lang: PathLang, slowNow: boolean = slow) => {
      const clean = text.replace(/\s+\?$/, "?").trim();
      if (!clean) return;
      const id = `${lang}:${clean}:${slowNow ? "slow" : "normal"}`;
      setError(null);
      stop();
      const controller = new AbortController();
      request.current = controller;
      if (lang === "fr") {
        if (typeof window === "undefined" || !("speechSynthesis" in window)) {
          setError("This device has no voice for French. The sounds-like line shows how to say it.");
          return;
        }
        const voices = window.speechSynthesis.getVoices();
        const fr = voices.filter((v) => v.lang === "fr-FR");
        const voice =
          ["Thomas", "Marie", "Audrey", "Aurélie", "Google français", "Amélie"]
            .map((n) => fr.find((v) => v.name.startsWith(n)))
            .find(Boolean) ??
          fr[0] ??
          voices.find((v) => v.lang.startsWith("fr"));
        if (!voice && voices.length) {
          setError("No French voice is installed on this device. The sounds-like line shows how to say it.");
          return;
        }
        const u = new SpeechSynthesisUtterance(clean);
        u.lang = "fr-FR";
        if (voice) u.voice = voice;
        u.rate = slowNow ? 0.72 : 0.92;
        u.onend = u.onerror = () => {
          if (!controller.signal.aborted) {
            speakingFrench.current = false;
            setPlaying(null);
          }
        };
        setPlaying(id);
        speakingFrench.current = true;
        window.speechSynthesis.speak(u);
        return;
      }
      const pace = slowNow ? 0.72 : 0.9;
      const key = id;
      let src = cache.current.get(key);
      if (!src) {
        setLoading(id);
        try {
          const res = await apiFetch("/api/say", {
            signal: controller.signal,
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({ text: clean, lang, pace }),
          });
          const data = await res.json();
          if (controller.signal.aborted) return;
          if (!res.ok || !data.audio) throw new Error(data.error ?? "The voice did not answer.");
          src = `data:${data.mime ?? "audio/wav"};base64,${data.audio}`;
          if (cache.current.size >= 48) cache.current.delete(cache.current.keys().next().value!);
          cache.current.set(key, src);
        } catch (e) {
          if (controller.signal.aborted) return;
          setError(e instanceof Error ? e.message : "The voice did not answer.");
          setLoading(null);
          return;
        }
        setLoading(null);
      }
      const el = new Audio(src);
      audio.current = el;
      el.onended = () => setPlaying(null);
      el.onerror = () => setPlaying(null);
      setPlaying(id);
      try {
        await el.play();
      } catch {
        setPlaying(null);
        setError("Tap again to allow sound.");
      }
    },
    [slow, stop],
  );

  // Some browsers load their voice list late; touching it early warms it up.
  useEffect(() => {
    if (typeof window !== "undefined" && "speechSynthesis" in window) window.speechSynthesis.getVoices();
    return stop;
  }, [stop]);

  return { speak, stop, playing, loading, error };
}
type Voice = ReturnType<typeof useVoice>;

function PlayButton({
  voice,
  text,
  lang,
  big,
  label,
  slow,
  ghost,
}: {
  voice: Voice;
  text: string;
  lang: PathLang;
  big?: boolean;
  label?: string;
  slow?: boolean;
  ghost?: boolean;
}) {
  const pace = slow ?? false;
  const id = `${lang}:${text.replace(/\s+\?$/, "?").trim()}:${pace ? "slow" : "normal"}`;
  const active = voice.playing === id;
  const busy = voice.loading === id;
  return (
    <button
      type="button"
      disabled={busy}
      onClick={() => (active ? voice.stop() : void voice.speak(text, lang, pace))}
      aria-label={`${active ? "Stop" : pace ? "Hear slowly" : "Hear"}: ${text}`}
      className={`inline-flex flex-none items-center justify-center gap-2 rounded-full font-bold focus-visible:outline focus-visible:outline-2 ${big ? "h-11 px-4 text-[14px]" : "h-11 w-11 text-[11px]"}`}
      style={{
        background: active ? C.sodium : big && !ghost ? C.sodium : "rgba(255,179,92,0.12)",
        color: active || (big && !ghost) ? C.ink : C.sodium,
        border: big && !ghost ? "none" : "1px solid rgba(255,179,92,0.34)",
        boxShadow: big && !ghost ? "0 8px 26px -8px rgba(255,179,92,0.55)" : undefined,
        outlineColor: C.milk,
        opacity: busy ? 0.7 : 1,
      }}
    >
      <span aria-hidden="true">{busy ? "…" : active ? "◼" : pace && big ? "▷" : "▶"}</span>
      {big && (label ?? (pace ? "Slowly" : "Hear it"))}
    </button>
  );
}

// ............................................................ words
function Words({
  parts,
  size,
  lit = true,
  onPick,
}: {
  parts: Part[];
  size: number;
  lit?: boolean;
  onPick?: (role: Role) => void;
}) {
  return (
    <span className="flex flex-wrap items-baseline" style={{ columnGap: size * 0.42, rowGap: size * 0.3 }}>
      {parts.map((p, i) => {
        const inner =
          p.role === "action" && lit && p.stem ? (
            <Lit word={p.word} stem={p.stem} size={size} />
          ) : (
            <span
              style={{
                fontFamily: MONO,
                fontSize: size,
                fontWeight: 600,
                color: p.role === "helper" ? C.muted : p.role === "action" ? C.sodium : ROLE[p.role].color,
              }}
            >
              {p.word}
            </span>
          );
        if (!onPick || p.role === "helper") return <span key={i}>{inner}</span>;
        return (
          <button
            key={i}
            type="button"
            onClick={() => onPick(p.role)}
            aria-label={`Change the ${ROLE[p.role].label} word: ${p.word}`}
            className="rounded-[6px] focus-visible:outline focus-visible:outline-2"
            style={{
              borderBottom: `1.5px dashed rgba(${ROLE[p.role].rgb},0.45)`,
              outlineColor: ROLE[p.role].color,
              paddingBottom: 1,
            }}
          >
            {inner}
          </button>
        );
      })}
    </span>
  );
}

function merge(parts: Part[]): Part[] {
  const out: Part[] = [];
  for (const p of parts) {
    const last = out[out.length - 1];
    if (last && last.role === p.role) last.word = last.word.endsWith("'") ? last.word + p.word : `${last.word} ${p.word}`;
    else out.push({ ...p });
  }
  return out;
}

function OrderMap({ en, target, langLabel }: { en: Part[]; target: Part[]; langLabel: string }) {
  const top = merge(en).filter((p) => p.role !== "helper");
  const bottom = merge(target.map((p) => (p.role === "helper" ? { ...p, role: "action" as Role } : p)));
  const CH = 8.4;
  const PAD = 12;
  const GAP = 10;
  const lay = (row: Part[]) => {
    let x = 0;
    return row.map((p) => {
      const w = p.word.length * CH + PAD * 2;
      const box = { ...p, x, w };
      x += w + GAP;
      return box;
    });
  };
  const a = lay(top);
  const b = lay(bottom);
  const width = Math.max(
    a.length ? a[a.length - 1].x + a[a.length - 1].w : 0,
    b.length ? b[b.length - 1].x + b[b.length - 1].w : 0,
    200,
  );
  const H = 190;
  const box = (p: Part & { x: number; w: number }, y: number, key: string) => (
    <g key={key}>
      <rect
        x={p.x}
        y={y}
        width={p.w}
        height={34}
        rx={10}
        fill={`rgba(${ROLE[p.role].rgb},0.14)`}
        stroke={ROLE[p.role].color}
        strokeOpacity={0.6}
      />
      <text
        x={p.x + p.w / 2}
        y={y + 22}
        textAnchor="middle"
        fontFamily="ui-monospace, monospace"
        fontSize={14}
        fontWeight={600}
        fill={C.milk}
      >
        {p.word}
      </text>
    </g>
  );
  return (
    <div className="overflow-x-auto" style={{ scrollbarWidth: "none" }}>
      <svg
        viewBox={`-2 0 ${width + 4} ${H}`}
        width={width + 4}
        style={{ maxWidth: "none", display: "block" }}
        role="img"
        aria-label={`Word order: English ${top.map((p) => p.word).join(" ")}, ${langLabel} ${bottom.map((p) => p.word).join(" ")}`}
      >
        <text x={0} y={11} fontSize={10} fontWeight={700} fill={C.mono} letterSpacing={1.2}>
          ENGLISH
        </text>
        {a.map((p, i) => box(p, 18, `a${i}`))}
        {a.map((p, i) => {
          const match = b.find((q) => q.role === p.role);
          if (!match) return null;
          const x1 = p.x + p.w / 2;
          const x2 = match.x + match.w / 2;
          return (
            <path
              key={`c${i}`}
              d={`M${x1} 52 C${x1} 95, ${x2} 95, ${x2} 138`}
              fill="none"
              stroke={ROLE[p.role].color}
              strokeWidth={2}
              strokeOpacity={0.75}
            />
          );
        })}
        {b.map((p, i) => box(p, 138, `b${i}`))}
        <text x={0} y={186} fontSize={10} fontWeight={700} fill={C.mono} letterSpacing={1.2}>
          {langLabel.toUpperCase()}
        </text>
      </svg>
    </div>
  );
}

function Venn() {
  const left = [
    "The action goes last",
    "No words for the or a",
    "English word + maadu, karna, pannu, cheyyuka",
    "Often drop I: the ending already says it (Kannada, Tamil)",
  ];
  const both = ["A friendly you and a polite you", "Loanwords stay: piano, football", "Time words: yesterday, now, tomorrow"];
  const right = [
    "The action sits in the middle",
    "Needs le, la, un, une",
    "Each action is its own verb",
    "French: tu for friends, vous to be polite",
  ];
  return (
    <div>
      <svg
        viewBox="0 0 360 170"
        width="100%"
        style={{ maxWidth: 460, display: "block", margin: "0 auto" }}
        role="img"
        aria-label="Venn diagram: Kannada, Hindi, Tamil, Malayalam, Telugu and Bengali on the left, English and French on the right, shared ideas in the middle"
      >
        <circle cx="130" cy="85" r="78" fill="rgba(255,179,92,0.13)" stroke={C.sodium} strokeOpacity="0.6" />
        <circle cx="230" cy="85" r="78" fill="rgba(159,211,255,0.12)" stroke={SKY} strokeOpacity="0.6" />
        <text x="90" y="74" textAnchor="middle" fontSize="12" fontWeight="700" fill={C.sodium}>
          Kannada · Hindi
        </text>
        <text x="90" y="90" textAnchor="middle" fontSize="12" fontWeight="700" fill={C.sodium}>
          Tamil · Malayalam
        </text>
        <text x="268" y="80" textAnchor="middle" fontSize="13" fontWeight="700" fill={SKY}>
          English
        </text>
        <text x="268" y="96" textAnchor="middle" fontSize="13" fontWeight="700" fill={SKY}>
          French
        </text>
        <text x="180" y="82" textAnchor="middle" fontSize="11" fontWeight="700" fill={C.milk}>
          both
        </text>
        <text x="180" y="97" textAnchor="middle" fontSize="16" aria-hidden="true">
          🤝
        </text>
      </svg>
      <div className="mt-3 grid gap-2.5 sm:grid-cols-3">
        {[
          { title: "Indian languages", color: C.sodium, rgb: "255,179,92", items: left },
          { title: "Shared", color: C.milk, rgb: "242,237,226", items: both },
          { title: "English and French", color: SKY, rgb: "159,211,255", items: right },
        ].map((g) => (
          <div
            key={g.title}
            className="rounded-[14px] p-3.5"
            style={{ background: `rgba(${g.rgb},0.06)`, border: `1px solid rgba(${g.rgb},0.22)` }}
          >
            <div className="text-[10.5px] font-bold" style={{ color: g.color, letterSpacing: 1.1 }}>
              {g.title.toUpperCase()}
            </div>
            <ul className="mt-1.5 flex flex-col gap-1">
              {g.items.map((it) => (
                <li key={it} className="text-[12.5px] leading-snug" style={{ color: C.muted }}>
                  {it}
                </li>
              ))}
            </ul>
          </div>
        ))}
      </div>
    </div>
  );
}

// ............................................................ the screen
type Props = {
  lang: Lang;
  onLanguageChange: (lang: Lang) => void;
  gender: Gender;
  setGender: (g: Gender) => void;
  slow: boolean;
  french: boolean;
  setFrench: (v: boolean) => void;
  onSaved: () => void;
  rm: boolean;
  onTalk?: (line: { target: string; en: string }, french?: boolean) => void;
};

const labels: Record<Slot, string> = {
  who: "Who",
  subject: "Subject",
  verb: "Action",
  verb2: "Purpose",
  object: "What",
  time: "When",
  qword: "Ask",
  adj: "Describe",
  quant: "Amount",
  place: "Where",
  placeAt: "Where",
  direction: "How / where",
};
const tones: Record<Slot, string> = {
  who: "#91e5cb",
  subject: "#91e5cb",
  verb: "#ffb768",
  verb2: "#ffb768",
  object: "#e3b1ff",
  time: "#96cdff",
  qword: "#96cdff",
  adj: "#ff9a90",
  quant: "#96cdff",
  place: "#96cdff",
  placeAt: "#96cdff",
  direction: "#96cdff",
};
const times = {
  past: "Past",
  cont: "Right now",
  present: "Every day",
  future: "Future",
  want: "Want to",
  must: "Have to",
  can: "Know how",
};
const bare = (s: string) => s.replace(/^(the |an? |to (the )?)/i, "");
const word = (id: string | null, lang: PathLang) => (id ? bare(objectEnglish(id, lang)) : "None");
const actionName = (id: string) => {
  const v = VERB_TILES.find((t) => t.id === id);
  return v?.short ?? v?.en ?? verbById(id)?.en.base ?? id;
};

function StepPicker({
  c,
  lang,
  field,
  preferred,
  update,
}: {
  c: ShapeChoice;
  lang: PathLang;
  field: Slot;
  preferred: { objects: string[]; verbs: string[] };
  update: (patch: Partial<ShapeChoice>) => void;
}) {
  const [search, setSearch] = useState("");
  const [group, setGroup] = useState("");
  const [limit, setLimit] = useState(12);
  const q = search.trim().toLowerCase();
  const verb = actionOf(c);
  const act = field === "verb" || field === "verb2";
  const pair = pairsWords(c);
  const match = (value: string) => !q || value.toLowerCase().includes(q);
  const tile = (id: string, name: string, sub: string, on: boolean, choose: () => void, family = "") => (
    <button type="button" key={id} className="mt-choice" aria-pressed={on} onClick={choose}>
      <MaatuArt id={id} family={family} />
      <span>
        <b>{name}</b>
        {sub && <small>{sub}</small>}
      </span>
    </button>
  );
  if (field === "who")
    return (
      <>
        <div className="mt-choices">
          {WHO_TILES.filter((t) => t.id !== "name" || c.shape === "does").map((t) => {
            const form = buildLine(lang, { ...c, who: t.id, name: "" })?.parts.find((p) => p.role === "who");
            return tile(
              t.id,
              t.hint && t.id !== "name" ? t.en + " · " + t.hint : t.en,
              t.id === "name" ? "Custom" : (form?.word ?? ""),
              c.who === t.id,
              () => update({ who: t.id }),
            );
          })}
        </div>
        {c.who === "name" && (
          <div className="mt-options">
            <input
              aria-label="A name"
              maxLength={24}
              placeholder="Enter a name"
              value={c.name}
              onChange={(e) => update({ name: e.target.value })}
            />
            {(["m", "f"] as const).map((g) => (
              <button key={g} aria-pressed={c.nameG === g} onClick={() => update({ nameG: g })}>
                {g === "m" ? "He" : "She"}
              </button>
            ))}
          </div>
        )}
      </>
    );
  if (field === "time")
    return (
      <>
        <div className="mt-choices">
          {WHEN_TILES.filter((t) => (c.shape === "does" || t.time) && whenAllowed(verb, t.id, c.object)).map((t) => {
            const line = buildLine(lang, { ...c, when: t.id });
            return tile(
              t.id,
              times[t.id],
              line?.parts
                .filter((p) => p.role === "action")
                .map((p) => p.word)
                .join(" ") || t.blurb,
              c.when === t.id,
              () => update({ when: t.id }),
            );
          })}
        </div>
        {c.shape === "does" && LADDER.includes(c.when) && (
          <label className="mt-options">
            <input type="checkbox" checked={c.timeWord} onChange={(e) => update({ timeWord: e.target.checked })} /> Include the
            time word
          </label>
        )}
      </>
    );
  if (field === "subject") return <SubjectPalette value={c.subject} onPick={(subject) => update({ subject })} lang={lang} />;
  if (field === "adj")
    return <AdjectivePalette value={c.adj} onPick={(adj) => update({ adj })} lang={lang} allowNone={c.shape !== "isAdj"} />;
  if (field === "quant") return <QuantityPalette value={c.quant} onPick={(quant) => update({ quant })} lang={lang} />;
  if (field === "direction")
    return <DirectionPalette value={c.direction ?? null} onPick={(direction) => update({ direction })} lang={lang} />;
  if (field === "qword") return <QuestionWordPalette value={c.qword} onPick={(qword) => update({ qword })} lang={lang} />;
  if (field === "place" || field === "placeAt")
    return (
      <PlacePalette value={c.place} onPick={(place) => update({ place })} lang={lang} mode={field === "place" ? "to" : "at"} />
    );

  const matches = pair && !act ? matchingObjects(c, lang) : [];
  const groups = act ? VERB_GROUPS : CAT_ORDER;
  const groupIds = VERB_GROUPS.find((g) => g.id === group)?.ids;
  const order = act ? preferred.verbs : pair ? matches : preferred.objects;
  const score = (id: string) => (order.includes(id) ? order.indexOf(id) : order.length);
  const rank = (x: { id: string }, y: { id: string }) => score(x.id) - score(y.id);
  const dictionary = (id: string) => (lang === "fr" ? "" : (verbById(id)?.[lang].dict ?? ""));
  const verbs = act
    ? VERB_TILES.filter(
        (t) =>
          (q || !groupIds || groupIds.includes(t.id)) &&
          match(t.en + " " + t.id + " " + dictionary(t.id)) &&
          ((lang !== "fr" && c.shape !== "tell") || fits(lang, changeAction(c, t.id, lang))),
      ).sort(rank)
    : [];
  const nouns = act
    ? []
    : OBJECTS.filter(
        (o) =>
          (c.shape !== "feel" || o.ill) &&
          (q || !group || group === "*" || o.cat === group) &&
          (!pair || q || group || matches.includes(o.id) || c.object === o.id) &&
          match(objectEnglish(o.id, lang) + " " + (lang === "fr" ? "" : o[lang]) + " " + o.cat) &&
          fits(lang, { ...c, object: o.id }),
      ).sort(rank);
  const count = act ? verbs.length : nouns.length;
  return (
    <>
      <div className="mt-search">
        <input
          type="search"
          aria-label={act ? "Search actions" : "Search words"}
          placeholder={act ? "Find an action" : "Find a word"}
          value={search}
          onChange={(e) => {
            setSearch(e.target.value);
            setLimit(12);
          }}
        />
        {c.shape !== "feel" && (
          <select
            value={group}
            aria-label="Filter choices"
            onChange={(e) => {
              setGroup(e.target.value);
              setSearch("");
              setLimit(12);
            }}
          >
            <option value="">{act ? "All actions" : pair ? "Best matches" : "All words"}</option>
            {pair && !act && <option value="*">All words</option>}
            {groups.map((g) => (
              <option key={g.id} value={g.id}>
                {g.label}
              </option>
            ))}
          </select>
        )}
      </div>
      {!q && !group && pair && !act && (
        <p className="mt-hint">
          {matches.length ? "Words that go with “" + actionName(verb) + "”" : "This action usually stands on its own."}
        </p>
      )}
      <div className="mt-choices">
        {act ? (
          verbs
            .slice(0, limit)
            .map((t) =>
              tile(
                t.id,
                t.short ?? t.en,
                dictionary(t.id),
                verb === t.id,
                () => update(changeAction(c, t.id, lang)),
                VERB_GROUPS.find((g) => g.ids.includes(t.id))?.id,
              ),
            )
        ) : (
          <>
            {pair && !q && tile("none", "No object", "", !c.object, () => update(changeObject(c, null)))}
            {nouns
              .slice(0, limit)
              .map((o) =>
                tile(
                  o.id,
                  word(o.id, lang),
                  lang === "fr" ? "" : o[lang],
                  c.object === o.id,
                  () => update(changeObject(c, o.id)),
                  o.cat,
                ),
              )}
          </>
        )}
      </div>
      {!count && (q || group) && (
        <p className="mt-hint" role="status">
          No matches. Try another word.
        </p>
      )}
      {count > limit && (
        <button className="mt-more" onClick={() => setLimit(limit + 24)}>
          Show more · {count - limit} left
        </button>
      )}
    </>
  );
}

export function SentenceLab({ lang, onLanguageChange, gender, setGender, slow, onSaved, rm, onTalk, french, setFrench }: Props) {
  const plang: PathLang = french ? "fr" : lang;
  const [spec, setSpec] = useState<LineSpec>(() => example("does"));
  const [situationId, setSituation] = useState<string | null>(null);
  const [selected, setSelected] = useState<Slot>("verb");
  const [view, setView] = useState<"order" | "all" | "venn" | "ladder">("order");
  const [details, setDetails] = useState(false);
  const [history, setHistory] = useState<{ spec: LineSpec; situationId: string | null; field: Slot }[]>([]);
  const [stuck, setStuck] = useState(false);
  const sentinel = useRef<HTMLDivElement>(null);
  const voice = useVoice(slow);
  const c = useMemo(() => fullChoice(spec, gender), [spec, gender]);
  const { shape, who, when } = c;
  const fields = slots(c);
  const field = fields.includes(selected) ? selected : fields[0];
  const step = fields.indexOf(field);
  const info = shapeById(shape);
  const langInfo = PATH_LANGS.find((l) => l.id === plang)!;
  const res = useMemo(() => buildLine(plang, c), [plang, c]);
  const situation = situationById(situationId);
  const sitWords = useMemo(() => (situation ? situationWords(situation) : { objects: [], verbs: [] }), [situation]);
  const verb = actionOf(c);
  const unusual = pairsWords(c) && c.object && !objectsFor(verb).includes(c.object) && !sitWords.objects.includes(c.object);
  const chosenPerson = WHO_TILES.find((t) => t.id === who);
  const values: Record<Slot, string> = {
    who: who === "name" ? c.name || "A name" : chosenPerson?.en + (chosenPerson?.hint ? " · " + chosenPerson.hint : ""),
    subject: word(c.subject, plang),
    verb: actionName(c.verb),
    verb2: actionName(c.verb2),
    time: times[when],
    object: word(c.object, plang),
    adj: adjById(c.adj ?? "")?.en ?? "None",
    quant: QUANTITIES.find((x) => x.id === c.quant)?.en ?? "None",
    direction: DIRECTIONS.find((x) => x.id === c.direction)?.en ?? "None",
    place: word(c.place, plang),
    placeAt: word(c.place, plang),
    qword: QUESTION_WORDS.find((x) => x.id === c.qword)?.en ?? "Where",
  };
  useEffect(() => {
    try {
      const id = localStorage.getItem("maatu-build-situation");
      const s = situationById(id);
      if (s) {
        setSituation(s.id);
        setSpec(s.lines[0].c);
        setSelected(slots(fullChoice(s.lines[0].c, gender))[0]);
      }
    } catch {}
  }, []); // Restore the matching line as well as the saved place.
  useEffect(() => {
    if (!sentinel.current || !window.IntersectionObserver) return;
    const observer = new IntersectionObserver(([entry]) =>
      setStuck(entry.boundingClientRect.top < (entry.rootBounds?.top ?? 0) && !entry.isIntersecting),
    );
    observer.observe(sentinel.current);
    return () => observer.disconnect();
  }, []);
  const remember = (id: string | null) => {
    setSituation(id);
    try {
      if (id) localStorage.setItem("maatu-build-situation", id);
      else localStorage.removeItem("maatu-build-situation");
    } catch {}
  };
  function focusPicker() {
    if (sentinel.current && (sentinel.current.getBoundingClientRect().top < 0 || window.innerWidth < 760))
      sentinel.current.scrollIntoView({ block: "start", behavior: rm ? "auto" : "smooth" });
  }
  function chooseField(next: Slot) {
    setSelected(next);
    focusPicker();
  }
  function commit(next: LineSpec) {
    if (!fits(plang, fullChoice(next, gender))) return;
    voice.stop();
    setHistory((h) => [...h.slice(-19), { spec, situationId, field }]);
    setSpec(next);
  }
  function update(patch: Partial<ShapeChoice>) {
    commit({ ...c, ...patch });
  }
  function loadSpec(next: LineSpec) {
    commit(next);
    setSelected(slots(fullChoice(next, gender))[0]);
    focusPicker();
  }
  function undo() {
    const last = history.at(-1);
    if (!last) return;
    voice.stop();
    remember(last.situationId);
    setSpec(last.spec);
    setSelected(last.field);
    setHistory((h) => h.slice(0, -1));
  }
  function pickLang(next: PathLang) {
    voice.stop();
    setHistory([]);
    setFrench(next === "fr");
    if (next !== "fr") onLanguageChange(next);
    setSpec(asLanguage(spec, gender, next));
  }
  function pickSituation(id: string | null) {
    const s = situationById(id);
    const line = s?.lines.find((l) => fits(plang, fullChoice(l.c, gender)));
    loadSpec(line?.c ?? example("does"));
    remember(id);
  }
  const surprise = () => {
    const pool = (situation ? [situation] : SITUATIONS)
      .flatMap((s) => s.lines)
      .filter((l) => fits(plang, fullChoice(l.c, gender)));
    loadSpec(pool[Math.floor(Math.random() * pool.length)]?.c ?? example("does"));
  };
  const related = useMemo(() => {
    const seen = new Set([res?.sentence]);
    return relatedTo(c, situation)
      .map((r) => ({ ...r, res: buildLine(plang, fullChoice(r.c, gender)) }))
      .filter((r) => {
        if (!r.res?.sentence || seen.has(r.res.sentence)) return false;
        seen.add(r.res.sentence);
        return true;
      })
      .slice(0, 12);
  }, [c, gender, situation, plang, res]);
  const talk = useMemo(() => {
    const lines: Line[] = situation ? situation.lines : conversationAround(c);
    return lines.map((l) => ({ l, res: buildLine(plang, fullChoice(l.c, gender)) })).filter((x) => x.res?.sentence);
  }, [c, situation, plang, gender]);
  const ladder = view === "ladder" ? LADDER.map((w) => ({ w, r: buildPath(plang, { ...c, when: w }) })) : [];
  const people =
    view === "ladder"
      ? WHO_TILES.filter((t) => t.id !== "name").map((t) => ({
          t,
          r: buildPath(plang, { ...c, who: t.id, timeWord: false, question: false }),
        }))
      : [];
  const everyLang = view === "all" ? PATH_LANGS.map((l) => ({ l, r: buildPath(l.id, c) })) : [];
  const genderMatters =
    (plang === "hi" || plang === "fr") &&
    buildLine(plang, { ...c, gender: gender === "m" ? "f" : "m" })?.sentence !== res?.sentence;
  const toggle = (label: string, on: boolean, left: string, right: string, change: (value: boolean) => void) => (
    <div className="mt-switch" role="group" aria-label={label}>
      {[left, right].map((v, i) => (
        <button key={v} aria-pressed={on === !!i} onClick={() => change(!!i)}>
          {v}
        </button>
      ))}
    </div>
  );
  return (
    <div className="mt-lab">
      <header className="mt-start">
        <div>
          <MaatuArt id="hero" size={54} />
          <h1>Build a sentence</h1>
        </div>
        <label>
          Language
          <select value={plang} onChange={(e) => pickLang(e.target.value as PathLang)}>
            {PATH_LANGS.map((l) => (
              <option key={l.id} value={l.id}>
                {l.label}
              </option>
            ))}
          </select>
        </label>
        <label>
          Situation
          <select value={situationId ?? ""} onChange={(e) => pickSituation(e.target.value || null)}>
            <option value="">Free practice</option>
            {SITUATIONS.map((s) => (
              <option key={s.id} value={s.id}>
                {s.title}
              </option>
            ))}
          </select>
        </label>
      </header>
      <div className="mt-pattern">
        <label>
          Sentence pattern
          <select value={shape} onChange={(e) => loadSpec(example(e.target.value as ShapeId))}>
            {SHAPES.filter((s) => !french || ["does", "tell"].includes(s.id)).map((s) => (
              <option key={s.id} value={s.id}>
                {s.id === "does" ? "Action" : s.id === "tell" ? "Command" : s.id === "whQuestion" ? "Question word" : s.label}
              </option>
            ))}
          </select>
        </label>
        <button disabled={!history.length} onClick={undo}>
          <svg aria-hidden="true" width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round">
            <path d="M9 14 4 9l5-5" />
            <path d="M4 9h10a6 6 0 0 1 0 12h-3" />
          </svg>
          Undo
        </button>
        <button onClick={surprise}>Shuffle</button>
      </div>
      <div ref={sentinel} style={{ height: 1 }} />
      <div className="mt-work" style={{ "--tone": tones[field] } as React.CSSProperties}>
        <div className="mt-draft">
          <section className="mt-paper" data-stuck={stuck}>
            <div className="mt-paper-head">
              <b>
                {langInfo.label} · {langInfo.city}
              </b>
              <span>Tap to edit</span>
            </div>
            <div aria-live="polite" aria-atomic="true">
              <div className="mt-line">
                {res?.parts.map((p, i, parts) => {
                  const same = parts.filter((t) => t.role === p.role);
                  const target = slotFor(c, p.role, same.indexOf(p), same.length);
                  const mark = i === parts.length - 1 && res.sentence.endsWith("?") ? "?" : "";
                  const text = p.word + mark;
                  return target ? (
                    <button
                      key={i}
                      data-active={field === target}
                      style={{ "--word": tones[target] } as React.CSSProperties}
                      aria-label={"Edit " + labels[target] + ", " + text}
                      onClick={() => chooseField(target)}
                    >
                      {text}
                    </button>
                  ) : (
                    <span key={i}>{text}</span>
                  );
                })}
              </div>
              <p className="mt-translation">{res?.english}</p>
            </div>
            {res?.sentence && (
              <>
                <div className="mt-play">
                  <PlayButton voice={voice} text={res.sentence} lang={plang} big />
                  <PlayButton voice={voice} text={res.sentence} lang={plang} big slow ghost />
                  {plang !== "fr" && <SaveButton lang={plang} en={res.english} target={res.sentence} onChange={onSaved} />}
                  <CopyButton en={res.english} target={res.sentence} />
                  {onTalk && (
                    <button className="mt-chat" onClick={() => onTalk({ target: res.sentence, en: res.english }, french)}>
                      Say it to {plang === "fr" ? "Camille" : HOST[plang].name} ↗
                    </button>
                  )}
                </div>
                {voice.error && <p role="alert">{voice.error}</p>}
              </>
            )}
          </section>
          {res?.sentence && (
            <div className="mt-explain">
              <button aria-expanded={details} onClick={() => setDetails(!details)}>
                Pronunciation &amp; grammar {details ? "−" : "+"}
              </button>
              {details && (
                <div>
                  <strong>{res.say}</strong>
                  <p>{res.note}</p>
                  {HOW_TO_SAY[plang].map((row) => (
                    <p key={row.k}>
                      <b>{row.k}</b> · {row.v}
                    </p>
                  ))}
                </div>
              )}
            </div>
          )}
          <div className="mt-modes">
            {info.toggles.includes("negative") &&
              toggle("Meaning", c.negative, "Positive", "Negative", (negative) => update({ negative }))}
            {info.toggles.includes("question") &&
              toggle("Form", c.question, "Statement", "Question", (question) => update({ question }))}
            {info.toggles.includes("register") &&
              toggle("Register", !c.polite, "Polite", "Friendly", (friendly) => update({ polite: !friendly }))}
            {shape === "want" && toggle("Intent", !!c.need, "Want", "Need", (need) => update({ need }))}
            {shape === "whereIs" && toggle("Ownership", !!c.the, "Belongs to", "The", (the) => update({ the }))}
            {genderMatters && toggle("Speaker", gender === "f", "Man", "Woman", (f) => setGender(f ? "f" : "m"))}
          </div>
          <div className="mt-steps" role="group" aria-label="Sentence steps">
            {fields.map((key, i) => (
              <button
                key={key}
                style={{ "--word": tones[key] } as React.CSSProperties}
                aria-pressed={key === field}
                onClick={() => chooseField(key)}
              >
                <small>
                  {i + 1} · {labels[key]}
                </small>
                <b>{values[key]}</b>
              </button>
            ))}
          </div>
        </div>
        <section className="mt-editor">
          <div className="mt-editor-head">
            <h2>
              {labels[field]}{" "}
              <span>
                · {step + 1} of {fields.length}
              </span>
            </h2>
            <button onClick={() => chooseField(fields[(step + 1) % fields.length])}>
              {step === fields.length - 1 ? "Back to " : "Next · "}
              {labels[fields[(step + 1) % fields.length]]} →
            </button>
          </div>
          {unusual && (
            <p className="mt-hint" role="status">
              Unusual pairing. Try a word from Best matches for “{actionName(verb)}”.
            </p>
          )}
          <StepPicker
            key={plang + shape + field + situationId}
            field={field}
            lang={plang}
            c={c}
            preferred={sitWords}
            update={update}
          />
        </section>
      </div>
      {/* ................................................. say more: the lines around this one */}
      {related.length > 0 && (
        <div className="mt-5">
          <div className="mb-1.5 flex items-baseline justify-between gap-2">
            <span className="text-[9.5px] font-bold" style={{ color: LILAC, letterSpacing: 1.2 }}>
              SAY MORE
            </span>
            <span className="text-[11.5px]" style={{ color: C.faint }}>
              Lines that go with this one. Tap to make it yours.
            </span>
          </div>
          <div className="-mx-5 flex snap-x gap-2 overflow-x-auto px-5 pb-1.5 sm:mx-0 sm:px-0" style={{ scrollbarWidth: "none" }}>
            {related.map((r) => (
              <button
                key={r.label + r.res!.sentence}
                type="button"
                onClick={() => loadSpec(r.c)}
                className="flex w-[196px] flex-none snap-start flex-col gap-1 rounded-[14px] px-3 py-2.5 text-left focus-visible:outline focus-visible:outline-2"
                style={{ background: C.tar, border: `1px solid ${LINE}`, outlineColor: LILAC }}
              >
                <span className="text-[9.5px] font-bold" style={{ color: LILAC, letterSpacing: 1.1 }}>
                  {r.label.toUpperCase()}
                </span>
                <span className="text-[13.5px] font-semibold leading-snug" style={{ color: langInfo.accent, fontFamily: MONO }}>
                  {r.res!.sentence}
                </span>
                <span className="text-[11.5px] leading-snug" style={{ color: C.muted }}>
                  {r.res!.english}
                </span>
              </button>
            ))}
          </div>
        </div>
      )}

      {/* ................................................. the conversation */}
      {talk.length > 0 && (
        <section className="mt-3 rounded-[18px] p-3.5 sm:p-4" style={{ background: C.tar, border: `1px solid ${LINE}` }}>
          <div className="flex items-baseline justify-between gap-2">
            <span className="min-w-0">
              <span className="block text-[9.5px] font-bold" style={{ color: C.tube, letterSpacing: 1.2 }}>
                {situation ? `${situation.title.toUpperCase()}` : "A LITTLE CONVERSATION AROUND IT"}
              </span>
              <span className="block text-[13px] font-semibold" style={{ color: C.milk }}>
                {situation ? situation.blurb : "Someone asks, you answer, and it carries on."}
              </span>
            </span>
          </div>
          <ol className="mt-2.5 flex flex-col gap-1.5">
            {talk.map(({ l, res: r }, i) => {
              const mine = l.by === "you";
              const current = r!.sentence === res?.sentence;
              return (
                <li key={i} className={"flex items-center gap-2" + (mine ? " flex-row-reverse" : "")}>
                  <button
                    type="button"
                    onClick={() => loadSpec(l.c)}
                    aria-pressed={current}
                    className="min-w-0 max-w-[86%] rounded-[14px] px-3 py-2 text-left focus-visible:outline focus-visible:outline-2"
                    style={{
                      background: current ? `${langInfo.accent}22` : mine ? "rgba(191,239,219,0.07)" : C.base,
                      border: `1px solid ${current ? langInfo.accent : mine ? "rgba(191,239,219,0.22)" : LINE}`,
                      outlineColor: langInfo.accent,
                    }}
                  >
                    <span className="block text-[9.5px] font-bold" style={{ color: mine ? C.tube : C.mono, letterSpacing: 1.1 }}>
                      {mine ? "YOU" : (situation?.them ?? "FRIEND").toUpperCase()}
                    </span>
                    <span
                      className="block text-[14px] font-semibold leading-snug"
                      style={{ color: langInfo.accent, fontFamily: MONO }}
                    >
                      {r!.sentence}
                    </span>
                    <span className="block text-[11.5px] leading-snug" style={{ color: C.muted }}>
                      {r!.english}
                    </span>
                  </button>
                  <PlayButton voice={voice} text={r!.sentence} lang={plang} />
                </li>
              );
            })}
          </ol>
          {situation && plang === "fr" && talk.length < situation.lines.length && (
            <p className="mt-2 text-[11.5px]" style={{ color: C.faint }}>
              French has the everyday lines and the commands. The rest of this conversation is in the six Indian languages.
            </p>
          )}
        </section>
      )}

      {/* ................................................. see how it is built */}
      {shape === "does" && (
        <div className="mt-5 rounded-[18px] p-4 sm:p-5" style={{ background: C.tar, border: `1px solid ${LINE}` }}>
          <div className="text-[10.5px] font-bold" style={{ color: LILAC, letterSpacing: 1.3 }}>
            SEE HOW IT&apos;S BUILT
          </div>
          <div className="mt-2.5 flex flex-wrap gap-2" role="tablist" aria-label="How it is built">
            {(
              [
                { id: "ladder", label: "Change the time" },
                { id: "order", label: "Word order" },
                { id: "all", label: "Every language" },
                { id: "venn", label: "What they share" },
              ] as const
            ).map((t) => (
              <button
                key={t.id}
                type="button"
                role="tab"
                aria-selected={view === t.id}
                onClick={() => setView(t.id)}
                className="rounded-full px-3.5 py-1.5 text-[12.5px] font-semibold focus-visible:outline focus-visible:outline-2"
                style={{
                  background: view === t.id ? "rgba(245,194,255,0.16)" : C.base,
                  color: view === t.id ? LILAC : C.muted,
                  border: `1px solid ${view === t.id ? "rgba(245,194,255,0.5)" : LINE}`,
                  outlineColor: LILAC,
                }}
              >
                {t.label}
              </button>
            ))}
          </div>

          <div className="mt-4">
            {view === "ladder" && (
              <div>
                <p className="text-[12.5px]" style={{ color: C.muted }}>
                  The same sentence in all four times. Tap one to keep it; only the lit ending moves.
                </p>
                <div
                  className="-mx-5 mt-3 flex snap-x gap-2.5 overflow-x-auto px-5 pb-1 sm:mx-0 sm:grid sm:grid-cols-2 sm:px-0 lg:grid-cols-4"
                  style={{ scrollbarWidth: "none" }}
                >
                  {ladder.map(({ w, r }) => {
                    const t = WHEN_TILES.find((x) => x.id === w)!;
                    const on = when === w;
                    if (!r || r.unsupported) return null;
                    return (
                      <div
                        key={w}
                        className="w-[250px] flex-none snap-start rounded-[16px] p-3.5 sm:w-auto"
                        style={{
                          background: on ? "rgba(159,211,255,0.10)" : C.base,
                          border: `1px solid ${on ? "rgba(159,211,255,0.5)" : LINE}`,
                        }}
                      >
                        <button
                          type="button"
                          onClick={() => update({ when: w })}
                          className="w-full text-left focus-visible:outline focus-visible:outline-2"
                          style={{ outlineColor: SKY }}
                          aria-pressed={on}
                        >
                          <div
                            className="flex items-center gap-1.5 text-[10.5px] font-bold"
                            style={{ color: SKY, letterSpacing: 1.1 }}
                          >
                            <span aria-hidden="true">
                              <MaatuArt id={t.id} size={22} />
                            </span>{" "}
                            {t.en.toUpperCase()}
                          </div>
                          <div className="mt-1.5">
                            <Words parts={r.parts} size={15} />
                          </div>
                          <div className="mt-1 text-[12px]" style={{ color: C.muted }}>
                            {r.english}
                          </div>
                        </button>
                        <div className="mt-2">
                          <PlayButton voice={voice} text={r.sentence} lang={plang} />
                        </div>
                      </div>
                    );
                  })}
                </div>
                <div className="mt-4 rounded-[16px] p-3.5" style={{ background: C.base, border: `1px solid ${LINE}` }}>
                  <div className="text-[10.5px] font-bold" style={{ color: C.tube, letterSpacing: 1.1 }}>
                    SAME LINE, EVERY PERSON
                  </div>
                  <div className="mt-2 grid gap-x-5 sm:grid-cols-2">
                    {people.map(({ t, r }) => {
                      if (!r || r.unsupported) return null;
                      const on = who === t.id;
                      const short = r.parts.filter((p) => p.role !== "when");
                      return (
                        <div
                          key={t.id}
                          className="flex items-center gap-2.5 py-1.5"
                          style={{ borderTop: `1px solid ${LINE_SOFT}` }}
                        >
                          <button
                            type="button"
                            onClick={() => update({ who: t.id })}
                            aria-pressed={on}
                            className="flex min-w-0 flex-1 items-center gap-2.5 text-left focus-visible:outline focus-visible:outline-2"
                            style={{ outlineColor: C.tube }}
                          >
                            <span className="text-[18px]" aria-hidden="true">
                              <MaatuArt id={t.id} size={22} />
                            </span>
                            <span className="min-w-0">
                              <Words parts={short} size={14} />
                              <span className="block text-[11px]" style={{ color: on ? C.tube : C.faint }}>
                                {t.en}
                                {t.hint ? `, ${t.hint}` : ""}
                              </span>
                            </span>
                          </button>
                          <PlayButton voice={voice} text={r.sentence} lang={plang} />
                        </div>
                      );
                    })}
                  </div>
                  {plang === "ml" && (
                    <p className="mt-2 text-[12.5px] leading-relaxed" style={{ color: "rgba(255,179,92,0.92)" }}>
                      Look down the list: in Malayalam the action word never changes. Only the person at the front does.
                    </p>
                  )}
                </div>
              </div>
            )}
            {view === "order" && res && !res.unsupported && (
              <div>
                <OrderMap en={res.enParts} target={res.parts} langLabel={langInfo.label} />
                <p className="mt-2 text-[12.5px] leading-relaxed" style={{ color: C.muted }}>
                  {plang === "fr"
                    ? "French keeps the English order: who, action, what. The lines run straight down."
                    : `${langInfo.label} moves the action to the very end. Follow the orange line: it always crosses over.`}
                </p>
              </div>
            )}
            {view === "all" && (
              <div className="flex flex-col gap-2">
                {everyLang.map(({ l, r }) => (
                  <div
                    key={l.id}
                    className="flex items-center gap-3 rounded-[14px] px-3.5 py-3"
                    style={{
                      background: l.id === plang ? "rgba(255,179,92,0.08)" : C.base,
                      border: `1px solid ${l.id === plang ? "rgba(255,179,92,0.36)" : LINE_SOFT}`,
                    }}
                  >
                    <span className="w-[86px] flex-none text-[12px] font-semibold" style={{ color: C.muted }}>
                      {l.label}
                    </span>
                    <span className="min-w-0 flex-1">
                      {r?.unsupported ? (
                        <span className="text-[12px]" style={{ color: C.faint }}>
                          not in the French set yet
                        </span>
                      ) : (
                        r && <Words parts={r.parts} size={15} />
                      )}
                    </span>
                    {r && !r.unsupported && <PlayButton voice={voice} text={r.sentence} lang={l.id} />}
                  </div>
                ))}
                <p className="mt-1 text-[12.5px]" style={{ color: C.muted }}>
                  Same colours, same jobs. Kannada, Hindi, Tamil, Malayalam, Telugu and Bengali park the action at the end; French
                  keeps it in the middle like English.
                </p>
              </div>
            )}
            {view === "venn" && <Venn />}
          </div>
        </div>
      )}
      {shape !== "does" && res && !res.unsupported && (
        <p className="mt-5 text-[12.5px] leading-relaxed" style={{ color: C.muted }}>
          {shapeById(shape).blurb}
        </p>
      )}
    </div>
  );
}
