import Link from "next/link";
import { BrandMark } from "./components/BrandMark";
import { C, BODY, DISPLAY, LINE } from "@/lib/maatu-design";

export default function NotFound() {
  return (
    <div
      className="flex min-h-dvh flex-col items-center justify-center px-6 text-center"
      style={{ background: C.night, color: C.milk, fontFamily: BODY }}
    >
      <BrandMark size={56} />
      <h1 className="mt-5" style={{ fontFamily: DISPLAY, fontWeight: 500, fontSize: 32, lineHeight: 1.15, color: C.milk }}>
        That page is not here
      </h1>
      <p className="mt-3 max-w-[380px] text-[15px] leading-relaxed" style={{ color: C.muted }}>
        The link may be old or mistyped. You can head straight into Maatu or browse all six languages.
      </p>
      <div className="mt-6 flex flex-wrap justify-center gap-3">
        <Link
          href="/"
          className="rounded-[12px] px-5 py-3 text-[14.5px] font-semibold"
          style={{ background: C.sodium, color: C.ink }}
        >
          Open Maatu
        </Link>
        <Link
          href="/learn"
          className="rounded-[12px] px-5 py-3 text-[14.5px] font-semibold"
          style={{ background: C.tar, color: C.milk, border: `1px solid ${LINE}` }}
        >
          All languages
        </Link>
      </div>
    </div>
  );
}
