// ............................................................ syllables
// Split a romanized word into spoken beats so a beginner can read it aloud:
// nudistini becomes nu·dis·ti·ni. English loanwords are left whole.
const LOAN = new Set(
  "piano guitar violin drums music english coffee tea phone time football cricket shopping exercise cooking cleaning homework order download ticket book practice dance travel wait help call class concert school film key bangalore kannada hindi tamil telugu malayalam hyderabad".split(
    " ",
  ),
);
const VOWELS = ["aa", "ae", "ee", "ii", "oo", "uu", "ai", "au", "a", "e", "i", "o", "u"];
const DIGRAPHS = ["kh", "gh", "ch", "jh", "th", "dh", "ph", "bh", "sh", "zh"];

export function syllables(word: string): string {
  return word
    .split(" ")
    .map((w) => {
      if (!w || w.includes("-") || LOAN.has(w.toLowerCase().replace(/[?.,]/g, "")) || /^[A-Z]/.test(w)) return w;
      const units: { t: string; v: boolean }[] = [];
      let i = 0;
      const lw = w.toLowerCase();
      while (i < lw.length) {
        const v = VOWELS.find((x) => lw.startsWith(x, i));
        if (v) {
          units.push({ t: w.slice(i, i + v.length), v: true });
          i += v.length;
          continue;
        }
        const d = DIGRAPHS.find((x) => lw.startsWith(x, i));
        const len = d ? d.length : 1;
        units.push({ t: w.slice(i, i + len), v: false });
        i += len;
      }
      const nuclei = units.map((u, idx) => (u.v ? idx : -1)).filter((x) => x >= 0);
      if (nuclei.length < 2) return w;
      const out: string[] = [];
      let start = 0;
      for (let n = 0; n < nuclei.length - 1; n += 1) {
        const a = nuclei[n];
        const b = nuclei[n + 1];
        const between = b - a - 1;
        const cut = between <= 1 ? a + 1 : a + 2;
        out.push(
          units
            .slice(start, cut)
            .map((u) => u.t)
            .join(""),
        );
        start = cut;
      }
      out.push(
        units
          .slice(start)
          .map((u) => u.t)
          .join(""),
      );
      return out.join("·");
    })
    .join(" ");
}

// Split a verb word into the stem and the ending for display. Returns null when
// the form is irregular (no clean stem).
export function splitEnding(word: string, stem?: string): { stem: string; ending: string } | null {
  if (!stem || !word.startsWith(stem) || word.length === stem.length) return null;
  return { stem, ending: word.slice(stem.length) };
}
