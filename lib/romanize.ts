import { NATIVE_SCRIPT, romanizeDisplay } from "./romanize-client";

export function hasNativeScript(text: string) {
  return NATIVE_SCRIPT.test(text);
}

// Preserve the server API contract for older installed clients. The script
// itself identifies the language, including code-mixed lines.
export async function romanizeText(text: string, _sourceLanguageCode: string) {
  return romanizeDisplay(text.trim());
}
