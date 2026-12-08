// Fetches today's and tomorrow's race meetings with runners (number, horse, jockey, sire)
// from PMU's public programme feed and writes races.json (read by the Number reader page).
// Run by .github/workflows/races.yml. No API key needed.
// Update: each race now carries "quinte": true when the PMU feed lists the Quinte+ bet for it.
import fs from "node:fs";
import path from "node:path";

const BASE = "https://offline.turfinfo.api.pmu.fr/rest/client/7/programme/";
const TZ = "Europe/Paris";
const OUT = path.join(process.env.NR_DIR || ".", "races.json");
const DAY = 86400000;
const now = Date.now();
const dateFmt = new Intl.DateTimeFormat("en-CA", { timeZone: TZ, year: "numeric", month: "2-digit", day: "2-digit" });
const timeFmt = new Intl.DateTimeFormat("en-GB", { timeZone: TZ, hour: "2-digit", minute: "2-digit", hourCycle: "h23" });
const sleep = ms => new Promise(r => setTimeout(r, ms));

const title = s => String(s || "").toLowerCase().replace(/(^|[\s'’\-.(])(\p{L})/gu, (m, a, b) => a + b.toUpperCase()).replace(/\s+/g, " ").trim();
const keyOf = iso => { const [y, m, d] = iso.split("-"); return d + m + y; };

// A race is flagged when the word "quinte" appears anywhere in its programme entry (bets list, labels).
const isQuinte = c => { try { return /quint/i.test(JSON.stringify(c)); } catch (e) { return false; } };

async function get(url) {
  for (let i = 0; i < 3; i++) {
    try {
      const r = await fetch(url, { headers: { "User-Agent": "number-reader-races", "Accept": "application/json" }, signal: AbortSignal.timeout(20000) });
      if (r.ok) return await r.json();
      if (r.status === 404) return null;
    } catch (e) { /* retry */ }
    await sleep(800 * (i + 1));
  }
  return null;
}

let old = { days: {} };
try { old = JSON.parse(fs.readFileSync(OUT, "utf8")); } catch (e) { /* first run */ }
const prev = new Map();
for (const [d, day] of Object.entries(old.days || {}))
  for (const r of day.reunions || []) for (const c of r.courses || []) prev.set(d + "|" + r.id + "|" + c.n, c.runners || []);

const runner = p => ({
  n: p.numPmu,
  name: title(p.nom),
  jockey: title(p.driver || p.jockey || ""),
  trainer: title(p.entraineur || ""),
  sire: title(p.nomPere || ""),
  age: p.age ?? null,
  sex: p.sexe || "",
  music: p.musique || "",
  np: String(p.statut || "").toUpperCase().includes("NON"),
  odds: p.dernierRapportDirect && Number.isFinite(p.dernierRapportDirect.rapport) ? p.dernierRapportDirect.rapport : null,
  // données d'avant-course utilisées par le modèle Benter (benter.js)
  oddsRef: p.dernierRapportReference && Number.isFinite(p.dernierRapportReference.rapport) ? p.dernierRapportReference.rapport : null,
  nc: p.nombreCourses ?? null,
  nv: p.nombreVictoires ?? null,
  npl: p.nombrePlaces ?? null,
  g: p.gainsParticipant ? p.gainsParticipant.gainsCarriere ?? null : null,
  gy: p.gainsParticipant ? p.gainsParticipant.gainsAnneeEnCours ?? null : null,
  gp: p.gainsParticipant ? p.gainsParticipant.gainsAnneePrecedente ?? null : null,
  df: p.deferre || "",
  hd: p.handicapDistance ?? null,
  c: p.placeCorde ?? null,
  av: p.avisEntraineur || "",
});

async function buildDay(iso) {
  const j = await get(BASE + keyOf(iso));
  const reunions = j && j.programme && Array.isArray(j.programme.reunions) ? j.programme.reunions : null;
  if (!reunions) return null;
  const out = [];
  for (const r of reunions) {
    const id = (r.numOfficiel ? "R" + r.numOfficiel : "R?");
    const R = {
      id, num: r.numOfficiel,
      hip: title((r.hippodrome && (r.hippodrome.libelleCourt || r.hippodrome.libelleLong)) || "?"),
      pays: (r.pays && r.pays.code) || "",
      courses: [],
    };
    const cs = (r.courses || []).filter(c => c.numOrdre);
    for (let i = 0; i < cs.length; i += 6) {
      await Promise.all(cs.slice(i, i + 6).map(async c => {
        const pj = await get(`${BASE}${keyOf(iso)}/R${r.numOfficiel}/C${c.numOrdre}/participants`);
        let runners = pj && Array.isArray(pj.participants) ? pj.participants.map(runner).sort((a, b) => a.n - b.n) : null;
        if (!runners) runners = prev.get(iso + "|" + id + "|" + c.numOrdre) || [];
        let t = c.heureDepart;
        if (t && t < 1e12) t *= 1000;
        R.courses.push({
          n: c.numOrdre,
          name: title(c.libelle),
          time: t ? timeFmt.format(new Date(t)) : "",
          disc: title(c.discipline || c.specialite || ""),
          dist: c.distance || null,
          declared: c.nombreDeclaresPartants ?? null,
          quinte: isQuinte(c),
          runners,
        });
      }));
    }
    R.courses.sort((a, b) => a.n - b.n);
    out.push(R);
  }
  out.sort((a, b) => (a.num || 99) - (b.num || 99));
  return { reunions: out };
}

const days = {};
let ok = 0;
for (const off of [0, 1]) {
  const iso = dateFmt.format(new Date(now + off * DAY));
  const d = await buildDay(iso);
  if (d) {
    days[iso] = d; ok++;
    const q = d.reunions.flatMap(r => r.courses.filter(c => c.quinte).map(c => r.id + "C" + c.n));
    console.log(iso, d.reunions.length, "meetings,", d.reunions.reduce((t, r) => t + r.courses.length, 0), "races, Quinte+:", q.join(", ") || "none found");
  } else console.error("No programme for", iso);
}
if (!ok) { console.error("No data received, keeping the old file."); process.exit(1); }

if (JSON.stringify(days) === JSON.stringify(old.days || {})) console.log("No change.");
else { fs.writeFileSync(OUT, JSON.stringify({ updated: new Date().toISOString(), tz: TZ, days }) + "\n"); console.log("Wrote", OUT); }
