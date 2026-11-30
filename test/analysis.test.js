"use strict";

const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const analysis = require("../analysis.js");

test("Pythagorean and Chaldean name values are reusable", () => {
  const pythagorean = analysis.nameNumerology("Arsenal", "pythagorean");
  const chaldean = analysis.nameNumerology("Arsenal", "chaldean");

  assert.equal(pythagorean.total, 25);
  assert.equal(pythagorean.reduced, 7);
  assert.equal(chaldean.total, 20);
  assert.equal(chaldean.reduced, 2);
});

test("shirt analysis reports date keys, reductions, repetition, and primality", () => {
  const date = "2026-11-30";
  const repeatedPrime = analysis.analyzeJerseyNumber("11", date);
  const dateKeyComposite = analysis.analyzeJerseyNumber("30", date);
  const exactDateKey = analysis.analyzeJerseyNumber("3", date);
  const rootMatch = analysis.analyzeJerseyNumber("15", date);

  assert.deepEqual(analysis.footballDateKeys(date), { date, root: 6, keys: [6, 3, 2] });
  assert.equal(repeatedPrime.classification, "prime");
  assert.deepEqual(repeatedPrime.repeatedDigits, ["11"]);
  assert.equal(dateKeyComposite.classification, "composite");
  assert.equal(exactDateKey.matchesDateKey, true);
  assert.equal(rootMatch.reductionMatchesDateRoot, true);
});

test("zero-insensitive number matching removes zeroes without changing normal matching", () => {
  assert.equal(analysis.numberMatches("007", "7", false), false);
  assert.equal(analysis.numberMatches("007", "7", true), true);
  assert.equal(analysis.numberMatches("12", "12", false), true);
});

test("malformed local storage arrays are ignored safely", () => {
  const storage = { getItem: () => "{invalid" };
  assert.deepEqual(analysis.safeReadArray("roster", () => true, storage), []);
});

test("football roster CSV parser handles UTF-8 headers, quoted commas, escaped quotes, and jersey zeroes", () => {
  const parsed = analysis.parseFootballRosterCsv(
    "\uFEFFÉquipe,Nom du joueur,Numéro du maillot\r\nArsenal,\"Alex \"\"Ace\"\", Forward\",051\r\nMan City,Sam Keeper,10\r\n"
  );

  assert.deepEqual(parsed, {
    players: [
      { team: "Arsenal", name: 'Alex "Ace", Forward', number: "051" },
      { team: "Man City", name: "Sam Keeper", number: "10" }
    ],
    errors: []
  });
  const result = analysis.analyzeFootballMatch("Arsenal", "Man City", parsed.players, "2026-11-30");
  const importedPlayer = result.players.find(player => player.name === 'Alex "Ace", Forward');
  assert.equal(importedPlayer.jersey.reductionMatchesDateRoot, true);
});

test("football roster CSV validation reports row errors and missing columns", () => {
  const rows = analysis.parseFootballRosterCsv(
    "team,name,number\r\nArsenal,Valid Player,10\r\n,No Team,7\r\nMan City,Too High,1000000\r\n"
  );
  const missing = analysis.parseFootballRosterCsv("team,name\r\nArsenal,Player\r\n");

  assert.deepEqual(rows.players, [{ team: "Arsenal", name: "Valid Player", number: "10" }]);
  assert.deepEqual(rows.errors, [
    "Line 3: team is required.",
    "Line 4: shirt number must be digits from 0 to 999999."
  ]);
  assert.deepEqual(missing, {
    players: [],
    errors: ["Line 1: required columns missing: number."]
  });
  assert.match(analysis.parseFootballRosterCsv('team,name,number\nArsenal,"Unclosed,10').errors[0], /Unclosed quoted CSV field/);
});

test("sports name scoring follows proximity and date-key bonuses", () => {
  assert.deepEqual(analysis.sportsNameScore(6, 6, new Set([6, 3])), {
    distance: 0,
    proximityPoints: 4,
    dateKeyPoints: 2,
    points: 6
  });
  assert.deepEqual(analysis.sportsNameScore(2, 6, [6, 3]), {
    distance: 4,
    proximityPoints: 0,
    dateKeyPoints: 0,
    points: 0
  });
});

test("player name scores aggregate all six ciphers without using probability language", () => {
  const ciphers = [
    { name: "Ordinal", total: 6 },
    { name: "Reduction", total: 15 },
    { name: "Reverse", total: 2 },
    { name: "Sumerian", total: 8 },
    { name: "Pythagorean", total: 9 },
    { name: "Chaldean", total: 3 }
  ];
  const result = analysis.sportsNameCipherScores(ciphers, 6, [6, 3, 2]);

  assert.equal(result.ciphers.length, 6);
  assert.deepEqual(result.ciphers.map(cipher => cipher.points), [6, 6, 2, 2, 1, 3]);
  assert.equal(result.totalPoints, 20);
  assert.equal(result.maxPoints, 36);
});

test("daily rivalry score reuses team proximity and combined-name date-key rules", () => {
  const drawMatch = analysis.currentRivalryScore(1, 2, 6, [6, 3, 2]);
  const noDrawMatch = analysis.currentRivalryScore(6, 2, 6, [6, 3, 2]);
  const twoWayMatch = analysis.currentRivalryScore(1, 2, 6, [6, 3, 2], false);

  assert.deepEqual(drawMatch.points, [1, 4, 1]);
  assert.equal(drawMatch.combinedReduced, 3);
  assert.equal(drawMatch.combinedMatchesDateKey, true);
  assert.deepEqual(drawMatch.percentages, [17, 66, 17]);
  assert.deepEqual(noDrawMatch.points, [5, 1, 1]);
  assert.equal(noDrawMatch.combinedMatchesDateKey, false);
  assert.equal(noDrawMatch.percentages.reduce((sum, value) => sum + value, 0), 100);
  assert.deepEqual(twoWayMatch.points, [1, 0, 1]);
  assert.deepEqual(twoWayMatch.percentages, [50, 0, 50]);
});

test("Tennis controls and results live in Sports without changing their log mode", () => {
  const html = fs.readFileSync(path.join(__dirname, "..", "index.html"), "utf8");
  const nav = html.match(/<nav role="tablist"[^>]*>[\s\S]*?<\/nav>/);
  const sports = html.match(/<section id="p-s" class="hide">([\s\S]*?)<\/section>/);

  assert.ok(nav);
  assert.doesNotMatch(nav[0], /id="t-n"/);
  assert.match(nav[0], /id="t-s"/);
  assert.doesNotMatch(html, /<section id="p-n"/);
  assert.doesNotMatch(html, /id="sports-kind"/);
  assert.ok(sports);
  const sportMenu = sports[1].indexOf('<select id="spsel">');
  const tennisPanel = sports[1].indexOf('<div id="sports-tennis"');
  const otherPanel = sports[1].indexOf('<div id="sports-general">');
  assert.ok(sportMenu >= 0 && sportMenu < tennisPanel && sportMenu < otherPanel);
  assert.match(sports[1], /<label for="spsel">Sport<\/label>\s*<select id="spsel">/);
  assert.match(html, /const SPORTS=\[[\s\S]*\["Tennis",0\]\]/);
  assert.match(html, /const tennis=\$\("spsel"\)\.value===String\(SPORTS\.length-1\);/);
  assert.match(sports[1], /<div id="sports-tennis" class="hide">[\s\S]*id="nin"[\s\S]*id="runn"[\s\S]*id="outn"/);
  assert.match(sports[1], /<div id="sports-general">[\s\S]*id="runs"/);
  assert.match(html, /\$\("runn"\)\.onclick=runTennis;/);
  assert.match(html, /sport:"Tennis",twoWay:true/);
});

test("rivalry fixture selection filters by date and excludes cancelled or incomplete rows", () => {
  const fixtures = [
    { date: "2026-11-30", lg: "pl", t: "17:00", h: "Home B", a: "Away B", st: "pre" },
    { date: "2026-11-29", lg: "pl", t: "12:00", h: "Other Date", a: "Away" },
    { date: "2026-11-30", lg: "pl", t: "15:00", h: "Cancelled", a: "Team", st: "off" },
    { date: "2026-11-30", lg: "pl", t: "13:00", h: "Home A", a: "Away A", st: "post", hs: 2, as: 1 },
    { date: "2026-11-30", lg: "pl", h: "Missing away" }
  ];

  assert.deepEqual(analysis.rivalryMatchesForDate(fixtures, "2026-11-30"), [
    { date: "2026-11-30", league: "pl", time: "13:00", status: "post", home: "Home A", away: "Away A", score: "2–1" },
    { date: "2026-11-30", league: "pl", time: "17:00", status: "pre", home: "Home B", away: "Away B", score: "" }
  ]);
  assert.deepEqual(analysis.rivalryMatchesForDate(fixtures, "2026-11-28"), []);
  assert.throws(() => analysis.rivalryMatchesForDate(fixtures, "2026-02-30"), /valid match date/);
});

test("sports percentages normalize points to 100 with draw and two-way rules", () => {
  const withDraw = analysis.normalizeSportsPercentages([1, 1, 1], true);
  const twoWay = analysis.normalizeSportsPercentages([7, 0, 5], false);

  assert.deepEqual(withDraw, [33, 34, 33]);
  assert.deepEqual(twoWay, [58, 0, 42]);
  assert.equal(withDraw.reduce((sum, percentage) => sum + percentage, 0), 100);
  assert.equal(twoWay.reduce((sum, percentage) => sum + percentage, 0), 100);
});

test("sports match scores aggregate every cipher with transparent draw points", () => {
  const ciphers = ["Ordinal", "Reduction", "Reverse", "Sumerian", "Pythagorean", "Chaldean"]
    .map(name => ({ name, home: 1, away: 2 }));
  const withDraw = analysis.sportsMatchCipherScores(ciphers, 6, new Set([6, 3, 2]), true);
  const twoWay = analysis.sportsMatchCipherScores(ciphers, 6, new Set([6, 3, 2]), false);

  assert.equal(withDraw.ciphers.length, 6);
  assert.deepEqual(withDraw.ciphers[0].points, [1, 4, 3]);
  assert.equal(withDraw.ciphers[0].drawPoints, 3);
  assert.deepEqual(withDraw.outcomes, [6, 24, 18]);
  assert.deepEqual(withDraw.percentages, [13, 49, 38]);
  assert.deepEqual(twoWay.outcomes, [6, 0, 18]);
  assert.deepEqual(twoWay.percentages, [25, 0, 75]);
});

test("football coincidence scores are transparent and player rows are ranked", () => {
  const result = analysis.analyzeFootballMatch("Arsenal", "Man City", [
    { name: "Alex Forward", team: "Arsenal", number: "3" },
    { name: "Sam Keeper", team: "Man City", number: "11" },
    { name: "Not in this match", team: "Liverpool", number: "7" }
  ], "2026-11-30");

  assert.deepEqual(result.players.map(player => player.name), result.players.slice().sort((first, second) => second.score - first.score || first.name.localeCompare(second.name)).map(player => player.name));
  assert.ok(result.players.some(player => player.details.some(detail => detail.label === "Shirt number matches a date key")));
  assert.equal(result.totalScore, result.teamScore + result.players.reduce((sum, player) => sum + player.score, 0));
  assert.ok(result.combinedValues.pythagorean && result.combinedValues.chaldean);
  assert.ok(result.details.every(detail => detail.explanation && detail.points === 1));
  assert.ok(result.players.every(player => player.details.every(detail => detail.explanation && detail.points === 1)));
});

test("jersey numbers matching or reducing to the date root are marked exactly", () => {
  const date = "2026-11-30";
  const matchingNumbers = ["6", "15", "24", "33", "42", "51", "60"];
  matchingNumbers.forEach(number => {
    const jersey = analysis.analyzeJerseyNumber(number, date);
    assert.equal(jersey.reduced, 6, number + " should reduce to 6");
    assert.equal(jersey.reductionMatchesDateRoot, true, number + " should match the date root");
  });
  const sixteen = analysis.analyzeJerseyNumber("16", date);
  assert.equal(sixteen.reduced, 7);
  assert.equal(sixteen.reductionMatchesDateRoot, false);

  const result = analysis.analyzeFootballMatch("Arsenal", "Man City", [
    { name: "Root Match", team: "Arsenal", number: "51" },
    { name: "Not Root Match", team: "Man City", number: "16" }
  ], date);
  const matchingPlayer = result.players.find(player => player.name === "Root Match");
  const nonMatchingPlayer = result.players.find(player => player.name === "Not Root Match");
  assert.match(matchingPlayer.details.find(detail => detail.label === "Shirt-number reduction matches the date root").explanation, /51.*6.*date root 6/);
  assert.equal(nonMatchingPlayer.details.some(detail => detail.label === "Shirt-number reduction matches the date root"), false);
});
