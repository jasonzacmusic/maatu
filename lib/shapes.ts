import {
  build,
  teQuestion, bnIndex, verbForm,
  adjById,
  DIRECTIONS,
  objectById,
  person as personOf,
  QUANTITIES,
  QUESTION_WORDS,
  SUBJECT_EXTRAS,
  TIMES,
  verbById,
  type Adjective,
  type Gender,
  type Imp,
  type ObjectWord,
  type PersonId,
} from "./grammar";
import type { Lang } from "./maatu-design";
import { frenchTell, type Part, type PathChoice, type PathLang, type PathResult, type Role } from "./sentence-path";

// Sentence shapes. The builder used to make one shape only, "someone does
// something", and just swapped the words inside it. A beginner needs the other
// shapes too: this is hot, I have no change, where is the bus, please give me
// a little water, I am going to the market to buy vegetables.
//
// Six Indian languages cover all patterns. French supports actions and commands.

export type ShapeId =
  | "does" | "isAdj" | "isNoun" | "have" | "want" | "like"
  | "thereIs" | "whereIs" | "howMuch" | "request" | "goingTo" | "lets" | "whQuestion"
  | "tell" | "feel";

export type Slot =
  | "who" | "subject" | "verb" | "verb2" | "object" | "adj" | "quant"
  | "place" | "placeAt" | "time" | "qword" | "direction";

export type Toggle = "negative" | "question" | "tense" | "register" | "timeWord";

export type Shape = {
  id: ShapeId;
  label: string;
  emoji: string;
  example: string;
  blurb: string;
  slots: Slot[];
  toggles: Toggle[];
};

export const SHAPES: Shape[] = [
  {
    id: "does", label: "Someone does something", emoji: "🎬",
    example: "I play the piano every day", blurb: "The everyday sentence. Any person, any action, any time.",
    slots: ["who", "verb", "object", "adj", "time"], toggles: ["negative", "question", "tense", "timeWord"],
  },
  {
    id: "tell", label: "Ask someone to do it", emoji: "📣",
    example: "Please stop here", blurb: "Tell a driver, an officer, a shopkeeper or a friend what to do. Politely, or the friendly way.",
    slots: ["verb", "object", "direction"], toggles: ["negative", "register"],
  },
  {
    id: "whQuestion", label: "Ask where, what, why", emoji: "❓",
    example: "Where are you going?", blurb: "A real question, not just a yes or no one.",
    slots: ["qword", "who", "verb"], toggles: ["tense"],
  },
  {
    id: "isAdj", label: "Something is ___", emoji: "🌡️",
    example: "This tea is very hot", blurb: "Describe a thing. The word for hot changes shape here.",
    slots: ["subject", "adj"], toggles: ["negative", "question"],
  },
  {
    id: "isNoun", label: "This is a ___", emoji: "👉",
    example: "This is a mango", blurb: "Name a thing you are pointing at.",
    slots: ["subject", "object"], toggles: ["negative", "question"],
  },
  {
    id: "have", label: "I have ___", emoji: "🤲",
    example: "I do not have change", blurb: "Having something sits with the person in a special form.",
    slots: ["who", "quant", "adj", "object"], toggles: ["negative", "question"],
  },
  {
    id: "want", label: "I want ___", emoji: "🙏",
    example: "I want a little hot water", blurb: "Wanting a thing, not an action.",
    slots: ["who", "quant", "adj", "object"], toggles: ["negative", "question"],
  },
  {
    id: "feel", label: "I have a fever, a pain", emoji: "🤒",
    example: "I have a headache", blurb: "For the doctor and the medical shop. A fever or a pain sits with the person, like a wish does.",
    slots: ["who", "object"], toggles: ["negative", "question"],
  },
  {
    id: "like", label: "I like ___", emoji: "❤️",
    example: "I like this song", blurb: "Liking also sits with the person, never as the subject.",
    slots: ["who", "adj", "object"], toggles: ["negative", "question"],
  },
  {
    id: "thereIs", label: "Is there ___?", emoji: "🔍",
    example: "Is there hot water at home?", blurb: "Whether a thing exists, here or anywhere.",
    slots: ["placeAt", "quant", "adj", "object"], toggles: ["negative", "question"],
  },
  {
    id: "whereIs", label: "Where is ___?", emoji: "📍",
    example: "Where is my phone?", blurb: "The question you will ask most often.",
    slots: ["who", "adj", "object"], toggles: [],
  },
  {
    id: "howMuch", label: "How much is ___?", emoji: "💰",
    example: "How much is one kilo of tomatoes?", blurb: "The market question.",
    slots: ["quant", "adj", "object"], toggles: [],
  },
  {
    id: "request", label: "Please give me ___", emoji: "🫱",
    example: "Please give me a little water", blurb: "A polite ask, and the same ask to a friend.",
    slots: ["quant", "adj", "object"], toggles: ["register"],
  },
  {
    id: "goingTo", label: "Going somewhere to do something", emoji: "🛺",
    example: "I am going to the market to buy vegetables", blurb: "Two ideas in one line: where, and what for.",
    slots: ["who", "place", "verb2", "object"], toggles: [],
  },
  {
    id: "lets", label: "Let's ___", emoji: "🤝",
    example: "Let's drink tea", blurb: "Suggest something to the person in front of you.",
    slots: ["verb", "object", "adj"], toggles: [],
  },
];

export function shapeById(id: ShapeId): Shape {
  return SHAPES.find((s) => s.id === id) ?? SHAPES[0];
}

// ............................................................ choice
export type ShapeChoice = PathChoice & {
  shape: ShapeId;
  subject: string;   // "this", "that", or an object id
  adj: string | null;
  quant: string | null;
  place: string | null;
  verb2: string;
  qword: string;
  polite: boolean;
  // A command can say where or how: stop HERE, drive SLOWLY.
  direction?: string | null;
  // Where is THE bus stand, not where is my bus stand.
  the?: boolean;
  // The same line as want, said as a need: do you need the Aadhaar card?
  need?: boolean;
};

// ............................................................ negation
// Each language negates a predicate its own way. These rules were written
// against the exact predicate forms stored in grammar.json and every one of
// the 43 adjectives was read back in all six Indian languages before shipping.
function negPred(lang: Lang, adj: Adjective): string {
  if (lang === "bn") return adj.id === "crowded" ? "bhir nei" : adj.id === "angry" ? "rege nei" : adj.bn.pred + " noy";
  if (lang === "hi") return `${adj.hi.m} nahin`;
  const { attr, pred } = adjForms(lang, adj);
  if (lang === "te") {
    // A state (vedigaa undi) flips undi to ledu; a kind of thing (peddadi) adds kaadu.
    if (pred.endsWith(" undi")) return pred.slice(0, -5) + " ledu";
    return `${pred} kaadu`;
  }
  if (lang === "kn") {
    if (pred.endsWith("ide")) return pred.slice(0, -3) + "illa";
    if (pred.endsWith("du")) return `${attr} alla`;
    return `${pred} alla`;
  }
  if (lang === "ta") {
    if (pred.endsWith("irukku")) return pred.slice(0, -6).trim() + " illa";
    if (pred.endsWith("su") || pred.endsWith("dhu")) return `${attr} illa`;
    return `${pred} illa`;
  }
  if (pred.endsWith("aanu")) return pred.slice(0, -4) + "alla";
  if (pred.endsWith("und")) return pred.slice(0, -3) + "illa";
  return `${pred} alla`;
}

function adjForms(lang: Lang, adj: Adjective) {
  return lang === "kn" ? adj.kn : lang === "ta" ? adj.ta : lang === "te" ? adj.te : lang === "bn" ? adj.bn : adj.ml;
}

function predOf(lang: Lang, adj: Adjective, negative: boolean): string {
  if (negative) return negPred(lang, adj);
  if (lang === "hi") return `${adj.hi.m} hai`;
  return adjForms(lang, adj).pred;
}

// Hindi adjectives and possessives agree with the thing, so they need to know
// which thing: aam is masculine (bada aam), kitaab feminine (badi kitaab).
function hiForm(m: string, f: string, pl: string | undefined, obj: ObjectWord | null): string {
  if (!obj) return m;
  if (obj.hiPl && pl) return pl;
  return obj.hiG === "f" ? f : m;
}

function attrOf(lang: Lang, adj: Adjective, obj: ObjectWord | null): string {
  if (lang === "hi") return hiForm(adj.hi.m, adj.hi.f, adj.hi.m === adj.hi.f ? adj.hi.m : adj.hi.m.replace(/a$/, "e"), obj);
  return adjForms(lang, adj).attr;
}

function possOf(lang: Lang, p: PersonId, obj: ObjectWord | null): string {
  const pr = personOf(lang, p);
  if (lang === "hi") return hiForm(pr.possM ?? "", pr.possF ?? "", pr.possPl, obj);
  return pr.poss ?? "";
}

// ............................................................ pieces
const part = (word: string, role: Role): Part => ({ word, role });

function nounPhrase(lang: Lang, c: ShapeChoice, obj: ObjectWord | null, useQuant: boolean, useAdj: boolean): Part[] {
  const out: Part[] = [];
  if (useQuant && c.quant) {
    const q = QUANTITIES.find((x) => x.id === c.quant);
    if (q) out.push(part(lang === "hi" && obj?.hiG === "f" && q[lang] === "thoda" ? "thodi" : q[lang], "when"));
  }
  if (useAdj && c.adj) {
    const a = adjById(c.adj);
    if (a) out.push(part(attrOf(lang, a, obj), "what"));
  }
  if (lang === "bn" && obj?.id === "rice" && c.quant === "onekilo") out.push(part("chal", "what"));
  else if (obj) out.push(part(lang === "bn" && c.shape !== "lets" && c.shape !== "goingTo" && c.shape !== "tell" ? obj.bnPlain ?? obj.bn : obj[lang], "what"));
  return out;
}

// Place words are stored as destinations (manege, veetukku). Asking where one
// is needs the plain word: mane elli ide, veedu enga irukku.
const PLACE_PLAIN_ML: Record<string, string> = { home: "veedu", temple: "ambalam", church: "palli", village: "naadu" };
const PLACE_PLAIN_TA: Record<string, string> = { home: "veedu" };
// Telugu stores the plain word next to the destination when ki does not simply drop off (intiki, illu).
const PLACE_PLAIN_TE: Record<string, string> = { home: "illu" };
function placePlain(lang: Lang, o: ObjectWord): string {
  if (lang === "bn") return o.bnPlain ?? o.bn;
  const w = o[lang];
  if (lang === "kn") return w.replace(/-?ge$/, "");
  if (lang === "ta") return PLACE_PLAIN_TA[o.id] ?? w.replace(/-?k?ku$/, "");
  if (lang === "hi") return w.replace(/ (pe|mein|tak|ko)$/, "");
  if (lang === "ml") return PLACE_PLAIN_ML[o.id] ?? w.replace(/-?y?ilekku$/, "");
  if (lang === "te") return o.tePlain ?? PLACE_PLAIN_TE[o.id] ?? w.replace(/ ?(ki|ku)$/, "");
  return w;
}

// Mujhe chot lagi hai, mujhe ulti ho rahi hai: some Hindi illnesses need a verb, not hai.
function illTail(L: Lang, obj: ObjectWord | null, neg: boolean, is: { exist: string; notExist: string }): string {
  if (L === "hi" && obj?.hiTail) return neg ? `nahin ${obj.hiTail}` : obj.hiTail;
  return neg ? is.notExist : is.exist;
}

function subjectWord(lang: Lang, c: ShapeChoice): { word: string; obj: ObjectWord | null } {
  const extra = SUBJECT_EXTRAS.find((s) => s.id === c.subject);
  if (extra) return { word: extra[lang], obj: null };
  const obj = objectById(c.subject);
  // A place as the subject is the plain name (the temple is far), never the
  // going-to form; a crowd is IN the place (gudilo rush gaa undi).
  if (obj && obj.kind === "place") {
    const at = (obj as ObjectWord & { at?: Partial<Record<Lang, string>> }).at?.[lang];
    return { word: c.adj === "crowded" && at ? at : placePlain(lang, obj), obj };
  }
  // The thing being described is a particular one: the film is good, not a film is good.
  if (obj) return { word: obj[lang].replace(/^(ondu|ek|oru|oka) /, ""), obj };
  return { word: SUBJECT_EXTRAS[0][lang], obj: null };
}

// Existence and identity words, per language.
const IS: Record<Lang, { exist: string; notExist: string; identity: string; notIdentity: string }> = {
  kn: { exist: "ide", notExist: "illa", identity: "", notIdentity: "alla" },
  hi: { exist: "hai", notExist: "nahin hai", identity: "hai", notIdentity: "nahin hai" },
  ta: { exist: "irukku", notExist: "illa", identity: "", notIdentity: "illa" },
  ml: { exist: "und", notExist: "illa", identity: "aanu", notIdentity: "alla" },
  bn: { exist: "achhe", notExist: "nei", identity: "", notIdentity: "noy" },
  te: { exist: "undi", notExist: "ledu", identity: "", notIdentity: "kaadu" },
};

const WANT: Record<Lang, [string, string]> = {
  kn: ["beku", "beda"], hi: ["chaahiye", "nahin chaahiye"],
  ta: ["venum", "vendaam"], ml: ["venam", "venda"], bn: ["chai", "chai na"], te: ["kaavaali", "vaddu"],
};
const LIKE: Record<Lang, [string, string]> = {
  kn: ["ishta", "ishta illa"], hi: ["pasand hai", "pasand nahin"],
  ta: ["pudikkum", "pudikkaadhu"], ml: ["ishtamaanu", "ishtamalla"], bn: ["bhalo lage", "bhalo lage na"], te: ["ishtam", "ishtam ledu"],
};
const WHERE: Record<Lang, string> = { kn: "elli ide", hi: "kahaan hai", ta: "enga irukku", ml: "evideyaanu", bn: "kothay", te: "ekkada undi" };
// A person is never "where is it": Kannada and Tamil use the respectful they-form.
const WHERE_PERSON: Record<Lang, string> = { kn: "elli iddaare", hi: "kahaan hain", ta: "enga irukkaanga", ml: "evideyaanu", bn: "kothay", te: "ekkada unnaaru" };
const HI_RESPECT = new Set(["doctor", "officer", "landlord", "father", "mother", "husband", "manager"]);
// Your own son, daughter, wife or child takes the plain he, she or it form.
const WHERE_FAMILY: Record<string, Partial<Record<Lang, string>>> = {
  son: { kn: "elli iddaane", hi: "kahaan hai", ta: "enga irukkaan", te: "ekkada unnaadu" },
  daughter: { kn: "elli iddaale", hi: "kahaan hai", ta: "enga irukkaa", bn: "kothay", te: "ekkada undi" },
  wife: { kn: "elli iddaale", hi: "kahaan hai", ta: "enga irukkaa", bn: "kothay", te: "ekkada undi" },
  child: { kn: "elli ide", hi: "kahaan hai", ta: "enga irukku", bn: "kothay", te: "ekkada undi" },
};
const HOWMUCH: Record<Lang, string> = { kn: "eshtu", hi: "kitne ka hai", ta: "evlo", ml: "ethrayaanu", bn: "koto", te: "entha" };
// Please give me, polite then to a friend.
const GIVE: Record<Lang, [string, string]> = {
  kn: ["kodi", "kodu"], hi: ["dijiye", "do"], ta: ["kudunga", "kudu"], ml: ["tharoo", "thaa"], bn: ["din", "dao"], te: ["ivvandi", "ivvu"],
};
const QMARK: Record<Lang, string> = { kn: "aa", hi: "kya", ta: "aa", ml: "o", bn: "ki", te: "aa" };

// Turn a finished statement into a yes or no question, the way each language
// does it: Hindi puts kya at the front, the other three lean on the last word.
function askIt(lang: Lang, parts: Part[]): Part[] {
  if (lang === "hi") return [part("kya", "helper"), ...parts];
  if (lang === "bn") return [...parts.slice(0, 1), part("ki", "helper"), ...parts.slice(1)];
  const last = parts[parts.length - 1];
  if (!last) return parts;
  const w = last.word;
  let asked: string;
  if (lang === "te") {
    asked = teQuestion(w);
  } else if (lang === "ml") {
    asked = w.endsWith("und") || w.endsWith("um") || w.endsWith("aam") ? w + "o"
      : w.endsWith("illa") ? w.slice(0, -1) + "e"
      : w.endsWith("aanu") ? w.slice(0, -1) + "o"
      : /[aeiou]$/.test(w) ? w.slice(0, -1) + "o"
      : w + "o";
  } else if (lang === "ta") {
    asked = w.endsWith("illa") ? w.slice(0, -1) + "aiyaa"
      : /[ie]$/.test(w) ? w + "yaa"
      : w.endsWith("u") ? w.slice(0, -1) + "aa"
      : w + "aa";
  } else {
    asked = w === "ide" ? "ideyaa"
      : w.endsWith("lla") ? w.slice(0, -1) + "vaa"
      : w.endsWith("ku") ? w.slice(0, -1) + "aa"
      : /[ie]$/.test(w) ? w + "yaa"
      : /[aou]$/.test(w) ? w + "vaa"
      : w + "aa";
  }
  return [...parts.slice(0, -1), { ...last, word: asked }];
}

// ............................................................ compose
export function buildShape(lang: PathLang, c: ShapeChoice): PathResult | null {
  if (lang === "fr" && c.shape === "tell") return frenchTell(c, c.direction ?? null);
  if (lang === "fr") {
    return {
      english: "", enParts: [], sentence: "", parts: [], say: "",
      unsupported: "French supports the everyday action and command patterns.",
    };
  }
  const L = lang as Lang;
  const neg = c.negative;
  const obj = c.object ? objectById(c.object) ?? null : null;
  const pr = personOf(L, c.who === "name" ? (c.nameG === "f" ? "she" : "he") : c.who);
  const who = c.who === "name" ? (c.name?.trim() || (c.nameG === "f" ? "Meera" : "Ravi")) : pr.sub;
  const named = c.who === "name";
  const owned = named ? who + (/[aeiou]$/i.test(who) ? "r" : "er") : pr.poss!;
  const namedAt = { kn: who + " hatra", ta: who + " kitta", ml: who + "yude kayyil", hi: who + " ke paas", te: who + " daggara", bn: owned + " kachhe" };
  const dat = named ? { kn: who + "ge", ta: who + "kku", ml: who + "kku", hi: who + " ko", te: who + "ki", bn: owned }[L] : L === "bn" ? owned : pr.dat;
  const is = IS[L];
  let parts: Part[] = [];
  let note: string | undefined;

  switch (c.shape) {
    case "isAdj": {
      const a = adjById(c.adj ?? "");
      if (!a) return null;
      const s = subjectWord(L, c);
      const pred = neg ? negPred(L, a) : predOf(L, a, false);
      // Hindi agrees with the thing being described.
      // A crowd is in a place: mandir mein bheed hai.
      const hiCrowd = s.obj?.kind === "place" && a.id === "crowded";
      const hiPred = L === "hi" ? (hiCrowd ? `bheed ${neg ? "nahin hai" : "hai"}` : `${hiForm(a.hi.m, a.hi.f, undefined, s.obj)} ${neg ? "nahin hai" : "hai"}`) : pred;
      parts = [part(s.word, "who"), part(L === "hi" ? hiPred : pred, "action")];
      note = L === "bn" ? "A description can end with the adjective." : L === "hi"
        ? "The describing word follows the thing: bada aam, badi kitaab."
        : "Notice the shape change: the word before a noun is not the word at the end of a sentence.";
      break;
    }
    case "isNoun": {
      const s = subjectWord(L, c);
      if (!obj) return null;
      const tail = neg ? is.notIdentity : is.identity;
      parts = [part(s.word, "who"), ...nounPhrase(L, c, obj, false, true)];
      if (tail) parts.push(part(tail, "action"));
      note = L === "kn" || L === "ta"
        ? "No word for is: the two things simply sit side by side."
        : undefined;
      break;
    }
    case "have": {
      if (L === "bn" && obj?.id === "puncture") {
        parts = [part(owned, "who"), part("tyre", "what"), part(neg ? "puncture hoyni" : "puncture hoyechhe", "action")];
        break;
      }
      // A fever or a pain is to-me there is, never at-me.
      if (obj?.ill) {
        parts = [part(dat, "who"), ...nounPhrase(L, c, obj, false, false), part(illTail(L, obj, neg, is), "action")];
        break;
      }
      parts = [part(named ? namedAt[L] : pr.at, "who"), ...nounPhrase(L, c, obj, true, true), part(neg ? is.notExist : is.exist, "action")];
      note = "Having something is not I-have: it is at-me. That is why the person changes shape.";
      break;
    }
    case "want": {
      if (L === "bn") {
        const want = ["chai", "chao", "chan", "chay"][bnIndex(pr.id)];
        parts = [part(c.need ? owned : who, "who"), ...nounPhrase(L, c, obj, true, true),
          part(c.need ? neg ? "dorkar nei" : "dorkar" : want + (neg ? " na" : ""), "action")];
        note = "Ami chai expresses a wish. Amar dorkar expresses a need.";
        break;
      }
      parts = [part(dat, "who"), ...nounPhrase(L, c, obj, true, true), part(WANT[L][neg ? 1 : 0], "action")];
      note = "A wish sits with the person in the to-form, never as a plain subject.";
      break;
    }
    case "feel": {
      // Mujhe bukhaar hai, nanage jvara ide: the person in the to-form, then
      // the fever, then the word for there is.
      parts = [part(dat, "who"), ...nounPhrase(L, c, obj, false, false), part(illTail(L, obj, neg, is), "action")];
      note = L === "bn" ? "Start with amar, as in amar jor achhe." : "A fever or a pain is never I-have: it is to-me there is. Mujhe, nanage, enakku, enikku.";
      break;
    }
    case "tell": {
      const v = verbById(c.verb);
      if (!v) return null;
      const forms = v[L] as Imp;
      const pair = neg ? forms.impNot : forms.imp;
      if (!pair) {
        return { english: "", enParts: [], sentence: "", parts: [], say: "", unsupported: "This action has no command form yet. Pick another action." };
      }
      const d = c.direction ? DIRECTIONS.find((x) => x.id === c.direction) : null;
      // A person you act on takes the object ending: magunna, kozhandhaiya.
      const acc = obj?.acc?.[L] ?? (L === "hi" && obj?.cat === "people" ? `${obj.hi} ko` : null);
      const thingParts = acc && !c.adj && !c.quant ? [part(acc, "what")] : nounPhrase(L, c, obj, true, true);
      parts = [...thingParts, ...(d ? [part(d[L], "when")] : []), part(pair[c.polite ? 1 : 0], "action")];
      note = c.polite
        ? "The polite form is for a driver, an officer, a shopkeeper, anyone older or new to you."
        : "The friendly form is for a friend, a younger sibling or a child.";
      break;
    }
    case "like": {
      parts = [part(dat, "who"), ...nounPhrase(L, c, obj, false, true), part(LIKE[L][neg ? 1 : 0], "action")];
      break;
    }
    case "thereIs": {
      const place = c.place ? objectById(c.place) : null;
      if (place?.at) parts.push(part(place.at[L], "when"));
      parts = [...parts, ...nounPhrase(L, c, obj, true, true), part(neg ? is.notExist : is.exist, "action")];
      break;
    }
    case "whereIs": {
      // Hindi elders and professionals take the respectful plural: mere papa kahaan hain.
      const hiRespect = L === "hi" && obj?.cat === "people" && HI_RESPECT.has(obj.id);
      const head: Part[] = [];
      if (c.who !== "name" && !c.the) {
        const pr2 = personOf(L, c.who);
        head.push(part(hiRespect && obj?.hiG !== "f" ? pr2.possPl ?? possOf(L, c.who, obj) : possOf(L, c.who, obj), "who"));
      }
      const noun = obj?.kind === "place" ? [part(placePlain(L, obj), "what")] : nounPhrase(L, c, obj, false, true);
      const whereWord = L === "hi" && obj?.cat === "people" ? (hiRespect ? "kahaan hain" : "kahaan hai") : WHERE_FAMILY[obj?.id ?? ""]?.[L] ?? (obj?.cat === "people" ? WHERE_PERSON : WHERE)[L];
      parts = [...head, ...noun, part(whereWord, "action")];
      break;
    }
    case "howMuch": {
      // Hindi: money itself is kitna or kitni hai; goods are kitne ka or kitne ki hai.
      const money = obj?.cat === "money" || ["fare", "rent", "fees", "fine", "bill", "advance"].includes(obj?.id ?? "");
      const hiHow = money ? (obj?.hiG === "f" ? "kitni hai" : "kitna hai") : obj?.hiG === "f" && !c.quant ? "kitne ki hai" : "kitne ka hai";
      parts = [...nounPhrase(L, c, obj, true, true), part(L === "hi" ? hiHow : HOWMUCH[L], "action")];
      break;
    }
    case "request": {
      parts = [...nounPhrase(L, c, obj, true, true), part(GIVE[L][c.polite ? 0 : 1], "action")];
      note = c.polite
        ? "The polite ending is the one to use with a stranger or someone older."
        : "This is the shape you use with a friend or a child.";
      break;
    }
    case "lets": {
      const v = verbById(c.verb);
      if (!v) return null;
      let word: string;
      if (L === "kn") word = v.kn.inf.replace(/akke$/, "") + "ona";
      else if (L === "ta") word = v.ta.inf + "laam";
      else if (L === "ml") word = v.ml.fut.replace(/um$/, "") + "aam";
      else if (L === "bn") word = v.bn.pres[0];
      else if (L === "te") word = v.te.hort;
      else word = `${v.hi.stem}te hain`;
      parts = [...(L === "hi" ? [part("chalo", "helper")] : L === "bn" ? [part("cholo", "helper")] : []), ...nounPhrase(L, c, obj, false, true), part(word, "action")];
      break;
    }
    case "goingTo": {
      const v2 = verbById(c.verb2);
      const go = verbById("go");
      if (!v2 || !go) return null;
      const place = c.place ? objectById(c.place) : null;
      const inf = L === "bn" ? v2.bn.inf : L === "hi" ? `${v2.hi.stem}ne` : L === "kn" ? v2.kn.inf : L === "ta" ? v2.ta.inf : L === "te" ? v2.te.purp : v2.ml.inf;
      const goForm = goVerb(L, c);
      parts = [
        part(who, "who"),
        ...nounPhrase(L, c, obj, false, true),
        part(inf, "action"),
        ...(place ? [part(place[L], "when")] : []),
        part(goForm, "action"),
      ];
      note = "Two ideas in one line: the reason comes first, the going comes last.";
      break;
    }
    case "whQuestion": {
      // Where are you going? The question word sits between the person and
      // the verb in all six Indian languages, and the verb keeps its plain form.
      const q = QUESTION_WORDS.find((x) => x.id === c.qword) ?? QUESTION_WORDS[0];
      // Malayalam cannot put a question word on -unnund: evide pokunnu, not evide pokunnund.
      const built = build(L, { person: c.who === "name" ? (c.nameG === "f" ? "she" : "he") : c.who, verb: c.verb, tense: L === "ml" && c.when === "cont" ? "present" : c.when, object: null, gender: c.gender });
      const verbPiece = built?.pieces.find((x) => x.role === "verb");
      if (!verbPiece) return null;
      // Telugu asks where TO with motion: ekkadiki veltunnaaru, not ekkada.
      const qWord = L === "te" && q.id === "where" && ["go", "come", "reach", "travel", "run", "walk", "drive"].includes(c.verb) ? "ekkadiki" : q[L];
      parts = [part(who, "who"), part(qWord, "when"), part(verbPiece.word, "action")];
      note = "A real question needs no change to the verb: just drop the question word in front of it.";
      break;
    }
    default:
      return null;
  }

  const asking = c.question && shapeById(c.shape).toggles.includes("question");
  if (asking) parts = askIt(L, parts);
  // where-is and how-much are questions by their nature, with no toggle.
  const alwaysAsking: boolean = c.shape === "whereIs" || c.shape === "howMuch" || c.shape === "whQuestion";
  const sentence = parts.map((p) => p.word).join(" ") + (asking || alwaysAsking ? "?" : "");
  return { english: "", enParts: [], sentence, parts, say: "", note };
}

// The going verb, conjugated for the person and the tense.
function goVerb(lang: Lang, c: ShapeChoice): string {
  const go = verbById("go")!;
  const p: PersonId = c.who === "name" ? (c.nameG === "f" ? "she" : "he") : c.who;
  if (lang === "kn") return go.kn.pres + ["tini", "tiya", "tira", "tane", "tale", "tivi", "tare"][IDX[p]];
  if (lang === "ta") return go.ta.pres + ["ren", "re", "reenga", "raan", "raa", "rom", "raanga"][IDX[p]];
  if (lang === "bn") return verbForm(lang, go, p, "cont").word;
  if (lang === "ml") return go.ml.pres;
  // Telugu: going right now, veltunnaanu, veltunnadi.
  if (lang === "te") return go.te.pres + ["unnaanu", "unnaavu", "unnaaru", "unnaadu", "unnadi", "unnaamu", "unnaaru"][IDX[p]];
  // Going somewhere right now is the continuous in Hindi: jaa raha hoon.
  const fem = p === "she" || (p !== "he" && c.gender === "f");
  const cont = fem ? "rahi" : ["raha", "rahe", "rahe", "raha", "rahi", "rahe", "rahe"][IDX[p]];
  const aux = ["hoon", "ho", "hain", "hai", "hai", "hain", "hain"][IDX[p]];
  return `${go.hi.stem} ${cont} ${aux}`;
}

const IDX: Record<PersonId, number> = { i: 0, you: 1, youp: 2, he: 3, she: 4, we: 5, they: 6 };

// ............................................................ English
export function shapeEnglish(c: ShapeChoice, lang: PathLang): string {
  const obj = (c.object ? objectById(c.object) : null) ?? null;
  const a = c.adj ? adjById(c.adj) : null;
  const qn = c.quant ? QUANTITIES.find((x) => x.id === c.quant) : null;
  const subjExtra = SUBJECT_EXTRAS.find((s) => s.id === c.subject);
  const subjObj = objectById(c.subject) ?? null;
  const place = (c.place ? objectById(c.place) : null) ?? null;
  const third = c.who === "he" || c.who === "she" || c.who === "name";
  const who = c.who === "name" ? (c.name?.trim() || (c.nameG === "f" ? "Meera" : "Ravi")) : personOf("kn", c.who).en;
  const poss: Record<PersonId, string> = { i: "my", you: "your", youp: "your", he: "his", she: "her", we: "our", they: "their" };
  const cap = (t: string) => t.charAt(0).toUpperCase() + t.slice(1);
  const bare = (o: ObjectWord | null) => (o ? (o.enByLang?.[lang as Lang] ?? o.en).replace(/^(the|a|an|to the|to) /, "") : "something");

  // With no quantity and no adjective the noun keeps the article it was
  // written with: "a mango", "the piano", "money". With either of them in
  // front, the article gets out of the way: "a little hot water".
  const thing = (o: ObjectWord | null): string => {
    if (!o) return "something";
    if (!qn && !a && o.id === "exam") return "an exam";
    if (!qn && !a && o.id === "advance") return "an advance";
    // Keep "a mango", drop "the" from "the change": you have change, not the change.
    if (!qn && !a) return /^an? /.test(o.en) ? o.en : bare(o);
    // "a little" turns into "a few" in front of things you count: a few chillies.
    const q = qn?.id === "alittle" && /s$/.test(bare(o)) ? "a few" : qn?.en;
    return [q, a?.en, bare(o)].filter(Boolean).join(" ");
  };
  // Asking about or handing over one particular thing keeps its "the": the fare, the form.
  const kept = (o: ObjectWord | null): string => (o && !qn && !a ? (o.enByLang?.[lang as Lang] ?? o.en).replace(/^an? /, "the ") : thing(o));
  // Asking for something keeps the article it was written with: the menu, a tablet.
  const asWritten = (o: ObjectWord | null): string => (o && !qn && !a ? o.enByLang?.[lang as Lang] ?? o.en : thing(o));
  // Papers are always someone's own: do you have your Aadhaar card?
  const owned = (o: ObjectWord | null): string =>
    o?.cat === "documents" && !qn && !a && c.who !== "name" ? `${poss[c.who as PersonId]} ${bare(o)}` : o?.cat === "health" && !o.ill ? asWritten(o) : thing(o);
  const subject = subjExtra ? subjExtra.en : subjObj ? `the ${bare(subjObj)}` : "this";
  // Place words are written as destinations ("to the market", "home"); here
  // they describe where something sits, so they become "at the market".
  const at = place ? (/^to /.test(place.en) ? place.en.replace(/^to /, "at ") : `at ${place.en}`) : "";
  const not = c.negative;
  const q = c.question;
  const doDoes = third ? "does" : "do";

  switch (c.shape) {
    case "isAdj":
      return cap(q ? `is ${subject} ${not ? "not " : ""}${a?.en ?? "big"}?` : `${subject} is ${not ? "not " : ""}${a?.en ?? "big"}.`);
    case "isNoun":
      return cap(q ? `is ${subject} ${not ? "not " : ""}${thing(obj)}?` : `${subject} is ${not ? "not " : ""}${thing(obj)}.`);
    case "have":
      return cap(q ? `${doDoes} ${who} ${not ? "not " : ""}have ${owned(obj)}?` : `${who} ${not ? doDoes + " not have" : third ? "has" : "have"} ${owned(obj)}.`);
    case "want": {
      const w = c.need ? "need" : "want";
      return cap(q ? `${doDoes} ${who} ${not ? "not " : ""}${w} ${thing(obj)}?` : `${who} ${not ? doDoes + " not " + w : third ? w + "s" : w} ${thing(obj)}.`);
    }
    case "feel":
      return cap(q ? `${doDoes} ${who} ${not ? "not " : ""}have ${owned(obj)}?` : `${who} ${not ? doDoes + " not have" : third ? "has" : "have"} ${owned(obj)}.`);
    case "tell": {
      const v = verbById(c.verb)?.en.base ?? "wait";
      const d = c.direction ? DIRECTIONS.find((x) => x.id === c.direction)?.en : "";
      const thingEn = obj?.cat === "documents" && !qn && !a ? `your ${bare(obj)}` : kept(obj);
      const line = [not ? "do not" : "", v, obj ? thingEn : "", d].filter(Boolean).join(" ");
      return cap(`${c.polite ? "please " : ""}${line}.`);
    }
    case "like":
      return cap(q ? `${doDoes} ${who} ${not ? "not " : ""}like ${thing(obj)}?` : `${who} ${not ? doDoes + " not like" : third ? "likes" : "like"} ${thing(obj)}.`);
    case "thereIs":
      return cap(q ? `is there ${not ? "no " + thing(obj).replace(/^an? /, "") : thing(obj)}${at ? " " + at : ""}?` : `there is ${not ? "no " + thing(obj).replace(/^an? /, "") : thing(obj)}${at ? " " + at : ""}.`);
    case "whereIs":
      if (obj?.kind === "place" && c.the) return cap(`where is ${obj.en.replace(/^to /, "")}?`);
      return cap(`where ${!a && obj && /s$/.test(bare(obj)) && !/ss$/.test(bare(obj)) ? "are" : "is"} ${c.the ? "the" : c.who === "name" ? who + "'s" : poss[c.who as PersonId]} ${[a?.en, bare(obj)].filter(Boolean).join(" ")}?`);
    case "howMuch":
      // A measure makes the phrase singular: one kilo of tomatoes IS.
      return cap(`how much ${!qn && obj && /s$/.test(bare(obj)) ? "are" : "is"} ${kept(obj)}?`);
    case "request":
      return cap(`please give me ${asWritten(obj)}.`);
    case "lets":
      return cap(`let's ${verbById(c.verb)?.en.base ?? "go"}${obj ? " " + (obj.kind === "place" ? obj.en : asWritten(obj)) : ""}.`);
    case "whQuestion": {
      const qw = QUESTION_WORDS.find((x) => x.id === c.qword)?.en ?? "where";
      const v = verbById(c.verb)?.en;
      const ing = c.when === "cont" ? v?.ing : c.when === "past" ? v?.past : v?.base;
      const be = c.who === "i" ? "am" : third ? "is" : "are";
      if (c.when === "cont") return cap(`${qw} ${be} ${who} ${ing}?`);
      if (c.when === "past") return cap(`${qw} did ${who} ${v?.base}?`);
      if (c.when === "future") return cap(`${qw} will ${who} ${v?.base}?`);
      return cap(`${qw} ${doDoes} ${who} ${v?.base}?`);
    }
    case "goingTo":
      return cap(`${who} ${third ? "is" : c.who === "i" ? "am" : "are"} going ${place ? place.en.replace(/^to the /, "to the ").replace(/^to /, "to ") : "out"} to ${verbById(c.verb2)?.en.base ?? "buy"}${obj ? " " + asWritten(obj) : ""}.`);
    default:
      return "";
  }
}

export const SUBJECT_CHOICES = SUBJECT_EXTRAS;
export { QUANTITIES, QUESTION_WORDS };
export type { Adjective, ObjectWord };
export function timeById(id: string) {
  return TIMES.find((t) => t.id === id);
}
export function genderOf(g: Gender) {
  return g;
}
