import { type Judgment, words } from "./assessment";
import { verbById, objectById, verbForm, type PersonId, type Tense } from "./grammar";
import { buildLine, fullChoice } from "./related";
import type { Lang } from "./maatu-design";

// Restrict deterministic checks to complete, unambiguous builder examples.
// In these short Bengali clauses, the subject determines the verb ending.
// Keep the intended object, tense and voice. Abstain on ambiguous spellings.
const subjects: Record<string, PersonId> = { ami: "i", amra: "we", apni: "youp", tumi: "you" };
const pairs: Record<string, string[]> = {
  play: ["piano", "guitar", "violin", "tabla"],
  eat: ["rice"],
  drink: ["tea", "water"],
  read: ["book"],
};
export function referenceVerdict(lang: Lang, text: string): Judgment | undefined {
  if (lang !== "bn" || /[?]/.test(text)) return;
  const w = words(text);
  if (w.length !== 3 || !Object.hasOwn(subjects, w[0])) return;
  const who = subjects[w[0]];
  for (const [verb, objects] of Object.entries(pairs)) {
    const object = objects.find((id) => objectById(id)?.bn === w[1]);
    const v = verbById(verb);
    if (!object || !v) continue;
    const tenses: Tense[] = ["present", "cont", "past", "future"];
    const possible = tenses.filter((when) => Object.values(subjects).some((p) => verbForm("bn", v, p, when).word === w[2]));
    if (possible.length !== 1) return;
    const when = possible[0];
    const expected = verbForm("bn", v, who, when).word;
    const line = buildLine(lang, fullChoice({ shape: "does", who, verb, object, when, timeWord: false }, "m"));
    if (!line || words(line.sentence).join(" ") !== [w[0], w[1], expected].join(" ")) return;
    const ok = expected === w[2];
    return {
      kind: ok ? "correct" : "correction",
      fixed: line.sentence,
      english: line.english,
      slips: ok ? [] : [{ type: "agreement", was: w[2], now: expected }],
      note: "With “" + w[0] + "”, the " + (when === "cont" ? "ongoing" : when) + " form is “" + expected + "”.",
    };
  }
}
