// Offline regression suite. No network, microphone or model calls.
import assert from "node:assert/strict";
import { TurnLog, withCaption, isControl, clock, type Attempt } from "../lib/turns";
import { judge, compareWords, priority, repeatTarget, shouldCoach, summarize, type Card } from "../lib/assessment";
import { referenceVerdict } from "../lib/coach-reference";
import { verbById, verbForm, type PersonId, type Tense } from "../lib/grammar";

const events: Attempt[] = [];
const log = new TurnLog((a) => events.push(a));
log.add("character", "c1", "Where are you?", "Where are you?", 0);
for (const [i, s] of ["I am currently at", "a sweet.", "shop.", "Opposite a music school."].entries()) {
  assert(log.add("learner", "l" + i, s, s, 4 + i));
  assert(!log.add("learner", "l" + i, s, s, 4 + i));
}
assert.equal(events.length, 0);
assert.equal(log.lines.length, 2);
assert.equal(log.lines[1].text, "I am currently at a sweet shop. Opposite a music school.");
assert.equal(log.raw[1].text, "I am currently at a sweet. shop. Opposite a music school.");
assert.equal(log.lines[1].at, 4);
log.add("character", "c2", "Got it!", "Got it!", 12);
assert.equal(events.length, 1);
assert.equal(events[0].prompt, "Where are you?");
const control = "Can you say it a bit slower?";
assert(isControl(control));
log.add("learner", "l4", control, control, 14);
log.add("character", "c3", "Say it again.", "Say it again.", 15);
assert.equal(events.filter((e) => shouldCoach(e.text)).length, 1);
for (const s of [
  "shop.",
  "um umm...",
  "slow down",
  "Can you repeat that?",
  "Could you please speak more slowly?",
  "Please say that again.",
])
  assert(!shouldCoach(s), s);
assert(shouldCoach("Can you speak Bengali?"));
for (let i = 0; i < 2; i++) {
  log.add("learner", "retry" + i, "ami cha khai", "ami cha khai", 16 + i * 4);
  if (i === 0) log.add("character", "c4", "again", "again", 18);
}
log.flush();
log.flush();
assert.equal(events.filter((e) => e.text === "ami cha khai").length, 2);
assert.equal(log.raw.length, log.lines.length);
assert.equal(clock(74), "1:14");
assert.equal(withCaption(log.lines, { who: "learner", text: "na" }).at(-1)!.text, "ami cha khai na");
assert.equal(log.lines.at(-1)!.text, "ami cha khai");

const base = {
  complete: true,
  confidence: "high",
  ok: true,
  heard_as: "target",
  evidence: "ami",
  english: "I drink tea",
  fixed: "ami cha khai",
  note: "With ami use khai",
  slips: [],
};
const correction = { ...base, ok: false, slips: [{ type: "agreement", was: "khao", now: "khai" }] };
assert.equal(judge("ami cha khao", correction).kind, "correction");
assert.equal(judge("ami cha khai", base).kind, "correct");
for (const patch of [
  { confidence: "low" },
  { fixed: "ami jol khai" },
  { complete: false },
  { ok: "false" },
  { ok: false },
  { evidence: "tumi" },
  { heard_as: "unknown" },
  { slips: correction.slips },
])
  assert.equal(judge("ami cha khai", { ...base, ...patch }).kind, "uncertain");
assert.equal(judge("ami cha khai", correction).kind, "uncertain");
assert.equal(judge("shop.", { ...base, heard_as: "english" }).kind, "uncertain");
const english = judge(events[0].text, { ...correction, heard_as: "english", fixed: "ami mishtir dokane achhi" });
assert.equal(english.kind, "translation");
assert.equal(english.english, events[0].text);
assert.deepEqual(english.slips, []);
assert.equal(judge("ami at home", { ...base, heard_as: "mixed" }).kind, "mixed");
assert.equal(judge("I am at home", { ...base, evidence: "home", fixed: "I am at home" }).kind, "uncertain");
assert.equal(repeatTarget("Okay. Repeat after me, ami cha khai."), "ami cha khai");
assert.equal(repeatTarget("Repeat after me, is that clear?"), undefined);
assert.equal(repeatTarget("What did you do today?", "ami piano bajai"), undefined);
assert.equal(repeatTarget("Repeat after me: “ami cha khai”"), "ami cha khai");
assert.equal(repeatTarget("Try ami cha khai.", "ami cha khai"), "ami cha khai");
for (const [a, b, n] of [
  ["ami cha khai!", "AMI cha khai", 0],
  ["ami cha khai", "ami cha khai na", 1],
  ["ami ami jai", "ami jai", 1],
  ["ami jai", "jai ami", 2],
  ["10 taka", "100 taka", 1],
  ["kal", "khal", 1],
  ["amar boi", "amar-boi", 0],
] as const)
  assert.equal(compareWords(a, b)?.edits, n, a);
const cards: Card[] = Array.from({ length: 40 }, (_, i) => ({
  id: i,
  at: i,
  heard: "ami cha khai",
  state: "done",
  kind: i < 10 ? "correction" : "correct",
  slips: i < 10 ? correction.slips : [],
}));
assert.equal(summarize(cards.slice(10, 11)).grammar, null);
assert.equal(summarize(cards.slice(10, 12)).grammar, null);
assert.equal(summarize(cards).grammar, 75);
assert.equal(summarize(cards).match, null);
cards.push({ id: 40, at: 50, heard: "english", state: "done", ...english });
cards.push({ id: 41, at: 53, heard: "unreliable", state: "failed" });
cards.push({ id: 42, at: 56, heard: "unclear", kind: "uncertain", state: "done" });
cards.push({ id: 43, at: 58, heard: "hi", kind: "mixed", state: "done" });
assert.equal(summarize(cards).excluded, 4);
assert.equal(summarize(cards).grammar, 75);
cards[0].match = compareWords("ami cha khai", "ami cha khai na");
cards[1].match = compareWords("ami jai", "ami jai");
assert.equal(summarize(cards).match, 83);
assert.equal(priority(cards)?.id, 9);
let n = 0;
for (const [actor, p] of Object.entries({ ami: "i", tumi: "you", apni: "youp", amra: "we" })) {
  for (const [id, obj] of [
    ["drink", "cha"],
    ["eat", "bhaat"],
    ["play", "piano"],
    ["read", "boi"],
  ]) {
    for (const tense of ["present", "cont", "past", "future"] as Tense[]) {
      for (const person of ["i", "you", "youp"] as PersonId[]) {
        const word = verbForm("bn", verbById(id)!, person, tense).word;
        const expected = verbForm("bn", verbById(id)!, p as PersonId, tense).word;
        const heard = [actor, obj, word].join(" ");
        const result = referenceVerdict("bn", heard);
        assert.equal(result?.kind, expected === word ? "correct" : "correction", heard);
        assert.equal(result?.fixed, [actor, obj, expected].join(" "));
        n++;
      }
    }
  }
}
console.log(
  "Turn merging, retry logging, control exclusion, independent word alignment, confidence, full-call totals and",
  n,
  "Bengali agreement checks passed.",
);
