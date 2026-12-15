// One-time permission before voice or sentences leave the phone for an AI
// service (App Store guideline 5.1.2). Native apps only: the website keeps its
// existing flow. No em dashes anywhere.

const KEY = "maatu-ai-consent";

export const AI_DECLINED = "Maatu needs your permission to use its AI voice services. You can allow it in Settings.";

// Paths that send speech or sentences to LiveKit, Sarvam AI or Google Gemini.
const AI_PATHS = ["/api/token", "/api/hear", "/api/say", "/api/check", "/api/coach-live", "/api/report"];
export const needsAiConsent = (path: string) => AI_PATHS.some((p) => path === p || path.startsWith(`${p}?`));

let granted: boolean | null = null;
let asking: { promise: Promise<boolean>; resolve: (ok: boolean) => void } | null = null;
const listeners = new Set<() => void>();
const notify = () => listeners.forEach((fn) => fn());

export function hasAiConsent(): boolean {
  if (granted === null) {
    try {
      granted = window.localStorage.getItem(KEY) === "yes";
    } catch {
      granted = false;
    }
  }
  return granted;
}

export function setAiConsent(ok: boolean) {
  granted = ok;
  try {
    window.localStorage.setItem(KEY, ok ? "yes" : "no");
  } catch {
    // The choice still holds for this session.
  }
  asking?.resolve(ok);
  asking = null;
  notify();
}

// Resolves at once when allowed, otherwise opens the sheet and waits.
export function askAiConsent(): Promise<boolean> {
  if (hasAiConsent()) return Promise.resolve(true);
  if (!asking) {
    let resolve: (ok: boolean) => void = () => undefined;
    const promise = new Promise<boolean>((done) => { resolve = done; });
    asking = { promise, resolve };
    notify();
  }
  return asking.promise;
}

export const isAskingAiConsent = () => asking !== null;

export function aiConsentAnswered(): boolean {
  try {
    return window.localStorage.getItem(KEY) !== null;
  } catch {
    return false;
  }
}

export function onAiConsentChange(fn: () => void) {
  listeners.add(fn);
  return () => { listeners.delete(fn); };
}
