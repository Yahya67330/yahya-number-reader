"use strict";

const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const analysis = require("../analysis.js");

const HEADER = "timestamp,source,sport,event,market,selection,format,odds";

function csvRow(timestamp, source, odds, options) {
  const values = Object.assign({
    sport: "Football",
    event: "Arsenal v Man City · 2026-12-01",
    market: "Match winner",
    selection: "Arsenal",
    format: "decimal"
  }, options || {});
  return [timestamp, source, values.sport, values.event, values.market, values.selection, values.format, odds]
    .map(value => '"' + String(value).replace(/"/g, '""') + '"').join(",");
}

function parsedRecords(rows) {
  const result = analysis.parseOddsCsv([HEADER].concat(rows).join("\r\n"));
  assert.deepEqual(result.errors, []);
  return result.records;
}

test("odds CSV parses quoted fields, UTF-8 BOM, timezone offsets, and French headers", () => {
  const frenchHeader = "horodatage,bookmaker,sport,evenement,marche,issue,format,cote";
  const parsed = analysis.parseOddsCsv(
    "\uFEFF" + frenchHeader + "\r\n" +
    '"2026-12-01T10:00:00+01:00","Book, A","Football","Arsenal v ""City""","Vainqueur du match","Arsenal","decimal","2.25"\r\n'
  );

  assert.deepEqual(parsed.errors, []);
  assert.deepEqual(parsed.records, [{
    timestamp: "2026-12-01T09:00:00.000Z",
    source: "Book, A",
    sport: "Football",
    event: 'Arsenal v "City"',
    market: "Vainqueur du match",
    selection: "Arsenal",
    format: "decimal",
    rawOdds: "2.25",
    decimalOdds: 2.25
  }]);
});

test("odds CSV rejects malformed, incomplete, duplicate, and invalid rows atomically", () => {
  const missing = analysis.parseOddsCsv("timestamp,source,event,market,selection,format,odds\n");
  assert.match(missing.errors[0], /required columns missing: sport/);

  const invalid = analysis.parseOddsCsv(
    HEADER + "\n" +
    csvRow("2026-02-30T10:00:00Z", "Book A", "2.0") + "\n" +
    csvRow("2026-12-01T10:00:00Z", "Book B", "1.0", { format: "probability" })
  );
  assert.equal(invalid.records.length, 0);
  assert.equal(invalid.errors.length, 2);
  assert.match(invalid.errors[0], /timestamp must be ISO 8601/);
  assert.match(invalid.errors[1], /format must be decimal, fractional, or American/);

  const duplicateRow = csvRow("2026-12-01T10:00:00Z", "Book A", "2.0");
  const duplicate = analysis.parseOddsCsv(HEADER + "\n" + duplicateRow + "\n" + duplicateRow);
  assert.equal(duplicate.records.length, 0);
  assert.match(duplicate.errors[0], /duplicate source, event, market, selection, and timestamp/);
  const longOdds = analysis.parseOddsCsv(HEADER + "\n" +
    csvRow("2026-12-01T10:00:00Z", "Book A", "0".repeat(40) + "2"));
  assert.equal(longOdds.records.length, 0);
  assert.match(longOdds.errors[0], /odds text is too long/);
  assert.match(analysis.parseOddsCsv(HEADER + '\n2026-12-01T10:00:00Z,Book,"Unclosed').errors[0], /Unclosed quoted CSV field/);
});

test("decimal, fractional, and American odds normalize only to comparable decimal odds", () => {
  assert.equal(analysis.normalizeOddsToDecimal("2.50", "decimal"), 2.5);
  assert.equal(analysis.normalizeOddsToDecimal("2,10", "decimal"), 2.1);
  assert.throws(() => analysis.normalizeOddsToDecimal("2,1.0", "decimal"), /dot or comma decimal separator/);
  assert.equal(analysis.normalizeOddsToDecimal("3/2", "fractional"), 2.5);
  assert.equal(analysis.normalizeOddsToDecimal("+150", "american"), 2.5);
  assert.equal(analysis.normalizeOddsToDecimal("-200", "american"), 1.5);
  assert.throws(() => analysis.normalizeOddsToDecimal("0.5", "decimal"), /greater than 1/);
  assert.throws(() => analysis.normalizeOddsToDecimal("1/0", "fractional"), /Fractional odds/);
  assert.throws(() => analysis.normalizeOddsToDecimal("0", "american"), /non-zero/);
  assert.throws(() => analysis.normalizeOddsToDecimal("0.5", "probability"), /Odds format/);
});

test("each odds snapshot gets digit numerology from its original CSV text", () => {
  const records = parsedRecords([
    csvRow("2026-12-01T10:00:00Z", "Book A", "2,10"),
    csvRow("2026-12-01T11:00:00Z", "Book A", "2.20"),
    csvRow("2026-12-01T12:00:00Z", "Book B", "1.90"),
    csvRow("2026-12-01T12:00:00Z", "Book A", "1.80", { market: "Correct score" })
  ]);
  const trend = analysis.aggregateOddsTrends(records).find(item => item.market === "Match winner");
  const snapshots = analysis.oddsSnapshotsForTrend(records, trend);

  assert.deepEqual(snapshots.map(snapshot => ({
    source: snapshot.source,
    rawOdds: snapshot.rawOdds,
    decimalOdds: snapshot.decimalOdds,
    digits: snapshot.digits,
    digitSum: snapshot.digitSum,
    reductionSteps: snapshot.reductionSteps,
    reduced: snapshot.reduced
  })), [
    { source: "Book A", rawOdds: "2,10", decimalOdds: 2.1, digits: "210", digitSum: 3, reductionSteps: [3], reduced: 3 },
    { source: "Book A", rawOdds: "2.20", decimalOdds: 2.2, digits: "220", digitSum: 4, reductionSteps: [4], reduced: 4 },
    { source: "Book B", rawOdds: "1.90", decimalOdds: 1.9, digits: "190", digitSum: 10, reductionSteps: [10, 1], reduced: 1 }
  ]);
  assert.deepEqual(analysis.oddsDigitNumerology("5/2"), {
    digits: "52", digitSum: 7, reductionSteps: [7], reduced: 7
  });
  assert.deepEqual(analysis.oddsDigitNumerology("-110"), {
    digits: "110", digitSum: 2, reductionSteps: [2], reduced: 2
  });
  assert.throws(() => analysis.oddsDigitNumerology("—"), /at least one digit/);
});

test("consensus isolates event, market, selection, and sport while including current sources", () => {
  const records = parsedRecords([
    csvRow("2026-12-01T10:00:00Z", "Book A", "2.0"),
    csvRow("2026-12-01T11:00:00Z", "Book A", "2.2"),
    csvRow("2026-12-01T10:00:00Z", "Book B", "2/1", { format: "fractional" }),
    csvRow("2026-12-01T11:00:00Z", "Book B", "+230", { format: "american" }),
    csvRow("2026-12-01T11:00:00Z", "Book C", "4.0"),
    csvRow("2026-12-01T11:00:00Z", "Book A", "1.8", { market: "Correct score" }),
    csvRow("2026-12-01T11:00:00Z", "Book A", "1.7", { selection: "Man City" }),
    csvRow("2026-12-01T11:00:00Z", "Book A", "1.6", { event: "Arsenal v Liverpool · 2026-12-01" }),
    csvRow("2026-12-01T11:00:00Z", "Book A", "1.5", { sport: "Basketball" })
  ]);
  const trends = analysis.aggregateOddsTrends(records);
  const matchWinner = trends.find(trend => trend.market === "Match winner" && trend.selection === "Arsenal" && trend.sport === "Football" && trend.event.startsWith("Arsenal v Man City"));

  assert.equal(trends.length, 5);
  assert.equal(matchWinner.sourceCount, 3);
  assert.equal(matchWinner.movementSourceCount, 2);
  assert.equal(matchWinner.currentAverage, (2.2 + 3.3 + 4) / 3);
  assert.equal(matchWinner.firstAverage, 2.5);
  assert.equal(matchWinner.latestMovementAverage, 2.75);
  assert.ok(Math.abs(matchWinner.movementPct - 10) < 1e-10);
  assert.equal(matchWinner.trend, "rising");
  assert.equal(matchWinner.spanMs, 60 * 60 * 1000);
  assert.deepEqual(matchWinner.sources.map(source => source.source), ["Book A", "Book B", "Book C"]);
  assert.equal(matchWinner.sources[2].trend, "insufficient-history");
});

test("movement labels distinguish rising, falling, stable, and missing history", () => {
  const rising = analysis.aggregateOddsTrends(parsedRecords([
    csvRow("2026-12-01T10:00:00Z", "Book A", "2"),
    csvRow("2026-12-01T11:00:00Z", "Book A", "2.2")
  ]))[0];
  const falling = analysis.aggregateOddsTrends(parsedRecords([
    csvRow("2026-12-01T10:00:00Z", "Book A", "2"),
    csvRow("2026-12-01T11:00:00Z", "Book A", "1.9")
  ]))[0];
  const stable = analysis.aggregateOddsTrends(parsedRecords([
    csvRow("2026-12-01T10:00:00Z", "Book A", "2"),
    csvRow("2026-12-01T11:00:00Z", "Book A", "2.001")
  ]))[0];
  const noHistory = analysis.aggregateOddsTrends(parsedRecords([
    csvRow("2026-12-01T10:00:00Z", "Book A", "2")
  ]))[0];

  assert.equal(rising.trend, "rising");
  assert.equal(falling.trend, "falling");
  assert.equal(stable.trend, "stable");
  assert.equal(noHistory.trend, "insufficient-history");
  assert.equal(noHistory.movementPct, null);
});

test("horse-racing consensus stays isolated by race and runner selection", () => {
  const records = parsedRecords([
    csvRow("2026-12-01T10:00:00Z", "Book A", "4.0", {
      sport: "Horse racing", event: "2026-12-01 Chantilly R1C4", market: "Winner", selection: "Silver Comet"
    }),
    csvRow("2026-12-01T10:00:00Z", "Book B", "9/2", {
      sport: "Horse racing", event: "2026-12-01 Chantilly R1C4", market: "Winner", selection: "Silver Comet", format: "fractional"
    }),
    csvRow("2026-12-01T10:00:00Z", "Book A", "3.0", {
      sport: "Horse racing", event: "2026-12-01 Chantilly R1C4", market: "Winner", selection: "Blue Lantern"
    }),
    csvRow("2026-12-01T10:00:00Z", "Book A", "4.0", {
      sport: "Horse racing", event: "2026-12-01 Deauville R2C1", market: "Winner", selection: "Silver Comet"
    })
  ]);
  const trends = analysis.aggregateOddsTrends(records);
  const silver = trends.find(trend => trend.selection === "Silver Comet" && trend.event.includes("Chantilly"));

  assert.equal(trends.length, 3);
  assert.equal(silver.sourceCount, 2);
  assert.equal(silver.currentAverage, 4.75);
  assert.equal(silver.trend, "insufficient-history");
});

test("Football market context matches exact teams, date, and sport", () => {
  const trends = analysis.aggregateOddsTrends(parsedRecords([
    csvRow("2026-12-01T10:00:00Z", "Book A", "2.0", { event: "Arsenal v Man City · 2026-12-01" }),
    csvRow("2026-12-01T11:00:00Z", "Book A", "2.1", { event: "Man City v Arsenal · 2026-12-01" }),
    csvRow("2026-12-01T11:00:00Z", "Book A", "2.2", { event: "Arsenal v Man City · 2026-12-02" }),
    csvRow("2026-12-01T11:00:00Z", "Book A", "2.3", { event: "Arsenal v Man City · 2026-12-01", sport: "Basketball" })
  ]));

  const matched = analysis.footballOddsTrendsForMatch(trends, "Arsenal", "Man City", "2026-12-01");
  assert.equal(matched.length, 1);
  assert.equal(matched[0].event, "Arsenal v Man City · 2026-12-01");
  assert.deepEqual(analysis.footballOddsTrendsForMatch(trends, "Man City", "Arsenal", "2026-12-01"), [
    trends.find(trend => trend.event === "Man City v Arsenal · 2026-12-01")
  ]);
  assert.deepEqual(analysis.footballOddsTrendsForMatch(trends, "Arsenal", "Man City", "2026-12-03"), []);
  assert.deepEqual(analysis.footballOddsTrendsForMatch([], "Arsenal", "Man City", "invalid-date"), []);
});

test("odds trend freshness distinguishes current, stale, and unavailable timestamps", () => {
  const now = Date.parse("2026-12-02T12:00:00Z");
  assert.equal(analysis.oddsTrendFreshness({ latestObserved: "2026-12-02T11:00:00Z" }, now), "current");
  assert.equal(analysis.oddsTrendFreshness({ latestObserved: "2026-12-01T11:59:59Z" }, now), "stale");
  assert.equal(analysis.oddsTrendFreshness({ latestObserved: "invalid" }, now), "unknown");
});

test("conflicting same-source quotes at one timestamp are excluded rather than averaged", () => {
  const first = parsedRecords([csvRow("2026-12-01T10:00:00Z", "Book A", "2")]);
  const second = parsedRecords([csvRow("2026-12-01T10:00:00Z", "Book A", "3")]);
  const trend = analysis.aggregateOddsTrends(first.concat(second))[0];

  assert.equal(trend.sourceCount, 0);
  assert.equal(trend.currentAverage, null);
  assert.equal(trend.excludedObservations.length, 1);
  assert.match(trend.excludedObservations[0].reason, /conflicting quotes/);
});

test("saved odds history is validated and storage failures are reported", () => {
  const record = parsedRecords([csvRow("2026-12-01T10:00:00Z", "Book A", "2")])[0];
  const storage = { getItem: key => key === "nreader-odds-records" ? JSON.stringify([record, { source: "invalid" }]) : null };
  assert.deepEqual(analysis.safeReadOddsRecords(storage), {
    records: [record],
    errors: ["1 invalid saved odds record(s) were ignored."]
  });
  assert.deepEqual(analysis.safeReadOddsRecords({ getItem() { throw new Error("storage disabled"); } }), {
    records: [],
    errors: ["Could not read saved odds history: storage disabled"]
  });
  assert.deepEqual(analysis.safeReadOddsRecords({ getItem: () => JSON.stringify({ not: "a list" }) }), {
    records: [],
    errors: ["Saved odds history is not a list."]
  });
});

test("Odds trends panel combines the published feed with the CSV fallback", () => {
  const html = fs.readFileSync(path.join(__dirname, "..", "index.html"), "utf8");
  assert.match(html, /id="t-o"[^>]*>Odds trends<\/button>/);
  assert.match(html, /<section id="p-o"[^>]*>[\s\S]*id="odds-csv-template"[\s\S]*id="odds-csv"[\s\S]*id="odds-import"[\s\S]*id="odds-trends-out"/);
  assert.match(html, /parseOddsCsv\(await file\.text\(\)\)/);
  assert.match(html, /safeReadOddsRecords\(localStorage\)/);
  assert.match(html, /this static site never calls the API or receives its key/);
  assert.match(html, /id="odds-feed-status"/);
  assert.match(html, /fetch\("\.\/odds\.json"/);
  assert.match(html, /Published source: The Odds API/);
  assert.match(html, /Latest odds are older than 24 hours/);
  assert.doesNotMatch(html, /https:\/\/api\.the-odds-api\.com/);
  assert.match(html, /data-football-odds-index/);
  assert.match(html, /footballOddsTrendsForMatch\(trends,item\.h,item\.a,lastF\.date\)/);
  assert.match(html, /renderFootballOddsContexts\(\)/);
  assert.match(html, /Numerology for each saved quote/);
  assert.match(html, /oddsSnapshotsForTrend\(oddsRecords,trend\)/);
  assert.match(html, /oddsQuoteNumerologyHtml/);
});
