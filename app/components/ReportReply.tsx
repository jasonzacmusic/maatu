"use client";

import { useEffect, useState } from "react";
import { apiFetch, isNativeApp } from "@/lib/api";
import { C, LINE } from "@/lib/maatu-design";

// In-app reporting for AI replies, required by Google Play for apps with AI
// generated content. Shown in the phone apps only. No em dashes anywhere.
const REASONS = [
  ["offensive", "Offensive or unsafe"],
  ["wrong", "Wrong or misleading"],
  ["other", "Something else"],
] as const;

export function ReportReply({ persona, room, transcript }: { persona?: string; room?: string | null; transcript?: { who: string; text: string }[] }) {
  const [native, setNative] = useState(false);
  const [open, setOpen] = useState(false);
  const [reason, setReason] = useState<string>("offensive");
  const [note, setNote] = useState("");
  const [state, setState] = useState<"idle" | "sending" | "sent" | "failed">("idle");
  useEffect(() => setNative(isNativeApp()), []);
  if (!native) return null;
  if (state === "sent") return <p role="status" className="text-center text-[13px]" style={{ color: C.tube }}>Thank you. Our team will look at it.</p>;
  if (!open) {
    return (
      <button type="button" onClick={() => setOpen(true)} className="min-h-11 self-center text-[13px] font-semibold underline underline-offset-4" style={{ color: C.muted }}>
        Report an AI reply
      </button>
    );
  }
  const send = async () => {
    setState("sending");
    try {
      const replies = (transcript ?? []).filter((line) => line.who === "character").slice(-12).map((line) => line.text.slice(0, 300));
      const res = await apiFetch("/api/flag", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        signal: AbortSignal.timeout(15000),
        body: JSON.stringify({ reason, note: note.trim(), persona, room: room ?? undefined, replies }),
      });
      setState(res.ok ? "sent" : "failed");
    } catch {
      setState("failed");
    }
  };
  return (
    <div className="rounded-[14px] p-4" style={{ background: C.tar, border: `1px solid ${LINE}` }}>
      <div className="text-[15px] font-medium" style={{ color: C.milk }}>Report an AI reply</div>
      <div className="mt-3 flex flex-wrap gap-2" role="group" aria-label="Reason">
        {REASONS.map(([id, label]) => (
          <button key={id} type="button" aria-pressed={reason === id} onClick={() => setReason(id)} className="min-h-11 rounded-[10px] px-3 text-[13px] font-semibold"
            style={{ background: reason === id ? "rgba(255,179,92,0.14)" : C.base, color: reason === id ? C.sodium : C.muted, border: `1px solid ${LINE}` }}>
            {label}
          </button>
        ))}
      </div>
      <textarea value={note} onChange={(e) => setNote(e.target.value)} maxLength={500} rows={3} aria-label="What did it say?" placeholder="What did it say?"
        className="mt-3 w-full rounded-[10px] p-3 text-[16px]" style={{ background: C.base, color: C.milk, border: `1px solid ${LINE}` }} />
      <p className="mt-1 text-[12px]" style={{ color: C.muted }}>
        {transcript?.length ? "The teacher's recent replies from this call are sent with your report." : "Your report goes to Nathaniel School of Music."}
      </p>
      {state === "failed" && <p role="alert" className="mt-2 text-[13px] text-[#ffc2b6]">Could not send. Check your connection and try again.</p>}
      <div className="mt-3 flex gap-2">
        <button type="button" onClick={() => void send()} disabled={state === "sending"} className="min-h-11 rounded-[10px] px-4 text-[14px] font-bold" style={{ background: C.sodium, color: C.ink }}>
          {state === "sending" ? "Sending…" : "Send report"}
        </button>
        <button type="button" onClick={() => { setOpen(false); setState("idle"); }} className="min-h-11 rounded-[10px] px-4 text-[14px] font-semibold" style={{ color: C.muted }}>Cancel</button>
      </div>
    </div>
  );
}
