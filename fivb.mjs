// International and club volleyball from the FIVB's public VIS web service
// (https://www.fivb.org/VisSDK/). No key needed. Two requests per date window:
// the tournament list (to keep senior competitions only) and the match list.
const URL_VIS = "https://www.fivb.org/vis2009/XmlRequest.asmx";
// 3 World Championship, 10 continental championship, 12 Nations League, 14 Club World Championship,
// 17 other senior international events (CEV/AVC cups, multi-sport games), 18 national leagues and cups.
// 20 (small zonal events) is left out.
const TYPES = new Set(["3", "10", "12", "14", "17", "18"]);
const SKIP = /\bU-?\s?\d{2}\b|under\s?\d|junior|youth|\btest\b|beach|snow|\bnpva\b/i; // NPVA : petite ligue amateur du Pacifique

const ent = s => s.replace(/&#(\d+);/g, (_, n) => String.fromCharCode(+n))
  .replace(/&quot;/g, '"').replace(/&apos;/g, "'").replace(/&lt;/g, "<").replace(/&gt;/g, ">").replace(/&amp;/g, "&");
const attrs = tag => {
  const o = {};
  for (const m of tag.matchAll(/(\w+)="([^"]*)"/g)) o[m[1]] = ent(m[2]);
  return o;
};
const rows = (xml, el) => [...String(xml || "").matchAll(new RegExp("<" + el + " ([^>]*?)/?>", "g"))].map(m => attrs(m[1]));

async function vis(request, ua) {
  for (let i = 0; i < 3; i++) {
    try {
      const r = await fetch(URL_VIS + "?Request=" + encodeURIComponent(request), { headers: { "User-Agent": ua }, signal: AbortSignal.timeout(30000) });
      if (r.ok) return await r.text();
      if (r.status >= 400 && r.status < 500 && r.status !== 429) return null;
    } catch (e) { /* retry */ }
    await new Promise(r => setTimeout(r, 1500 * (i + 1)));
  }
  return null;
}

// from/to: "YYYY-MM-DD". fmt: { date: Intl.DateTimeFormat, time: Intl.DateTimeFormat } in Paris time.
// Returns matches in the fixtures.json shape, or null when the service could not be reached.
export async function fetchFivb(from, to, fmt, ua = "number-reader-fixtures") {
  // the tournament filter keeps only tournaments lying wholly inside the dates, so widen it (leagues run ~8 months)
  const shift = (d, n) => new Date(Date.parse(d) + n * 86400000).toISOString().slice(0, 10);
  const tx = await vis(`<Request Type="GetVolleyTournamentList" Fields="No Name Gender Type"><Filter FirstDate="${shift(from, -400)}" LastDate="${shift(to, 400)}"/></Request>`, ua);
  if (!tx) return null;
  const tours = new Map(rows(tx, "VolleyballTournament")
    .filter(t => TYPES.has(t.Type) && !SKIP.test(t.Name || ""))
    .map(t => [t.No, t]));
  if (!tours.size) return [];
  const mx = await vis(`<Request Type="GetVolleyMatchList" Fields="NoTournament DateLocal TimeLocal DateTimeUtc TeamAName TeamBName MatchPointsA MatchPointsB Status"><Filter FirstDate="${from}" LastDate="${to}"/></Request>`, ua);
  if (!mx) return null;
  const out = [];
  for (const x of rows(mx, "VolleyballMatch")) {
    const t = tours.get(x.NoTournament);
    if (!t || !x.TeamAName || !x.TeamBName) continue;
    const h = x.TeamAName.trim(), a = x.TeamBName.trim();
    if (/^(tbd|tba|winner|loser|w\d|l\d)\b/i.test(h) || /^(tbd|tba|winner|loser|w\d|l\d)\b/i.test(a)) continue;
    let when = x.DateTimeUtc ? new Date(x.DateTimeUtc) : null;
    if (!when || isNaN(when)) when = x.DateLocal ? new Date(x.DateLocal + "T12:00:00Z") : null;
    if (!when || isNaN(when)) continue;
    const hs = parseInt(x.MatchPointsA, 10), as = parseInt(x.MatchPointsB, 10);
    const scored = Number.isFinite(hs) && Number.isFinite(as) && hs !== as;
    const status = +x.Status || 0;
    // VIS status: 0/1 scheduled, 2..19 running, >= 20 finished (25 = official result)
    const st = scored && (status >= 20 || Math.max(hs, as) >= 3) ? "post" : status >= 2 && status < 20 ? "in" : "pre";
    out.push({
      id: "fivb-" + x.No,
      lg: t.Gender === "1" ? "vbiw" : "vbim",
      date: fmt.date.format(when),
      t: x.DateTimeUtc ? fmt.time.format(when) : "",
      h, a, st,
      hs: st === "post" ? hs : null,
      as: st === "post" ? as : null,
      res: st === "post" ? (hs > as ? "H" : "A") : null,
      comp: t.Name,
    });
  }
  return out;
}
