// Archive les courses françaises terminées (partants, données d'avant-course, cotes, arrivée officielle)
// depuis le flux public du programme PMU, dans races-history/AAAA-MM.json (un fichier par mois, pour que
// le commit quotidien ne réécrive que le mois en cours). Ces archives servent à calibrer le modèle Benter
// (train-benter.mjs). Le site ne charge pas ces fichiers : il ne lit que benter-model.json.
// Usage : node fetch-race-history.mjs            -> les 3 derniers jours
//         node fetch-race-history.mjs --days 120 -> rattrapage des 120 derniers jours
import fs from "node:fs";
import path from "node:path";
import { pathToFileURL } from "node:url";

const BASE = "https://offline.turfinfo.api.pmu.fr/rest/client/7/programme/";
const TZ = "Europe/Paris";
const DAY = 86400000;
export const KEEP_DAYS = 400;
const dateFmt = new Intl.DateTimeFormat("en-CA", { timeZone: TZ, year: "numeric", month: "2-digit", day: "2-digit" });
const sleep = ms => new Promise(r => setTimeout(r, ms));
const keyOf = iso => { const [y, m, d] = iso.split("-"); return d + m + y; };
const title = s => String(s || "").toLowerCase().replace(/(^|[\s'’\-.(])(\p{L})/gu, (m, a, b) => a + b.toUpperCase()).replace(/\s+/g, " ").trim();

async function get(url, fetchImpl = fetch) {
  for (let i = 0; i < 3; i++) {
    try {
      const r = await fetchImpl(url, { headers: { "User-Agent": "number-reader-races", "Accept": "application/json" }, signal: AbortSignal.timeout(20000) });
      if (r.ok) return await r.json();
      if (r.status === 404) return null;
    } catch (e) { /* nouvel essai */ }
    await sleep(800 * (i + 1));
  }
  return null;
}

const rapport = x => (x && Number.isFinite(x.rapport) && x.rapport > 1 ? x.rapport : null);

/* Un partant au format compact. Toutes les valeurs sont connues avant le départ, sauf `o` (cote finale),
   utilisée seulement pour mesurer les gains Kelly, jamais comme variable du modèle. */
export function compactRunner(p) {
  const g = p.gainsParticipant || {};
  return {
    n: p.numPmu,
    name: title(p.nom),
    o: rapport(p.dernierRapportDirect),
    or: rapport(p.dernierRapportReference),
    m: p.musique || "",
    nc: p.nombreCourses ?? null,
    nv: p.nombreVictoires ?? null,
    npl: p.nombrePlaces ?? null,
    g: g.gainsCarriere ?? null,
    gy: g.gainsAnneeEnCours ?? null,
    gp: g.gainsAnneePrecedente ?? null,
    a: p.age ?? null,
    s: p.sexe || "",
    j: title(p.driver || p.jockey || ""),
    t: title(p.entraineur || ""),
    df: p.deferre || "",
    hd: p.handicapDistance ?? null,
    c: p.placeCorde ?? null,
    av: p.avisEntraineur || "",
    np: String(p.statut || "").toUpperCase().includes("NON")
  };
}

export function arrivalOf(course) {
  const a = Array.isArray(course && course.ordreArrivee) ? course.ordreArrivee : [];
  return a.map(g => (Array.isArray(g) ? g : [g])).filter(g => g.length && g.every(Number.isFinite));
}

async function archiveDay(iso, fetchImpl) {
  const j = await get(BASE + keyOf(iso), fetchImpl);
  const reunions = j && j.programme && Array.isArray(j.programme.reunions) ? j.programme.reunions : [];
  const races = [];
  for (const r of reunions) {
    if (!r.pays || r.pays.code !== "FRA") continue;
    const cs = (r.courses || []).filter(c => c.numOrdre && arrivalOf(c).length && /ARRIVEE/i.test(String(c.statut || "") + String(c.categorieStatut || "")));
    for (let i = 0; i < cs.length; i += 4) {
      await Promise.all(cs.slice(i, i + 4).map(async c => {
        const pj = await get(`${BASE}${keyOf(iso)}/R${r.numOfficiel}/C${c.numOrdre}/participants`, fetchImpl);
        if (!pj || !Array.isArray(pj.participants) || pj.participants.length < 2) return;
        races.push({
          d: iso, r: r.numOfficiel, c: c.numOrdre,
          hip: title((r.hippodrome && (r.hippodrome.libelleCourt || r.hippodrome.libelleLong)) || ""),
          disc: title(c.discipline || c.specialite || ""), dist: c.distance || null,
          q: /quint/i.test(JSON.stringify(c.paris || [])),
          arr: arrivalOf(c),
          rs: pj.participants.map(compactRunner).sort((a, b) => a.n - b.n)
        });
      }));
      await sleep(150);
    }
  }
  return races.sort((a, b) => a.r - b.r || a.c - b.c);
}

export function readArchive(dir) {
  let files = [];
  try { files = fs.readdirSync(dir).filter(f => /^\d{4}-\d{2}\.json$/.test(f)).sort(); } catch (e) { return []; }
  return files.flatMap(f => { try { return JSON.parse(fs.readFileSync(path.join(dir, f), "utf8")).races || []; } catch (e) { return []; } });
}

export async function run({ days = 3, includeToday = false, dir = path.join(process.env.NR_DIR || ".", "races-history"), fetchImpl = fetch, now = Date.now() } = {}) {
  fs.mkdirSync(dir, { recursive: true });
  const byDay = new Map();
  for (const race of readArchive(dir)) {
    if (!byDay.has(race.d)) byDay.set(race.d, []);
    byDay.get(race.d).push(race);
  }
  const today = dateFmt.format(new Date(now));
  const touched = new Set();
  let added = 0;
  // --today (passage du soir) : archive aussi les courses déjà courues du jour, pour remplir le journal le soir même
  for (let off = days; off >= (includeToday ? 0 : 1); off--) {
    const iso = dateFmt.format(new Date(now - off * DAY));
    // un jour déjà archivé depuis plus de 2 jours est définitif : inutile de le relire
    if (byDay.has(iso) && off > 2) continue;
    const races = await archiveDay(iso, fetchImpl);
    if (races.length) { byDay.set(iso, races); added += races.length; touched.add(iso.slice(0, 7)); }
    console.log(iso, races.length, "races archived");
  }
  const cutoff = dateFmt.format(new Date(now - KEEP_DAYS * DAY));
  const months = new Map();
  for (const [d, rs] of [...byDay.entries()].sort(([a], [b]) => a.localeCompare(b))) {
    if (d < cutoff || d > today || (d === today && !includeToday)) continue;
    const m = d.slice(0, 7);
    if (!months.has(m)) months.set(m, []);
    months.get(m).push(...rs);
  }
  for (const m of touched) {
    fs.writeFileSync(path.join(dir, m + ".json"), JSON.stringify({ source: "PMU programme (public feed)", month: m, races: months.get(m) || [] }) + "\n");
  }
  for (const f of fs.readdirSync(dir)) if (/^\d{4}-\d{2}\.json$/.test(f) && f.slice(0, 7) < cutoff.slice(0, 7)) fs.unlinkSync(path.join(dir, f));
  const total = [...months.values()].reduce((t, rs) => t + rs.length, 0);
  console.log("Archive:", total, "races over", months.size, "months. Updated", added, "races.");
  return total;
}

if (process.argv[1] && import.meta.url === pathToFileURL(path.resolve(process.argv[1])).href) {
  const i = process.argv.indexOf("--days");
  run({ days: i > 0 ? Math.max(1, Math.min(KEEP_DAYS, Number(process.argv[i + 1]) || 3)) : 3, includeToday: process.argv.includes("--today") })
    .catch(e => { console.error(e.message || e); process.exitCode = 1; });
}
