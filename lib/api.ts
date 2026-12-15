// Client API helper with automatic dual-URL fallback for native mobile shells
// (Capacitor iOS and Android). On the web, calls stay relative to the current
// origin. In a native app, requests try the branded domain first and fall back
// to the long-standing Vercel deployment if the first host is unreachable.
// No em dashes anywhere.

export const API_HOSTS = [
  "https://maatu.nathanielschool.com",
  "https://maatu.vercel.app",
] as const;

let activeHost: string | null = null;

export function isNativeApp(): boolean {
  if (typeof window === "undefined") return false;
  const proto = window.location.protocol;
  if (proto === "capacitor:" || proto === "ionic:") return true;
  if (window.location.hostname === "localhost" && proto === "https:") return true;
  return Boolean((window as unknown as { Capacitor?: { isNativePlatform?: () => boolean } }).Capacitor?.isNativePlatform?.());
}

export async function apiFetch(path: string, init?: RequestInit): Promise<Response> {
  if (!isNativeApp()) {
    return fetch(path, init);
  }

  const ordered = activeHost
    ? [activeHost, ...API_HOSTS.filter((host) => host !== activeHost)]
    : [...API_HOSTS];

  let lastError: unknown;
  for (const host of ordered) {
    try {
      const response = await fetch(`${host}${path}`, init);
      activeHost = host;
      return response;
    } catch (error) {
      if (init?.signal?.aborted) throw error;
      lastError = error;
    }
  }
  throw lastError instanceof Error ? lastError : new Error("Could not reach Maatu server.");
}
