"use strict";

const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const i18n = require("../i18n.js");

const read = file => fs.readFileSync(path.join(__dirname, "..", file), "utf8");
const competitions = [
  ["coupe_de_france", "Coupe de France", "soccer/fra.coupe_de_france"],
  ["fa_cup", "FA Cup", "soccer/eng.fa"],
  ["copa_del_rey", "Copa del Rey", "soccer/esp.copa_del_rey"],
  ["dfb_pokal", "DFB-Pokal", "soccer/ger.dfb_pokal"],
  ["coppa_italia", "Coppa Italia", "soccer/ita.coppa_italia"],
  ["ucl", "Champions League", "soccer/uefa.champions"],
  ["uel", "Europa League", "soccer/uefa.europa"],
  ["uecl", "Conference League", "soccer/uefa.europa.conf"]
];

test("Football filters include requested cups and UEFA competitions independently of local fixtures", () => {
  const html = read("index.html");
  const feeds = read("fetch-fixtures.mjs");

  for (const [code, label, feed] of competitions) {
    assert.match(html, new RegExp(`\\["${code}","${label}"\\]`));
    assert.match(feeds, new RegExp(`lg: "${code}",\\s+p: "${feed}"`));
  }
  assert.match(html, /const knownLeagueCodes=LGS\.map/);
  assert.match(html, /const leagues=availableFootballLeagueCodes\(\);/);
  assert.equal((html.match(/const leagues=availableFootballLeagueCodes\(\);/g) || []).length, 2);
});

test("new competition names are localized in French", () => {
  const translations = new Map([
    ["Coupe de France", "Coupe de France"],
    ["FA Cup", "Coupe d’Angleterre"],
    ["Copa del Rey", "Copa del Rey"],
    ["DFB-Pokal", "DFB-Pokal"],
    ["Coppa Italia", "Coupe d’Italie"],
    ["Champions League", "Ligue des champions"],
    ["Europa League", "Ligue Europa"],
    ["Conference League", "Ligue Conférence"]
  ]);
  for (const [name, french] of translations) {
    assert.equal(i18n.translateText(name, "fr"), french);
  }
});
