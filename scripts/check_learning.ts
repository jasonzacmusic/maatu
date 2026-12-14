import assert from "node:assert/strict";
import { ALL_LESSONS, LANG_CODE, lessonWasMastered, personaMeta } from "../lib/curriculum";
import { INDIC, callVoice } from "../lib/languages";
import { PERSONAS } from "../lib/personas.generated";
import { type Lang } from "../lib/maatu-design";
import { romanizeDisplay } from "../lib/romanize-client";
import { countFor, dueNow, grade, toggleSaved } from "../lib/review";

const greetings: Record<Lang, string> = {
  bn: "নমস্কার", kn: "ನಮಸ್ಕಾರ", hi: "नमस्ते", ta: "வணக்கம்", te: "నమస్కారం", ml: "നമസ്കാരം",
};

function finalCheck(lines: string[]) {
  return [
    { who: "character" as const, text: "Final speaking check" },
    ...lines.flatMap((text, i) => [
      { who: "character" as const, text: String(i) },
      { who: "learner" as const, text },
    ]),
    { who: "character" as const, text: "Lesson complete" },
  ];
}

const storage = new Map<string, string>();
Object.assign(globalThis, { window: { localStorage: {
  getItem: (key: string) => storage.get(key) ?? null,
  setItem: (key: string, value: string) => storage.set(key, value),
} } });

let total = 0;
for (const lang of INDIC as Lang[]) {
  const voice = callVoice(lang);
  assert.equal(voice.code, LANG_CODE[lang]);
  assert.equal(personaMeta("tutor-" + lang)?.language, lang);
  for (const lesson of ALL_LESSONS) {
    assert.equal(personaMeta("teacher-" + lang + "-" + lesson.id)?.language, lang);
    assert.ok(lesson.lexicon[lang].length);
    const passed = (words: string[]) => lessonWasMastered(finalCheck(words), lesson, lang);
    const sample = greetings[lang];
    assert.equal(passed([]), false);
    assert.equal(passed([sample, sample]), false);
    assert.equal(passed(["xyz", "xyz", "xyz"]), false);
    assert.equal(passed(["xyz", sample, sample]), false);
    assert.equal(passed(["xyz", sample, sample + " " + sample]), true);
    const fragments = finalCheck([sample, sample + " " + sample, "xyz"]).filter((line) =>
      line.who === "learner" || line.text.length > 1);
    assert.equal(lessonWasMastered(fragments, lesson, lang), false);
    assert.equal(passed([sample, "xyz", "xyz"]), false);
    assert.equal(lessonWasMastered(finalCheck([sample, sample, sample]).slice(0, -1), lesson, lang), false);
    total++;
  }
  const target = romanizeDisplay(greetings[lang]);
  assert.equal(toggleSaved(lang, "Hello", target), true);
  assert.equal(countFor(lang).due, 1);
  const item = dueNow(lang)[0];
  grade(item.id, true);
  assert.equal(countFor(lang).due, 0);
  assert.equal(toggleSaved(lang, "Hello", target), false);
}
assert.equal(total, 96);
assert.equal(Object.keys(PERSONAS).length, 84);
for (const scene of Object.values(PERSONAS)) {
  assert.equal(personaMeta(scene.id)?.languageCode, LANG_CODE[scene.language]);
}
console.log(total, "lesson routes and speaking gates, 84 scenes and six review queues passed");
