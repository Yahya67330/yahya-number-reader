// Fetches match schedules and final scores from ESPN's public scoreboard feed,
// plus international/club volleyball from the FIVB VIS service (fivb.mjs).
//   node fetch-fixtures.mjs              -> updates fixtures.json (+ adds finished matches to history.json)
//   node fetch-fixtures.mjs --history 3  -> one-off backfill of the last 3 years into history.json
// Run by the GitHub workflows. No API key needed.
import fs from "node:fs";
import path from "node:path";
import OpenLigaDB from "./openligadb.js";
import { fetchFivb } from "./fivb.mjs";

const FEEDS = [
  { lg: "ligue1",     p: "soccer/fra.1" },
  { lg: "coupe_de_france", p: "soccer/fra.coupe_de_france" },
  { lg: "pl",         p: "soccer/eng.1" },
  { lg: "fa_cup",     p: "soccer/eng.fa" },
  { lg: "seriea",     p: "soccer/ita.1" },
  { lg: "coppa_italia", p: "soccer/ita.coppa_italia" },
  { lg: "bundesliga", p: "soccer/ger.1" },
  { lg: "dfb_pokal",  p: "soccer/ger.dfb_pokal" },
  { lg: "laliga",     p: "soccer/esp.1" },
  { lg: "copa_del_rey", p: "soccer/esp.copa_del_rey" },
  { lg: "ligue2",     p: "soccer/fra.2" },
  { lg: "bundesliga2", p: "soccer/ger.2" },
  { lg: "championship", p: "soccer/eng.2" },
  { lg: "laliga2",    p: "soccer/esp.2" },
  { lg: "superlig",   p: "soccer/tur.1" },
  { lg: "ucl",        p: "soccer/uefa.champions" },
  { lg: "uel",        p: "soccer/uefa.europa" },
  { lg: "uecl",       p: "soccer/uefa.europa.conf" },
  { lg: "nba",        p: "basketball/nba", us: true },
  { lg: "nhl",        p: "hockey/nhl",     us: true },
  { lg: "mlb",        p: "baseball/mlb",   us: true },
  { lg: "nfl",        p: "football/nfl",   us: true },
  { lg: "vbw",        p: "volleyball/womens-college-volleyball", us: true },
  { lg: "vbm",        p: "volleyball/mens-college-volleyball",   us: true },
  { lg: "rtop14",     p: "rugby/270559" },
  { lg: "rccup",      p: "rugby/271937" },
  { lg: "rchal",      p: "rugby/272073" },
  { lg: "r6n",        p: "rugby/180659" },
  { lg: "rprem",      p: "rugby/267979" },
  { lg: "rurc",       p: "rugby/270557" },
  { lg: "rtest",      p: "rugby/289234" },
  { lg: "rwc",        p: "rugby/164205" },
];
const TZ = "Europe/Paris";
const args = process.argv.slice(2);
const HIST_MODE = args[0] === "--history";
const YEARS = Math.max(1, Math.min(6, parseInt(args[1], 10) || 3));
const DIR = process.env.NR_DIR || ".";
const OUT = path.join(DIR, "fixtures.json");
const HIST_OUT = path.join(DIR, "history.json");
const OPENLIGA_OUT = path.join(DIR, "openligadb.json");
const KEEP_DAYS = 14;
const DAY = 86400000;
const now = Date.now();

const pad = n => String(n).padStart(2, "0");
const ymd = d => d.getUTCFullYear() + pad(d.getUTCMonth() + 1) + pad(d.getUTCDate());
const dateFmt = new Intl.DateTimeFormat("en-CA", { timeZone: TZ, year: "numeric", month: "2-digit", day: "2-digit" });
const timeFmt = new Intl.DateTimeFormat("en-GB", { timeZone: TZ, hour: "2-digit", minute: "2-digit", hourCycle: "h23" });
const sleep = ms => new Promise(r => setTimeout(r, ms));

let lastErr = "";
async function get(url) {
  for (let i = 0; i < 3; i++) {
    try {
      const r = await fetch(url, { headers: { "User-Agent": "number-reader-fixtures" }, signal: AbortSignal.timeout(20000) });
      if (r.ok) return await r.json();
      lastErr = "HTTP " + r.status;
      if (r.status >= 400 && r.status < 500 && r.status !== 429) return null; // no point retrying
    } catch (e) { lastErr = String((e && e.message) || e); }
    await sleep(1000 * (i + 1));
  }
  return null;
}

function parse(feed, ev) {
  const c = ev.competitions && ev.competitions[0];
  if (!c || !c.competitors) return null;
  const H = c.competitors.find(x => x.homeAway === "home");
  const A = c.competitors.find(x => x.homeAway === "away");
  if (!H || !A) return null;
  const nm = x => (x.team && (x.team.shortDisplayName || x.team.displayName || x.team.name)) || "";
  const h = nm(H), a = nm(A);
  if (!h || !a || !ev.date) return null;
  const type = (ev.status && ev.status.type) || (c.status && c.status.type) || {};
  let st = type.state === "post" ? "post" : type.state === "in" ? "in" : "pre";
  if (/POSTPONED|CANCEL|SUSPENDED|FORFEIT|ABANDON/i.test(type.name || "")) st = "off";
  const when = new Date(ev.date);
  if (isNaN(when)) return null;
  const m = {
    id: feed.lg + "-" + ev.id,
    lg: feed.lg,
    date: dateFmt.format(when),
    t: timeFmt.format(when),
    h, a, st, hs: null, as: null, res: null,
  };
  if (st === "post") {
    const hs = parseInt(H.score, 10), as = parseInt(A.score, 10);
    if (Number.isFinite(hs) && Number.isFinite(as)) {
      m.hs = hs; m.as = as;
      m.res = hs > as ? "H" : hs < as ? "A" : (feed.us ? null : "D");
    }
  }
  return m;
}

/* ---- history.json: compact list of finished matches [date, league, home, away, homeScore, awayScore] ---- */
function loadHist() {
  try { const j = JSON.parse(fs.readFileSync(HIST_OUT, "utf8")); return Array.isArray(j.m) ? j.m : []; }
  catch (e) { return []; }
}
function addHist(ms) {
  const rows = loadHist();
  const seen = new Set(rows.map(r => r[1] + "|" + r[0] + "|" + r[2] + "|" + r[3]));
  let n = 0;
  for (const m of ms) {
    if (m.st !== "post" || m.hs === null || m.as === null) continue;
    const k = m.lg + "|" + m.date + "|" + m.h + "|" + m.a;
    if (seen.has(k)) continue;
    seen.add(k); rows.push([m.date, m.lg, m.h, m.a, m.hs, m.as]); n++;
  }
  if (n) {
    rows.sort((a, b) => (a[0] + a[1] + a[2]).localeCompare(b[0] + b[1] + b[2]));
    fs.writeFileSync(HIST_OUT, '{"updated":"' + new Date().toISOString() + '","m":[\n' + rows.map(r => JSON.stringify(r)).join(",\n") + "\n]}\n");
  }
  return n;
}

const isoDay = t => new Date(t).toISOString().slice(0, 10);
const FIVB_FMT = { date: dateFmt, time: timeFmt };

if (HIST_MODE) {
  const BUDGET = 40 * 60 * 1000, t0 = Date.now();
  const over = () => Date.now() - t0 > BUDGET;
  const base = feed => `https://site.api.espn.com/apis/site/v2/sports/${feed.p}/scoreboard?dates=`;
  const start = now - YEARS * 365 * DAY;
  let total = 0, okReq = 0, rangeOK = null, rangeFails = 0;
  const evs = (feed, j) => (j && Array.isArray(j.events) ? j.events.map(ev => parse(feed, ev)).filter(Boolean) : []);
  for (const feed of FEEDS.filter(f => !process.env.ONLY || process.env.ONLY.split(",").includes(f.lg))) {
    if (over()) { console.error("Time budget reached, stopping early."); break; }
    let n = 0;
    for (let s = start; s < now && !over(); s += 30 * DAY) {
      const e = Math.min(s + 29 * DAY, now);
      let found = null;
      if (rangeOK !== false) {
        let j = await get(base(feed) + `${ymd(new Date(s))}-${ymd(new Date(e))}&limit=1000`);
        if (!j) j = await get(base(feed) + `${ymd(new Date(s))}-${ymd(new Date(e))}`);
        if (j) { rangeOK = true; found = evs(feed, j); okReq++; }
        else if (rangeOK === null && ++rangeFails >= 3) {
          rangeOK = false;
          console.error("Date ranges are rejected (" + lastErr + "). Switching to day by day.");
        }
        await sleep(150);
      }
      if (!found && rangeOK === false) {
        found = [];
        const dayList = [];
        for (let d = s; d <= e; d += DAY) dayList.push(ymd(new Date(d)));
        for (let i = 0; i < dayList.length; i += 8) {
          const js = await Promise.all(dayList.slice(i, i + 8).map(d => get(base(feed) + d)));
          for (const j of js) if (j) { okReq++; found.push(...evs(feed, j)); }
        }
      }
      if (found) n += addHist(found);
    }
    console.log(feed.lg, "added", n, "| minutes elapsed:", ((Date.now() - t0) / 60000).toFixed(1));
    total += n;
  }
  const only = process.env.ONLY ? process.env.ONLY.split(",") : null;
  if (!only || only.includes("vbiw") || only.includes("vbim")) {
    let n = 0;
    for (let s = start; s < now && !over(); s += 60 * DAY) {
      const ms = await fetchFivb(isoDay(s), isoDay(Math.min(s + 59 * DAY, now)), FIVB_FMT);
      if (ms) { okReq++; n += addHist(ms); }
      await sleep(500);
    }
    console.log("fivb added", n);
    total += n;
  }
  console.log("History: added", total, "matches over", YEARS, "year(s).");
  if (!okReq) { console.error("No data received. Last error:", lastErr); process.exit(1); }
  process.exit(0);
}

/* ---- normal mode: fixtures.json ---- */
let old = { matches: [] };
try { old = JSON.parse(fs.readFileSync(OUT, "utf8")); } catch (e) { /* first run */ }
const byId = new Map((old.matches || []).map(m => [m.id, m]));

// de 2 jours en arrière (résultats) à 6 jours à l'avance (le week-end de rugby/football visible dès le lundi)
const days = [-2, -1, 0, 1, 2, 3, 4, 5, 6].map(o => ymd(new Date(now + o * DAY)));
const cutoff = dateFmt.format(new Date(now - KEEP_DAYS * DAY));
const endDate = dateFmt.format(new Date(now + 14 * DAY));
let okFeeds = 0;
for (const feed of FEEDS) {
  let got = false;
  for (const d of days) {
    const j = await get(`https://site.api.espn.com/apis/site/v2/sports/${feed.p}/scoreboard?dates=${d}`);
    if (!j || !Array.isArray(j.events)) continue;
    got = true;
    for (const ev of j.events) {
      const m = parse(feed, ev);
      if (m) byId.set(m.id, m);
    }
  }
  if (got) okFeeds++;
  else console.error("No data for", feed.lg);
}
if (!okFeeds) { console.error("All ESPN feeds failed, keeping the old file."); process.exit(1); }

const fivb = await fetchFivb(isoDay(now - 2 * DAY), isoDay(now + 14 * DAY), FIVB_FMT);
if (fivb) fivb.forEach(m => byId.set(m.id, m));
else console.error("No data for FIVB volleyball, keeping cached matches.");

const matches = [...byId.values()]
  .filter(m => m.date >= cutoff)
  .sort((x, y) => (x.date + x.t + x.lg + x.h).localeCompare(y.date + y.t + y.lg + y.h));

if (JSON.stringify(matches) === JSON.stringify(old.matches || [])) {
  console.log("No change in", matches.length, "matches.");
} else {
  fs.writeFileSync(OUT, JSON.stringify({ updated: new Date().toISOString(), tz: TZ, matches }, null, 1) + "\n");
  console.log("Wrote", matches.length, "matches from", okFeeds, "of", FEEDS.length, "feeds.");
}
console.log("History: added", addHist(matches), "finished matches.");

let oldOpenLiga = { matches: [] };
try { oldOpenLiga = JSON.parse(fs.readFileSync(OPENLIGA_OUT, "utf8")); } catch (e) { /* first run */ }
const openLigaById = new Map((oldOpenLiga.matches || []).map(match => [match.id, match]));
let openLigaSuccesses = 0;
const season = OpenLigaDB.seasonForDate(new Date(now));
const openLigaFeeds = OpenLigaDB.feedsForSeason(season);
for (const feed of openLigaFeeds) {
  const data = await get(`https://api.openligadb.de/getmatchdata/${feed.shortcut}/${feed.season}`);
  if (!Array.isArray(data)) {
    console.error("Could not load OpenLigaDB data for", feed.league, feed.season, "- keeping cached matches.");
    continue;
  }
  openLigaSuccesses++;
  for (const [id, match] of openLigaById) {
    if (match.lg === feed.league) openLigaById.delete(id);
  }
  data.forEach(item => {
    const match = OpenLigaDB.parseMatch(item, feed.league);
    if (match && match.date >= cutoff && match.date <= endDate) openLigaById.set(match.id, match);
  });
}
const openLigaMatches = [...openLigaById.values()]
  .filter(match => match.date >= cutoff && match.date <= endDate)
  .sort((x, y) => (x.date + x.t + x.lg + x.h).localeCompare(y.date + y.t + y.lg + y.h));
const openLigaChanged = JSON.stringify(openLigaMatches) !== JSON.stringify(oldOpenLiga.matches || []);
const openLigaData = {
  source: "OpenLigaDB (https://www.openligadb.de)",
  license: "ODbL 1.0",
  licenseUrl: "https://www.openligadb.de/lizenz",
  updated: openLigaChanged ? new Date(now).toISOString() : oldOpenLiga.updated || null,
  matches: openLigaMatches
};
if (openLigaChanged || openLigaSuccesses === 0 && !fs.existsSync(OPENLIGA_OUT)) {
  fs.writeFileSync(OPENLIGA_OUT, JSON.stringify(openLigaData, null, 1) + "\n");
  console.log("Wrote", openLigaMatches.length, "OpenLigaDB matches from", openLigaSuccesses, "of", openLigaFeeds.length, "feeds.");
} else {
  console.log("OpenLigaDB:", openLigaMatches.length, "cached matches from", openLigaSuccesses, "of", openLigaFeeds.length, "feeds.");
}
