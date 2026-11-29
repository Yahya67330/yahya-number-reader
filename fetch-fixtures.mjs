// Fetches match schedules and final scores from ESPN's public scoreboard feed
// and writes them to fixtures.json (read by the Number reader page).
// Run by .github/workflows/fixtures.yml every few hours. No API key needed.
import fs from "node:fs";

const FEEDS = [
  { lg: "ligue1",     p: "soccer/fra.1" },
  { lg: "pl",         p: "soccer/eng.1" },
  { lg: "seriea",     p: "soccer/ita.1" },
  { lg: "bundesliga", p: "soccer/ger.1" },
  { lg: "laliga",     p: "soccer/esp.1" },
  { lg: "ucl",        p: "soccer/uefa.champions" },
  { lg: "nba",        p: "basketball/nba", us: true },
  { lg: "nhl",        p: "hockey/nhl",     us: true },
  { lg: "mlb",        p: "baseball/mlb",   us: true },
];
const TZ = "Europe/Paris";
const OUT = process.argv[2] || "fixtures.json";
const KEEP_DAYS = 14;
const DAY = 86400000;

const pad = n => String(n).padStart(2, "0");
const ymd = d => d.getUTCFullYear() + pad(d.getUTCMonth() + 1) + pad(d.getUTCDate());
const dateFmt = new Intl.DateTimeFormat("en-CA", { timeZone: TZ, year: "numeric", month: "2-digit", day: "2-digit" });
const timeFmt = new Intl.DateTimeFormat("en-GB", { timeZone: TZ, hour: "2-digit", minute: "2-digit", hourCycle: "h23" });

async function get(url) {
  for (let i = 0; i < 3; i++) {
    try {
      const r = await fetch(url, { headers: { "User-Agent": "number-reader-fixtures" }, signal: AbortSignal.timeout(15000) });
      if (r.ok) return await r.json();
    } catch (e) { /* retry */ }
    await new Promise(r => setTimeout(r, 1000 * (i + 1)));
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

let old = { matches: [] };
try { old = JSON.parse(fs.readFileSync(OUT, "utf8")); } catch (e) { /* first run */ }
const byId = new Map((old.matches || []).map(m => [m.id, m]));

const now = Date.now();
const days = [-2, -1, 0, 1].map(o => ymd(new Date(now + o * DAY)));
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
if (!okFeeds) { console.error("All feeds failed, keeping the old file."); process.exit(1); }

const cutoff = dateFmt.format(new Date(now - KEEP_DAYS * DAY));
const matches = [...byId.values()]
  .filter(m => m.date >= cutoff)
  .sort((x, y) => (x.date + x.t + x.lg + x.h).localeCompare(y.date + y.t + y.lg + y.h));

if (JSON.stringify(matches) === JSON.stringify(old.matches || [])) {
  console.log("No change in", matches.length, "matches.");
} else {
  fs.writeFileSync(OUT, JSON.stringify({ updated: new Date().toISOString(), tz: TZ, matches }, null, 1) + "\n");
  console.log("Wrote", matches.length, "matches from", okFeeds, "of", FEEDS.length, "feeds.");
}
