import {callOptions} from "../lib/conversation";
import assert from "node:assert/strict";
import { example, fits, changeAction, slots, asLanguage } from "../lib/builder";
import {
  DECKS,
  PERSON_ORDER,
  VERBS,
  TENSES,
  OBJECTS,
  ADJECTIVES,
  FRAMES,
  COMMANDS,
  verbForm,
  referenceCompact,
} from "../lib/grammar";
import { SCENES, composeNumber } from "../lib/playbooks";
import { buildLine, fullChoice } from "../lib/related";
import { SHAPES } from "../lib/shapes";
import { PATH_LANGS, VERB_TILES } from "../lib/sentence-path";
import { firstWords } from "../lib/site";
import type { LineSpec } from "../lib/situations";

const bn = (s: LineSpec) => buildLine("bn", fullChoice(s, "m"))!.sentence;
const golden: [LineSpec, string][] = [
  [example("does"), "ami roj piano bajai"],
  [{ shape: "does", who: "youp", verb: "drink", object: "tea", question: true, when: "future" }, "apni ki cha khaben?"],
  [{ shape: "does", who: "you", verb: "drink", object: "tea", question: true, when: "future" }, "tumi ki cha khabe?"],
  [{ shape: "does", who: "i", verb: "go", when: "past", negative: true }, "ami jaini"],
  [{ shape: "does", verb: "eat", when: "must" }, "amake khete hobe"],
  [example("thereIs"), "dudh ki achhe?"],
  [example("tell"), "ekhane thamun"],
  [example("like"), "amar ei gaan bhalo lage"],
  [example("feel"), "amar jor achhe"],
  [example("whQuestion"), "apni kothay jachchhen?"],
  [example("goingTo"), "ami shobji kinte bajare jachchhi"],
  [{ shape: "request", object: "rice", quant: "onekilo" }, "ek kilo chal din"],
  [{ shape: "want", object: "water", need: true }, "amar jol dorkar"],
  [{ shape: "have", who: "name", name: "Riya", object: "book" }, "Riyar kachhe boi achhe"],
];
for (const [s, w] of golden) assert.equal(bn(s), w);
assert.equal(firstWords("bn").length, 8);
for (const row of [
  ...OBJECTS,
  ...Object.values(DECKS).flat(),
  ...FRAMES,
  ...SCENES.flatMap((s) => s.beats.flatMap((b) => b.lines)),
])
  assert.ok(row.bn?.trim(), row.en);
for (const a of ADJECTIVES) assert.ok(a.bn.attr && a.bn.pred);
for (const c of COMMANDS) assert.equal(c.bn.length, 2);
for (let i = 1; i <= 100; i++) assert.ok(composeNumber("bn", i));
assert.equal(composeNumber("bn", 42), "biyallish");
assert.equal(composeNumber("bn", 99), "niranobboi");
assert.ok(!referenceCompact("bn").includes("undefined"));

let forms = 0,
  actions = 0;
for (const v of VERBS)
  for (const p of PERSON_ORDER)
    for (const t of TENSES)
      for (const neg of [true, false]) {
        const f = verbForm("bn", v, p, t.id, neg);
        assert.ok(f.word && !/undefined|null/.test(f.word), v.id);
        forms++;
      }
const start = fullChoice(example("does"), "m");
assert.deepEqual(slots({ ...start, shape: "have", object: "fever" }), ["who", "object"]);
assert.deepEqual(slots({ ...start, shape: "whereIs", the: true }), ["adj", "object"]);
assert.equal(changeAction(start, "practise", "bn").object, "piano");
assert.equal(changeAction(start, "drink", "bn").object, "tea");
assert.equal(changeAction(start, "sleep", "bn").object, null);
assert.equal(changeAction({ ...start, when: "can" }, "sleep", "bn").when, "present");
assert.equal(asLanguage(example("feel"), "f", "fr").shape, "does");
for (const l of PATH_LANGS)
  for (const pattern of SHAPES) {
    const c = fullChoice(example(pattern.id), "f");
    if (l.id === "fr" && !["does", "tell"].includes(c.shape)) continue;
    assert.ok(fits(l.id, c));
    const r = buildLine(l.id, c);
    assert.ok(r?.sentence && r.english && !/undefined|null/.test(r.sentence), l.id + " " + pattern.id);
    if (!slots(c).some((k) => k === "verb" || k === "verb2")) continue;
    for (const t of VERB_TILES) {
      const next = changeAction(c, t.id, l.id);
      if (l.id === "fr" && !fits(l.id, next)) continue;
      const line = buildLine(l.id, next);
      assert.ok(line?.sentence && !/undefined|null/.test(line.sentence), l.id + " " + t.id + " " + pattern.id);
      actions++;
    }
  }
console.log(forms, "Bengali forms,", actions, "action changes,", golden.length, "Bengali reference lines passed");

const scene={role:"Concert organiser",goal:"Request a piano",twist:"Keyboard only"};
assert.deepEqual(callOptions({formal:true,patient:true,scene},true),{formal:true,patient:true,scene});
assert.equal(callOptions({scene},false).scene,undefined);
assert.equal(callOptions({scene:{role:"My role"}},true).scene,undefined);
assert.equal(callOptions({scene:{...scene,role:"A".repeat(100)}},true).scene?.role.length,55);
