"use strict";

const test = require("node:test");
const assert = require("node:assert/strict");
const analysis = require("../analysis.js");
const oddsApi = import("../fetch-odds.mjs");

function apiEvent(home, away, bookmaker, price, lastUpdate) {
  return {
    commence_time: "2026-12-03T19:00:00Z",
    home_team: home,
    away_team: away,
    bookmakers: [{
      key: bookmaker,
      last_update: lastUpdate,
      markets: [{
        key: "h2h",
        outcomes: [
          { name: home, price },
          { name: "Draw", price: 3.2 },
          { name: away, price: 4.1 }
        ]
      }]
    }]
  };
}

test("collects timestamped decimal quotes for the configured, supported competitions only", async () => {
  const { collectOdds, SPORTS, REGION, MARKET, SOURCE } = await oddsApi;
  assert.deepEqual(SPORTS.map(sport => sport.key), [
    "soccer_france_coupe_de_france",
    "soccer_spain_copa_del_rey",
    "soccer_germany_dfb_pokal",
    "soccer_italy_coppa_italia",
    "soccer_fa_cup",
    "soccer_uefa_champs_league",
    "soccer_uefa_europa_league",
    "soccer_uefa_europa_conference_league"
  ]);
  const requests = [];
  const data = await collectOdds({
    apiKey: "test-secret",
    now: "2026-12-01T05:35:00Z",
    fetchImpl: async (url) => {
      requests.push(new URL(url));
      return {
        ok: true,
        json: async () => requests.length === 1
          ? [apiEvent("Arsenal", "Man City", "book-a", 2.25, "2026-12-01T05:30:00Z")]
          : []
      };
    }
  });

  assert.equal(requests.length, SPORTS.length);
  assert.equal(new Set(requests.map(url => url.pathname)).size, SPORTS.length);
  for (const request of requests) {
    assert.equal(request.searchParams.get("apiKey"), "test-secret");
    assert.equal(request.searchParams.get("regions"), REGION);
    assert.equal(request.searchParams.get("markets"), MARKET);
    assert.equal(request.searchParams.get("oddsFormat"), "decimal");
  }
  assert.equal(data.source, SOURCE);
  assert.equal(data.updated, "2026-12-01T05:35:00.000Z");
  assert.deepEqual(data.sports[0], {
    key: SPORTS[0].key, name: SPORTS[0].name, eventCount: 1, quoteCount: 3
  });
  assert.equal(data.records.length, 3);
  assert.ok(data.records.every(analysis.validOddsRecord));
  assert.deepEqual(data.records[0], {
    timestamp: "2026-12-01T05:30:00.000Z",
    source: "The Odds API · book-a",
    sport: "Football",
    event: "Arsenal v Man City · 2026-12-03",
    market: "Match winner · Coupe de France",
    selection: "Arsenal",
    format: "decimal",
    rawOdds: "2.25",
    decimalOdds: 2.25
  });
});

test("does not fabricate quotes and reports missing competition markets", async () => {
  const { collectOdds, SPORTS } = await oddsApi;
  const data = await collectOdds({
    apiKey: "test-secret",
    now: "2026-12-01T05:35:00Z",
    fetchImpl: async () => ({ ok: true, json: async () => [] })
  });

  assert.deepEqual(data.records, []);
  assert.equal(data.sports.length, SPORTS.length);
  assert.ok(data.sports.every(sport => sport.quoteCount === 0));
});

test("fails explicitly for missing credentials and API or response failures", async () => {
  const { collectOdds } = await oddsApi;
  await assert.rejects(() => collectOdds({ apiKey: "" }), /Missing THE_ODDS_API_KEY/);
  await assert.rejects(() => collectOdds({
    apiKey: "test-secret",
    fetchImpl: async () => ({ ok: false, status: 401 })
  }), /soccer_france_coupe_de_france: HTTP 401/);
  await assert.rejects(() => collectOdds({
    apiKey: "test-secret",
    fetchImpl: async () => ({ ok: true, json: async () => ({ error: "not a list" }) })
  }), /invalid response/);
});

test("caps retained history without mutating generated quote values", async () => {
  const { collectOdds, MAX_RECORDS } = await oddsApi;
  const events = Array.from({ length: MAX_RECORDS + 1 }, (_, index) => ({
    commence_time: "2026-12-03T19:00:00Z",
    home_team: `Home ${index}`,
    away_team: "Away",
    bookmakers: [{
      key: "book-a",
      last_update: new Date(Date.parse("2026-12-01T05:00:00Z") + index * 1000).toISOString(),
      markets: [{ key: "h2h", outcomes: [{ name: `Home ${index}`, price: 2.25 }] }]
    }]
  }));
  let requests = 0;
  const data = await collectOdds({
    apiKey: "test-secret",
    fetchImpl: async () => {
      requests += 1;
      return { ok: true, json: async () => requests === 1 ? events : [] };
    }
  });
  assert.equal(data.records.length, MAX_RECORDS);
  assert.equal(data.records[0].selection, "Home 1");
  assert.equal(data.records.at(-1).selection, `Home ${MAX_RECORDS}`);
});

test("merges new daily snapshots into validated timestamped history", async () => {
  const { mergeHistory } = await oddsApi;
  const first = {
    timestamp: "2026-12-01T05:30:00.000Z",
    source: "The Odds API · book-a",
    sport: "Football",
    event: "Arsenal v Man City · 2026-12-03",
    market: "Match winner · Coupe de France",
    selection: "Arsenal",
    format: "decimal",
    rawOdds: "2.25",
    decimalOdds: 2.25
  };
  const later = { ...first, timestamp: "2026-12-02T05:30:00.000Z", rawOdds: "2.3", decimalOdds: 2.3 };
  assert.deepEqual(mergeHistory([first], [later]), [first, later]);
  assert.throws(() => mergeHistory([{ ...first, decimalOdds: 3 }], []), /invalid records/);
});
