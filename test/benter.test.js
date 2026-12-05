const test = require("node:test");
const assert = require("node:assert/strict");
const B = require("../benter.js");

const close = (a, b, eps = 1e-6) => assert.ok(Math.abs(a - b) < eps, `${a} ≉ ${b}`);

test("PMU music is read most recent first, ignoring year markers", () => {
  assert.deepEqual(B.parseMusic("1a4aDa(25)6a0m"), ["1", "4", "D", "6", "0"]);
  assert.deepEqual(B.parseMusic(""), []);
});

test("market probabilities remove the pool margin and treat missing odds as outsiders", () => {
  const q = B.marketProbs([2, 4, 8, null]);
  close(q.reduce((a, b) => a + b, 0), 1);
  assert.ok(q[0] > q[1] && q[1] > q[2] && q[3] <= q[2]);
  assert.equal(B.marketProbs([null, 3]), null);
});

test("Kelly stakes only positive-edge runners, scaled by the fraction and capped per race", () => {
  const rows = [{ p: 0.5, odds: 3 }, { p: 0.2, odds: 4 }, { p: 0.3, odds: 2 }];
  const f = B.kelly(rows, 0.25, 0.25, 0);
  close(f[0], 0.25 * (0.5 * 3 - 1) / 2);
  assert.equal(f[1], 0);
  assert.equal(f[2], 0);
  const capped = B.kelly([{ p: 0.9, odds: 5 }], 1, 0.25, 0);
  close(capped[0], 0.25);
  assert.equal(B.kelly([{ p: 0.36, odds: 3 }], 0.25, 0.25, 0.1)[0], 0, "edge 8% is below the 10% minimum");
});

test("conditional logit recovers the direction of a real effect", () => {
  // une seule variable : le partant avec la valeur la plus haute gagne 70 % du temps
  let seed = 7;
  const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
  const data = [];
  for (let k = 0; k < 400; k++) {
    const X = [0, 1, 2, 3].map(() => [rnd() * 2 - 1]);
    const best = X.map((x, i) => [x[0], i]).sort((a, b) => b[0] - a[0])[0][1];
    data.push({ X, win: rnd() < 0.7 ? best : Math.floor(rnd() * 4) });
  }
  const [w] = B.fitConditionalLogit(data, 1, { iters: 200 });
  assert.ok(w > 1, "positive weight expected, got " + w);
});

test("race prediction returns probabilities that sum to 1, with fair odds and reasons", () => {
  const model = { w: B.FEATURES.map(f => (f === "form" ? 1 : 0)), alpha: 1, beta: 1, jockeys: {}, trainers: {} };
  const runners = [
    { n: 1, name: "Good Form", m: "1a1a2a", or: 4, nc: 10, nv: 3 },
    { n: 2, name: "Poor Form", m: "0a0aDa", or: 4, nc: 10, nv: 0 },
    { n: 3, name: "Average", m: "5a4a6a", or: 4, nc: 10, nv: 1 }
  ];
  const rows = B.predictRace(runners, { dist: 2100 }, model, { lang: "fr" });
  close(rows.reduce((a, r) => a + r.p, 0), 1);
  assert.ok(rows[0].p > rows[2].p && rows[2].p > rows[1].p);
  close(rows[0].fair, 1 / rows[0].p);
  assert.equal(rows[0].reasons[0].f, "form");
  const lam0 = B.predictRace(runners, { dist: 2100 }, model, { lambda: 0 });
  close(lam0[0].p, 1 / 3, 1e-9);
});
