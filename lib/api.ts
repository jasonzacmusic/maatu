// Client API helper with automatic dual-URL fallback for native mobile shells
// (Capacitor iOS and Android). On the web, calls stay relative to the current
// origin. In a native app, a quick health probe picks the first host that
// answers, so a network that silently drops the branded domain costs a few
// seconds and not the whole request. No em dashes anywhere.

import { AI_DECLINED, askAiConsent, needsAiConsent } from "./ai-consent";

export const API_HOSTS = [
  "https://maatu.nathanielschool.com",
  "https://maatu.vercel.app",
] as const;

const PROBE_MS = 3500;

let activeHost: string | null = null;
let probing: Promise<string | null> | null = null;

export function isNativeApp(): boolean {
  if (typeof window === "undefined") return false;
  const proto = window.location.protocol;
  if (proto === "capacitor:" || proto === "ionic:") return true;
  if (window.location.hostname === "localhost" && proto === "https:") return true;
  return Boolean((window as unknown as { Capacitor?: { isNativePlatform?: () => boolean } }).Capacitor?.isNativePlatform?.());
}

async function answers(host: string): Promise<boolean> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), PROBE_MS);
  try {
    const response = await fetch(`${host}/api/health`, { cache: "no-store", signal: controller.signal });
    return response.ok;
  } catch {
    return false;
  } finally {
    clearTimeout(timer);
  }
}

function findHost(): Promise<string | null> {
  if (activeHost) return Promise.resolve(activeHost);
  probing ??= (async () => {
    for (const host of API_HOSTS) {
      if (await answers(host)) {
        activeHost = host;
        return host;
      }
    }
    return null;
  })().finally(() => { probing = null; });
  return probing;
}

export async function apiFetch(path: string, init?: RequestInit): Promise<Response> {
  if (!isNativeApp()) {
    return fetch(path, init);
  }
  if (needsAiConsent(path) && !(await askAiConsent())) throw new Error(AI_DECLINED);

  const first = await findHost();
  init?.signal?.throwIfAborted();
  const ordered = first
    ? [first, ...API_HOSTS.filter((host) => host !== first)]
    : [...API_HOSTS];

  let lastError: unknown;
  for (const host of ordered) {
    try {
      const response = await fetch(`${host}${path}`, init);
      activeHost = host;
      return response;
    } catch (error) {
      // The network may have changed: probe again before the next request.
      activeHost = null;
      if (init?.signal?.aborted) throw error;
      lastError = error;
    }
  }
  throw lastError instanceof Error ? lastError : new Error("Could not reach Maatu server.");
}
