import fs from "node:fs/promises";
import path from "node:path";
import { createRequire } from "node:module";
import { pathToFileURL } from "node:url";

const require = createRequire(import.meta.url);
const { validOddsRecord } = require("./analysis.js");
const { consensusFromRecords } = require("./picks-math.js");

export const SOURCE = "The Odds API";
export const REGION = "eu";
export const MARKET = "h2h";
export const MAX_RECORDS = 10000;
export const CLOSING_KEEP_DAYS = 730;
export const SPORTS = [
  { key: "soccer_france_coupe_de_france", name: "Coupe de France" },
  { key: "soccer_spain_copa_del_rey", name: "Copa del Rey" },
  { key: "soccer_germany_dfb_pokal", name: "DFB-Pokal" },
  { key: "soccer_italy_coppa_italia", name: "Coppa Italia" },
  { key: "soccer_fa_cup", name: "FA Cup" },
  { key: "soccer_uefa_champs_league", name: "Champions League" },
  { key: "soccer_uefa_europa_league", name: "Europa League" },
  { key: "soccer_uefa_europa_conference_league", name: "Conference League" }
];

function canonicalTimestamp(value) {
  const timestamp = Date.parse(value || "");
  return Number.isFinite(timestamp) ? new Date(timestamp).toISOString() : null;
}

function quoteIdentity(record) {
  return JSON.stringify([
    record.timestamp, record.source, record.sport, record.event,
    record.market, record.selection
  ]);
}

export function mergeHistory(previous, current) {
  if (!Array.isArray(previous) || !previous.every(validOddsRecord) ||
    !Array.isArray(current) || !current.every(validOddsRecord)) {
    throw new Error("Odds history contains invalid records; refusing to overwrite it.");
  }
  const unique = new Map();
  for (const record of [...previous, ...current]) unique.set(quoteIdentity(record), record);
  return [...unique.values()]
    .sort((first, second) => first.timestamp.localeCompare(second.timestamp))
    .slice(-MAX_RECORDS);
}

function recordsForSport(sport, events, collectedAt) {
  const records = [];
  for (const event of events) {
    if (!event || typeof event.home_team !== "string" || typeof event.away_team !== "string") continue;
    const kickoff = canonicalTimestamp(event.commence_time);
    if (!kickoff) continue;
    const eventName = `${event.home_team} v ${event.away_team} · ${kickoff.slice(0, 10)}`;
    for (const bookmaker of Array.isArray(event.bookmakers) ? event.bookmakers : []) {
      if (!bookmaker || typeof bookmaker.key !== "string" || !Array.isArray(bookmaker.markets)) continue;
      const market = bookmaker.markets.find(item => item && item.key === MARKET);
      if (!market || !Array.isArray(market.outcomes)) continue;
      const timestamp = canonicalTimestamp(bookmaker.last_update) || collectedAt;
      for (const outcome of market.outcomes) {
        if (!outcome || typeof outcome.name !== "string" || !Number.isFinite(outcome.price) ||
          outcome.price <= 1 || outcome.price > 1000000) continue;
        const price = String(outcome.price);
        records.push({
          timestamp,
          source: `${SOURCE} · ${bookmaker.key}`,
          sport: "Football",
          event: eventName,
          market: `Match winner · ${sport.name}`,
          selection: outcome.name,
          format: "decimal",
          rawOdds: price,
          decimalOdds: outcome.price
        });
      }
    }
  }
  return records;
}

export async function collectOdds({ apiKey, fetchImpl = fetch, now = new Date() }) {
  if (typeof apiKey !== "string" || !apiKey.trim()) {
    throw new Error("Missing THE_ODDS_API_KEY GitHub Actions secret.");
  }
  const collectedAt = new Date(now).toISOString();
  const sports = [];
  const records = [];

  for (const sport of SPORTS) {
    const url = new URL(`https://api.the-odds-api.com/v4/sports/${sport.key}/odds/`);
    url.search = new URLSearchParams({
      apiKey,
      regions: REGION,
      markets: MARKET,
      oddsFormat: "decimal",
      dateFormat: "iso"
    }).toString();
    const response = await fetchImpl(url, {
      headers: { Accept: "application/json", "User-Agent": "yahya-number-reader-odds" },
      signal: AbortSignal.timeout(20000)
    });
    if (!response.ok) {
      throw new Error(`The Odds API request failed for ${sport.key}: HTTP ${response.status}.`);
    }
    const events = await response.json();
    if (!Array.isArray(events)) {
      throw new Error(`The Odds API returned an invalid response for ${sport.key}.`);
    }
    const sportRecords = recordsForSport(sport, events, collectedAt);
    records.push(...sportRecords);
    sports.push({
      key: sport.key,
      name: sport.name,
      eventCount: events.length,
      quoteCount: sportRecords.length
    });
  }

  return {
    source: SOURCE,
    updated: collectedAt,
    region: REGION,
    market: MARKET,
    sports,
    records: mergeHistory([], records)
  };
}

/* Probabilités de clôture : le dernier consensus connu de chaque match est conservé dans closing.json,
   même après que ses relevés ont quitté la fenêtre de MAX_RECORDS. Le site s'en sert pour mesurer la précision. */
export function updateClosing(previous, records, now = new Date()) {
  const byKey = new Map();
  for (const entry of Array.isArray(previous && previous.events) ? previous.events : []) {
    if (entry && entry.event) byKey.set([entry.sport, entry.event, entry.market].join("|"), entry);
  }
  for (const c of consensusFromRecords(records)) {
    byKey.set([c.sport, c.event, c.market].join("|"), {
      sport: c.sport, event: c.event, market: c.market, date: c.date, home: c.home, away: c.away,
      selections: c.selections, probs: c.probs.map(p => Math.round(p * 10000) / 10000),
      books: c.books, updated: c.updated
    });
  }
  const cutoff = new Date(now.getTime() - CLOSING_KEEP_DAYS * 864e5).toISOString().slice(0, 10);
  const events = [...byKey.values()].filter(e => !e.date || e.date >= cutoff)
    .sort((a, b) => (a.date || "").localeCompare(b.date || "") || a.event.localeCompare(b.event));
  return {
    source: SOURCE,
    method: "Power-method margin removal per bookmaker, median across bookmakers, latest complete quote per bookmaker",
    updated: new Date(now).toISOString(),
    events
  };
}

export async function run({ apiKey = process.env.THE_ODDS_API_KEY, outputPath = path.join(process.env.NR_DIR || ".", "odds.json"), closingPath = path.join(path.dirname(outputPath), "closing.json"), fetchImpl = fetch } = {}) {
  let previous = [];
  try {
    const saved = JSON.parse(await fs.readFile(outputPath, "utf8"));
    if (!saved || saved.source !== SOURCE || !Array.isArray(saved.records) || !saved.records.every(validOddsRecord)) {
      throw new Error("Saved odds history is invalid; refusing to overwrite it.");
    }
    previous = saved.records;
  } catch (error) {
    if (error.code !== "ENOENT") throw error;
  }
  const data = await collectOdds({ apiKey, fetchImpl });
  const freshRecords = data.records;
  data.records = mergeHistory(previous, data.records);
  await fs.writeFile(outputPath, JSON.stringify(data) + "\n", "utf8");
  let closing = null;
  try {
    closing = JSON.parse(await fs.readFile(closingPath, "utf8"));
  } catch (error) {
    if (error.code !== "ENOENT") throw error;
  }
  await fs.writeFile(closingPath, JSON.stringify(updateClosing(closing, freshRecords)) + "\n", "utf8");
  console.log(`Collected ${data.records.length} quotes across ${data.sports.length} competitions.`);
  for (const sport of data.sports) {
    if (!sport.quoteCount) console.log(`No odds available for ${sport.name}.`);
  }
}

if (process.argv[1] && import.meta.url === pathToFileURL(path.resolve(process.argv[1])).href) {
  run().catch(error => {
    console.error(error.message || "Odds collection failed.");
    process.exitCode = 1;
  });
}
