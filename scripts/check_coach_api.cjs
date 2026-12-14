const j = require("jiti").createJiti(process.cwd() + "/", { alias: { "@": process.cwd() } });
const assert = require("node:assert/strict");
process.env.GEMINI_API_KEY = "offline";
delete process.env.SARVAM_API_KEY;
let replies = [],
  requests = [];
global.fetch = async (url, params) => {
  requests.push(JSON.parse(params.body));
  return Response.json({ candidates: [{ content: { parts: [{ text: JSON.stringify(replies.shift()) }] } }] });
};
async function run() {
  const { POST: live } = await j.import("@/app/api/coach-live/route.ts");
  const { POST: check } = await j.import("@/app/api/check/route.ts");
  async function post(fn, text, status = 200, lang = "bn") {
    const res = await fn(
      new Request("http://localhost/", { method: "POST", body: JSON.stringify({ lang, text, previous: "Where are you?" }) }),
    );
    assert.equal(res.status, status, text);
    return res.json();
  }
  assert.equal((await post(live, "ami piano bajao")).fixed, "ami piano bajai");
  assert.equal((await post(check, "ami piano bajao")).ok, false);
  assert.equal((await post(live, "Can you say it a bit slower?")).kind, "uncertain");
  assert.equal((await post(live, "shop.")).kind, "uncertain");
  assert.equal(requests.length, 0);
  for (let lang of ["bn", "kn", "ml", "te", "hi", "ta"]) {
    replies.push({
      heard_as: "english",
      complete: true,
      confidence: "high",
      fixed: "translation",
      english: "fabrication",
      slips: [{ type: "verb", was: "shop", now: "bought" }],
    });
    const text = "I am currently at a sweet shop. Opposite a music school.";
    const out = await post(live, text, 200, lang);
    assert.equal(out.kind, "translation");
    assert.equal(out.english, text);
    assert.equal(out.slips.length, 0);
    assert.equal(JSON.parse(requests.at(-1).contents[0].parts[0].text).previous, "Where are you?");
  }
  replies.push({ ok: false, corrections: [], target: "ami khai", heard_as: "target" });
  await post(check, "ami khao", 422);
  const { generateReport } = await j.import("@/lib/coach.ts");
  replies.push({
    takeaways: [
      { you: "I bought it", native: "ami kinechi", why: "bad" },
      { you: "ami piano bajao", native: "ami piano bajai", why: "agreement" },
      null,
    ],
  });
  let report = await generateReport(
    "tutor-bn",
    [
      { who: "learner", text: "ami piano bajao", at: 5 },
      { who: "learner", text: "Slow down", at: 15 },
    ],
    20,
  );
  assert.equal(report.takeaways.length, 1);
  assert.equal(report.takeaways[0].you, "ami piano bajao");
  assert(!requests.at(-1).contents[0].parts[0].text.includes("Slow down"));
  console.log(
    "Offline routes passed: six languages, Build check, unsupported correction rejection, report grounding. No external requests.",
  );
}
run().catch((e) => {
  console.error(e);
  process.exitCode = 1;
});
