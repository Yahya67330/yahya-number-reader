"use strict";

const test = require("node:test");
const assert = require("node:assert/strict");
const i18n = require("../i18n.js");

function memoryStorage(initial) {
  const values = new Map(Object.entries(initial || {}));
  return {
    getItem: key => values.has(key) ? values.get(key) : null,
    setItem: (key, value) => values.set(key, String(value))
  };
}

test("language preference defaults safely and only accepts supported locales", () => {
  const storage = memoryStorage();
  assert.equal(i18n.readLanguagePreference(storage), "en");
  assert.equal(i18n.saveLanguagePreference("fr", storage), true);
  assert.equal(i18n.readLanguagePreference(storage), "fr");

  storage.setItem("nreader-language", "de");
  assert.equal(i18n.readLanguagePreference(storage), "en");
  assert.equal(i18n.normalizeLanguage("fr-CA"), "en");
});

test("language preference storage failures do not prevent app startup or switching", () => {
  const storage = {
    getItem() { throw new Error("storage disabled"); },
    setItem() { throw new Error("storage disabled"); }
  };

  assert.equal(i18n.readLanguagePreference(storage), "en");
  assert.equal(i18n.saveLanguagePreference("fr", storage), false);
});

test("static and dynamic app text translate both ways", () => {
  assert.equal(i18n.translateText("Rivalry for all local matches", "fr"), "Rivalités pour tous les matchs locaux");
  assert.equal(i18n.translateText("Sport", "fr"), "Sport");
  assert.equal(i18n.translateText("Tennis", "fr"), "Tennis");
  assert.equal(i18n.translateText("American football", "fr"), "Football américain");
  assert.equal(i18n.translateText("Ice hockey", "fr"), "Hockey sur glace");
  assert.equal(i18n.translateText("Match data:", "fr"), "Données des matchs :");
  assert.equal(i18n.translateText("licensed under", "fr"), "sous licence");
  assert.equal(i18n.translateText("Other sport", "fr"), "Autre sport");
  assert.equal(i18n.translateText("Odds trends", "fr"), "Tendances des cotes");
  assert.equal(
    i18n.translateText("Published source: The Odds API. Last collection:", "fr"),
    "Source publiée : The Odds API. Dernière collecte :"
  );
  assert.equal(i18n.translateText("Stale (last update was over 24 hours ago).", "fr"), "Ancienne (dernière mise à jour datant de plus de 24 heures).");
  assert.equal(i18n.translateText("No odds returned for:", "fr"), "Aucune cote reçue pour :");
  assert.equal(
    i18n.translateText("Current consensus average (latest quote per compatible source; decimal odds)", "fr"),
    "Moyenne actuelle du consensus (dernière cote par source compatible; cotes décimales)"
  );
  assert.equal(i18n.translateText("Market context (not numerology)", "fr"), "Contexte du marché (distinct de la numérologie)");
  assert.equal(i18n.translateText("Quote numerology (punctuation ignored; not a prediction)", "fr"), "Numérologie de la cote (ponctuation ignorée; pas une prédiction)");
  assert.equal(i18n.translateText("Numerology for each saved quote", "fr"), "Numérologie de chaque cote enregistrée");
  assert.equal(
    i18n.translateText("Market context is linked only when the CSV or published feed uses Football, the selected date, and the same home/away team names in its Event field. Market data stays separate from numerology.", "fr"),
    "Le contexte du marché est associé uniquement si le CSV ou le flux publié indique Football, la date sélectionnée et les mêmes équipes à domicile/à l’extérieur dans le champ Event. Les données de marché restent distinctes de la numérologie."
  );
  assert.equal(i18n.translateText("Odds movement (not a prediction)", "fr"), "Mouvement des cotes (pas une prédiction)");
  assert.equal(i18n.translateText("Market data is older than 24 hours; treat it as stale.", "fr"), "Les données de marché datent de plus de 24 heures; considérez-les comme anciennes.");
  assert.equal(
    i18n.translateText("Line 4: timestamp must be ISO 8601 with a timezone.", "fr"),
    "Ligne 4 : l’horodatage doit respecter le format ISO 8601 avec fuseau horaire."
  );
  assert.equal(i18n.translateText("Insufficient history", "fr"), "Historique insuffisant");
  assert.equal(
    i18n.translateText("2 new odds rows imported; 1 duplicate skipped.", "fr"),
    "2 nouvelles lignes de cotes importées; 1 doublon ignoré."
  );
  assert.equal(i18n.translateText("Save the picks with a lean to the log", "fr"), "Enregistrer les choix avec une tendance dans le journal");
  assert.equal(
    i18n.translateText("Could not read “invalid line”. Use “Player v Player”.", "fr"),
    "Impossible de lire « invalid line ». Utilisez « Joueur v Joueur »."
  );
  assert.equal(
    i18n.translateText("Date keys today: 2, 3, 6. Root number: 6.", "fr"),
    "Clés de date du jour : 2, 3, 6. Nombre racine : 6."
  );
  assert.equal(
    i18n.translateText("No local fixtures found for 2026-11-30. The manual Rivalry entries remain available below.", "fr"),
    "Aucun match local trouvé pour le 2026-11-30. Les rivalités manuelles restent disponibles ci-dessous."
  );
  const french = i18n.translateText("Name reduction 6: closeness +4/4; baseline +1.", "fr");
  assert.equal(french, "Réduction du nom 6 : proximité +4/4; base +1.");
  assert.equal(i18n.translateText(french, "en"), "Name reduction 6: closeness +4/4; baseline +1.");
});

test("localization leaves script and style text unchanged, including added nodes", () => {
  const attributes = new Map();
  const makeElement = tagName => ({
    nodeType: 1,
    tagName: tagName.toUpperCase(),
    ownerDocument: null,
    querySelectorAll: () => [],
    hasAttribute: name => attributes.has(name),
    getAttribute: name => attributes.get(name),
    setAttribute: (name, value) => attributes.set(name, value),
    addEventListener() {},
    closest(selector) {
      return selector.split(",").some(name => name.trim().toUpperCase() === this.tagName) ? this : null;
    }
  });
  const body = makeElement("body");
  const script = makeElement("script");
  const style = makeElement("style");
  const span = makeElement("span");
  const textNode = (parentElement, nodeValue) => ({ nodeType: 3, parentElement, nodeValue });
  const scriptText = textNode(script, "prime-run");
  const styleText = textNode(style, "prime-run");
  const visibleText = textNode(span, "Rivalry");
  const enButton = makeElement("button");
  const frButton = makeElement("button");
  const nodes = [scriptText, styleText, visibleText];
  let mutationCallback;
  const originalObserver = global.MutationObserver;
  global.MutationObserver = class {
    constructor(callback) { mutationCallback = callback; }
    observe() {}
  };
  const document = {
    body,
    documentElement: { lang: "" },
    title: "",
    getElementById: id => ({ "lang-en": enButton, "lang-fr": frButton }[id] || null),
    createTreeWalker: () => {
      let index = 0;
      return { nextNode: () => nodes[index++] || null };
    }
  };
  body.ownerDocument = document;
  body.querySelectorAll = () => [script, style, span];
  [script, style, span].forEach(element => { element.ownerDocument = document; });

  try {
    i18n.init(document, memoryStorage({ "nreader-language": "fr" }));
    assert.equal(visibleText.nodeValue, "Rivalité");
    assert.equal(scriptText.nodeValue, "prime-run");
    assert.equal(styleText.nodeValue, "prime-run");

    const addedScriptText = textNode(script, "prime-run");
    const addedVisibleText = textNode(span, "Rivalry");
    mutationCallback([{ type: "childList", addedNodes: [addedScriptText, addedVisibleText] }]);
    assert.equal(addedScriptText.nodeValue, "prime-run");
    assert.equal(addedVisibleText.nodeValue, "Rivalité");
  } finally {
    if (originalObserver) global.MutationObserver = originalObserver;
    else delete global.MutationObserver;
  }
});
