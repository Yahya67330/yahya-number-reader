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
      // cotes en direct (près du départ) : réglage séparé, utilisé par le site quand la cote PMU du moment existe
      const live = runners.map(x => (x.o > 1 ? x.o : null));
      const qLive = live.filter(Boolean).length === runners.length ? B.marketProbs(live) : null;
      const top5 = race.arr.flat().slice(0, 5);
      rows.push({ d: race.d, X, win, q, qLive, final: runners.map(x => (x.o > 1 ? x.o : x.or > 1 ? x.or : null)), ref: odds, liveOdds: live, nums: runners.map(x => x.n), top5, quinte: !!race.q });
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

/* Biais favori/outsider : cherche l'exposant tau qui maximise la vraisemblance du marché seul
   sur la tranche de combinaison B (jamais utilisée pour le test). oddsOf(r) = cotes brutes.
   Régularisé vers 1 : tau ≠ 1 n'est retenu que s'il bat nettement tau = 1 (marge relative),
   sinon on garde 1 (aucune correction) pour ne pas dégrader le marché hors échantillon. */
function fitTau(rows, oddsOf) {
  const data = rows.map(r => oddsOf(r)).map((od, i) => ({ od, win: rows[i].win }))
    .filter(x => x.od && x.od.filter(o => o > 1).length >= 2);
  if (data.length < 50) return 1;
  const llOf = tau => {
    let ll = 0;
    for (const x of data) { const q = B.marketProbs(x.od, tau); if (q) ll += Math.log(Math.max(1e-12, q[x.win])); }
    return ll;
  };
  const base = llOf(1);
  let best = 1, bestLL = base;
  for (let tau = 0.7; tau <= 1.6001; tau += 0.05) {
    if (Math.abs(tau - 1) < 1e-9) continue;
    const ll = llOf(tau);
    if (ll > bestLL) { bestLL = ll; best = tau; }
  }
  // garder 1 si le gain est négligeable (< 0,3 % de la log-vraisemblance) : évite le surajustement de tau
  if (best !== 1 && (bestLL - base) / Math.abs(base) < 0.003) best = 1;
  return Math.round(best * 100) / 100;
}

function fitAll(train, combine) {
  const dim = B.FEATURES.length;
  const w = B.fitConditionalLogit(train, dim);
  const comb = combine.filter(r => r.q).map(r => ({ win: r.win, X: r.X.map((x, i) => [B.dot(w, x), Math.log(r.q[i])]) }));
  const [alpha, beta] = comb.length >= 30 ? B.fitConditionalLogit(comb, 2, { iters: 300, lr: 0.05, l2: 0.0005 }) : [1, 1];
  const combL = combine.filter(r => r.qLive).map(r => ({ win: r.win, X: r.X.map((x, i) => [B.dot(w, x), Math.log(r.qLive[i])]) }));
  const [alphaLive, betaLive] = combL.length >= 30 ? B.fitConditionalLogit(combL, 2, { iters: 300, lr: 0.05, l2: 0.0005 }) : [alpha, beta];
  return { w, alpha, beta, alphaLive, betaLive };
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
  // CLV (closing line value) : la cote prise (référence) bat-elle la cote de clôture (au départ) ?
  // Un CLV moyen positif et significatif valide l'avantage du modèle indépendamment du prélèvement du PMU.
  let clvN = 0, clvPos = 0, clvSum = 0, clvSumSq = 0;
  for (const r of T) {
    const p = comb(r);
    const rows = p.map((pi, i) => ({ p: pi, odds: r.ref[i] }));
    const f = B.kelly(rows, 0.25, 0.25, 0.05);
    const hasClose = r.liveOdds && r.liveOdds.filter(o => o > 1).length >= 2;
    f.forEach((fi, i) => {
      if (!fi) return;
      const st = bank * fi; bets++; staked += st; bank -= st;
      if (i === r.win) { const pay = st * (r.final[i] || r.ref[i]); ret += pay; bank += pay; wins++; }
      const take = r.ref[i], close = hasClose ? r.liveOdds[i] : null;
      if (take > 1 && close > 1) { const clv = take / close - 1; clvN++; if (clv > 0) clvPos++; clvSum += clv; clvSumSq += clv * clv; }
    });
    peak = Math.max(peak, bank); dd = Math.max(dd, (peak - bank) / peak);
  }
  R.kelly = { fraction: 0.25, bets, wins, staked: Math.round(staked * 100) / 100, returned: Math.round(ret * 100) / 100,
    roi: staked ? (ret - staked) / staked : 0, bankroll: Math.round(bank * 100) / 100, maxDrawdown: dd };
  if (clvN >= 1) {
    const mean = clvSum / clvN, variance = clvN > 1 ? Math.max(0, (clvSumSq - clvN * mean * mean) / (clvN - 1)) : 0;
    const se = clvN > 1 ? Math.sqrt(variance / clvN) : 0;
    R.clv = { bets: clvN, positive: clvPos, posRate: clvPos / clvN, mean: mean,
      t: se > 0 ? mean / se : 0 };
  }
  // mesures avec les cotes en direct (dernière cote PMU avant le départ)
  const TL = test.filter(r => r.qLive);
  if (TL.length) {
    const combL = r => B.softmax(r.X.map((x, i) => m.alphaLive * B.dot(m.w, x) + m.betaLive * Math.log(r.qLive[i])));
    const l0 = B.logLik(TL, uni), lm = B.logLik(TL, r => r.qLive), lc = B.logLik(TL, combL);
    const topL = f => TL.filter(r => { const p = f(r); return p.indexOf(Math.max(...p)) === r.win; }).length / TL.length;
    R.live = { races: TL.length, r2: { market: 1 - lm / l0, combined: 1 - lc / l0 }, winnerHit: { market: topL(r => r.qLive), combined: topL(combL) } };
  }
  R.period = [test[0] && test[0].d, test[test.length - 1] && test[test.length - 1].d];
  return R;
}

/* Statistiques des numéros d'arrivée, par discipline : victoires observées / attendues au hasard (1/N),
   et paires dans les 2 premiers (couplé) observées / attendues. Affichées à titre d'information sur le site. */
export function numberStats(races) {
  const numbers = {}, pairs = {};
  for (const r of races) {
    if (!r.arr || !r.arr.length || !r.arr[0] || r.arr[0].length !== 1 || !r.arr[1] || r.arr[1].length !== 1) continue;
    const run = r.rs.filter(x => !x.np && Number.isFinite(x.n)).map(x => x.n).sort((a, b) => a - b), N = run.length;
    if (N < 4) continue;
    const d = r.disc || "?", nu = numbers[d] || (numbers[d] = {}), pa = pairs[d] || (pairs[d] = {});
    const top2 = [r.arr[0][0], r.arr[1][0]], e2 = 2 / (N * (N - 1));
    for (const n of run) { const x = nu[n] || (nu[n] = [0, 0, 0]); x[0] += r.arr[0][0] === n ? 1 : 0; x[1] += 1 / N; x[2]++; }
    for (let i = 0; i < N; i++) for (let j = i + 1; j < N; j++) {
      const k = run[i] + "-" + run[j], x = pa[k] || (pa[k] = [0, 0]);
      x[1] += e2; if (top2.includes(run[i]) && top2.includes(run[j])) x[0]++;
    }
  }
  const r2 = v => Math.round(v * 100) / 100;
  for (const d of Object.keys(numbers)) {
    for (const n of Object.keys(numbers[d])) { const x = numbers[d][n]; if (x[2] < 60) delete numbers[d][n]; else numbers[d][n] = [x[0], r2(x[1]), x[2]]; }
    for (const k of Object.keys(pairs[d])) { const x = pairs[d][k]; if (x[1] < 3) delete pairs[d][k]; else pairs[d][k] = [x[0], r2(x[1])]; }
  }
  return { numbers, pairs };
}

export function train(races) {
  const { rows, jockeys, trainers } = prepare(races);
  if (rows.length < 200) throw new Error("Not enough archived races to train (" + rows.length + ").");
  const a = Math.floor(rows.length * 0.6), b = Math.floor(rows.length * 0.8);
  // Correction du biais favori/outsider : exposant calibré sur la tranche B (cotes de référence et cotes du départ).
  const tauRef = fitTau(rows.slice(a, b), r => r.ref);
  const tauLive = fitTau(rows.slice(a, b).filter(r => r.liveOdds && r.liveOdds.filter(o => o > 1).length >= 2), r => r.liveOdds);
  const oddsBias = { ref: tauRef, live: tauLive };
  // Même condition que prepare() : une probabilité de marché n'est calculée que si TOUS les partants ont une cote.
  rows.forEach(r => {
    r.q = r.ref && r.ref.length && r.ref.every(o => o > 1) ? B.marketProbs(r.ref, tauRef) : null;
    r.qLive = r.liveOdds && r.liveOdds.length && r.liveOdds.every(o => o > 1) ? B.marketProbs(r.liveOdds, tauLive) : null;
  });
  const evalModel = fitAll(rows.slice(0, a), rows.slice(a, b));
  const metrics = evaluate(rows.slice(b), evalModel);
  metrics.oddsBias = oddsBias;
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
    alphaLive: Math.round(final.alphaLive * 10000) / 10000,
    betaLive: Math.round(final.betaLive * 10000) / 10000,
    oddsBias,
    metrics,
    jockeys: keep(jockeys),
    trainers: keep(trainers),
    ...numberStats(races)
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
    if (m.live) console.log("Live odds:", m.live.races, "races | winner hit market", (m.live.winnerHit.market * 100).toFixed(1) + "%", "combined", (m.live.winnerHit.combined * 100).toFixed(1) + "%");
    console.log("Kelly 25%:", m.kelly.bets, "bets, ROI", (m.kelly.roi * 100).toFixed(1) + "%", "bankroll 100 →", m.kelly.bankroll);
  } catch (e) { console.error(e.message || e); process.exitCode = 1; }
}
