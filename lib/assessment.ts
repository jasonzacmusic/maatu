// Transcript evidence only. Neither a proficiency rank nor an acoustic assessment.
import { isControl, isFiller } from "./turns";
export type Slip = { type: string; was: string; now: string };
export type Judgment = {
  kind: "translation" | "uncertain" | "mixed" | "correct" | "correction";
  fixed: string;
  english: string;
  note: string;
  slips: Slip[];
};
export type Match = { target: string; edits: number; length: number; missing: string[]; extra: string[] };
export type Card = Partial<Judgment> & {
  id: number;
  at: number;
  heard: string;
  state: "thinking" | "failed" | "done";
  match?: Match;
};
export function words(s: string) {
  return (
    s
      .normalize("NFKC")
      .toLowerCase()
      .replace(/['’]/g, "")
      .match(/[\p{L}\p{M}\p{N}]+/gu) ?? []
  );
}
const contains = (text: string, s: string) =>
  !!words(s).length && (" " + words(text).join(" ") + " ").includes(" " + words(s).join(" ") + " ");
export function repeatTarget(prompt: string, practice?: string) {
  // Free conversation has no independent answer key. Only compare against an
  // explicit drill cue, or a Build line actually present in the tutor prompt.
  if (practice && contains(prompt, practice) && /\b(?:repeat|say|try|your turn|practise|practice|after me)\b/i.test(prompt))
    return practice;
  const quoted = prompt.match(/\b(?:repeat(?: after me)?|say|try saying|now try)\s*[:.,]?\s*["“]([^"”]{2,180})["”]/i);
  if (quoted) return quoted[1];
  // Transcribed audio often lacks quotation marks. Require a final, explicit
  // repeat cue with a delimiter and no trailing sentence or question.
  const spoken = prompt.trim().match(/\brepeat after me\s*[:,.]\s*([^.!?,:;"“”]{2,180})[.!]?$/i)?.[1];
  return spoken && words(spoken).length >= 2 ? spoken.trim() : undefined;
}
export function compareWords(heard: string, target: string): Match | undefined {
  const a = words(heard),
    b = words(target);
  if (!a.length || !b.length || a.length > 120 || b.length > 120) return;
  // Word edit distance with traceback. Preserve numbers, negation, aspirates
  // and doubled consonants. A token can satisfy at most one target position.
  const d = Array.from({ length: a.length + 1 }, (_, i) => Array.from({ length: b.length + 1 }, (_, j) => i + j));
  for (let i = 1; i <= a.length; i++)
    for (let j = 1; j <= b.length; j++) {
      d[i][j] = a[i - 1] === b[j - 1] ? d[i - 1][j - 1] : 1 + Math.min(d[i - 1][j], d[i][j - 1], d[i - 1][j - 1]);
    }
  let i = a.length,
    j = b.length;
  const missing: string[] = [],
    extra: string[] = [];
  while (i || j) {
    if (i && j && a[i - 1] === b[j - 1]) {
      i--;
      j--;
    } else if (i && j && d[i][j] === d[i - 1][j - 1] + 1) {
      missing.unshift(b[--j]);
      extra.unshift(a[--i]);
    } else if (i && d[i][j] === d[i - 1][j] + 1) extra.unshift(a[--i]);
    else missing.unshift(b[--j]);
  }
  return { target, edits: d[a.length][b.length], length: Math.max(a.length, b.length), missing, extra };
}
export function shouldCoach(text: string) {
  return !isControl(text) && !isFiller(text) && words(text).length >= 2 && !text.includes("Romanization unavailable");
}
const tags = new Set([
  "tense",
  "gender",
  "verb",
  "word-order",
  "missing-word",
  "ending",
  "word-choice",
  "politeness",
  "agreement",
  "negation",
  "case",
]);
const grammarTags = new Set([...tags].filter((t) => !["word-choice", "politeness"].includes(t)));
export function judge(heard: string, raw: Record<string, unknown>): Judgment {
  const empty: Judgment = { kind: "uncertain", fixed: "", english: "", note: "", slips: [] };
  const clean = (v: unknown) => (typeof v === "string" ? v.trim().slice(0, 700) : "");
  const fixed = clean(raw.fixed),
    english = clean(raw.english),
    note = clean(raw.note);
  if (!shouldCoach(heard) || words(heard).length < 2 || !fixed || !english || raw.complete !== true || raw.confidence !== "high")
    return empty;
  if (raw.heard_as === "english") return { kind: "translation", fixed, english: heard, note: "", slips: [] };
  if (raw.heard_as === "mixed") return { kind: "mixed", fixed, english, note, slips: [] };
  // A confident but contradictory language label is not enough to grade.
  if (/^(?:i am|i'm|i was|we are|can you|could you|how do i|where is|what is|i would like|i want to)\b/i.test(heard.trim()))
    return empty;
  const evidence = clean(raw.evidence);
  if (
    raw.heard_as !== "target" ||
    !contains(heard, evidence) ||
    !words(evidence).some((w) => /\p{L}/u.test(w)) ||
    !Array.isArray(raw.slips) ||
    typeof raw.ok !== "boolean"
  )
    return empty;
  const slips: Slip[] = [];
  for (const s of raw.slips) {
    const type = clean(s?.type),
      was = clean(s?.was),
      now = clean(s?.now);
    if (!tags.has(type) || !contains(heard, was) || !contains(fixed, now) || words(was).join(" ") === words(now).join(" "))
      return empty;
    slips.push({ type, was, now });
  }
  if (raw.ok && !slips.length && words(fixed).join(" ") === words(heard).join(" "))
    return { kind: "correct", fixed, english, slips, note };
  if (!raw.ok && slips.length && slips.length <= 2 && note) {
    return { kind: slips.some((s) => grammarTags.has(s.type)) ? "correction" : "mixed", fixed, english, slips, note };
  }
  return empty;
}
export function summarize(cards: Card[]) {
  const scored = cards.filter((c) => c.state === "done" && (c.kind === "correct" || c.kind === "correction"));
  const correct = scored.filter((c) => c.kind === "correct").length;
  const matches = cards.flatMap((c) => (c.match ? [c.match] : []));
  const sum = (field: "length" | "edits") => matches.reduce((a, b) => a + b[field], 0);
  const pending = cards.filter((c) => c.state === "thinking").length;
  const excluded = cards.length - scored.length - pending;
  return {
    spoken: scored.length,
    correct,
    excluded,
    pending,
    grammar: scored.length >= 3 ? Math.round((100 * correct) / scored.length) : null,
    match: matches.length ? Math.round(100 * (1 - sum("edits") / sum("length"))) : null,
    drills: matches.length,
    edits: sum("edits"),
    length: sum("length"),
  };
}
export type Summary = ReturnType<typeof summarize>;
export function priority(cards: Card[]) {
  const corrections = cards.filter((c) => c.kind === "correction");
  const count = new Map<string, number>();
  for (const c of corrections) for (const t of new Set(c.slips?.map((s) => s.type))) count.set(t, (count.get(t) ?? 0) + 1);
  const rank = (c: Card) => Math.max(0, ...(c.slips ?? []).map((s) => count.get(s.type) ?? 0));
  return corrections.sort((a, b) => rank(b) - rank(a) || b.id - a.id)[0];
}
