import {referenceVerdict} from "@/lib/coach-reference";
import {words as tokens} from "@/lib/assessment";
import { NextResponse } from "next/server";
import { LANG_CODE, LANG_NAME } from "@/lib/curriculum";
import { referenceText } from "@/lib/grammar";
import { HOST, type Lang } from "@/lib/maatu-design";
import { hasNativeScript, romanizeText } from "@/lib/romanize";

// Sentence Studio checker. The learner types or speaks one line: English to
// translate, a romanized attempt to correct, or a sentence with a blank to fill.
// The brain answers against the vetted grammar reference and tags every fix by
// type (tense, gender, verb, word order, missing word) so the learner can
// generalize the rule, not just copy the sentence. No em dashes anywhere.

const GEMINI_KEY = process.env.GEMINI_API_KEY || process.env.GOOGLE_API_KEY;
const MODEL = process.env.CHECK_MODEL || "gemini-flash-lite-latest";
const LANGS: Lang[] = ["kn", "hi", "ta", "ml", "te", "bn"];
const CODE: Record<Lang, string> = LANG_CODE;
const TYPES = new Set(["tense", "gender", "verb", "word-order", "missing-word", "ending", "word-choice", "politeness", "spelling"]);

export type Correction = { type: string; was: string; now: string; why: string };
export type CheckResult = {
  heard_as: "english" | "target" | "mixed";
  target: string;
  english: string;
  ok: boolean;
  corrections: Correction[];
  words: { word: string; meaning: string }[];
  tip: string;
};

function prompt(lang: Lang, text: string, gender: "m" | "f", expected: string | null, formal: boolean): string {
  const register = formal ? "formal, professional" : "colloquial";
  const ln = LANG_NAME[lang];
  const city = HOST[lang].place.split(",").pop()?.trim() ?? "the city";
  return `You are the Maatu grammar checker for SPOKEN ${ln}, the way people talk in ${city} today.
The learner wrote or said ONE line. It may be:
(a) English: give the easiest natural ${register} ${ln} way to say it;
(b) romanized ${ln}: correct it;
(c) mixed, or with a blank like ___ or a bracketed English word the learner is searching for: fill the gap with the right ${ln} word.
The learner is ${gender === "f" ? "a woman" : "a man"}; apply speaker gender where ${ln} needs it.

Hard rules:
- Romanized Latin letters ONLY. Never one character of native script.
- ${formal ? "Use standard professional speech, complete sentences and respectful forms of address. Adapt casual examples to this register." : "Use spoken local forms with everyday loanwords. Be courteous with strangers."} Keep singular and plural meaning intact. Accept a correct alternative register and explain any style difference briefly.
- Prefer reference forms that match the requested register.
- Be generous: if the attempt communicates the meaning and only the spelling differs (thini vs tini, ge vs gey), it is CORRECT: ok true, corrections empty or one spelling note.
- Tag every real fix with exactly one type from: tense, gender, verb, word-order, missing-word, ending, word-choice, politeness, spelling. At most 3 corrections, the ones that matter most for meaning.
- "why" must be a short plain-English rule the learner can reuse on other sentences, not just this one.
- No em dashes anywhere.

REFERENCE (vetted, ${ln}):
${referenceText(lang)}

${expected ? `THE LEARNER WAS ASKED TO SAY THIS EXACT LINE: ${JSON.stringify(expected)}. Judge the attempt against it: if the meaning is right and most words match, ok is true and target is that line. Hyphens, commas, full stops, capitals, spelling variants, and the order of two separate sentences never count as differences. Tag only real differences that change meaning or grammar, and mention any missing word by type missing-word.\n` : ""}
LEARNER LINE: ${JSON.stringify(text)}

Return STRICT JSON only, no markdown:
{
  "heard_as": "english" | "target" | "mixed",
  "target": "the best ${register} ${ln} sentence, romanized",
  "english": "plain English meaning of target",
  "ok": true or false (true when the learner's ${ln} was already right, or the input was English),
  "corrections": [{"type": "tense", "was": "what they said", "now": "the fixed piece", "why": "reusable one-line rule"}],
  "words": [{"word": "each word of target in order", "meaning": "short English gloss, note stem + ending for the verb"}],
  "tip": "one short grammar tip that generalizes from this sentence"
}`;
}

async function callGemini(text: string): Promise<Record<string, unknown> | null> {
  if (!GEMINI_KEY) return null;
  const url = `https://generativelanguage.googleapis.com/v1beta/models/${MODEL}:generateContent?key=${GEMINI_KEY}`;
  const res = await fetch(url, {
    method: "POST",
    signal: AbortSignal.timeout(12000),
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      contents: [{ parts: [{ text }] }],
      generationConfig: { temperature: 0.2, responseMimeType: "application/json" },
    }),
  });
  if (!res.ok) return null;
  const data = await res.json();
  const out: string | undefined = data?.candidates?.[0]?.content?.parts?.[0]?.text;
  if (!out) return null;
  try {
    return JSON.parse(out);
  } catch {
    const m = out.match(/\{[\s\S]*\}/);
    return m ? JSON.parse(m[0]) : null;
  }
}

async function roman(value: unknown, code: string): Promise<string> {
  const s = typeof value === "string" ? value.replace(/\u2014/gu, ",") : "";
  if (!hasNativeScript(s)) return s;
  const out = await romanizeText(s, code);
  if (out && out !== "Romanization unavailable" && !hasNativeScript(out)) return out;
  return s.replace(/[ऀ-৿஀-௿ಀ-೿ഀ-ൿఀ-౿]+/gu, "").replace(/\s+/g, " ").trim();
}

export async function POST(request: Request) {
  const body = await request.json().catch(() => null);
  if (!body || typeof body !== "object" || Array.isArray(body)) return NextResponse.json({ error: "Invalid request." }, { status: 400 });
  const text = typeof body.text === "string" ? body.text.replace(/\u2014/gu, ",").trim().slice(0, 300) : "";
  if (body.lang != null && !LANGS.includes(body.lang)) return NextResponse.json({ error: "Choose a supported language." }, { status: 400 });
  const lang: Lang = LANGS.includes(body.lang) ? body.lang : "kn";
  const gender: "m" | "f" = body.gender === "f" ? "f" : "m";
  const expected = typeof body.expected === "string" && body.expected.trim() ? body.expected.trim().slice(0, 200) : null;
  if (!text) return NextResponse.json({ error: "Type or say one sentence first." }, { status: 400 });
  const verified=expected?undefined:referenceVerdict(lang,text);
  if(verified)return NextResponse.json({heard_as:"target",target:verified.fixed,english:verified.english,ok:verified.kind==="correct",corrections:verified.slips.map(s=>({...s,type:"ending",why:verified.note})),words:[],tip:verified.note});
  if (!GEMINI_KEY) return NextResponse.json({ error: "The checker is not configured." }, { status: 500 });

  const raw = await callGemini(prompt(lang, text, gender, expected, body.formal === true)).catch(() => null);
  if (!raw) return NextResponse.json({ error: "The checker did not answer. Try again." }, { status: 502 });
  const code = CODE[lang];
  const correctionsIn = Array.isArray(raw.corrections) ? (raw.corrections as Correction[]).slice(0, 3) : [];
  const corrections: Correction[] = [];
  for (const c of correctionsIn) {
    const type = typeof c?.type === "string" && TYPES.has(c.type) ? c.type : "word-choice";
    const was=await roman(c?.was,code),now=await roman(c?.now,code),why=await roman(c?.why,code);
    const key=(s:string)=>tokens(s).join(" ");
    if(now && why && (!was || (" "+key(text)+" ").includes(" "+key(was)+" ")) && key(was)!==key(now) && (" "+key(String(raw.target??""))+" ").includes(" "+key(now)+" "))corrections.push({type,was,now,why});
  }
  const wordsIn = Array.isArray(raw.words) ? (raw.words as { word: string; meaning: string }[]).slice(0, 14) : [];
  const words: { word: string; meaning: string }[] = [];
  for (const w of wordsIn) words.push({ word: await roman(w?.word, code), meaning: await roman(w?.meaning, code) });
  const heard = raw.heard_as === "english" || raw.heard_as === "target" || raw.heard_as === "mixed" ? raw.heard_as : "mixed";
  const result: CheckResult = {
    heard_as: heard,
    target: await roman(raw.target, code),
    english: await roman(raw.english, code),
    ok: heard === "english" || (raw.ok===true && Array.isArray(raw.corrections) && correctionsIn.every(c=>c?.type==="spelling")),
    corrections:heard==="english" || raw.ok===true?[]:corrections,
    words: words.filter((w) => w.word),
    tip: await roman(raw.tip, code),
  };
  if (!result.ok && !result.corrections.length) return NextResponse.json({error:"I couldn’t verify a specific correction. Try a complete sentence."},{status:422});
  if (!result.target) return NextResponse.json({ error: "The checker did not answer. Try again." }, { status: 502 });
  return NextResponse.json(result);
}
