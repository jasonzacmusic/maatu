import { NextResponse } from "next/server";
import { LANGUAGES } from "@/lib/languages";
import { hasNativeScript, romanizeText } from "@/lib/romanize";

// Sentence Studio ears: takes one short browser recording, transcribes it with
// Saaras v4 in the selected language, retaining English in mixed speech, and
// returns the romanized text ready for the checker. No em dashes anywhere.

const SARVAM_KEY = process.env.SARVAM_API_KEY;
const GEMINI_KEY = process.env.GEMINI_API_KEY || process.env.GOOGLE_API_KEY;
const MODEL = process.env.CHECK_MODEL || "gemini-flash-lite-latest";
const CODE: Record<string, string> = Object.fromEntries(Object.entries(LANGUAGES).filter(([, v]) => v.code.endsWith("-IN")).map(([k, v]) => [k, v.code]));
const NAME: Record<string, string> = { kn: "Kannada", hi: "Hindi", ta: "Tamil", ml: "Malayalam", te: "Telugu", bn: "Bengali" };
const SAMPLE: Record<string, string> = {
  kn: "naanu, neenu, neevu, avanu, avalu, naavu, avru, nudistini, nudiside, maadtini, hogtini, hesaru, enu, beku, illa, howdu, nenne, naale, swalpa, chennaagide",
  hi: "main, tum, aap, voh, hum, bajaata hoon, bajaayi, karta, jaata, kya, nahin, chaahiye, kal, roz, thoda, achha",
  ta: "naan, nee, neenga, avan, ava, naanga, avanga, vaasikkiren, vaasichen, pannuren, poren, enna, illa, venum, nethu, naalaikku, konjam, nalla irukku",
  ml: "njaan, nee, ningal, avan, aval, njangal, avar, vaayikkunnu, vaayichu, vaayikkum, cheyyunnu, pokunnu, enthu, illa, venam, innale, naale, kurachu, nalla und",
  bn: "ami, tumi, apni, amra, ora, bajai, bajalam, bajachchhi, korechhi, jabo, kothay, cha, jol, bhalo, achhi, achhen",
  te: "nenu, nuvvu, meeru, athanu, aame, memu, vaallu, chestaanu, chesaanu, chestunnaanu, veltaanu, vellaanu, enti, ledu, kaavaali, vaddu, ninna, repu, konchem, baagundi",
};

// Sarvam's transliterator is built for names and addresses and drifts on
// sentences (it once turned hesaru into naam). The brain romanizes a whole
// line far better when shown the spelling style the app uses everywhere.
async function romanizeWithBrain(native: string, lang: string): Promise<string | null> {
  if (!GEMINI_KEY) return null;
  const ln = NAME[lang] ?? "Kannada";
  const prompt = `Romanize this spoken ${ln} transcript into Latin letters using simple everyday spelling like these examples: ${SAMPLE[lang] ?? SAMPLE.kn}. Keep English words as English. Do not translate, do not correct grammar, do not add words. Output ONLY the romanized line, nothing else.\n\nTranscript: ${native}`;
  try {
    const res = await fetch(`https://generativelanguage.googleapis.com/v1beta/models/${MODEL}:generateContent?key=${GEMINI_KEY}`, {
      method: "POST",
      signal: AbortSignal.timeout(10000),
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ contents: [{ parts: [{ text: prompt }] }], generationConfig: { temperature: 0 } }),
    });
    if (!res.ok) return null;
    const data = await res.json();
    const out: string | undefined = data?.candidates?.[0]?.content?.parts?.[0]?.text;
    const line = out?.trim().split("\n")[0]?.replace(/^["'`]+|["'`]+$/g, "").trim();
    return line && !hasNativeScript(line) ? line : null;
  } catch {
    return null;
  }
}

export async function POST(request: Request) {
  if (!SARVAM_KEY) return NextResponse.json({ error: "Hearing is not configured." }, { status: 500 });
  const form = await request.formData().catch(() => null);
  const file = form?.get("audio");
  const lang = typeof form?.get("lang") === "string" ? String(form?.get("lang")) : "kn";
  if (!Object.hasOwn(CODE, lang)) return NextResponse.json({ error: "Choose a supported language." }, { status: 400 });
  if (!(file instanceof Blob) || file.size < 200) {
    return NextResponse.json({ error: "I did not catch any audio. Hold the button and speak." }, { status: 400 });
  }
  if (file.size > 6_000_000) return NextResponse.json({ error: "That recording is too long. Keep it to one sentence." }, { status: 413 });

  const ext = file.type.includes("mp4") || file.type.includes("m4a") ? "m4a" : file.type.includes("ogg") ? "ogg" : file.type.includes("wav") ? "wav" : "webm";
  const upstream = new FormData();
  // Recorders label clips "audio/webm;codecs=opus". Send only the documented type.
  upstream.append("file", new Blob([file], { type: file.type.split(";")[0] || `audio/${ext}` }), `speech.${ext}`);
  upstream.append("model", "saaras:v4");
  upstream.append("mode", "codemix");
  upstream.append("language_code", CODE[lang]);

  try {
    const res = await fetch("https://api.sarvam.ai/speech-to-text", {
      method: "POST",
      signal: AbortSignal.timeout(10000),
      headers: { "api-subscription-key": SARVAM_KEY },
      body: upstream,
    });
    if (!res.ok) {
      const detail = await res.json().catch(() => null);
      console.error("hear: transcriber refused", { status: res.status, code: detail?.error?.code, message: String(detail?.error?.message ?? "").slice(0, 160), type: file.type, bytes: file.size });
      if (res.status === 400) return NextResponse.json({ error: "I could not make that out. Keep holding the button while you speak, then let go." }, { status: 422 });
      return NextResponse.json({ error: "The transcriber did not answer." }, { status: 502 });
    }
    const data = await res.json();
    const raw = typeof data?.transcript === "string" ? data.transcript.trim() : "";
    const detected = typeof data?.language_code === "string" ? data.language_code : null;
    if (!raw) return NextResponse.json({ error: "I heard silence. Try once more, a little louder." }, { status: 422 });
    const sourceCode = detected && detected !== "unknown" ? detected : CODE[lang] ?? "kn-IN";
    const roman = hasNativeScript(raw) ? (await romanizeWithBrain(raw, lang)) ?? (await romanizeText(raw, sourceCode)) : raw;
    const text = roman && roman !== "Romanization unavailable" && !hasNativeScript(roman) ? roman : "";
    if (!text) return NextResponse.json({ error: "I heard you but could not romanize it. Try again." }, { status: 502 });
    return NextResponse.json({ text: text.replace(/^"+|"+$/g, ""), detected });
  } catch {
    return NextResponse.json({ error: "The transcriber did not answer." }, { status: 502 });
  }
}
