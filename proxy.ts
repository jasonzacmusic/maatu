import { NextRequest, NextResponse } from "next/server";

// CORS for Capacitor mobile shells (iOS capacitor://localhost, Android
// https://localhost) and Maatu origins, plus lightweight per-IP rate limiting
// on paid AI and voice endpoints. No em dashes anywhere.

const ALLOWED_ORIGINS = new Set([
  "https://maatu.nathanielschool.com",
  "https://maatu.vercel.app",
  "capacitor://localhost",
  "https://localhost",
  "http://localhost:3000",
  "http://127.0.0.1:3000",
]);

const RATE_LIMITS: Record<string, { max: number; windowMs: number }> = {
  "/api/token": { max: 25, windowMs: 60_000 },
  "/api/check": { max: 40, windowMs: 60_000 },
  "/api/coach-live": { max: 60, windowMs: 60_000 },
  "/api/hear": { max: 40, windowMs: 60_000 },
  "/api/say": { max: 60, windowMs: 60_000 },
  "/api/report": { max: 20, windowMs: 60_000 },
  "/api/flag": { max: 5, windowMs: 60_000 },
};

type Bucket = { count: number; resetAt: number };
const buckets = new Map<string, Bucket>();

function clientIp(request: NextRequest): string {
  const forwarded = request.headers.get("x-forwarded-for");
  if (forwarded) return forwarded.split(",")[0].trim() || "unknown";
  return request.headers.get("x-real-ip")?.trim() || "unknown";
}

function checkRateLimit(key: string, max: number, windowMs: number): { ok: boolean; retryAfterSec: number } {
  const now = Date.now();
  if (buckets.size > 2000) {
    for (const [k, b] of buckets) {
      if (b.resetAt <= now) buckets.delete(k);
    }
  }
  const existing = buckets.get(key);
  if (!existing || existing.resetAt <= now) {
    buckets.set(key, { count: 1, resetAt: now + windowMs });
    return { ok: true, retryAfterSec: 0 };
  }
  if (existing.count >= max) {
    return { ok: false, retryAfterSec: Math.max(1, Math.ceil((existing.resetAt - now) / 1000)) };
  }
  existing.count += 1;
  return { ok: true, retryAfterSec: 0 };
}

function applyCors(response: NextResponse, origin: string | null) {
  if (origin && ALLOWED_ORIGINS.has(origin)) {
    response.headers.set("Access-Control-Allow-Origin", origin);
    response.headers.set("Access-Control-Allow-Methods", "GET, POST, OPTIONS");
    response.headers.set("Access-Control-Allow-Headers", "Content-Type, Authorization");
    response.headers.set("Access-Control-Max-Age", "86400");
    response.headers.set("Vary", "Origin");
  }
  return response;
}

export function proxy(request: NextRequest) {
  const { pathname } = request.nextUrl;
  if (!pathname.startsWith("/api/")) return NextResponse.next();

  const origin = request.headers.get("origin");

  if (request.method === "OPTIONS") {
    return applyCors(new NextResponse(null, { status: 204 }), origin);
  }

  const limit = RATE_LIMITS[pathname];
  if (limit && request.method === "POST") {
    const result = checkRateLimit(`${pathname}:${clientIp(request)}`, limit.max, limit.windowMs);
    if (!result.ok) {
      const res = NextResponse.json(
        { error: "Too many requests. Please wait a few seconds and try again." },
        { status: 429, headers: { "Retry-After": String(result.retryAfterSec) } },
      );
      return applyCors(res, origin);
    }
  }

  return applyCors(NextResponse.next(), origin);
}

export const config = {
  matcher: "/api/:path*",
};
