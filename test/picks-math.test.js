const test = require("node:test");
const assert = require("node:assert/strict");
const P = require("../picks-math.js");

const close = (a, b, eps = 1e-6) => assert.ok(Math.abs(a - b) < eps, `${a} ≉ ${b}`);

test("power de-vig sums to 1 and shrinks outsiders more than favourites", () => {
  const odds = [1.43, 4.9, 6.2];
  const p = P.devigPower(odds);
  close(p.reduce((a, b) => a + b, 0), 1);
  const inv = odds.map(o => 1 / o), s = inv.reduce((a, b) => a + b, 0), prop = inv.map(x => x / s);
  assert.ok(p[0] > prop[0], "favourite gets more than proportional");
  assert.ok(p[2] < prop[2], "outsider gets less than proportional");
});

test("power de-vig keeps fair books unchanged and rejects invalid odds", () => {
  const p = P.devigPower([2, 2]);
  close(p[0], 0.5); close(p[1], 0.5);
  assert.equal(P.devigPower([1, 2]), null);
  assert.equal(P.devigPower([2]), null);
});

test("consensus uses the median so one outlier bookmaker cannot move it", () => {
  const books = [[1.5, 4, 6], [1.52, 3.9, 6.1], [1.48, 4.1, 5.9], [3, 3, 3]];
  const c = P.consensus(books);
  const clean = P.consensus(books.slice(0, 3));
  assert.equal(c.books, 4);
  assert.ok(Math.abs(c.probs[0] - clean.probs[0]) < 0.05);
});

test("team names match abbreviations without confusing different clubs", () => {
  assert.ok(P.sameTeam("Atl Paso", "Atlético Paso"));
  assert.ok(P.sameTeam("Man City", "Manchester City"));
  assert.ok(P.sameTeam("Plymouth Parkway FC", "Plymouth Parkway"));
  assert.ok(!P.sameTeam("Man United", "Manchester City"));
  assert.ok(!P.sameTeam("Real Madrid", "Real Sociedad"));
});

const rec = (source, timestamp, selection, odds) => ({
  source, timestamp, selection, decimalOdds: odds, rawOdds: String(odds),
  sport: "Football", event: "Juventus v Sassuolo · 2026-12-03", market: "Match winner · Coppa Italia"
});

test("consensus from records uses each bookmaker's latest complete quote and drops stale ones", () => {
  const records = [
    rec("a", "2026-12-01T05:00:00Z", "Juventus", 3), rec("a", "2026-12-01T05:00:00Z", "Sassuolo", 3), rec("a", "2026-12-01T05:00:00Z", "Draw", 3),
    rec("a", "2026-12-03T05:00:00Z", "Juventus", 1.3), rec("a", "2026-12-03T05:00:00Z", "Sassuolo", 9), rec("a", "2026-12-03T05:00:00Z", "Draw", 5),
    rec("b", "2026-12-03T05:00:00Z", "Juventus", 1.32), rec("b", "2026-12-03T05:00:00Z", "Sassuolo", 8.5), rec("b", "2026-12-03T05:00:00Z", "Draw", 5.2),
    rec("old", "2026-11-25T05:00:00Z", "Juventus", 5), rec("old", "2026-11-25T05:00:00Z", "Sassuolo", 1.5), rec("old", "2026-11-25T05:00:00Z", "Draw", 4),
    rec("partial", "2026-12-03T06:00:00Z", "Juventus", 1.1)
  ];
  const [c] = P.consensusFromRecords(records);
  assert.equal(c.books, 2);
  assert.equal(c.home, "Juventus");
  assert.equal(c.date, "2026-12-03");
  assert.ok(c.probs[0] > 0.7);
  assert.equal(c.best[0].odds, 1.32);
});

test("result lookup handles swapped home/away, draws and unfinished games", () => {
  const entry = { home: "Juventus", away: "Sassuolo", date: "2026-12-03", selections: ["Juventus", "Sassuolo", "Draw"] };
  assert.equal(P.resultIndex(entry, [{ date: "2026-12-03", h: "Juventus", a: "Sassuolo", hs: 2, as: 0, st: "post" }]), 0);
  assert.equal(P.resultIndex(entry, [{ date: "2026-12-04", h: "Sassuolo", a: "Juventus", hs: 2, as: 0 }]), 1);
  assert.equal(P.resultIndex(entry, [{ date: "2026-12-03", h: "Juventus", a: "Sassuolo", hs: 1, as: 1 }]), 2);
  assert.equal(P.resultIndex(entry, [{ date: "2026-12-03", h: "Juventus", a: "Sassuolo", hs: 1, as: 0, st: "in" }]), -1);
  assert.equal(P.resultIndex(entry, [{ date: "2026-12-10", h: "Juventus", a: "Sassuolo", hs: 1, as: 0 }]), -1);
});

test("track record reports hit rate, Brier score and calibration buckets", () => {
  const t = P.trackRecord([
    { probs: [0.7, 0.2, 0.1], winner: 0 },
    { probs: [0.6, 0.3, 0.1], winner: 1 },
    { probs: [1 / 3, 1 / 3, 1 / 3], winner: -1 }
  ]);
  assert.equal(t.n, 2);
  assert.equal(t.hits, 1);
  close(t.brier, ((0.09 + 0.04 + 0.01) + (0.36 + 0.49 + 0.01)) / 2);
  close(t.baselineBrier, 2 / 3);
  assert.deepEqual(t.buckets.map(b => b.label), ["50–65%", "65–80%"]);
});

test("fetch-odds keeps closing probabilities after quotes leave the history window", async () => {
  const { updateClosing } = await import("../fetch-odds.mjs");
  const first = updateClosing(null, [
    rec("a", "2026-12-03T05:00:00Z", "Juventus", 1.3), rec("a", "2026-12-03T05:00:00Z", "Sassuolo", 9), rec("a", "2026-12-03T05:00:00Z", "Draw", 5)
  ], new Date("2026-12-03T06:00:00Z"));
  const second = updateClosing(first, [], new Date("2026-12-05T06:00:00Z"));
  assert.equal(second.events.length, 1);
  assert.equal(second.events[0].event, "Juventus v Sassuolo · 2026-12-03");
  close(second.events[0].probs.reduce((a, b) => a + b, 0), 1, 1e-3);
});

test("Elo model learns only from earlier matches and favours the stronger side", () => {
  const rows = [];
  for (let i = 0; i < 20; i++) {
    const date = `2026-01-${String(i + 1).padStart(2, "0")}`;
    rows.push({ date, h: "Strong FC", a: "Weak FC", hs: 3, as: 0 }, { date, h: "Weak FC", a: "Strong FC", hs: 0, as: 2 });
  }
  rows.push({ date: "2026-02-01", h: "Weak FC", a: "Strong FC", hs: 5, as: 0 });
  const before = P.eloModel(rows, "2026-02-01").predict("Strong", "Weak FC");
  const after = P.eloModel(rows, "2026-02-02").predict("Strong", "Weak FC");
  close(before.probs.reduce((a, b) => a + b, 0), 1);
  assert.ok(before.probs[0] > 0.6 && before.probs[0] > before.probs[2]);
  assert.ok(before.reliable);
  assert.ok(after.probs[0] < before.probs[0], "the later upset is only used for later dates");
  const unknown = P.eloModel(rows, "2026-02-01").predict("Nobody", "Strong FC");
  assert.equal(unknown.reliable, false);
});

test("Elo draw probability peaks for evenly matched teams", () => {
  const even = P.eloProbs(0), lopsided = P.eloProbs(400);
  assert.ok(even[1] > lopsided[1]);
  close(even[0] + even[1] + even[2], 1);
});

test("score model reproduces the predicted outcome and ranks likely scores", () => {
  const strong = P.scoreModel([0.84, 0.1, 0.06], 2.7);
  assert.ok(strong.lh > strong.la);
  assert.ok(strong.top[0].h > strong.top[0].a);
  const even = P.scoreModel([0.3, 0.4, 0.3], 2.2);
  assert.equal(even.top[0].h, even.top[0].a);
  assert.ok(even.top[0].p >= even.top[1].p && even.top[1].p >= even.top[2].p);
});

test("winModel: learns only from earlier matches, keeps leagues apart, ignores country codes", () => {
  const ms = [];
  for (let i = 0; i < 20; i++) {
    const d = "2026-01-" + String(i + 1).padStart(2, "0");
    ms.push({ date: d, lg: "vbiw", h: "Italy", a: "Kenya", hs: 3, as: 0 });
    ms.push({ date: d, lg: "vbim", h: "Kenya", a: "Italy", hs: 3, as: 1 });
  }
  ms.push({ date: "2026-02-01", lg: "vbiw", h: "Kenya", a: "Italy", hs: 3, as: 0 });
  const M = P.winModel(ms, "2026-02-01");
  assert.equal(M.size, 40, "the match on the cut-off date is not learnt");
  const w = M.predict("vbiw", "Italy", "Kenya"), m = M.predict("vbim", "Italy", "Kenya");
  assert.ok(w.p > 0.8, "women: Italy strong");
  assert.ok(m.p < 0.3, "men: Italy weak (separate ratings)");
  assert.ok(w.reliable);
  assert.equal(P.winModel([{ date: "2026-01-01", lg: "vbiw", h: "Club A (TUR)", a: "Türkiye", hs: 3, as: 0 }]).predict("vbiw", "Club B (TUR)", "X").ratings[0], 1500,
    "a club is not matched to a national team through its (TUR) code");
  assert.equal(M.predict("ligue1", "A", "B"), null, "football is not handled here");
});
