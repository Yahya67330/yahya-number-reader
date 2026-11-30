"use strict";

const test = require("node:test");
const assert = require("node:assert/strict");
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
