// One row per floor exchange. Segment IDs dedupe network replay, never retries.
export type Line = { who: "character" | "learner"; text: string; at?: number };
export type Attempt = { text: string; prompt: string; at: number; turn: number };
export function isControl(s: string) {
  const line = s
    .toLowerCase()
    .trim()
    .replace(/[.!?,।]+/g, "")
    .replace(/\s+/g, " ");
  return (
    /^(?:(?:could|can|would|will) you |please )?(?:please )?(?:speak|say (?:it|that|this)|talk|go|repeat (?:it|that)) (?:a (?:little |tiny )?bit |a little |more )?(?:slower|slowly|faster|in english|again)(?: please)?$/.test(
      line,
    ) ||
    /^(?:(?:could|can|would|will) you )?(?:please )?(?:slow down|wait|hold on|stop|one (?:second|moment)|normal (?:pace|speed)|repeat(?: that| it)?|say that again|give me a moment)(?: please)?$/.test(
      line,
    )
  );
}
export function isFiller(s: string) {
  return s
    .trim()
    .split(/[,.!?\s]+/)
    .every((w) => !w || /^(?:u+m+|u+h+|a+h+|h+m+|er+m*|huh|euh+)$/i.test(w));
}

// Ignore ASR sentence stops at an obvious split, without replacing any words.
export function joinSpeech(left: string, right: string) {
  const a = left.trim(),
    b = right.trim();
  if (!a) return b;
  const fragment =
    /\b(?:at|in|a|an|the|from|with|to|my|our|i|and|because|opposite|for|on|near|of)$/i.test(a.replace(/[.।]$/, "")) ||
    (/(?:^|\s)(?:a|an|the|my|our) \S+[.।]$/i.test(a) && /^[a-z]/.test(b));
  return (fragment ? a.replace(/[.।]$/, "") : a) + (b.match(/^[.,!?।]/) ? "" : " ") + b;
}
export class TurnLog {
  readonly lines: Line[] = [];
  readonly raw: Line[] = [];
  private seen = new Set<string>();
  private pending = false;
  private turn = 0;
  constructor(private onAttempt: (a: Attempt) => void) {}
  flush() {
    if (!this.pending) return;
    this.pending = false;
    const last = this.lines.at(-1)!;
    const previous = this.lines.at(-2);
    if (last.who !== "learner" || last.text.includes("Romanization unavailable")) return;
    this.onAttempt({
      text: last.text,
      prompt: previous?.who === "character" ? previous.text : "",
      at: last.at ?? 0,
      turn: ++this.turn,
    });
  }
  has(id: string) {
    return !!id && this.seen.has(id);
  }
  add(who: Line["who"], id: string, text: string, raw: string, at: number) {
    if (!raw.trim() || this.has(id)) return false;
    if (id) this.seen.add(id);
    const last = this.lines.at(-1);
    const merge =
      last?.who === who &&
      (who === "character" || (this.pending && !isControl(text) && !isControl(last.text))) &&
      last.text.length + text.length < 1900 &&
      this.raw.at(-1)!.text.length + raw.length < 1900;
    if (!merge) {
      this.flush();
      this.lines.push({ who, text, at });
      this.raw.push({ who, text: raw, at });
    } else {
      this.lines[this.lines.length - 1] = { ...last, text: joinSpeech(last.text, text) };
      const old = this.raw.at(-1)!;
      this.raw[this.raw.length - 1] = { ...old, text: old.text + " " + raw };
    }
    this.pending = who === "learner";
    return true;
  }
}
export function withCaption(lines: Line[], partial: Line | null) {
  if (!partial) return lines;
  const last = lines.at(-1);
  return last && last.who === partial.who && !isControl(last.text) && !isControl(partial.text)
    ? [...lines.slice(0, -1), { ...last, text: joinSpeech(last.text, partial.text) }]
    : [...lines, partial];
}
export function clock(seconds: number) {
  return Math.floor(seconds / 60) + ":" + String(Math.floor(seconds % 60)).padStart(2, "0");
}
