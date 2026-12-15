"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { apiFetch } from "@/lib/api";
import { getPrefs } from "@/lib/conversation";
import type { Gender } from "@/lib/grammar";
import type { Lang } from "@/lib/maatu-design";
import { clock, type Attempt } from "@/lib/turns";
import {
  compareWords,
  priority,
  repeatTarget,
  shouldCoach,
  summarize,
  type Card,
  type Judgment,
  type Summary,
} from "@/lib/assessment";
import { SaveButton, useSpeaker } from "./studio-bits";

// A short history on screen, full call totals in memory. A reconnect starts
// another book. Sealing allows outstanding checks to finish in the debrief.
function newBook() {
  return { rows: [] as Card[], abort: new AbortController(), queue: Promise.resolve(), sealed: false };
}
export function useLiveCoach(lang: Lang, gender: Gender, scene: string | null, enabled: boolean, practice?: string) {
  const [cards, setCards] = useState<Card[]>([]);
  const book = useRef(newBook());
  const reset = useCallback(() => {
    book.current.abort.abort();
    book.current = newBook();
    setCards([]);
  }, []);
  useEffect(() => {
    if (book.current.abort.signal.aborted) book.current = newBook();
    return () => {
      if (!book.current.sealed) book.current.abort.abort();
    };
  }, []);
  const push = useCallback(
    (turn: Attempt) => {
      const current = book.current;
      if (!enabled || current.sealed || !shouldCoach(turn.text)) return;
      const target = repeatTarget(turn.prompt, practice);
      const formal = getPrefs().formal;
      const card: Card = { id: turn.turn, at: turn.at, heard: turn.text, state: "thinking" };
      const publish = () => {
        if (!current.sealed && !current.abort.signal.aborted) setCards([...current.rows]);
      };
      current.rows.unshift(card);
      publish();
      current.queue = current.queue.then(async () => {
        if (current.abort.signal.aborted) return;
        try {
          const res = await apiFetch("/api/coach-live", {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            signal: AbortSignal.any([current.abort.signal, AbortSignal.timeout(14000)]),
            body: JSON.stringify({ formal, lang, gender, scene, text: turn.text, previous: turn.prompt }),
          });
          if (!res.ok) throw Error();
          const data: Judgment = await res.json();
          if (!data.kind) throw Error();
          const match =
            target && (data.kind === "correct" || data.kind === "correction") ? compareWords(turn.text, target) : undefined;
          Object.assign(card, data, { state: "done", match });
        } catch {
          card.state = "failed";
        }
        publish();
      });
    },
    [lang, gender, scene, enabled, practice],
  );
  const finish = useCallback(async () => {
    const current = book.current;
    current.sealed = true;
    const timer = setTimeout(() => current.abort.abort(), 14500);
    try {
      await current.queue;
    } finally {
      clearTimeout(timer);
    }
    return summarize(current.rows.map((c) => (c.state === "thinking" ? { ...c, state: "failed" as const } : c)));
  }, []);
  return { cards, summary: summarize(cards), push, reset, finish };
}
type Coach = ReturnType<typeof useLiveCoach>;

export function ScoreSummary({ scores: s, final = false }: { scores: Summary; final?: boolean }) {
  return (
    <div className="qc-summary">
      <div className="qc-heading">
        <b>{final ? "Call review" : "Quiet coach"}</b>
        <span>{s.pending ? "Checking…" : s.spoken === 0 ? (final ? "No grades" : "Listening") : s.spoken + " assessed"}</span>
      </div>
      <div className="qc-metrics">
        <div>
          <span>Grammar</span>
          <strong>
            {s.grammar === null ? (s.spoken ? s.correct + " / " + s.spoken : final ? "Ungraded" : "Waiting") : s.grammar + "%"}
          </strong>
          <small>{s.grammar === null ? "Rate after 3 replies" : s.correct + " of " + s.spoken + " correct"}</small>
        </div>
        <div>
          <span>Word match</span>
          <strong>{s.match === null ? "Practice only" : s.match + "%"}</strong>
          <small>
            {s.match === null
              ? "Repeat a set phrase"
              : s.edits +
                (s.edits === 1 ? " word edit · " : " word edits · ") +
                s.drills +
                (s.drills === 1 ? " drill" : " drills")}
          </small>
        </div>
      </div>
      <details>
        <summary>How scoring works{s.excluded > 0 ? " · " + s.excluded + " ungraded" : ""}</summary>
        <p>
          Grammar is the share of clear, complete replies with no detected grammar error. It’s an estimate based on captions.
          English, mixed or unclear replies and style suggestions don’t affect it. Controls and single words are skipped.
        </p>
        <p>
          Word match compares your transcript with a phrase supplied before you spoke. Each missing, added or changed word costs
          one edit. The percentage uses the longer word count for each drill. It doesn’t measure your accent.
        </p>
      </details>
    </div>
  );
}

export function CoachBadge({ coach, onClick, open }: { coach: Coach; onClick: () => void; open: boolean }) {
  const corrections = coach.cards.filter((c) => c.kind === "correction").length;
  return (
    <button type="button" aria-expanded={open} onClick={onClick} className="qc-badge">
      {open ? "Close" : "Coach" + (corrections ? " · " + corrections : "")}
    </button>
  );
}

function Advice({
  card: c,
  lang,
  hear,
  active,
}: {
  card: Card;
  lang: Lang;
  hear: (text: string) => void;
  active: string | null;
}) {
  if (c.state === "thinking") return <p role="status">Checking this reply…</p>;
  if (c.state === "failed") return <p>Feedback unavailable. No grade recorded.</p>;
  if (c.kind === "uncertain") return <p>Not enough context for a reliable correction. No grade recorded.</p>;
  const translation = c.kind === "translation";
  return (
    <>
      {c.slips?.map((s, i) => (
        <p className="qc-change" key={i}>
          <small>{s.type.replace("-", " ")}</small> <del>{s.was}</del> → <b>{s.now}</b>
        </p>
      ))}
      {c.fixed && (
        <div className="qc-sample">
          <strong>{c.fixed}</strong>
          <div>
            <button type="button" onClick={() => hear(c.fixed!)}>
              {active === c.fixed ? "Stop" : "▷ Hear"}
            </button>
            {c.english && <SaveButton lang={lang} target={c.fixed} en={c.english} />}
          </div>
        </div>
      )}
      {!translation && c.english && <p>{c.english}</p>}
      {c.note && <p>{c.note}</p>}
      {c.match && (
        <div className="qc-match">
          <b>Practice phrase</b> · {c.match.target}
          <p>{c.match.missing.length ? "Expected · " + c.match.missing.join(", ") : ""}</p>
          <p>{c.match.extra.length ? "Heard instead · " + c.match.extra.join(", ") : ""}</p>
          {!c.match.edits && <p>Exact word match</p>}
        </div>
      )}
    </>
  );
}
function label(c: Card) {
  if (c.state === "thinking") return "Checking";
  if (c.state === "failed" || c.kind === "uncertain") return "Ungraded";
  return c.kind === "translation"
    ? "Translation"
    : c.kind === "mixed"
      ? "Suggestion"
      : c.kind === "correct"
        ? "Looks good"
        : "Try again";
}
export function CoachRail({ coach, lang, name }: { coach: Coach; lang: Lang; name: string; compact?: boolean }) {
  const speaker = useSpeaker(lang, () => {}, 0.82);
  const active = speaker.playing ?? speaker.loading;
  const hear = (text: string) => (active === text ? speaker.stop() : void speaker.speak(text));
  const [filter, select] = useState<"all" | "fixes" | "phrases">("all");
  const [limit, more] = useState(10);
  const focus = priority(coach.cards);
  const recent = coach.cards.filter(
    (c) => filter === "all" || (filter === "fixes" ? c.kind === "correction" : c.kind === "translation" || c.kind === "mixed"),
  );
  const lead = recent.find((c) => c.state === "done" && c.kind !== "uncertain");
  const featured = filter === "all" && focus && lead !== focus ? focus : undefined;
  const entries = recent.filter((c) => c !== featured);
  return (
    <aside className="qc-rail" aria-label="Conversation feedback">
      <ScoreSummary scores={coach.summary} />
      {speaker.error && <p role="alert">{speaker.error}</p>}
      {coach.cards.length > 0 && (
        <div className="qc-filters" role="group" aria-label="Filter feedback">
          {(["all", "fixes", "phrases"] as const).map((k) => (
            <button
              key={k}
              aria-pressed={filter === k}
              onClick={() => {
                select(k);
                more(10);
              }}
            >
              {k === "all" ? "All replies" : k === "fixes" ? "Corrections" : "Phrases"}
            </button>
          ))}
        </div>
      )}
      <div className="qc-log">
        {featured && (
          <details className="qc-focus" key={"f" + featured.id}>
            <summary>
              Practise next · {featured.slips?.[0]?.type.replace("-", " ")} <span>{clock(featured.at)}</span>
            </summary>
            <p>{featured.heard}</p>
            <Advice card={featured} lang={lang} active={active} hear={hear} />
          </details>
        )}
        {!recent.length && (
          <p>
            {!coach.cards.length
              ? "Finish a reply to " + name + ". Feedback appears here after the speaker changes."
              : filter === "fixes"
                ? "No grammar corrections yet."
                : "Translations and alternative phrases will appear here."}
          </p>
        )}
        {entries.slice(0, limit).map((c) => (
          <details key={c.id + (c === lead ? "-latest" : "")} open={c === lead} className="qc-row" data-kind={c.kind}>
            <summary>
              <span>
                <b>{label(c)}</b>
                <time>{clock(c.at)}</time>
              </span>
              <span>{c.heard}</span>
            </summary>
            <Advice card={c} lang={lang} active={active} hear={hear} />
          </details>
        ))}
        {entries.length > limit && (
          <button className="qc-badge" onClick={() => more((n) => n + 10)}>
            Earlier replies
          </button>
        )}
      </div>
    </aside>
  );
}
