import { NextResponse } from "next/server";
import { dbEnabled } from "@/lib/db";
import pkg from "@/package.json";

export const runtime = "nodejs";

export async function GET() {
  return NextResponse.json(
    {
      ok: true,
      service: "maatu",
      version: pkg.version,
      db: dbEnabled,
      timestamp: new Date().toISOString(),
    },
    { headers: { "Cache-Control": "no-store" } },
  );
}
