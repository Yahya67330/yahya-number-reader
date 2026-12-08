/* picks-math.js : calculs de probabilités à partir des cotes, partagés par le site et par fetch-odds.mjs.
   Aucune dépendance au DOM : testable avec Node. */
(function (root, factory) {
  const api = factory();
  if (typeof module === "object" && module.exports) module.exports = api;
  else root.NumberReaderPicks = api;
})(typeof self !== "undefined" ? self : this, function () {
  "use strict";

  const STALE_MS = 24 * 3600 * 1000;

  /* Retire la marge du bookmaker par la méthode « power » : on cherche k tel que Σ(1/cote)^k = 1.
     Contrairement à la normalisation proportionnelle, elle ne surestime pas les outsiders
     (biais favori/outsider), ce qui donne des probabilités mieux calibrées. */
  function devigPower(odds) {
    if (!Array.isArray(odds) || odds.length < 2 || !odds.every(o => Number.isFinite(o) && o > 1)) return null;
    const inv = odds.map(o => 1 / o);
    const total = inv.reduce((a, b) => a + b, 0);
    if (total <= 1 + 1e-9) return inv.map(x => x / total); // marge nulle ou négative : normalisation simple
    const sumPow = k => inv.reduce((a, x) => a + Math.pow(x, k), 0);
    let lo = 1, hi = 2;
    while (sumPow(hi) > 1 && hi < 1024) hi *= 2;
    for (let i = 0; i < 100; i++) {
      const k = (lo + hi) / 2;
      if (sumPow(k) > 1) lo = k; else hi = k;
    }
    const p = inv.map(x => Math.pow(x, (lo + hi) / 2));
    const s = p.reduce((a, b) => a + b, 0);
    return p.map(x => x / s);
  }

  function median(values) {
    const v = values.filter(Number.isFinite).sort((a, b) => a - b);
    if (!v.length) return NaN;
    const m = v.length >> 1;
    return v.length % 2 ? v[m] : (v[m - 1] + v[m]) / 2;
  }

  /* books : une liste de cotes par bookmaker, dans le même ordre d'issues. */
  function consensus(books) {
    const per = books.map(devigPower).filter(Boolean);
    if (!per.length) return null;
    const n = per[0].length;
    const med = Array.from({ length: n }, (_, j) => median(per.map(p => p[j])));
    const sum = med.reduce((a, b) => a + b, 0);
    return {
      probs: med.map(x => x / sum),
      spread: Array.from({ length: n }, (_, j) => Math.max(...per.map(p => p[j])) - Math.min(...per.map(p => p[j]))),
      books: per.length
    };
  }

  const STOP = new Set(["fc", "afc", "cf", "sc", "ac", "cd", "ud", "sv", "fk", "sk", "bk", "club", "the", "calcio",
    "cfc", "ssc", "us", "rc", "sd", "ca", "tsg", "vfl", "vfb", "de", "del", "la", "le", "1"]);

  function teamTokens(name) {
    return String(name || "").normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase()
      .replace(/[^a-z0-9]+/g, " ").split(" ").filter(t => t && !STOP.has(t));
  }

  /* Deux noms désignent la même équipe si chaque mot du nom court correspond à un mot distinct du nom long
     (égalité ou abréviation d'au moins 3 lettres) : « Atl Paso » = « Atlético Paso », « Man City » = « Manchester City »,
     mais « Man United » ≠ « Manchester City » et « Real Madrid » ≠ « Real Sociedad ». */
  function sameTeam(a, b) {
    const A = teamTokens(a), B = teamTokens(b);
    if (!A.length || !B.length) return false;
    if (A.join("") === B.join("")) return true;
    const [short, long] = A.length <= B.length ? [A, B] : [B, A];
    const used = new Set();
    return short.every(t => {
      const i = long.findIndex((u, k) => !used.has(k) &&
        (u === t || (t.length >= 3 && u.startsWith(t)) || (u.length >= 3 && t.startsWith(u))));
      if (i < 0) return false;
      used.add(i);
      return true;
    });
  }

  function parseEvent(event) {
    const text = String(event || "");
    const date = (text.match(/\d{4}-\d{2}-\d{2}/) || [""])[0];
    const teams = text.replace(/\s*[·(\[].*$/, "").split(/\s+(?:vs?\.?|@|–|—)\s+/i);
    return { date, home: teams.length === 2 ? teams[0].trim() : "", away: teams.length === 2 ? teams[1].trim() : "" };
  }

  /* Regroupe des relevés de cotes par match et calcule la probabilité de consensus de chaque issue.
     Pour chaque bookmaker, seul son dernier relevé complet (toutes les issues au même instant) compte ;
     un bookmaker dont le dernier relevé a plus de 24 h de retard sur le plus récent est écarté. */
  function consensusFromRecords(records) {
    const events = new Map();
    (records || []).forEach(r => {
      if (!r || !(r.decimalOdds > 1) || !r.event || !r.selection) return;
      const key = [r.sport, r.event, r.market].join("|");
      let e = events.get(key);
      if (!e) events.set(key, e = { sport: r.sport, event: r.event, market: r.market, selections: [], sources: new Map() });
      if (!e.selections.includes(r.selection)) e.selections.push(r.selection);
      let s = e.sources.get(r.source);
      if (!s) e.sources.set(r.source, s = new Map());
      let snap = s.get(r.timestamp);
      if (!snap) s.set(r.timestamp, snap = new Map());
      snap.set(r.selection, r.decimalOdds);
    });
    const out = [];
    events.forEach(e => {
      if (e.selections.length < 2) return;
      const latest = [];
      e.sources.forEach((snaps, source) => {
        const full = [...snaps.entries()].filter(([, m]) => e.selections.every(sel => m.get(sel) > 1))
          .sort((x, y) => Date.parse(y[0]) - Date.parse(x[0]));
        if (full.length) latest.push({ source, t: Date.parse(full[0][0]), timestamp: full[0][0], odds: e.selections.map(sel => full[0][1].get(sel)) });
      });
      if (!latest.length) return;
      const newest = Math.max(...latest.map(x => x.t));
      const fresh = latest.filter(x => newest - x.t <= STALE_MS);
      const c = consensus(fresh.map(x => x.odds));
      if (!c) return;
      const best = e.selections.map((_, j) => fresh.reduce((b, x) => (!b || x.odds[j] > b.odds ? { odds: x.odds[j], source: x.source } : b), null));
      const ev = parseEvent(e.event);
      out.push({ sport: e.sport, event: e.event, market: e.market, date: ev.date, home: ev.home, away: ev.away,
        selections: e.selections.slice(), probs: c.probs, spread: c.spread, books: c.books, best,
        updated: new Date(newest).toISOString() });
    });
    return out;
  }

  /* Cherche le résultat final d'un match (date ± 1 jour, équipes dans un sens ou dans l'autre).
     Renvoie l'index de la sélection gagnante, ou -1 si le résultat est inconnu. */
  function resultIndex(entry, matches) {
    const { home, away, date } = entry;
    if (!home || !away || !date) return -1;
    const day = Date.parse(date + "T00:00:00Z");
    for (const m of matches || []) {
      if (!Number.isFinite(m.hs) || !Number.isFinite(m.as) || !m.date) continue;
      if (m.st && m.st !== "post") continue; // match en cours : score non définitif
      if (Math.abs(Date.parse(m.date + "T00:00:00Z") - day) > 864e5) continue;
      let hs, as;
      if (sameTeam(m.h, home) && sameTeam(m.a, away)) { hs = m.hs; as = m.as; }
      else if (sameTeam(m.h, away) && sameTeam(m.a, home)) { hs = m.as; as = m.hs; }
      else continue;
      const pick = hs > as ? sel => sameTeam(sel, home) : hs < as ? sel => sameTeam(sel, away) : sel => /^(draw|x|nul|match nul|tie)$/i.test(sel.trim());
      const i = entry.selections.findIndex(pick);
      return i;
    }
    return -1;
  }

  /* Score de Brier multi-issues : 0 = parfait ; une répartition uniforme donne (n-1)/n. */
  function brier(probs, winner) {
    return probs.reduce((a, p, j) => a + Math.pow(p - (j === winner ? 1 : 0), 2), 0);
  }

  function argmax(a) { let i = 0; a.forEach((x, j) => { if (x > a[i]) i = j; }); return i; }

  /* Intervalle de confiance de Wilson (score) pour une proportion hits/n.
     Mieux adapté que l'intervalle normal aux petits échantillons et aux taux proches de 0 ou 1 :
     il reste dans [0, 1] et s'élargit quand n est faible. z = 1,96 → 95 %. */
  function wilson(hits, n, z) {
    if (!(n > 0)) return null;
    z = Number.isFinite(z) ? z : 1.96;
    const p = hits / n, z2 = z * z, d = 1 + z2 / n;
    const centre = (p + z2 / (2 * n)) / d;
    const half = (z * Math.sqrt((p * (1 - p) + z2 / (4 * n)) / n)) / d;
    return { p, lo: Math.max(0, centre - half), hi: Math.min(1, centre + half), half: half };
  }

  /* entries : [{probs, winner}] → bilan de précision des choix du consensus. */
  function trackRecord(entries) {
    const done = (entries || []).filter(e => e.winner >= 0);
    const bucketsDef = [[0, 0.5, "< 50%"], [0.5, 0.65, "50–65%"], [0.65, 0.8, "65–80%"], [0.8, 1.01, "≥ 80%"]];
    const buckets = bucketsDef.map(([lo, hi, label]) => ({ label, n: 0, hits: 0, expected: 0, lo, hi }));
    let hits = 0, b = 0, base = 0, conf = 0;
    done.forEach(e => {
      const i = argmax(e.probs), p = e.probs[i], hit = i === e.winner;
      if (hit) hits++;
      conf += p;
      b += brier(e.probs, e.winner);
      base += (e.probs.length - 1) / e.probs.length;
      const k = buckets.find(x => p >= x.lo && p < x.hi);
      if (k) { k.n++; k.expected += p; if (hit) k.hits++; }
    });
    const n = done.length;
    return { n, hits, hitRate: n ? hits / n : NaN, avgConfidence: n ? conf / n : NaN,
      brier: n ? b / n : NaN, baselineBrier: n ? base / n : NaN,
      buckets: buckets.filter(x => x.n).map(x => ({ label: x.label, n: x.n, hits: x.hits, expected: x.expected / x.n })) };
  }

  /* ===== Modèle Elo football (domicile / nul / extérieur) =====
     Paramètres calibrés sur history.json (prédire puis mettre à jour, 8 296 matchs de test) :
     49,8 % de vainqueurs trouvés contre 43,6 % pour « toujours domicile », score de Brier 0,607 contre 0,667 au hasard. */
  const ELO = { k: 15, hfa: 40, d0: 0.25, s: 400, base: 1500 };
  /* Modèle de buts mélangé à l'Elo (attaque/défense de chaque équipe, lissage exponentiel, loi de Poisson).
     Mesuré sur 7 523 matchs de test (football, hors NBA/NHL/MLB) : 50,2 % → 50,8 % de vainqueurs trouvés,
     log-loss 1,013 → 1,010 ; le gain se confirme sur une moitié de validation non utilisée pour le réglage.
     Réglages essayés sans gain : K, avantage du terrain, paramètres du nul, retour à la moyenne entre saisons,
     note de départ par ligue, numérologie (−5 à +20 Elo par clé : aucun gain, voir README). */
  const GOALS = { alpha: 0.05, w: 0.4, home: 1.5, away: 1.2 };
  function goalsProbs(lh, la) {
    const a = poissonRow(Math.min(5, lh), 10), b = poissonRow(Math.min(5, la), 10);
    let H = 0, D = 0, A = 0;
    for (let i = 0; i <= 10; i++) for (let j = 0; j <= 10; j++) { const p = a[i] * b[j]; if (i > j) H += p; else if (i === j) D += p; else A += p; }
    const t = H + D + A;
    return [H / t, D / t, A / t];
  }

  function eloProbs(dr) {
    const e = 1 / (1 + Math.pow(10, -dr / 400));
    const pd = ELO.d0 * Math.exp(-Math.pow(dr / ELO.s, 2));
    const ph = Math.max(0.01, e - pd / 2), pa = Math.max(0.01, 1 - e - pd / 2), t = ph + pd + pa;
    return [ph / t, pd / t, pa / t];
  }

  /* matches : [{date, h, a, hs, as}] terminés. Seuls les matchs strictement antérieurs à `before` sont appris,
     pour ne jamais utiliser le résultat d'un match pour le prédire. */
  function eloModel(matches, before) {
    const rows = (matches || []).filter(m => m && m.date && (!before || m.date < before) &&
      Number.isFinite(m.hs) && Number.isFinite(m.as) && m.h && m.a)
      .sort((x, y) => x.date.localeCompare(y.date));
    const R = new Map(), G = new Map(), key = n => teamTokens(n).join(" ");
    const get = t => (R.has(t) ? R.get(t) : ELO.base);
    const AT = new Map(), DF = new Map(), LG = new Map(), ALL = { hg: GOALS.home, ag: GOALS.away };
    const at = t => AT.get(t) || 1, df = t => DF.get(t) || 1, lgAvg = lg => LG.get(lg) || ALL;
    const blend = (pe, h, a, lg, neutral) => {
      const L = lgAvg(lg), hg = neutral ? (L.hg + L.ag) / 2 : L.hg, ag = neutral ? (L.hg + L.ag) / 2 : L.ag;
      const pg = goalsProbs(hg * at(h) * df(a), ag * at(a) * df(h));
      return pe.map((x, j) => (1 - GOALS.w) * x + GOALS.w * pg[j]);
    };
    let n = 0, hits = 0, br = 0;
    const start = Math.floor(rows.length * 0.4);
    rows.forEach((m, i) => {
      const h = key(m.h), a = key(m.a);
      if (!h || !a) return;
      const p = blend(eloProbs(get(h) + ELO.hfa - get(a)), h, a, m.lg), w = m.hs > m.as ? 0 : m.hs === m.as ? 1 : 2;
      if (i >= start && (G.get(h) || 0) >= 5 && (G.get(a) || 0) >= 5) { n++; br += brier(p, w); if (argmax(p) === w) hits++; }
      const e = 1 / (1 + Math.pow(10, -(get(h) + ELO.hfa - get(a)) / 400));
      const gd = Math.abs(m.hs - m.as), mult = gd <= 1 ? 1 : gd === 2 ? 1.5 : (11 + gd) / 8;
      const d = ELO.k * mult * ((w === 0 ? 1 : w === 1 ? 0.5 : 0) - e);
      R.set(h, get(h) + d); R.set(a, get(a) - d);
      G.set(h, (G.get(h) || 0) + 1); G.set(a, (G.get(a) || 0) + 1);
      const L = lgAvg(m.lg), al = GOALS.alpha, ah = at(h), aa = at(a), dh = df(h), da = df(a);
      AT.set(h, (1 - al) * ah + al * Math.min(4, m.hs / Math.max(0.2, L.hg * da)));
      AT.set(a, (1 - al) * aa + al * Math.min(4, m.as / Math.max(0.2, L.ag * dh)));
      DF.set(a, (1 - al) * da + al * Math.min(4, m.hs / Math.max(0.2, L.hg * ah)));
      DF.set(h, (1 - al) * dh + al * Math.min(4, m.as / Math.max(0.2, L.ag * aa)));
      if (m.lg) LG.set(m.lg, { hg: 0.99 * L.hg + 0.01 * m.hs, ag: 0.99 * L.ag + 0.01 * m.as });
      ALL.hg = 0.999 * ALL.hg + 0.001 * m.hs; ALL.ag = 0.999 * ALL.ag + 0.001 * m.as;
    });
    const names = [...R.keys()], cache = new Map();
    const find = name => {
      const k = key(name);
      if (R.has(k)) return k;
      if (cache.has(k)) return cache.get(k);
      const hit = names.find(x => sameTeam(x, name)) || null;
      cache.set(k, hit);
      return hit;
    };
    return {
      size: rows.length,
      backtest: { n, hits, hitRate: n ? hits / n : NaN, brier: n ? br / n : NaN },
      /* lg : compétition (moyenne de buts) ; probs = Elo 60 % + modèle de buts 40 %. */
      predict(home, away, neutral, lg) {
        const h = find(home), a = find(away);
        const rh = h ? R.get(h) : ELO.base, ra = a ? R.get(a) : ELO.base;
        const gh = h ? G.get(h) : 0, ga = a ? G.get(a) : 0;
        const pe = eloProbs(rh + (neutral ? 0 : ELO.hfa) - ra);
        return { probs: blend(pe, h, a, lg, neutral), eloProbs: pe, ratings: [Math.round(rh), Math.round(ra)],
          attack: [at(h), at(a)].map(x => Math.round(x * 100) / 100), defence: [df(h), df(a)].map(x => Math.round(x * 100) / 100),
          games: [gh, ga], reliable: gh >= 5 && ga >= 5 };
      }
    };
  }

  /* ===== Sports sans match nul (volley-ball, NBA, NHL, MLB, NFL) : Elo victoire/défaite =====
     Réglages choisis sur 30-65 % de l'historique, vérifiés sur les 35 % suivants (jamais vus au réglage) :
     volley 73,1 % de vainqueurs (93,7 % quand le modèle dépasse 85 %), NBA 66,2 %, NFL 63,5 %,
     NHL 56,2 %, MLB 54,3 %, rugby 72,2 % (90,3 % au-delà de 85 %). Les notes sont séparées par ligue : « Italie » femmes ≠ « Italie » hommes. */
  const WL = {
    volley: { k: 60, hfa: 25, mov: 1, reg: 0 },
    nba: { k: 10, hfa: 25, mov: 1, reg: 0.5 },
    nhl: { k: 10, hfa: 50, mov: 0, reg: 0.5 },
    mlb: { k: 10, hfa: 25, mov: 0, reg: 0.5 },
    nfl: { k: 20, hfa: 50, mov: 0.5, reg: 0.5 },
    rugby: { k: 20, hfa: 150, mov: 0.5, reg: 0 }
  };
  const WL_GROUP = { vbiw: "volley", vbim: "volley", vbw: "volley", vbm: "volley", nba: "nba", nhl: "nhl", mlb: "mlb", nfl: "nfl",
    rtop14: "rugby", rccup: "rugby", rchal: "rugby", r6n: "rugby", rprem: "rugby", rurc: "rugby", rtest: "rugby", rwc: "rugby" };
  /* Rugby : une seule note par club pour toutes les compétitions (Top 14 + coupes d'Europe). Volley : note par ligue. */
  const WL_SHARED = { rugby: true };
  const wlPool = lg => (WL_SHARED[WL_GROUP[lg]] ? WL_GROUP[lg] : lg);
  const WL_BUCKETS = [0.85, 0.75, 0.65, 0.55, 0.5];
  /* matches : [{date, lg, h, a, hs, as}] terminés ; seuls ceux d'avant `before` sont appris.
     calib[groupe] : réussite mesurée par tranche de confiance sur le dernier tiers (prédictions faites avant chaque match). */
  function winModel(matches, before) {
    const rows = (matches || []).filter(m => m && WL_GROUP[m.lg] && m.date && (!before || m.date < before) &&
      Number.isFinite(m.hs) && Number.isFinite(m.as) && m.hs !== m.as && m.h && m.a)
      .sort((x, y) => x.date.localeCompare(y.date));
    // « VakifBank SK (TUR) » : le code pays entre parenthèses ferait confondre le club avec l'équipe nationale (Türkiye)
    const clean = n => String(n || "").replace(/\s*\([A-Z]{3}\)\s*$/, "");
    const R = new Map(), G = new Map(), LAST = new Map(), key = (lg, n) => wlPool(lg) + ":" + teamTokens(clean(n)).join(" ");
    const get = t => (R.has(t) ? R.get(t) : 1500);
    const calib = {}, cut = rows.length ? rows[Math.floor(rows.length * 0.65)].date : "";
    rows.forEach(m => {
      const o = WL[WL_GROUP[m.lg]], h = key(m.lg, m.h), a = key(m.lg, m.a), t = Date.parse(m.date);
      [h, a].forEach(x => { const l = LAST.get(x); if (o.reg && l && t - l > 90 * 864e5 && R.has(x)) R.set(x, 1500 + (R.get(x) - 1500) * (1 - o.reg)); });
      const e = 1 / (1 + Math.pow(10, -(get(h) + o.hfa - get(a)) / 400)), w = m.hs > m.as ? 1 : 0;
      if (m.date >= cut && (G.get(h) || 0) >= 5 && (G.get(a) || 0) >= 5) {
        const g = WL_GROUP[m.lg], q = Math.max(e, 1 - e), b = WL_BUCKETS.find(x => q >= x);
        const c = calib[g] || (calib[g] = { n: 0, hits: 0, buckets: {} }), cb = c.buckets[b] || (c.buckets[b] = { n: 0, hits: 0 });
        const ok = (e > 0.5) === (w === 1);
        c.n++; cb.n++; if (ok) { c.hits++; cb.hits++; }
      }
      const md = Math.abs(m.hs - m.as), mult = o.mov ? 1 + o.mov * (Math.log(1 + md) - Math.log(2)) : 1;
      const d = o.k * mult * (w - e);
      R.set(h, get(h) + d); R.set(a, get(a) - d);
      G.set(h, (G.get(h) || 0) + 1); G.set(a, (G.get(a) || 0) + 1); LAST.set(h, t); LAST.set(a, t);
    });
    const names = [...R.keys()], cache = new Map();
    const find = (lg, name) => {
      const k = key(lg, name);
      if (R.has(k)) return k;
      if (cache.has(k)) return cache.get(k);
      const pool = wlPool(lg), hit = names.find(x => x.startsWith(pool + ":") && sameTeam(x.slice(pool.length + 1), clean(name))) || null;
      cache.set(k, hit);
      return hit;
    };
    return {
      size: rows.length, calib,
      /* p = probabilité que l'équipe à domicile gagne ; measured = réussite mesurée de cette tranche de confiance. */
      predict(lg, home, away) {
        const g = WL_GROUP[lg];
        if (!g) return null;
        const o = WL[g], h = find(lg, home), a = find(lg, away);
        const rh = h ? R.get(h) : 1500, ra = a ? R.get(a) : 1500, gh = h ? G.get(h) : 0, ga = a ? G.get(a) : 0;
        const p = 1 / (1 + Math.pow(10, -(rh + o.hfa - ra) / 400)), q = Math.max(p, 1 - p);
        const c = calib[g], cb = c && c.buckets[WL_BUCKETS.find(x => q >= x)];
        return { p, probs: [p, 0, 1 - p], group: g, ratings: [Math.round(rh), Math.round(ra)], games: [gh, ga], reliable: gh >= 5 && ga >= 5,
          measured: cb && cb.n >= 30 ? { n: cb.n, rate: cb.hits / cb.n } : null,
          sport: c && c.n >= 30 ? { n: c.n, rate: c.hits / c.n } : null };
      }
    };
  }

  /* ===== Score le plus probable (loi de Poisson) =====
     Cherche les buts attendus (λ domicile, λ extérieur) qui reproduisent les probabilités domicile/extérieur
     prédites, avec un total proche de la moyenne de buts de la compétition. */
  function poissonRow(l, max) {
    const r = [Math.exp(-l)];
    for (let k = 1; k <= max; k++) r.push(r[k - 1] * l / k);
    return r;
  }
  function scoreModel(probs, avgTotal) {
    const total = Number.isFinite(avgTotal) && avgTotal > 0.5 ? avgTotal : 2.6, MAX = 8;
    let best = null;
    for (let lh = 0.2; lh <= 4.0; lh += 0.05) for (let la = 0.2; la <= 4.0; la += 0.05) {
      const ph = poissonRow(lh, MAX), pa = poissonRow(la, MAX);
      let H = 0, A = 0;
      for (let i = 0; i <= MAX; i++) for (let j = 0; j <= MAX; j++) { const p = ph[i] * pa[j]; if (i > j) H += p; else if (i < j) A += p; }
      const err = Math.pow(H - probs[0], 2) + Math.pow(A - probs[2], 2) + 0.002 * Math.pow(lh + la - total, 2);
      if (!best || err < best.err) best = { err, lh, la };
    }
    const ph = poissonRow(best.lh, MAX), pa = poissonRow(best.la, MAX), grid = [];
    for (let i = 0; i <= 6; i++) for (let j = 0; j <= 6; j++) grid.push({ h: i, a: j, p: ph[i] * pa[j] });
    grid.sort((x, y) => y.p - x.p);
    return { lh: Math.round(best.lh * 100) / 100, la: Math.round(best.la * 100) / 100, top: grid.slice(0, 3) };
  }

  return { WL, WL_GROUP, winModel, GOALS, goalsProbs, devigPower, median, consensus, teamTokens, sameTeam, parseEvent, consensusFromRecords, resultIndex, brier, argmax, wilson, trackRecord, ELO, eloProbs, eloModel, scoreModel };
});
