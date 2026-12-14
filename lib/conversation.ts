export const voiceTargets = {
  en: "English",
  kn: "Kannada",
  hi: "Hindi",
  ta: "Tamil",
  ml: "Malayalam",
  te: "Telugu",
  bn: "Bengali",
  fr: "French",
} as const;
export type VoiceTarget = keyof typeof voiceTargets;
export type Scene = { role: string; goal: string; twist: string };
export type VoicePrefs = { formal: boolean; patient: boolean; target: VoiceTarget };
export const defaults: VoicePrefs = { formal: false, patient: false, target: "en" };
const key = "maatu-voice-options-v1";
export function getPrefs(): VoicePrefs {
  try {
    const stored = JSON.parse(localStorage.getItem(key) || "{}");
    return {
      formal: stored.formal === true,
      patient: stored.patient === true,
      target: Object.hasOwn(voiceTargets, stored.target) ? stored.target : "en",
    };
  } catch {
    return defaults;
  }
}
export function savePrefs(value: VoicePrefs) {
  try {
    localStorage.setItem(key, JSON.stringify(value));
    return true;
  } catch {
    return false;
  }
}
export function callOptions(data: Record<string, unknown>, companion: boolean) {
  const plain = (v: unknown, n: number) =>
    typeof v === "string"
      ? v
          .replace(/[\u0000-\u001f]+/gu, " ")
          .trim()
          .slice(0, n)
      : "";
  const role = plain((data.scene as Scene)?.role, 55),
    goal = plain((data.scene as Scene)?.goal, 140);
  return {
    formal: data.formal === true,
    patient: data.patient === true,
    scene: companion && role && goal ? { role, goal, twist: plain((data.scene as Scene)?.twist, 80) } : undefined,
  };
}
