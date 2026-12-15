import { NextResponse } from "next/server";
import { saveFlag } from "@/lib/db";

// Learner reports about an AI reply, sent from inside the phone apps.
// No em dashes anywhere.

export const runtime = "nodejs";

const text = (value: unknown, max: number) => (typeof value === "string" ? value.trim().slice(0, max) : "");

export async function POST(request: Request) {
  const body = await request.json().catch(() => null);
  if (!body || typeof body !== "object" || Array.isArray(body) || !["offensive", "wrong", "other"].includes(body.reason)) {
    return NextResponse.json({ error: "Invalid report." }, { status: 400 });
  }
  const replies = (Array.isArray(body.replies) ? body.replies : []).slice(0, 12).map((line: unknown) => text(line, 300)).filter(Boolean);
  try {
    await saveFlag({ reason: body.reason, note: text(body.note, 500), persona: text(body.persona, 80), room: text(body.room, 160), replies });
    return NextResponse.json({ ok: true });
  } catch (error) {
    console.error("Could not save a Maatu reply report", error);
    return NextResponse.json({ error: "Could not save the report." }, { status: 500 });
  }
}
