"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { isNativeApp } from "@/lib/api";
import { aiConsentAnswered, askAiConsent, hasAiConsent, isAskingAiConsent, onAiConsentChange, setAiConsent } from "@/lib/ai-consent";
import { C, DISPLAY, LINE } from "@/lib/maatu-design";

// The permission sheet. It opens once after the language is chosen and again
// whenever someone who said no starts something that needs the AI services.
export function AiConsentSheet({ ready }: { ready: boolean }) {
  const [open, setOpen] = useState(false);
  useEffect(() => {
    if (!isNativeApp()) return;
    const sync = () => setOpen(isAskingAiConsent());
    sync();
    return onAiConsentChange(sync);
  }, []);
  useEffect(() => {
    if (ready && isNativeApp() && !aiConsentAnswered()) void askAiConsent();
  }, [ready]);
  if (!open) return null;
  return (
    <div className="absolute inset-0 z-50 flex items-end justify-center p-4 sm:items-center" style={{ background: "rgba(5,7,12,0.78)" }}>
      <div role="dialog" aria-modal="true" aria-labelledby="ai-consent-title" className="max-h-full w-full max-w-[440px] overflow-y-auto rounded-[20px] p-6" style={{ background: C.tar, border: `1px solid ${LINE}`, marginBottom: "env(safe-area-inset-bottom)" }}>
        <h2 id="ai-consent-title" style={{ fontFamily: DISPLAY, fontWeight: 500, fontSize: 25, lineHeight: 1.15, color: C.milk }}>Your voice and AI</h2>
        <p className="mt-3 text-[14.5px] leading-relaxed" style={{ color: C.milk }}>
          Maatu&rsquo;s teachers are AI. To answer you, Maatu sends what you say in a call, and the sentences you check or play, to these services:
        </p>
        <ul className="mt-3 flex flex-col gap-2 text-[14px] leading-snug" style={{ color: C.muted }}>
          <li><strong style={{ color: C.milk }}>LiveKit</strong> carries the call audio</li>
          <li><strong style={{ color: C.milk }}>Sarvam AI</strong> turns speech into text and speaks replies</li>
          <li><strong style={{ color: C.milk }}>Google Gemini</strong> writes replies and coach notes</li>
        </ul>
        <p className="mt-3 text-[13px] leading-relaxed" style={{ color: C.muted }}>
          Call transcripts may be saved under a random ID, with no name or email. AI can make mistakes. <Link href="/privacy" className="underline underline-offset-4">Privacy Policy</Link>
        </p>
        <button type="button" onClick={() => setAiConsent(true)} className="mt-5 w-full rounded-[14px] py-3.5 text-[15px] font-bold" style={{ background: C.sodium, color: C.ink }}>
          Allow and continue
        </button>
        <button type="button" onClick={() => setAiConsent(false)} className="mt-2 w-full rounded-[14px] py-3 text-[14.5px] font-semibold" style={{ color: C.muted }}>
          Not now
        </button>
      </div>
    </div>
  );
}

export function useAiConsent(): boolean {
  const [on, setOn] = useState(false);
  useEffect(() => {
    const sync = () => setOn(hasAiConsent());
    sync();
    return onAiConsentChange(sync);
  }, []);
  return on;
}
