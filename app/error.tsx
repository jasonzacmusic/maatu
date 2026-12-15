"use client";

import Link from "next/link";
import { useEffect } from "react";
import { C, BODY, DISPLAY, LINE } from "@/lib/maatu-design";

export default function AppError({
  error,
  reset,
}: {
  error: Error & { digest?: string };
  reset: () => void;
}) {
  useEffect(() => {
    console.error("Maatu error boundary caught:", error);
  }, [error]);

  return (
    <div
      className="flex min-h-dvh flex-col items-center justify-center px-6 text-center"
      style={{ background: C.night, color: C.milk, fontFamily: BODY }}
    >
      <div
        className="w-full max-w-[420px] rounded-[20px] p-7"
        style={{ background: C.tar, border: `1px solid ${LINE}` }}
      >
        <h1 style={{ fontFamily: DISPLAY, fontWeight: 500, fontSize: 28, lineHeight: 1.15, color: C.milk }}>
          Something slipped on our side
        </h1>
        <p className="mt-3 text-[14.5px] leading-relaxed" style={{ color: C.muted }}>
          Your saved phrases and course progress are safe on this device. Try loading the screen again.
        </p>
        <div className="mt-6 flex flex-col gap-2.5 sm:flex-row sm:justify-center">
          <button
            type="button"
            onClick={() => reset()}
            className="rounded-[12px] px-5 py-3 text-[14.5px] font-semibold"
            style={{ background: C.sodium, color: C.ink }}
          >
            Try again
          </button>
          <Link
            href="/"
            className="rounded-[12px] px-5 py-3 text-[14.5px] font-semibold"
            style={{ background: C.base, color: C.milk, border: `1px solid ${LINE}` }}
          >
            Back to Maatu
          </Link>
        </div>
      </div>
    </div>
  );
}
