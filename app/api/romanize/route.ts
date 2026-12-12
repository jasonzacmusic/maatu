import { INDIC, languageCode } from "@/lib/languages";
import { NextResponse } from "next/server";
import { romanizeText } from "@/lib/romanize";

const LANGUAGES = new Set(INDIC.map(languageCode));

export async function POST(request: Request) {
  const body = await request.json().catch(() => null);
  if (!body || typeof body !== "object" || Array.isArray(body)) return NextResponse.json({ error: "Invalid request." }, { status: 400 });
  const text = typeof body.text === "string" ? body.text.slice(0, 1000) : "";
  const languageCode = LANGUAGES.has(body.languageCode) ? body.languageCode : "kn-IN";
  if (!text.trim()) return NextResponse.json({ text: "" });
  return NextResponse.json({ text: await romanizeText(text, languageCode) });
}
