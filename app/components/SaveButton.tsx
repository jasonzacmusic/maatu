"use client";
import { useEffect, useState } from "react";
import { isSaved, toggleSaved } from "@/lib/review";
import { C, type Lang } from "@/lib/maatu-design";
export function SaveButton({
  lang,
  en,
  target,
  onChange,
  size = "md",
}: {
  lang: Lang;
  en: string;
  target: string;
  onChange?: () => void;
  size?: "sm" | "md";
}) {
  const [saved, setSaved] = useState(false);
  useEffect(() => {
    setSaved(isSaved(lang, target));
  }, [lang, target]);
  return (
    <button
      type="button"
      onClick={() => {
        setSaved(toggleSaved(lang, en, target));
        onChange?.();
      }}
      aria-pressed={saved}
      aria-label={saved ? `Remove from review: ${target}` : `Save for review: ${target}`}
      className={`inline-flex flex-none items-center gap-1.5 rounded-full font-semibold focus-visible:outline focus-visible:outline-2 ${size === "sm" ? "px-2.5 py-1.5 text-[12px]" : "px-3.5 py-2 text-[13px]"}`}
      style={{
        background: saved ? C.tube : "rgba(191,239,219,0.10)",
        color: saved ? C.ink : C.tube,
        border: "1px solid rgba(191,239,219,0.32)",
        outlineColor: C.milk,
        transition: "background 160ms ease, color 160ms ease",
      }}
    >
      <span aria-hidden="true">{saved ? "✓" : "+"}</span>
      {saved ? "Saved" : "Save"}
    </button>
  );
}
