import grammar from "@/grammar.json";
import type { Lang } from "./maatu-design";

// Sentence Studio engine: builds vetted colloquial sentences from grammar.json
// so the learner can assemble any sentence by tapping, see it word by word, and
// hear it. No LLM in this file; everything here is deterministic and checked.
// Romanized Latin only, never native script. No em dashes anywhere.

export type PersonId = "i" | "you" | "youp" | "he" | "she" | "we" | "they";
export type Tense = "present" | "cont" | "past" | "future" | "want" | "can" | "must";
export type Gender = "m" | "f";

export type Person = {
  id: PersonId; en: string; sub: string; dat: string; ne?: string; hint?: string;
  // The have-form (nanna hatra, mere paas, en kitta, ente kayyil) and the
  // possessive. Hindi possessives agree with the thing owned, not the owner.
  at: string; poss?: string; possM?: string; possF?: string; possPl?: string;
};
export type VerbEn = { base: string; past: string; ing: string; s: string };
// Commands, to a friend and politely: kodu / kodi. impNot is the do-not pair.
export type Imp = { imp?: [string, string]; impNot?: [string, string] };
export type VerbKn = Imp & { dict: string; pres: string; past: string; cont: string; neg: string; pastNeg: string; inf: string; want: string };
export type VerbHi = Imp & { dict: string; stem: string; contStem?: string; fut?: { m: string[]; f: string[] }; perf: { m: string; f: string; pl: string }; perfNeg?: { m: string; f: string; pl: string }; ne: boolean };
export type VerbTa = Imp & { dict: string; pres: string; past: string; fut: string; cont: string; inf: string };
// Malayalam carries no person endings at all: one form fits every subject.
export type VerbMl = Imp & { dict: string; pres: string; past: string; fut: string; cont: string; inf: string; pastNeg?: string };
// Telugu: stems plus person endings (chest + aanu = chestaanu). neg is the
// base every "not" form hangs on: cheyya + nu, cheyya + ledu, cheyya + ku.
export type VerbTe = Imp & { dict: string; pres: string; past: string; pastShe?: string; neg: string; noun: string; purp: string; want: string; contNeg: string; hort: string; must?: string; mustNot?: string };
export type VerbBn = Imp & { dict: string; pres: string[]; cont: string; past: string; fut: string; inf: string };
export type Verb = { id: string; group: "music" | "core"; en: VerbEn; note?: string; kn: VerbKn; hi: VerbHi; ta: VerbTa; ml: VerbMl; te: VerbTe; bn: VerbBn };
export type ObjectCat =
  | "instrument" | "music" | "language" | "study" | "food" | "drink" | "place"
  | "thing" | "clothes" | "transport" | "tech" | "media" | "money" | "sport" | "chore"
  | "health" | "people" | "documents" | "home";
export type PlaceAt = Record<Lang, string>;
export type ObjectWord = { id: string; at?: PlaceAt; en: string; kn: string; hi: string; hiG: Gender; hiPl?: boolean; ta: string; ml: string; te: string; bn: string; kind: "thing" | "place" | "language"; cat: ObjectCat; ill?: boolean; acc?: Partial<Record<Lang, string>>; hiTail?: string; tePlain?: string; bnPlain?: string; enByLang?: Record<Lang, string> };
export type TimeWord = { id: string; en: string; kn: string; hi: string; ta: string; ml: string; te: string; bn: string; tense?: Tense };
export type DeckEntry = { en: string; kn: string; hi: string; ta: string; ml: string; te: string; bn: string; trick?: string };
export type Rule = { title: string; body: string; example: string };
export type Frame = { id: string; en: string; kn: string; hi: string; hiF?: string; ta: string; ml: string; te: string; bn: string; slot: "thing" | "place"; why: string };
export type Command = { en: string; kn: [string, string]; hi: [string, string]; ta: [string, string]; ml: [string, string]; te: [string, string]; bn: [string, string] };
export type AdjForms = { attr: string; pred: string };
export type Adjective = {
  id: string; en: string; cat: string;
  kn: AdjForms; hi: { m: string; f: string }; ta: AdjForms; ml: AdjForms; te: AdjForms; bn: AdjForms;
};
export type SmallWord = { id: string; en: string; kn: string; hi: string; ta: string; ml: string; te: string; bn: string };

export type DeckId = "music" | "numbers" | "fruits" | "vegetables" | "countries" | "questions" | "little" | "describe" | "time";

type Data = {
  persons: Record<Lang, Person[]>;
  suffix: {
    kn: { pres: string[]; past: string[]; contAux: string[] };
    hi: { aux: string[]; habM: string[]; habF: string[]; contM: string[]; contF: string[]; futM: string[]; futF: string[]; wantM: string[]; wantF: string[] };
    ta: { pres: string[]; pastFut: string[]; contAux: string[]; wont: string[] };
  };
  verbs: Verb[];
  objects: ObjectWord[];
  times: TimeWord[];
  frames: Frame[];
  commands: Command[];
  commandNote: Record<Lang, string>;
  decks: Record<DeckId, DeckEntry[]>;
  rules: Record<Lang, Rule[]>;
  adjectives: Adjective[];
  adjCats: { id: string; label: string; emoji: string }[];
  quantities: SmallWord[];
  questionWords: SmallWord[];
  subjectExtras: SmallWord[];
  directions?: SmallWord[];
};

const DATA = grammar as unknown as Data;

export const PERSONS = DATA.persons;
export const VERBS: Verb[] = DATA.verbs;
export const OBJECTS: ObjectWord[] = DATA.objects;
const verbsById = new Map(VERBS.map(v => [v.id, v]));
const objectsById = new Map(OBJECTS.map(o => [o.id, o]));
export const TIMES: TimeWord[] = DATA.times;
export const FRAMES: Frame[] = DATA.frames;
export const COMMANDS: Command[] = DATA.commands;
export const COMMAND_NOTE = DATA.commandNote;
export const DECKS = DATA.decks;
export const RULES = DATA.rules;
export const ADJECTIVES: Adjective[] = DATA.adjectives;
export const ADJ_CATS = DATA.adjCats;
export const QUANTITIES: SmallWord[] = DATA.quantities;
export const QUESTION_WORDS: SmallWord[] = DATA.questionWords;
export const SUBJECT_EXTRAS: SmallWord[] = DATA.subjectExtras;
// Here, straight, left, slowly: the words that sit right before a command.
export const DIRECTIONS: SmallWord[] = DATA.directions ?? [];
export function adjById(id: string): Adjective | undefined {
  return ADJECTIVES.find((a) => a.id === id);
}
export function objectById(id: string): ObjectWord | undefined {
  return objectsById.get(id);
}
export const DECK_ORDER: { id: DeckId; label: string; blurb: string }[] = [
  { id: "music", label: "Music", blurb: "The words you use every day in a music room." },
  { id: "questions", label: "Questions", blurb: "Thirteen words that open every conversation." },
  { id: "little", label: "Little words", blurb: "My, your, to, in, with, and, but, because. The glue." },
  { id: "describe", label: "Describe", blurb: "Big, small, good, hot, new, fast, enough." },
  { id: "time", label: "Time and days", blurb: "Morning to night, Monday to Sunday, o clock." },
  { id: "numbers", label: "Numbers", blurb: "Count, pay, and count in a band." },
  { id: "fruits", label: "Fruits", blurb: "Market words." },
  { id: "vegetables", label: "Vegetables", blurb: "Kaayi at the end means a raw vegetable." },
  { id: "countries", label: "Countries", blurb: "Where are you from, in three languages." },
];

export const TENSES: { id: Tense; label: string; en: string }[] = [
  { id: "present", label: "Every day", en: "present" },
  { id: "cont", label: "Right now", en: "doing it now" },
  { id: "past", label: "Past", en: "already happened" },
  { id: "future", label: "Future", en: "will happen" },
  { id: "want", label: "Want to", en: "wish" },
  { id: "can", label: "Know how to", en: "ability" },
  { id: "must", label: "Have to", en: "a need or a duty" },
];

const PERSON_INDEX: Record<PersonId, number> = { i: 0, you: 1, youp: 2, he: 3, she: 4, we: 5, they: 6 };
export const PERSON_ORDER: PersonId[] = ["i", "you", "youp", "he", "she", "we", "they"];

export function person(lang: Lang, id: PersonId): Person {
  return PERSONS[lang][PERSON_INDEX[id]];
}

export function verbById(id: string): Verb | undefined {
  return verbsById.get(id);
}

export function objectLabel(o: ObjectWord, lang: Lang): string {
  return o.enByLang ? o.enByLang[lang] : o.en;
}

export type Choice = {
  person: PersonId;
  verb: string;
  tense: Tense;
  object?: string | null;
  time?: string | null;
  negative?: boolean;
  question?: boolean;
  // Hindi only: the gender of the subject (for I, you, we, they it is the
  // speaker's own gender; he and she are fixed).
  gender?: Gender;
};

// A verb form with the piece that stays (stem) and the piece that changes
// (ending), so the UI can light up exactly what the learner must listen for.
export type Form = { word: string; parts: string; stem?: string };
export type Piece = { word: string; meaning: string; role: "time" | "subject" | "object" | "verb" | "helper"; stem?: string };
export type Built = { sentence: string; english: string; pieces: Piece[]; note?: string };

// ............................................................ Kannada
function knQuestion(word: string): string {
  if (word.endsWith("lla")) return word.slice(0, -1) + "vaa";
  if (word.endsWith("tte")) return word.slice(0, -1) + "aa";
  if (word.endsWith("ku")) return word.slice(0, -1) + "aa";
  if (word.endsWith("de")) return word.slice(0, -1) + "yaa";
  if (/[aeiou]$/.test(word)) return word.slice(0, -1) + "aa";
  return word + "aa";
}

function knVerb(v: VerbKn, p: PersonId, t: Tense, neg: boolean): Form {
  const i = PERSON_INDEX[p];
  const s = DATA.suffix.kn;
  if (t === "present" || t === "future") {
    return neg ? { word: v.neg, parts: `${v.dict} + alla (not, every person)`, stem: v.neg.slice(0, -4) } : { word: v.pres + s.pres[i], parts: `${v.pres} + ${s.pres[i]}`, stem: v.pres };
  }
  if (t === "past") {
    return neg ? { word: v.pastNeg, parts: `${v.dict} + lilla (did not, every person)`, stem: v.pastNeg.slice(0, -5) } : { word: v.past + s.past[i], parts: `${v.past} + ${s.past[i]}`, stem: v.past };
  }
  if (t === "cont") {
    return neg ? { word: `${v.cont} illa`, parts: `${v.cont} + illa`, stem: v.cont } : { word: `${v.cont} ${s.contAux[i]}`, parts: `${v.cont} + ${s.contAux[i]}`, stem: v.cont };
  }
  if (t === "must") {
    return neg ? { word: v.want.replace(/beku$/, "bekilla"), parts: `${v.dict} + bekilla (no need)`, stem: v.want.slice(0, -4) } : { word: v.want, parts: `${v.dict} + beku (have to)`, stem: v.want.slice(0, -4) };
  }
  if (t === "want") {
    return neg ? { word: `${v.inf} ishta illa`, parts: `${v.inf} + ishta illa (no wish)`, stem: v.inf } : { word: v.want, parts: `${v.dict} + beku`, stem: v.want.slice(0, -4) };
  }
  return neg ? { word: `${v.inf} baralla`, parts: `${v.inf} + baralla`, stem: v.inf } : { word: `${v.inf} barutte`, parts: `${v.inf} + barutte`, stem: v.inf };
}

// ............................................................ Hindi
// In a compound verb (practice karna, kaam karna, khaana banaana) "nahin" sits
// right before the doing part: practice nahin karta, not nahin practice karta.
function hiNot(phrase: string, v: VerbHi): string {
  const lead = v.dict.split(" ").length - 1;
  if (!phrase.startsWith("nahin ") || lead === 0) return phrase;
  const words = phrase.slice(6).split(" ");
  return [...words.slice(0, lead), "nahin", ...words.slice(lead)].join(" ");
}

function hiVerb(v: VerbHi, p: PersonId, t: Tense, neg: boolean, g: Gender, objG: Gender | "pl" | null): Form {
  const f = hiForm(v, p, t, neg, g, objG);
  if (!neg) return f;
  const word = hiNot(f.word, v);
  return word === f.word ? f : { word, parts: f.parts };
}

function hiForm(v: VerbHi, p: PersonId, t: Tense, neg: boolean, g: Gender, objG: Gender | "pl" | null): Form {
  const i = PERSON_INDEX[p];
  const s = DATA.suffix.hi;
  const fem = p === "she" || (p !== "he" && g === "f");
  const plural = p === "you" || p === "youp" || p === "we" || p === "they";
  const not = neg ? "nahin " : "";
  if (t === "present") {
    const hab = (fem ? s.habF : s.habM)[i];
    return neg ? { word: `${not}${v.stem}${hab}`, parts: `nahin + ${v.stem} + ${hab}`, stem: `${not}${v.stem}` } : { word: `${v.stem}${hab} ${s.aux[i]}`, parts: `${v.stem} + ${hab} + ${s.aux[i]}`, stem: v.stem };
  }
  if (t === "cont") {
    const c = (fem ? s.contF : s.contM)[i];
    const stem = v.contStem ?? v.stem;
    return { word: `${not}${stem} ${c} ${s.aux[i]}`, parts: `${stem} + ${c} + ${s.aux[i]}`, stem: `${not}${stem}` };
  }
  if (t === "future") {
    if (v.fut) {
      const irregular = (fem ? v.fut.f : v.fut.m)[i];
      return { word: `${not}${irregular}`, parts: `${irregular} (irregular future)` };
    }
    const f = (fem ? s.futF : s.futM)[i];
    return { word: `${not}${v.stem}${f}`, parts: `${v.stem} + ${f}`, stem: `${not}${v.stem}` };
  }
  if (t === "past") {
    // Bhool gaya, pahunch gaya for yes; plain bhoola, pahuncha after nahin.
    const pf = not && v.perfNeg ? v.perfNeg : v.perf;
    if (v.ne) {
      const perf = objG === "pl" ? pf.pl : objG === "f" ? pf.f : pf.m;
      return { word: `${not}${perf}`, parts: `ne + ${perf} (matches the thing)` };
    }
    const perf = fem ? pf.f : plural ? pf.pl : pf.m;
    return { word: `${not}${perf}`, parts: `${perf} (matches the person)` };
  }
  if (t === "must") {
    return neg ? { word: `nahin ${v.dict} hai`, parts: `nahin + ${v.dict} + hai (no need)`, stem: v.dict } : { word: `${v.dict} hai`, parts: `${v.dict} + hai (have to)`, stem: v.dict };
  }
  if (t === "want") {
    const w = (fem ? s.wantF : s.wantM)[i];
    return neg ? { word: `${not}${v.dict} ${w}`, parts: `nahin + ${v.dict} + ${w}`, stem: `${not}${v.dict}` } : { word: `${v.dict} ${w} ${s.aux[i]}`, parts: `${v.dict} + ${w} + ${s.aux[i]}`, stem: v.dict };
  }
  return neg ? { word: `${v.dict} nahin aata`, parts: `${v.dict} + nahin aata`, stem: v.dict } : { word: `${v.dict} aata hai`, parts: `${v.dict} + aata hai`, stem: v.dict };
}

// ............................................................ Tamil
function taQuestion(word: string): string {
  if (word.endsWith("nga")) return word + "laa";
  if (word.endsWith("aa")) return word + "laa";
  if (word.endsWith("la")) return word + "iyaa";
  if (word.endsWith("re") || word.endsWith("tte")) return word.slice(0, -1) + "iyaa";
  if (word.endsWith("e")) return word.slice(0, -1) + "iyaa";
  if (word.endsWith("aaru")) return word.slice(0, -1) + "aa";
  if (word.endsWith("dhu")) return word.slice(0, -1) + "aa";
  return word + "aa";
}

function taVerb(v: VerbTa, p: PersonId, t: Tense, neg: boolean): Form {
  const i = PERSON_INDEX[p];
  const s = DATA.suffix.ta;
  if (t === "present") {
    return neg ? { word: `${v.inf} ${s.wont[i]}`, parts: `${v.inf} + ${s.wont[i]}`, stem: v.inf } : { word: v.pres + s.pres[i], parts: `${v.pres} + ${s.pres[i]}`, stem: v.pres };
  }
  if (t === "future") {
    return neg ? { word: `${v.inf} ${s.wont[i]}`, parts: `${v.inf} + ${s.wont[i]}`, stem: v.inf } : { word: v.fut + s.pastFut[i], parts: `${v.fut} + ${s.pastFut[i]}`, stem: v.fut };
  }
  if (t === "past") {
    return neg ? { word: `${v.inf}la`, parts: `${v.inf} + la (did not, every person)`, stem: v.inf } : { word: v.past + s.pastFut[i], parts: `${v.past} + ${s.pastFut[i]}`, stem: v.past };
  }
  if (t === "cont") {
    return neg ? { word: `${v.inf}la`, parts: `${v.inf} + la`, stem: v.inf } : { word: `${v.cont} ${s.contAux[i]}`, parts: `${v.cont} + ${s.contAux[i]}`, stem: v.cont };
  }
  if (t === "must") {
    return neg ? { word: `${v.inf} vendaam`, parts: `${v.inf} + vendaam (no need)`, stem: v.inf } : { word: `${v.inf}num`, parts: `${v.inf} + num (have to)`, stem: v.inf };
  }
  if (t === "want") {
    return neg ? { word: `${v.inf} vendaam`, parts: `${v.inf} + vendaam`, stem: v.inf } : { word: `${v.inf}num`, parts: `${v.inf} + num`, stem: v.inf };
  }
  return neg ? { word: `${v.inf} theriyaadhu`, parts: `${v.inf} + theriyaadhu`, stem: v.inf } : { word: `${v.inf} theriyum`, parts: `${v.inf} + theriyum`, stem: v.inf };
}

// ............................................................ Malayalam
// The one language here with no person agreement: njaan vaayikkunnu, nee
// vaayikkunnu, avar vaayikkunnu. Everything below is derived from four stored
// forms, so there is nothing to memorize per person.
function mlQuestion(word: string): string {
  if (word.endsWith("illa")) return word.slice(0, -1) + "e";
  if (word.endsWith("und") || word.endsWith("um") || word.endsWith("aam")) return word + "o";
  if (word.endsWith("yi")) return word.slice(0, -1) + "o";
  if (word.endsWith("i")) return word + "yo";
  if (/[aeiou]$/.test(word)) return word.slice(0, -1) + "o";
  return word + "o";
}

// Drop the um of the future and you have the stem every other form hangs on:
// vaayikkum gives vaayikk, so vaayikkilla (will not) and vaayikkanam (want to).
function mlStem(v: VerbMl): string {
  return v.fut.endsWith("um") ? v.fut.slice(0, -2) : v.fut;
}

function mlPastNeg(v: VerbMl): string {
  if (v.pastNeg) return v.pastNeg;
  if (v.past.endsWith("u")) return v.past.slice(0, -1) + "illa";
  if (v.past.endsWith("i")) return v.past + "yilla";
  return v.past + " illa";
}

function mlVerb(v: VerbMl, t: Tense, neg: boolean): Form {
  const stem = mlStem(v);
  if (t === "present") {
    return neg
      ? { word: `${stem}illa`, parts: `${stem} + illa (do not, every person)`, stem }
      : { word: v.pres, parts: `${stem} + unnu (every person)`, stem };
  }
  if (t === "future") {
    return neg
      ? { word: `${stem}illa`, parts: `${stem} + illa (will not, every person)`, stem }
      : { word: v.fut, parts: `${stem} + um (every person)`, stem };
  }
  if (t === "past") {
    return neg ? { word: mlPastNeg(v), parts: `${v.past} + illa (did not)` } : { word: v.past, parts: `${v.past} (past, every person)` };
  }
  if (t === "cont") {
    const negWord = v.pres.endsWith("unnu") ? v.pres.slice(0, -1) + "illa" : `${v.pres} illa`;
    return neg
      ? { word: negWord, parts: `${v.pres} + illa` , stem }
      : { word: v.cont, parts: `${stem} + unnund (happening right now)`, stem };
  }
  if (t === "must") {
    return neg ? { word: `${stem}enda`, parts: `${stem} + enda (no need)`, stem } : { word: `${stem}anam`, parts: `${stem} + anam (have to)`, stem };
  }
  if (t === "want") {
    return neg ? { word: `${stem}anda`, parts: `${stem} + anda (no wish)`, stem } : { word: `${stem}anam`, parts: `${stem} + anam (a wish)`, stem };
  }
  return neg ? { word: `${v.inf} ariyilla`, parts: `${v.inf} + ariyilla`, stem: v.inf } : { word: `${v.inf} ariyaam`, parts: `${v.inf} + ariyaam`, stem: v.inf };
}

// ............................................................ Telugu
// Person endings like Kannada and Tamil, with one surprise: she and it share
// the same ending (chestundi, chesindi). Every form is built from five stored
// pieces, so a new verb needs only its stems.
const TE_PRES = ["aanu", "aavu", "aaru", "aadu", "undi", "aamu", "aaru"];
const TE_CONT = ["unnaanu", "unnaavu", "unnaaru", "unnaadu", "unnadi", "unnaamu", "unnaaru"];
const TE_PAST = ["aanu", "aavu", "aaru", "aadu", "indi", "aamu", "aaru"];
const TE_NEG = ["nu", "vu", "ru", "du", "du", "mu", "ru"];

// Telugu asks with aa on the last word: chestaavu becomes chestaavaa, undi becomes undaa.
export function teQuestion(word: string): string {
  if (word.endsWith("aa")) return word;
  if (/[aeiou]$/.test(word)) return word.replace(/[aeiou]$/, "") + "aa";
  return word + "aa";
}

function teVerb(v: VerbTe, p: PersonId, t: Tense, neg: boolean): Form {
  const i = PERSON_INDEX[p];
  if (t === "present" || t === "future") {
    return neg
      ? { word: v.neg + TE_NEG[i], parts: `${v.neg} + ${TE_NEG[i]} (not)`, stem: v.neg }
      : { word: v.pres + TE_PRES[i], parts: `${v.pres} + ${TE_PRES[i]}`, stem: v.pres };
  }
  if (t === "past") {
    if (neg) return { word: `${v.neg}ledu`, parts: `${v.neg} + ledu (did not, every person)`, stem: v.neg };
    if (p === "she" && v.pastShe) return { word: v.pastShe, parts: `${v.pastShe} (she and it share this form)` };
    return { word: v.past + TE_PAST[i], parts: `${v.past} + ${TE_PAST[i]}`, stem: v.past };
  }
  if (t === "cont") {
    return neg
      ? { word: v.contNeg, parts: `${v.contNeg} (not doing it now, every person)` }
      : { word: v.pres + TE_CONT[i], parts: `${v.pres} + ${TE_CONT[i]}`, stem: v.pres };
  }
  if (t === "must") {
    const must = v.must ?? v.want.replace(/ani$/, "i");
    const noNeed = v.mustNot ?? (v.neg.endsWith("aa") ? `${v.neg}nakkarledu` : `${v.neg}kkarledu`);
    return neg ? { word: noNeed, parts: `${noNeed} (no need, every person)` } : { word: must, parts: `${must} (have to, every person)` };
  }
  if (t === "want") {
    return neg ? { word: `${v.want} ledu`, parts: `${v.want} + ledu (no wish)`, stem: v.want } : { word: `${v.want} undi`, parts: `${v.want} + undi (a wish)`, stem: v.want };
  }
  return neg ? { word: `${v.noun} raadu`, parts: `${v.noun} + raadu`, stem: v.noun } : { word: `${v.noun} vachchu`, parts: `${v.noun} + vachchu`, stem: v.noun };
}

// Kolkata Bangla distinguishes register, not the gender of the speaker.
// First person plural shares ami, third person plural shares she.
export function bnIndex(p: PersonId) {
  return p === "i" || p === "we" ? 0 : p === "you" ? 1 : p === "youp" ? 2 : 3;
}
function bnVerb(v: VerbBn, p: PersonId, t: Tense, neg: boolean): Form {
  const i = bnIndex(p);
  const na = neg ? " na" : "";
  if (t === "must") return { word: v.inf + " hobe" + na, parts: "obligation" };
  if (t === "can" || t === "want") {
    const aux = t === "can" ? ["pari", "paro", "paren", "pare"] : ["chai", "chao", "chan", "chay"];
    return { word: v.inf + " " + aux[i] + na, parts: v.inf + " + " + aux[i], stem: v.inf };
  }
  if (t === "past" && neg) return { word: v.pres[i] + "ni", parts: v.pres[i] + " + ni", stem: v.pres[i] };
  if (t === "present") return { word: v.pres[i] + na, parts: v.dict };
  const ending = (t === "cont" ? ["i", "o", "en", "e"] : t === "past" ? ["am", "e", "en", "o"] : ["bo", "be", "ben", "be"])[i];
  const stem = t === "future" ? v.fut : v[t];
  return { word: stem + ending + na, stem, parts: stem + " + " + ending };
}

export function verbForm(lang: Lang, verb: Verb, p: PersonId, t: Tense, neg = false, gender: Gender = "m", objG: Gender | "pl" | null = null): Form {
  if (lang === "kn") return knVerb(verb.kn, p, t, neg);
  if (lang === "hi") return hiVerb(verb.hi, p, t, neg, gender, objG);
  if (lang === "ml") return mlVerb(verb.ml, t, neg);
  if (lang === "bn") return bnVerb(verb.bn, p, t, neg);
  if (lang === "te") return teVerb(verb.te, p, t, neg);
  return taVerb(verb.ta, p, t, neg);
}

// ............................................................ English
function englishFor(c: Choice, verb: Verb, obj: ObjectWord | null, time: TimeWord | null, lang: Lang): string {
  const subj = person("kn", c.person).en;
  const third = c.person === "he" || c.person === "she";
  const be = c.person === "i" ? "am" : third ? "is" : "are";
  const objEn = obj ? objectLabel(obj, lang) : "";
  const timeEn = time ? time.en : "";
  const tail = [objEn, timeEn].filter(Boolean).join(" ");
  const cap = (s: string) => s.charAt(0).toUpperCase() + s.slice(1);
  let core = "";
  if (c.question) {
    const q =
      c.tense === "present" ? `${third ? "does" : "do"} ${subj} ${verb.en.base}`
      : c.tense === "cont" ? `${be} ${subj} ${verb.en.ing}`
      : c.tense === "past" ? `did ${subj} ${verb.en.base}`
      : c.tense === "future" ? `will ${subj} ${verb.en.base}`
      : c.tense === "want" ? `${third ? "does" : "do"} ${subj} want to ${verb.en.base}`
      : c.tense === "must" ? `${third ? "does" : "do"} ${subj} have to ${verb.en.base}`
      : `can ${subj} ${verb.en.base}`;
    return cap(`${c.negative ? q.replace(/^(\w+)/, "$1 not") : q} ${tail}`.trim()) + "?";
  }
  if (c.tense === "present") core = c.negative ? `${third ? "does" : "do"} not ${verb.en.base}` : third ? verb.en.s : verb.en.base;
  else if (c.tense === "cont") core = `${be}${c.negative ? " not" : ""} ${verb.en.ing}`;
  else if (c.tense === "past") core = c.negative ? `did not ${verb.en.base}` : verb.en.past;
  else if (c.tense === "future") core = `will${c.negative ? " not" : ""} ${verb.en.base}`;
  else if (c.tense === "want") core = c.negative ? `${third ? "does" : "do"} not want to ${verb.en.base}` : `${third ? "wants" : "want"} to ${verb.en.base}`;
  else if (c.tense === "must") core = c.negative ? `${third ? "does" : "do"} not have to ${verb.en.base}` : `${third ? "has" : "have"} to ${verb.en.base}`;
  else core = `${c.negative ? "cannot" : "can"} ${verb.en.base}`;
  return cap(`${subj} ${core} ${tail}`.trim()) + ".";
}

// ............................................................ Assemble
export function build(lang: Lang, c: Choice): Built | null {
  const verb = verbById(c.verb);
  if (!verb) return null;
  const obj = c.object ? objectById(c.object) ?? null : null;
  const time = c.time ? TIMES.find((t) => t.id === c.time) ?? null : null;
  const neg = Boolean(c.negative);
  const q = Boolean(c.question);
  const g: Gender = c.gender ?? "m";
  const pr = person(lang, c.person);
  const pieces: Piece[] = [];
  // Malayalam reaches a place with the at-form: office-il ethi.
  const objWord = obj ? (lang === "ml" && c.verb === "reach" && obj.at?.ml ? obj.at.ml : obj[lang]) : "";
  const objEn = obj ? objectLabel(obj, lang) : "";
  const english = englishFor(c, verb, obj, time, lang);
  let note = verb.note;

  if (lang === "bn") {
    const v = bnVerb(verb.bn, c.person, c.tense, neg);
    pieces.push({ word: c.tense === "must" ? pr.dat : pr.sub, meaning: pr.en, role: "subject" });
    if (q) pieces.push({ word: "ki", meaning: "yes or no question", role: "helper" });
    if (time) pieces.push({ word: time.bn, meaning: time.en, role: "time" });
    if (obj) {
      const word = c.verb === "meet" ? objWord + (/[aeiou]$/i.test(objWord) ? "r" : "er") + " shonge"
        : c.verb === "join" ? obj.at?.bn ?? objWord + "-e" : obj.acc?.bn ?? objWord;
      pieces.push({ word, meaning: objEn, role: "object" });
    }
    pieces.push({ word: v.word, meaning: v.parts, role: "verb", stem: v.stem });
    note = q ? "Ki after the person makes this a yes or no question."
      : c.tense === "must" ? "Use the to-me form with hobe. Hobe na means there is no need."
      : c.tense === "past" && neg ? "A negative past uses the present form with ni attached."
      : c.verb === "drink" ? "In everyday Bangla, khawa works for both food and drinks."
      : "The ending changes with the person and level of respect. He and she share one form.";
    return { sentence: pieces.map(p => p.word).join(" "), pieces, english, note };
  }

  if (time) pieces.push({ word: time[lang], meaning: time.en, role: "time" });

  if (lang === "kn") {
    const v = knVerb(verb.kn, c.person, c.tense, neg);
    const dative = c.tense === "want" || c.tense === "can";
    const subj = dative ? pr.dat : pr.sub;
    pieces.push({ word: subj, meaning: dative ? `to ${pr.en} (wish or ability sits with the person)` : pr.en, role: "subject" });
    if (obj) pieces.push({ word: objWord, meaning: objEn, role: "object" });
    const word = q ? knQuestion(v.word) : v.word;
    pieces.push({ word, meaning: `${v.parts}${q ? " + aa (question)" : ""}`, role: "verb", stem: v.stem });
    if (c.tense === "future" && !neg) note = "Spoken Kannada uses the present form for the future; the time word carries the meaning.";
    return { sentence: pieces.map((p) => p.word).join(" "), english, pieces, note };
  }

  if (lang === "hi") {
    const usesNe = c.tense === "past" && verb.hi.ne;
    const subj = c.tense === "can" || c.tense === "must" ? pr.dat : usesNe ? pr.ne ?? pr.sub : pr.sub;
    const v = hiVerb(verb.hi, c.person, c.tense, neg, g, obj ? (obj.hiPl ? "pl" : obj.hiG) : null);
    pieces.push({
      word: subj,
      meaning: c.tense === "can" ? `to ${pr.en} (ability sits with the person)` : c.tense === "must" ? `to ${pr.en} (a duty sits with the person)` : usesNe ? `${pr.en} + ne (past of a doing-verb)` : pr.en,
      role: "subject",
    });
    if (obj) pieces.push({ word: objWord, meaning: `${objEn}${obj.kind === "thing" || obj.kind === "language" ? (obj.hiG === "f" ? " (feminine word)" : " (masculine word)") : ""}`, role: "object" });
    pieces.push({ word: v.word, meaning: v.parts, role: "verb", stem: v.stem });
    const body = pieces.map((p) => p.word).join(" ");
    const sentence = q ? `kya ${body}` : body;
    if (q) pieces.unshift({ word: "kya", meaning: "question marker (yes or no question)", role: "helper" });
    if (usesNe && obj && obj.hiPl) note = `${objWord} counts as more than one, so the past verb ends in e.`;
    else if (usesNe && obj && obj.hiG === "f") note = `${objWord} is a feminine word, so the past verb ends in i.`;
    else if (c.person !== "he" && c.person !== "she" && c.tense !== "past" && c.tense !== "can") note = `Gender is yours: a ${g === "f" ? "woman" : "man"} says it this way. Flip the toggle to hear the other form.`;
    return { sentence, english, pieces, note };
  }

  if (lang === "ml") {
    const v = mlVerb(verb.ml, c.tense, neg);
    // A wish and a skill sit with the person: enikku vaayikkanam, enikku vaayikkaan ariyaam.
    const dative = c.tense === "can" || c.tense === "want";
    pieces.push({ word: dative ? pr.dat : pr.sub, meaning: dative ? `to ${pr.en} (${c.tense === "want" ? "a wish" : "ability"} sits with the person)` : pr.en, role: "subject" });
    if (obj) pieces.push({ word: objWord, meaning: objEn, role: "object" });
    const word = q ? mlQuestion(v.word) : v.word;
    pieces.push({ word, meaning: `${v.parts}${q ? " + o (question)" : ""}`, role: "verb", stem: v.stem });
    if (!note) note = "Malayalam never changes the verb for who is doing it. This exact form works for I, you, he, she, we and they.";
    return { sentence: pieces.map((p) => p.word).join(" "), english, pieces, note };
  }

  if (lang === "te") {
    const v = teVerb(verb.te, c.person, c.tense, neg);
    // A wish and a skill sit with the person: naaku cheyyaalani undi, naaku cheyyadam vachchu.
    const dative = c.tense === "can" || c.tense === "want";
    pieces.push({ word: dative ? pr.dat : pr.sub, meaning: dative ? `to ${pr.en} (${c.tense === "want" ? "a wish" : "ability"} sits with the person)` : pr.en, role: "subject" });
    if (obj) pieces.push({ word: objWord, meaning: objEn, role: "object" });
    const word = q ? teQuestion(v.word) : v.word;
    pieces.push({ word, meaning: `${v.parts}${q ? " + aa (question)" : ""}`, role: "verb", stem: v.stem });
    if (c.person === "she" && !note && c.tense !== "want" && c.tense !== "can" && !(neg && c.tense === "past")) note = "Telugu gives she the same ending as it: aame chestundi, adi chestundi.";
    return { sentence: pieces.map((p) => p.word).join(" "), english, pieces, note };
  }

  const v = taVerb(verb.ta, c.person, c.tense, neg);
  // Want and ability both sit with the person: enakku vaasikkanum, enakku vaasikka theriyum.
  const dative = c.tense === "can" || c.tense === "want";
  const subj = dative ? pr.dat : pr.sub;
  pieces.push({ word: subj, meaning: dative ? `to ${pr.en} (${c.tense === "want" ? "a wish" : "ability"} sits with the person)` : pr.en, role: "subject" });
  if (obj) pieces.push({ word: objWord, meaning: objEn, role: "object" });
  const word = q ? taQuestion(v.word) : v.word;
  pieces.push({ word, meaning: `${v.parts}${q ? " + aa (question)" : ""}`, role: "verb", stem: v.stem });
  return { sentence: pieces.map((p) => p.word).join(" "), english, pieces, note };
}

export { splitEnding } from "./syllables";

// Full person table for one verb, used by the flip card and by the checker
// prompt so the model corrects against the exact vetted forms.
export type TableRow = { person: string; sub: string; present: Form; past: Form; future: Form };
export function table(lang: Lang, verbId: string, gender: Gender = "m"): TableRow[] | null {
  const verb = verbById(verbId);
  if (!verb) return null;
  return PERSON_ORDER.map((p) => {
    const pr = person(lang, p);
    const label = pr.hint ? `${pr.sub} (${pr.en}, ${pr.hint})` : `${pr.sub} (${pr.en})`;
    return {
      person: label,
      sub: pr.sub,
      present: verbForm(lang, verb, p, "present", false, gender),
      past: verbForm(lang, verb, p, "past", false, gender),
      future: verbForm(lang, verb, p, "future", false, gender),
    };
  });
}

// A frame with its slot filled: "I like ___" + piano.
export function fillFrame(lang: Lang, frame: Frame, obj: ObjectWord, gender: Gender = "m"): { sentence: string; english: string } {
  const template = lang === "hi" && gender === "f" && frame.hiF ? frame.hiF : frame[lang];
  return {
    sentence: template.replace("___", obj[lang]),
    english: frame.en.replace("___", objectLabel(obj, lang)),
  };
}

// Three lines for today, seeded by the date so they change every day but stay
// stable through the day. Music verbs first, always.
export function todaysLines(lang: Lang, gender: Gender = "m"): Built[] {
  const day = Math.floor(Date.now() / 86_400_000);
  const music = VERBS.filter((v) => v.group === "music");
  const pick = <T,>(list: T[], salt: number) => list[(day * 7 + salt * 13) % list.length];
  const tenses: Tense[] = ["present", "past", "future", "can", "want", "cont"];
  const persons: PersonId[] = ["i", "she", "you", "we", "he", "they"];
  const out: Built[] = [];
  for (let n = 0; n < 3; n += 1) {
    const verb = pick(music, n + 1);
    const tense = pick(tenses, n + 2);
    const objects = OBJECTS.filter((o) => o.kind === "thing");
    const obj = verb.id === "listen" ? "music" : verb.id === "sing" ? "song" : verb.id === "learn" || verb.id === "teach" ? "language" : verb.id === "dance" ? null : pick(objects.filter((o) => ["piano", "guitar", "violin", "drums", "song", "music", "thissong"].includes(o.id)), n + 3).id;
    const time = tense === "past" ? "yesterday" : tense === "future" ? "tomorrow" : tense === "present" ? "everyday" : tense === "cont" ? "now" : null;
    const built = build(lang, { person: pick(persons, n + 4), verb: verb.id, tense, object: obj, time, gender, question: n === 2 });
    if (built) out.push(built);
  }
  return out;
}

// Compact reference text for the Gemini checker and the voice tutor.
export function referenceText(lang: Lang): string {
  const lines: string[] = [];
  lines.push(`RULES:`);
  for (const r of RULES[lang]) lines.push(`- ${r.title}: ${r.body} Example: ${r.example}`);
  lines.push(`\nVERB TABLES (present / past / future, persons in order I, you, you polite, he, she, we, they):`);
  for (const verb of VERBS) {
    const rows = table(lang, verb.id) ?? [];
    const pres = rows.map((r) => r.present.word).join(", ");
    const past = rows.map((r) => r.past.word).join(", ");
    const fut = rows.map((r) => r.future.word).join(", ");
    const sample = build(lang, { person: "i", verb: verb.id, tense: "present", negative: true });
    const want = build(lang, { person: "i", verb: verb.id, tense: "want" });
    const can = build(lang, { person: "i", verb: verb.id, tense: "can" });
    lines.push(`- ${verb.en.base} (${verb[lang].dict}): present ${pres}; past ${past}; future ${fut}; not: ${sample?.sentence}; want to: ${want?.sentence}; know how to: ${can?.sentence}`);
  }
  lines.push(`\nFRAMES: ${FRAMES.map((f) => `${f.en} = ${f[lang]}${f.hiF && lang === "hi" ? ` (woman: ${f.hiF})` : ""}`).join("; ")}`);
  lines.push(`COMMANDS (polite / friend): ${COMMANDS.map((c) => `${c.en} = ${c[lang][0]} / ${c[lang][1]}`).join("; ")}`);
  lines.push(`OBJECTS: ${OBJECTS.map((o) => `${objectLabel(o, lang)} = ${o[lang]}${lang === "hi" && o.kind !== "place" ? ` (${o.hiG})` : ""}`).join("; ")}`);
  lines.push(`TIME WORDS: ${TIMES.map((t) => `${t.en} = ${t[lang]}`).join("; ")}`);
  for (const deck of DECK_ORDER) {
    lines.push(`${deck.label.toUpperCase()}: ${DECKS[deck.id].map((d) => `${d.en} = ${d[lang]}`).join("; ")}`);
  }
  return lines.join("\n");
}

// The handful of questions a beginner actually asks out loud. Vetted here
// because a model asked to build one from a bare question word invents a case
// ending that does not exist (it wrote evidekkugaanu for evidekkaanu once).
const ASKED: Record<Lang, string[]> = {
  kn: [
    "where are you going = elli hogtira",
    "what is this = idu enu",
    "how much is this = idu eshtu",
    "what is your name = nimma hesaru enu",
    "do you know Kannada = nimage Kannada gottaa",
    "what did you say = enu heldri",
    "what time is it = eshtu gante",
  ],
  hi: [
    "where are you going = aap kahaan jaa rahe hain",
    "what is this = yeh kya hai",
    "how much is this = yeh kitne ka hai",
    "what is your name = aapka naam kya hai",
    "do you know Hindi = kya aapko Hindi aati hai",
    "what did you say = aapne kya kaha",
    "what time is it = kitne baje hain",
  ],
  ta: [
    "where are you going = enga poreenga",
    "what is this = idhu enna",
    "how much is this = idhu evlo",
    "what is your name = unga peru enna",
    "do you know Tamil = ungalukku Tamil theriyumaa",
    "what did you say = enna sonneenga",
    "what time is it = mani enna",
  ],
  ml: [
    "where are you going = ningal evideykkaanu pokunnathu",
    "what is this = ithu enthaanu",
    "how much is this = ithu ethrayaanu",
    "what is your name = ningalude peru enthaanu",
    "do you know Malayalam = ningalkku Malayalam ariyaamo",
    "what did you say = ningal enthu paranju",
    "what time is it = ethra mani aayi",
  ],
  bn: [
    "where are you going = apni kothay jachchhen", "what is this = eta ki",
    "how much is this = eta koto", "what is your name = apnar naam ki",
    "do you know Bengali = apni ki Bangla janen", "what did you say = apni ki bollen",
    "what time is it = kota baje",
  ],
  te: [
    "where are you going = meeru ekkadiki veltunnaaru",
    "what is this = idi enti",
    "how much is this = idi entha",
    "what is your name = mee peru enti",
    "do you know Telugu = meeku Telugu vachchaa",
    "what did you say = meeru emannaaru",
    "what time is it = time entha ayyindi",
  ],
};

// A shorter reference for the live coach, which runs once per spoken turn and
// has to answer while the conversation is still going. Rules, one line per
// verb, the frames and the time words: enough to judge a sentence, without the
// decks and scripts that the full referenceText carries.
export function referenceCompact(lang: Lang): string {
  const lines: string[] = [`RULES: ${RULES[lang].map((r) => `${r.title}: ${r.body} (${r.example})`).join(" ")}`];
  lines.push("VERBS (dictionary form, then I-form in the present, the past, and the future):");
  for (const verb of VERBS) {
    const pres = build(lang, { person: "i", verb: verb.id, tense: "present" })?.sentence;
    const past = build(lang, { person: "i", verb: verb.id, tense: "past" })?.sentence;
    const fut = build(lang, { person: "i", verb: verb.id, tense: "future" })?.sentence;
    lines.push(`- ${verb.en.base} = ${verb[lang].dict}: ${pres} / ${past} / ${fut}`);
  }
  lines.push(`PERSON WORDS: ${PERSONS[lang].map((p) => `${p.sub} (${p.en}${p.hint ? ", " + p.hint : ""})`).join("; ")}`);
  lines.push(`FRAMES: ${FRAMES.map((f) => `${f.en} = ${f[lang]}`).join("; ")}`);
  lines.push(`TIME WORDS: ${TIMES.map((t) => `${t.en} = ${t[lang]}`).join("; ")}`);
  lines.push(`COMMANDS (polite / friend): ${COMMANDS.map((c) => `${c.en} = ${c[lang][0]} / ${c[lang][1]}`).join("; ")}`);
  // Question words and the little glue words, because a learner asking a
  // question is exactly where a model invents a form that does not exist.
  lines.push(`QUESTION WORDS: ${DECKS.questions.map((d) => `${d.en} = ${d[lang]}`).join("; ")}`);
  lines.push(`LITTLE WORDS: ${DECKS.little.map((d) => `${d.en} = ${d[lang]}`).join("; ")}`);
  lines.push(`QUESTIONS PEOPLE ACTUALLY ASK, use these exact forms: ${ASKED[lang].join("; ")}`);
  return lines.join("\n");
}
