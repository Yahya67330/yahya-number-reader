"use strict";

const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const openLigaDB = require("../openligadb.js");

const read = file => fs.readFileSync(path.join(__dirname, "..", file), "utf8");

test("OpenLigaDB is limited to current-season competitions with verified fixture coverage", () => {
  const feeds = openLigaDB.feedsForSeason("2026");

  assert.deepEqual(feeds, [
    { league: "dfb_pokal", shortcut: "dfb", season: "2026" },
    { league: "ucl", shortcut: "ucl", season: "2026" },
    { league: "uel", shortcut: "uel2026", season: "2026" },
    { league: "uecl", shortcut: "uecl2026", season: "2026" }
  ]);
  assert.equal(openLigaDB.seasonForDate(new Date("2026-06-30T12:00:00Z")), "2025");
  assert.equal(openLigaDB.seasonForDate(new Date("2026-07-01T00:00:00Z")), "2026");
});

test("OpenLigaDB match mapping uses real fixture fields and final scores", () => {
  const match = openLigaDB.parseMatch({
    matchID: 88755,
    matchDateTimeUTC: "2026-12-01T17:00:00Z",
    matchIsFinished: true,
    team1: { teamName: "Holstein Kiel" },
    team2: { teamName: "1. FC Köln" },
    matchResults: [
      { resultName: "Halbzeit", resultTypeID: 1, pointsTeam1: 0, pointsTeam2: 1 },
      { resultName: "Endergebnis", resultTypeID: 2, pointsTeam1: 2, pointsTeam2: 1 }
    ]
  }, "dfb_pokal");

  assert.deepEqual(match, {
    id: "opendb-dfb_pokal-88755",
    lg: "dfb_pokal",
    date: "2026-12-01",
    t: "18:00",
    h: "Holstein Kiel",
    a: "1. FC Köln",
    st: "post",
    hs: 2,
    as: 1,
    res: "H"
  });
  assert.equal(openLigaDB.parseMatch({ matchID: 1 }, "dfb_pokal"), null);
});

test("source merging removes duplicated events and keeps ESPN data primary", () => {
  const primary = [{
    id: "dfb_pokal-espn-event",
    lg: "dfb_pokal",
    date: "2026-12-01",
    t: "18:00",
    h: "Holstein Kiel",
    a: "FC Cologne",
    st: "pre",
    hs: null,
    as: null,
    res: null
  }];
  const secondary = [
    openLigaDB.parseMatch({
      matchID: 88755,
      matchDateTimeUTC: "2026-12-01T17:00:00Z",
      matchIsFinished: true,
      team1: { teamName: "Holstein Kiel" },
      team2: { teamName: "1. FC Köln" },
      matchResults: [{ resultName: "Endergebnis", resultTypeID: 2, pointsTeam1: 2, pointsTeam2: 1 }]
    }, "dfb_pokal"),
    openLigaDB.parseMatch({
      matchID: 88800,
      matchDateTimeUTC: "2026-12-02T17:00:00Z",
      matchIsFinished: false,
      team1: { teamName: "Leverkusen" },
      team2: { teamName: "Leipzig" }
    }, "dfb_pokal")
  ];

  const merged = openLigaDB.mergeMatches(primary, secondary);
  assert.equal(merged.length, 2);
  assert.equal(merged[0].id, "dfb_pokal-espn-event");
  assert.equal(merged[0].hs, 2);
  assert.equal(merged[0].as, 1);
  assert.equal(merged[1].id, "opendb-dfb_pokal-88800");
});

test("source merging deduplicates common international team-name variants", () => {
  const primary = [
    { id: "espn-1", lg: "ucl", date: "2026-12-08", t: "21:00", h: "Bayern Munich", a: "Hertha Berlin" },
    { id: "espn-2", lg: "uel", date: "2026-12-10", t: "18:45", h: "Hapoel Be'er", a: "Juventus" },
    { id: "espn-3", lg: "uecl", date: "2026-12-10", t: "21:00", h: "RB Salzburg", a: "Braga" }
  ];
  const secondary = [
    { id: "opendb-1", lg: "ucl", date: "2026-12-08", t: "21:00", h: "FC Bayern München", a: "Hertha BSC" },
    { id: "opendb-2", lg: "uel", date: "2026-12-10", t: "18:45", h: "Hapoel Beer Scheva", a: "Juventus Turin" },
    { id: "opendb-3", lg: "uecl", date: "2026-12-10", t: "21:00", h: "FC Red Bull Salzburg", a: "Sporting Braga" }
  ];

  assert.deepEqual(openLigaDB.mergeMatches(primary, secondary).map(match => match.id), ["espn-1", "espn-2", "espn-3"]);
});

test("ESPN and OpenLigaDB fixture data stay in separate files with visible ODbL attribution", () => {
  const fetcher = read("fetch-fixtures.mjs");
  const page = read("index.html");
  const data = JSON.parse(read("openligadb.json"));

  assert.match(fetcher, /OPENLIGA_OUT\s*=\s*path\.join\(DIR,\s*"openligadb\.json"\)/);
  assert.match(fetcher, /getmatchdata\/\$\{feed\.shortcut\}\/\$\{feed\.season\}/);
  assert.match(page, /OpenLigaDB\.mergeMatches\(espn\.matches/);
  assert.match(page, /href="https:\/\/www\.openligadb\.de\/lizenz"/);
  assert.equal(data.license, "ODbL 1.0");
  assert.equal(data.source, "OpenLigaDB (https://www.openligadb.de)");
  assert.ok(Array.isArray(data.matches));
});
