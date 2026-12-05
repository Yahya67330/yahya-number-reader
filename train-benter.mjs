// Calibre le modèle Benter sur races-history/ et écrit benter-model.json (lu par l'onglet Courses).
// Découpage chronologique, comme Benter : A (60 %) = modèle fondamental, B (20 %) = combinaison avec le marché,
// C (20 % les plus récents) = test jamais vu, d'où viennent toutes les mesures affichées sur le site.
// Le modèle publié est ensuite réestimé sur toutes les données avec la même méthode.
import fs from "node:fs";
import path from "node:path";
import { createRequire } from "node:module";
import { pathToFileURL } from "node:url";
import { readArchive } from "./fetch-race-history.mjs";

const require = createRequire(import.meta.url);
const B = require("./benter.js");

/* Statistiques jockeys/entraîneurs calculées au fil du temps : une course n'utilise que les courses des jours précédents. */
export function prepare(races) {
  const sorted = races.filter(r => r && r.d && Array.isArray(r.rs) && Array.isArray(r.arr) && r.arr.length)
    .sort((a, b) => a.d.localeCompare(b.d) || a.r - b.r || a.c - b.c);
  const jockeys = {}, trainers = {};
  const rows = [];
  let i = 0;
  while (i < sorted.length) {
    const day = sorted[i].d, batch = [];
    while (i < sorted.length && sorted[i].d === day) batch.push(sorted[i++]);
    for (const race of batch) {
      const runners = race.rs.filter(x => !x.np && Number.isFinite(x.n));
      const winNum = race.arr[0][0], win = runners.findIndex(x => x.n === winNum);
      if (runners.length < 4 || win < 0) continue;
      const X = B.raceMatrix(runners, race, { jockeys, trainers });
      const odds = runners.map(x => (x.or > 1 ? x.or : null));
      const q = odds.filter(Boolean).length === runners.length ? B.marketProbs(odds) : null;
      const top5 = race.arr.flat().slice(0, 5);
      rows.push({ d: race.d, X, win, q, final: runners.map(x => (x.o > 1 ? x.o : x.or > 1 ? x.or : null)), ref: odds, nums: runners.map(x => x.n), top5, quinte: !!race.q });
    }
    // mise à jour des tables après la journée
    for (const race of batch) {
      const winNum = race.arr[0] && race.arr[0][0];
      for (const x of race.rs) {
        if (x.np) continue;
        for (const [t, k] of [[jockeys, x.j], [trainers, x.t]]) {
          if (!k) continue;
          const e = t[k] || (t[k] = [0, 0]);
          e[1]++; if (x.n === winNum) e[0]++;
        }
      }
    }
  }
  return { rows, jockeys, trainers };
}

function fitAll(train, combine) {
  const dim = B.FEATURES.length;
  const w = B.fitConditionalLogit(train, dim);
  const comb = combine.filter(r => r.q).map(r => ({ win: r.win, X: r.X.map((x, i) => [B.dot(w, x), Math.log(r.q[i])]) }));
  const [alpha, beta] = comb.length >= 30 ? B.fitConditionalLogit(comb, 2, { iters: 300, lr: 0.05, l2: 0.0005 }) : [1, 1];
  return { w, alpha, beta };
}

function evaluate(test, m) {
  const R = { races: test.length, withOdds: 0 };
  const uni = r => r.X.map(() => 1 / r.X.length);
  const fund = r => B.softmax(r.X.map(x => B.dot(m.w, x)));
  const comb = r => (r.q ? B.softmax(r.X.map((x, i) => m.alpha * B.dot(m.w, x) + m.beta * Math.log(r.q[i]))) : fund(r));
  const T = test.filter(r => r.q);
  R.withOdds = T.length;
  const ll0 = B.logLik(T, uni), llm = B.logLik(T, r => r.q), llf = B.logLik(T, fund), llc = B.logLik(T, comb);
  R.r2 = { market: 1 - llm / ll0, fundamental: 1 - llf / ll0, combined: 1 - llc / ll0 };
  const top = f => T.filter(r => { const p = f(r); return p.indexOf(Math.max(...p)) === r.win; }).length / T.length;
  R.winnerHit = { random: T.reduce((a, r) => a + 1 / r.X.length, 0) / T.length, market: top(r => r.q), fundamental: top(fund), combined: top(comb) };
  const t5 = T.filter(r => r.top5.length >= 5);
  const overlap = f => t5.reduce((a, r) => {
    const p = f(r), order = p.map((v, i) => [v, r.nums[i]]).sort((x, y) => y[0] - x[0]).slice(0, 5).map(x => x[1]);
    return a + order.filter(n => r.top5.includes(n)).length;
  }, 0) / t5.length;
  R.top5 = { races: t5.length, random: t5.reduce((a, r) => a + 25 / r.X.length, 0) / t5.length, market: overlap(r => r.q), combined: overlap(comb) };
  // Kelly : décision avec la cote de référence (connue avant la course), paiement à la cote finale.
  let bank = 100, staked = 0, ret = 0, bets = 0, wins = 0, peak = 100, dd = 0;
  for (const r of T) {
    const p = comb(r);
    const rows = p.map((pi, i) => ({ p: pi, odds: r.ref[i] }));
    const f = B.kelly(rows, 0.25, 0.25, 0.05);
    f.forEach((fi, i) => {
      if (!fi) return;
      const st = bank * fi; bets++; staked += st; bank -= st;
      if (i === r.win) { const pay = st * (r.final[i] || r.ref[i]); ret += pay; bank += pay; wins++; }
    });
    peak = Math.max(peak, bank); dd = Math.max(dd, (peak - bank) / peak);
  }
  R.kelly = { fraction: 0.25, bets, wins, staked: Math.round(staked * 100) / 100, returned: Math.round(ret * 100) / 100,
    roi: staked ? (ret - staked) / staked : 0, bankroll: Math.round(bank * 100) / 100, maxDrawdown: dd };
  R.period = [test[0] && test[0].d, test[test.length - 1] && test[test.length - 1].d];
  return R;
}

export function train(races) {
  const { rows, jockeys, trainers } = prepare(races);
  if (rows.length < 200) throw new Error("Not enough archived races to train (" + rows.length + ").");
  const a = Math.floor(rows.length * 0.6), b = Math.floor(rows.length * 0.8);
  const evalModel = fitAll(rows.slice(0, a), rows.slice(a, b));
  const metrics = evaluate(rows.slice(b), evalModel);
  const c = Math.floor(rows.length * 0.8);
  const final = fitAll(rows.slice(0, c), rows.slice(c));
  const keep = t => Object.fromEntries(Object.entries(t).filter(([, e]) => e[1] >= 8).map(([k, e]) => [k, e]));
  return {
    trained: new Date().toISOString(),
    races: rows.length,
    period: [rows[0].d, rows[rows.length - 1].d],
    features: B.FEATURES,
    w: final.w.map(x => Math.round(x * 10000) / 10000),
    alpha: Math.round(final.alpha * 10000) / 10000,
    beta: Math.round(final.beta * 10000) / 10000,
    metrics,
    jockeys: keep(jockeys),
    trainers: keep(trainers)
  };
}

if (process.argv[1] && import.meta.url === pathToFileURL(path.resolve(process.argv[1])).href) {
  const dir = path.join(process.env.NR_DIR || ".", "races-history");
  try {
    const model = train(readArchive(dir));
    fs.writeFileSync(path.join(process.env.NR_DIR || ".", "benter-model.json"), JSON.stringify(model) + "\n");
    const m = model.metrics;
    console.log("Trained on", model.races, "races", model.period.join(" → "));
    console.log("Test", m.races, "races", m.period.join(" → "), "| R² market", m.r2.market.toFixed(4), "combined", m.r2.combined.toFixed(4));
    console.log("Winner hit: market", (m.winnerHit.market * 100).toFixed(1) + "%", "combined", (m.winnerHit.combined * 100).toFixed(1) + "%", "fundamental", (m.winnerHit.fundamental * 100).toFixed(1) + "%");
    console.log("Kelly 25%:", m.kelly.bets, "bets, ROI", (m.kelly.roi * 100).toFixed(1) + "%", "bankroll 100 →", m.kelly.bankroll);
  } catch (e) { console.error(e.message || e); process.exitCode = 1; }
}
