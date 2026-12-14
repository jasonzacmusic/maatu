import {isControl,isFiller} from "./turns";
import {words as tokens} from "./assessment";
import type { PersonaMeta } from "./personas.generated";
import { callVoice } from "./languages";
import { personaMeta } from "./curriculum";
import { hasNativeScript, romanizeText } from "./romanize";

// The debrief coach. Runs the real conversation transcript through the brain to
// produce a structured report, then synthesizes a short spoken summary through
// Sarvam. Server side only. No em dashes anywhere.

const GEMINI_KEY = process.env.GEMINI_API_KEY || process.env.GOOGLE_API_KEY;
const GEMINI_MODEL = process.env.GEMINI_MODEL || "gemini-3.5-flash";
const SARVAM_KEY = process.env.SARVAM_API_KEY;

export type Line = { who: "character" | "learner"; text: string; at?:number };

export type CoachReport = {
  headline: string;
  strength: string;
  duration_min: number;
  takeaways: { you: string; native: string; why: string }[];
  words: [string, string][];
  transcript: [string, string][];
  coach_audio_b64?: string | null;
};

function buildPrompt(persona: PersonaMeta, transcript: Line[]): string {
  const convo = transcript
    .filter(line=>line.who!=="learner"||(!isControl(line.text)&&!isFiller(line.text)))
    .map((l) => `${l.who === "learner" ? "LEARNER" : persona.name.toUpperCase()}: ${l.text}`)
    .join("\n");
  const mode =
    persona.scenario === "class"
      ? `This was a teacher-led ${persona.languageName} lesson with ${persona.name}. Evaluate only what the learner actually said, whether the target meaning was communicated, the strongest form they produced, and one useful correction. A completed final speaking check requires the teacher's exact "Final speaking check." marker, at least three later learner replies, and then the exact "Lesson complete" marker. If any evidence is absent, explicitly say the final speaking check was not completed. Never infer completion from an ordinary correction or retry.`
      : persona.scenario === "tutor"
        ? `This was an open ${persona.languageName} companion session with ${persona.name}. The learner could chat, ask to learn any topic, or invent a role play. Evaluate the conversation they actually chose and ground every observation in their words.`
        : persona.teachMode
          ? `This was a TEACH MODE session: the learner was TEACHING a music concept to ${persona.name}, a student, in ${persona.languageName}. Evaluate their TEACHING: clarity, whether they used ${persona.languageName} music vocabulary (flag every time they fell back to English for a concept word and give the ${persona.languageName} term), pacing, and whether the student's questions were truly answered.`
          : `This was a role play: the learner practiced spoken ${persona.languageName} with ${persona.name} (${persona.sceneLabel}). Evaluate their spoken ${persona.languageName}.`;
  return `You are the Maatu coach. Warm, direct, no flattery padding. ${mode}
Rubric to weigh: ${persona.rubric.join(", ")}.

Here is the transcript:
${convo}

Return STRICT JSON only, no markdown, matching exactly this shape:
{
  "headline": "3 to 5 word share-card title, second person, e.g. You held your ground",
  "strength": "one genuine specific strength you noticed, one sentence",
  "takeaways": [
    {"you": "what the learner actually said, romanized", "native": "what a native would say instead, romanized", "why": "one short line on why"}
  ],
  "words": [["useful word or phrase from the scene, romanized", "short English meaning"]],
  "summary_spoken": "a warm spoken coach summary under 90 words, English with a few ${persona.languageName} example phrases, only supported takeaways, no lists just natural speech"
}
Rules: at most 3 takeaways, rank recurring grammar problems before single slips. Quote a complete learner turn verbatim in "you". Do not correct English, controls, uncertain ASR, fragments or a valid alternative register. Never invent a new intention, tense, amount or location. Only the learner can earn credit. Return an empty takeaways list when the evidence is weak. At most 4 words. Everything romanized in Latin script, never native script. No em dashes anywhere. If the learner barely spoke, say there was too little evidence to assess.`;
}

async function callGemini(prompt: string): Promise<Record<string, unknown> | null> {
  if (!GEMINI_KEY) return null;
  const url = `https://generativelanguage.googleapis.com/v1beta/models/${GEMINI_MODEL}:generateContent?key=${GEMINI_KEY}`;
  const res = await fetch(url, {
    method: "POST",
    signal: AbortSignal.timeout(15000),
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      contents: [{ parts: [{ text: prompt }] }],
      generationConfig: { temperature: 0.15, responseMimeType: "application/json" },
    }),
  });
  if (!res.ok) return null;
  const data = await res.json();
  const text: string | undefined = data?.candidates?.[0]?.content?.parts?.[0]?.text;
  if (!text) return null;
  try {
    return JSON.parse(text);
  } catch {
    const m = text.match(/\{[\s\S]*\}/);
    return m ? JSON.parse(m[0]) : null;
  }
}

async function synthCoachAudio(text: string, languageCode: string): Promise<string | null> {
  if (!SARVAM_KEY || !text) return null;
  const voice = callVoice(languageCode.slice(0, 2));
  try {
    const res = await fetch("https://api.sarvam.ai/text-to-speech", {
      method: "POST",
      signal: AbortSignal.timeout(15000),
      headers: { "Content-Type": "application/json", "api-subscription-key": SARVAM_KEY },
      body: JSON.stringify({
        text: text.slice(0, 900),
        target_language_code: languageCode,
        speaker: voice.speaker,
        model: voice.model,
      }),
    });
    if (!res.ok) return null;
    const data = await res.json();
    const audios = data?.audios;
    return Array.isArray(audios) && audios.length ? audios[0] : null;
  } catch {
    return null;
  }
}

// The UI is strictly romanized. The prompt asks Gemini for Latin script only,
// but nothing used to enforce it; run every user-visible field through the
// same transliteration guard the live captions use, with a strip fallback.
async function ensureRoman(text: string, languageCode: string): Promise<string> {
  const brandSafe = text.replace(/\u2014/gu, ",");
  if (!hasNativeScript(brandSafe)) return brandSafe;
  const out = await romanizeText(brandSafe, languageCode);
  if (out && out !== "Romanization unavailable" && !hasNativeScript(out)) {
    return out.replace(/\u2014/gu, ",");
  }
  return brandSafe
    .replace(/[\u0900-\u09ff\u0b80-\u0bff\u0c00-\u0d7f]+/gu, "")
    .replace(/\s+/g, " ")
    .trim();
}

export async function generateReport(
  personaId: string,
  transcript: Line[],
  durationSec: number,
): Promise<CoachReport | null> {
  const persona = personaMeta(personaId);
  if (!persona) return null;

  const prompt = buildPrompt(persona, transcript);
  const raw = await callGemini(prompt);
  if (!raw) return null;

  const lc = persona.languageCode;
  const takeawaysIn = Array.isArray(raw.takeaways)
    ? (raw.takeaways as { you: string; native: string; why: string }[]).slice(0, 3)
    : [];
  const proposals = await Promise.all(
    takeawaysIn.map(async (t) => ({
      you: await ensureRoman(String(t?.you ?? ""), lc),
      native: await ensureRoman(String(t?.native ?? ""), lc),
      why: await ensureRoman(String(t?.why ?? ""), lc),
    })),
  );
  const turns = new Set(transcript.filter(l=>l.who==="learner"&&!isControl(l.text)&&tokens(l.text).length>=2).map(l=>tokens(l.text).join(" ")));
  const takeaways=proposals.filter(t=>{
    const key=tokens(t.you).join(" ");
    if(!t.native || !t.why || key===tokens(t.native).join(" "))return false;
    return turns.delete(key);
  });
  const wordsIn = Array.isArray(raw.words) ? (raw.words as [string, string][]).slice(0, 4) : [];
  const words = (await Promise.all(
    wordsIn.map(async (w) => [await ensureRoman(String(w?.[0] ?? ""), lc), await ensureRoman(String(w?.[1] ?? ""), lc)]),
  )) as [string, string][];
  const spoken = takeaways.length===proposals.length && typeof raw.summary_spoken === "string" ? raw.summary_spoken : "";

  const coachAudio = await synthCoachAudio(spoken, persona.languageCode);

  return {
    headline: await ensureRoman(typeof raw.headline === "string" ? raw.headline : "Conversation review", lc),
    strength: await ensureRoman(typeof raw.strength === "string" ? raw.strength : "", lc),
    duration_min: Math.max(1, Math.round(durationSec / 60)),
    takeaways,
    words,
    transcript: transcript.map((l) => [l.who === "learner" ? "you" : "char", l.text] as [string, string]),
    coach_audio_b64: coachAudio,
  };
}
