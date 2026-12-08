/* benter.js : méthode Bill Benter (modèle fondamental + combinaison avec le marché) et critère de Kelly.
   Partagé par le site (onglet Courses) et par train-benter.mjs. Aucune dépendance au DOM.

   1. Modèle fondamental : logit conditionnel (une course = un choix parmi les partants).
      Chaque variable est centrée-réduite à l'intérieur de la course, puis p_i = exp(w·x_i) / Σ exp(w·x_j).
   2. Combinaison Benter : p_i ∝ exp(α·s_i + β·log q_i), où s_i est le score fondamental et q_i la probabilité
      du marché (cotes PMU sans marge). α et β sont estimés sur des courses distinctes de celles du modèle fondamental.
   3. Kelly : fraction de la bankroll f = (p·cote − 1) / (cote − 1), multipliée par une fraction de prudence. */
(function (root, factory) {
  const api = factory();
  if (typeof module === "object" && module.exports) module.exports = api;
  else root.NumberReaderBenter = api;
})(typeof self !== "undefined" ? self : this, function () {
  "use strict";

  const FEATURES = [
    "form", "formBest", "formDq", "formStarts", "winRate", "placeRate", "earnPerStart", "earnYear", "earnPrev",
    "age", "female", "handicap", "draw", "unshod", "trainerOpinion", "jockeyRate", "trainerRate", "debut"
  ];
  const LABELS = {
    en: { form: "recent form", formBest: "best recent finish", formDq: "recent disqualifications", formStarts: "recent runs",
      winRate: "career win rate", placeRate: "career place rate", earnPerStart: "earnings per start", earnYear: "earnings this year", earnPrev: "earnings last year",
      age: "age", female: "mare", handicap: "distance handicap", draw: "draw / rail (flat)", unshod: "unshod (trot)", trainerOpinion: "trainer’s opinion",
      jockeyRate: "jockey/driver win rate", trainerRate: "trainer win rate", debut: "first run" },
    fr: { form: "forme récente", formBest: "meilleure place récente", formDq: "disqualifications récentes", formStarts: "courses récentes",
      winRate: "taux de victoire en carrière", placeRate: "taux de places en carrière", earnPerStart: "gains par course", earnYear: "gains de l’année", earnPrev: "gains de l’an dernier",
      age: "âge", female: "femelle", handicap: "recul (handicap de distance)", draw: "corde / position (plat)", unshod: "déferré (trot)", trainerOpinion: "avis de l’entraîneur",
      jockeyRate: "réussite du jockey/driver", trainerRate: "réussite de l’entraîneur", debut: "inédit" }
  };

  /* Musique PMU, la plus récente d'abord : « 1a4a9aDa(25)6a ». Chiffre = place (0 = au-delà de la 9e),
     D = disqualifié, A = arrêté, T = tombé, R = rétrogradé ; (25) = changement d'année. */
  function parseMusic(music) {
    const out = [];
    const re = /([0-9DATRS])([a-zA-Z])/g;
    let m;
    const text = String(music || "").replace(/\(\d+\)/g, " ");
    while ((m = re.exec(text))) out.push(m[1]);
    return out;
  }
  const POS_SCORE = { 1: 1, 2: 0.8, 3: 0.65, 4: 0.52, 5: 0.42, 6: 0.32, 7: 0.25, 8: 0.2, 9: 0.15, 0: 0.06 };
  const DECAY = [1, 0.8, 0.64, 0.51, 0.41];

  function shrink(k, n, prior, weight) {
    return (Number(k || 0) + prior * weight) / (Number(n || 0) + weight);
  }

  /* Variables brutes d'un partant. r : partant au format archive (voir fetch-race-history.mjs) ;
     race : { dist } ; stats : { jockeys, trainers } = tables { nom: [victoires, montes] }. */
  function rawFeatures(r, race, stats) {
    const runs = parseMusic(r.m).slice(0, 5);
    let fs = 0, fw = 0, best = 0, dq = 0;
    runs.forEach((p, i) => {
      const sc = p in POS_SCORE ? POS_SCORE[p] : 0;
      fs += sc * DECAY[i]; fw += DECAY[i];
      if (sc > best) best = sc;
      if (p === "D" || p === "A" || p === "T" || p === "R") dq++;
    });
    const nc = Number(r.nc) || 0;
    const sex = String(r.s || "").toUpperCase();
    const df = String(r.df || "").toUpperCase();
    const hd = Number(r.hd), dist = Number(race && race.dist);
    const av = String(r.av || "").toUpperCase();
    const table = (t, name) => {
      const e = t && name ? t[name] : null;
      return shrink(e ? e[0] : 0, e ? e[1] : 0, 0.09, 30);
    };
    return {
      form: fw ? fs / fw : null,
      formBest: runs.length ? best : null,
      formDq: runs.length ? dq / runs.length : null,
      formStarts: runs.length,
      winRate: shrink(r.nv, nc, 0.1, 5),
      placeRate: shrink(r.npl, nc, 0.35, 5),
      earnPerStart: Math.log1p((Number(r.g) || 0) / Math.max(nc, 1) / 100),
      earnYear: Math.log1p((Number(r.gy) || 0) / 100),
      earnPrev: Math.log1p((Number(r.gp) || 0) / 100),
      age: Number(r.a) || null,
      female: /FEM|JUM/.test(sex) ? 1 : 0,
      handicap: Number.isFinite(hd) && Number.isFinite(dist) && hd > dist ? (hd - dist) / 25 : 0,
      draw: Number.isFinite(Number(r.c)) && Number(r.c) > 0 ? Number(r.c) : null,
      unshod: /ANTERIEURS_POSTERIEURS|4/.test(df) ? 2 : /DEFERRE/.test(df) ? 1 : 0,
      trainerOpinion: av === "POSITIF" ? 1 : av === "NEGATIF" ? -1 : 0,
      jockeyRate: table(stats && stats.jockeys, r.j),
      trainerRate: table(stats && stats.trainers, r.t),
      debut: nc === 0 && !runs.length ? 1 : 0
    };
  }

  /* Matrice des variables centrées-réduites dans la course (valeur manquante = moyenne de la course). */
  function raceMatrix(runners, race, stats) {
    const raw = runners.map(r => rawFeatures(r, race, stats));
    return runners.map((_, i) => FEATURES.map(f => {
      const vals = raw.map(x => x[f]).filter(v => v != null && Number.isFinite(v));
      if (vals.length < 2) return 0;
      const mean = vals.reduce((a, b) => a + b, 0) / vals.length;
      const sd = Math.sqrt(vals.reduce((a, b) => a + (b - mean) * (b - mean), 0) / vals.length);
      const v = raw[i][f];
      if (v == null || !Number.isFinite(v) || sd < 1e-9) return 0;
      return Math.max(-4, Math.min(4, (v - mean) / sd));
    }));
  }

  function softmax(s) {
    const m = Math.max(...s), e = s.map(x => Math.exp(x - m)), t = e.reduce((a, b) => a + b, 0);
    return e.map(x => x / t);
  }
  const dot = (w, x) => w.reduce((a, wi, i) => a + wi * x[i], 0);

  /* Probabilités du marché sans marge (cotes PMU : la marge est le prélèvement du pari mutuel).
     tau > 1 corrige le biais favori/outsider du pari mutuel : les gros outsiders sont surjoués, donc leur
     probabilité implicite (1/cote) est gonflée. On élève les probabilités implicites à la puissance tau puis
     on renormalise : les favoris remontent, les outsiders baissent. tau = 1 → simple normalisation (sans correction).
     tau est calibré hors échantillon par train-benter.mjs (model.oddsBias). */
  function marketProbs(odds, tau) {
    const inv = odds.map(o => (Number.isFinite(o) && o > 1 ? 1 / o : null));
    const known = inv.filter(x => x != null);
    if (known.length < 2) return null;
    const fill = Math.min(...known) / 2; // un partant sans cote est traité comme un outsider
    const t = Number.isFinite(tau) && tau > 0 ? tau : 1;
    const v = inv.map(x => Math.pow(x == null ? fill : x, t)), s = v.reduce((a, b) => a + b, 0);
    return v.map(x => x / s);
  }

  /* Prédiction pour une course. model = contenu de benter-model.json.
     opts.lambda (0–1) remplace α/β calibrés par le mélange logarithmique de l'application hippique-benter-kelly :
     p ∝ marché^(1−λ) · fondamental^λ. */
  function predictRace(runners, race, model, opts) {
    const o = opts || {};
    const X = raceMatrix(runners, race, model);
    const s = X.map(x => dot(model.w, x));
    const fund = softmax(s);
    // cotes en direct (cote PMU du moment) : réglage et correction de biais calibrés près du départ ; sinon cotes du matin
    const live = o.live !== undefined ? !!o.live : runners.every(r => r.o > 1 && r.or === r.o);
    const bias = model.oddsBias || {};
    const tau = live && Number.isFinite(bias.live) ? bias.live : Number.isFinite(bias.ref) ? bias.ref : 1;
    const odds = runners.map(r => (Number.isFinite(r.or) && r.or > 1 ? r.or : Number.isFinite(r.o) && r.o > 1 ? r.o : null));
    const q = marketProbs(odds, tau);
    let comb = fund;
    if (q) {
      if (Number.isFinite(o.lambda)) {
        const l = Math.max(0, Math.min(1, o.lambda));
        comb = softmax(q.map((qi, i) => (1 - l) * Math.log(qi) + l * Math.log(fund[i])));
      } else {
        const a = live && Number.isFinite(model.alphaLive) ? model.alphaLive : model.alpha;
        const b = live && Number.isFinite(model.betaLive) ? model.betaLive : model.beta;
        comb = softmax(s.map((si, i) => a * si + b * Math.log(q[i])));
      }
    }
    const lang = o.lang === "fr" ? "fr" : "en";
    return runners.map((r, i) => {
      const contrib = FEATURES.map((f, k) => ({ f, label: LABELS[lang][f], v: model.w[k] * X[i][k] }))
        .sort((a, b) => Math.abs(b.v) - Math.abs(a.v));
      return { n: r.n, name: r.name, odds: odds[i], market: q ? q[i] : null, fundamental: fund[i], p: comb[i],
        fair: 1 / comb[i], edge: odds[i] ? comb[i] * odds[i] - 1 : null, reasons: contrib.slice(0, 3) };
    });
  }

  /* Kelly : mise = fraction × (p·cote − 1)/(cote − 1) de la bankroll, seulement si l'espérance est positive.
     Le total misé sur une course est plafonné à `cap` de la bankroll. */
  function kelly(rows, fraction, cap, minEdge) {
    const fr = Number.isFinite(fraction) ? fraction : 0.25, lim = Number.isFinite(cap) ? cap : 0.25, me = Number.isFinite(minEdge) ? minEdge : 0;
    const raw = rows.map(r => (r.odds > 1 && r.p * r.odds - 1 > me ? Math.max(0, (r.p * r.odds - 1) / (r.odds - 1)) * fr : 0));
    const tot = raw.reduce((a, b) => a + b, 0);
    return tot > lim ? raw.map(x => x * lim / tot) : raw;
  }

  /* ===== Entraînement (utilisé par train-benter.mjs) ===== */
  /* Logit conditionnel : maximise Σ log p(gagnant) − l2·|w|², par descente de gradient avec Adam. */
  function fitConditionalLogit(data, dim, opts) {
    const o = Object.assign({ iters: 400, lr: 0.05, l2: 0.002 }, opts || {});
    const w = new Array(dim).fill(0), m = new Array(dim).fill(0), v = new Array(dim).fill(0);
    for (let t = 1; t <= o.iters; t++) {
      const g = new Array(dim).fill(0);
      for (const race of data) {
        const p = softmax(race.X.map(x => dot(w, x)));
        for (let k = 0; k < dim; k++) {
          let e = 0;
          for (let i = 0; i < p.length; i++) e += p[i] * race.X[i][k];
          g[k] += race.X[race.win][k] - e;
        }
      }
      for (let k = 0; k < dim; k++) {
        const grad = -g[k] / data.length + 2 * o.l2 * w[k];
        m[k] = 0.9 * m[k] + 0.1 * grad; v[k] = 0.999 * v[k] + 0.001 * grad * grad;
        w[k] -= o.lr * (m[k] / (1 - Math.pow(0.9, t))) / (Math.sqrt(v[k] / (1 - Math.pow(0.999, t))) + 1e-8);
      }
    }
    return w;
  }
  function logLik(data, probsOf) {
    let ll = 0;
    for (const race of data) ll += Math.log(Math.max(1e-12, probsOf(race)[race.win]));
    return ll;
  }

  return { FEATURES, LABELS, parseMusic, rawFeatures, raceMatrix, softmax, marketProbs, predictRace, kelly, fitConditionalLogit, logLik, dot };
});
