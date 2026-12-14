import { objectById, verbById, type Gender } from "./grammar";
import { buildLine, fullChoice } from "./related";
import { objectsFor, whenAllowed, wordInLang, verbInLang, type PathLang, type Role } from "./sentence-path";
import { shapeById, type ShapeChoice, type ShapeId, type Slot } from "./shapes";
import type { LineSpec } from "./situations";

// A new pattern starts from a complete example. Nothing hidden in the old
// pattern (negative, amount, name, question...) can leak into the next one.
const seeds: Record<ShapeId, Partial<ShapeChoice>> = {
  does: { object: "piano", timeWord: true },
  isAdj: { subject: "tea", adj: "hot" },
  isNoun: { object: "mango" },
  have: { object: "change" },
  want: { object: "water", adj: "hot", quant: "alittle" },
  like: { object: "thissong" },
  thereIs: { object: "milk", question: true },
  whereIs: { object: "phone" },
  howMuch: { object: "tomato", quant: "onekilo" },
  request: { object: "water", quant: "alittle" },
  lets: { verb: "drink", object: "tea" },
  goingTo: { place: "market", verb2: "buy", object: "vegetables" },
  whQuestion: { qword: "where", who: "youp", verb: "go", when: "cont" },
  tell: { verb: "stop", direction: "here" },
  feel: { object: "fever" },
};

export function example(shape: ShapeId): LineSpec {
  return { shape, ...seeds[shape] };
}

export function slots(c: ShapeChoice): Slot[] {
  if (c.shape === "does") return ["who", "verb", "object", "time"];
  if (c.shape === "whQuestion") return ["qword", "who", "verb", "time"];
  if (c.shape === "whereIs" && c.the) return ["adj", "object"];
  if (c.shape === "have" && objectById(c.object ?? "")?.ill) return ["who", "object"];
  return shapeById(c.shape).slots;
}

export function slotFor(c: ShapeChoice, role: Role, index: number, count: number): Slot | null {
  const fields = slots(c);
  const first = (...keys: Slot[]) => keys.find((k) => fields.includes(k)) ?? null;
  if (role === "who") return first("who", "subject");
  if (role === "when")
    return first("qword", "direction", "time", ...(c.place && !index ? ["placeAt" as const] : []), "quant", "place", "placeAt");
  if (role === "what") return count > 1 && !index && c.adj ? first("adj") : first("object");
  if (role === "action") {
    if (c.shape === "goingTo" && index) return null;
    return c.shape === "isAdj" ? "adj" : first("verb", "verb2");
  }
  return null;
}

export function fits(lang: PathLang, c: ShapeChoice) {
  if (lang !== "fr" && c.shape === "tell" && !verbById(c.verb)?.[lang][c.negative ? "impNot" : "imp"]) return false;
  if (lang !== "fr") return true;
  if (!["does", "tell"].includes(c.shape) || !verbInLang(c.verb, lang) || !wordInLang(c.object, lang)) return false;
  return Boolean(buildLine(lang, c)?.sentence);
}

export const actionOf = (c: ShapeChoice) => (c.shape === "goingTo" ? c.verb2 : c.verb);
export const pairsWords = (c: ShapeChoice) => ["does", "tell", "lets", "goingTo"].includes(c.shape);
export function matchingObjects(c: ShapeChoice, lang: PathLang) {
  return objectsFor(actionOf(c)).filter((id) => wordInLang(id, lang) && fits(lang, { ...c, object: id }));
}

export function changeAction(c: ShapeChoice, id: string, lang: PathLang): ShapeChoice {
  const next = { ...c, [c.shape === "goingTo" ? "verb2" : "verb"]: id };
  if (c.shape === "whQuestion") return next;
  const matches = matchingObjects(next, lang);
  if (!next.object || !matches.includes(next.object)) {
    next.object = matches[0] ?? null;
    next.adj = next.quant = null;
  }
  if (!whenAllowed(id, next.when, next.object)) next.when = "present";
  if (next.shape === "tell" && id !== c.verb) next.direction = null;
  return next;
}

export function changeObject(c: ShapeChoice, object: string | null) {
  const next = { ...c, object };
  if (!whenAllowed(c.verb, c.when, object)) next.when = "present";
  if (objectById(object ?? "")?.ill && c.shape === "have") next.adj = next.quant = null;
  return next;
}

export function asLanguage(spec: LineSpec, gender: Gender, lang: PathLang) {
  const c = fullChoice(spec, gender);
  if (fits(lang, c)) return c;
  if (lang === "fr" && ["does", "tell"].includes(c.shape)) {
    const alternative = changeAction(c, c.verb, lang);
    if (fits(lang, alternative)) return alternative;
  }
  return fullChoice(example("does"), gender);
}
