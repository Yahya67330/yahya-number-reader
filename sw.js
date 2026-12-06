/* sw.js : rend le site installable et utilisable hors connexion.
   Stratégie « réseau d'abord » : en ligne, on reçoit toujours les dernières données et le dernier code ;
   hors ligne, on retombe sur la dernière version enregistrée. Changer VERSION purge l'ancien cache. */
const VERSION = "ynr-v3";
const SHELL = [
  "./", "index.html", "manifest.webmanifest",
  "analysis.js", "openligadb.js", "i18n.js", "picks-math.js", "auto-analysis.js", "benter.js", "horses-benter.js", "best-picks.js", "ui.js",
  "decoder.js", "oddspicks.js", "rivalry-auto.js",
  "assets/brand/logo.png", "assets/brand/logo.svg", "assets/brand/banner.png",
  "assets/icons/icon-192.png", "assets/icons/icon-512.png", "assets/icons/apple-touch-icon.png"
];

self.addEventListener("install", event => {
  event.waitUntil(caches.open(VERSION).then(cache => Promise.allSettled(SHELL.map(url => cache.add(url)))).then(() => self.skipWaiting()));
});

self.addEventListener("activate", event => {
  event.waitUntil(caches.keys().then(keys => Promise.all(keys.filter(k => k !== VERSION).map(k => caches.delete(k)))).then(() => self.clients.claim()));
});

self.addEventListener("fetch", event => {
  const req = event.request;
  if (req.method !== "GET") return;
  const url = new URL(req.url);
  const sameOrigin = url.origin === self.location.origin;
  const fonts = /fonts\.(googleapis|gstatic)\.com$/.test(url.hostname);
  if (!sameOrigin && !fonts) return; // les autres services (Wikidata…) ne passent pas par le cache

  if (fonts) {
    // polices : le cache d'abord, elles ne changent pas
    event.respondWith(caches.match(req).then(hit => hit || fetch(req).then(res => {
      if (res.ok || res.type === "opaque") caches.open(VERSION).then(c => c.put(req, res.clone()));
      return res;
    })));
    return;
  }

  // les requêtes { cache: "no-store" } du site veulent des données fraîches : réseau d'abord, cache si hors ligne
  event.respondWith(fetch(req).then(res => {
    if (res.ok) { const copy = res.clone(); caches.open(VERSION).then(c => c.put(req, copy)); }
    return res;
  }).catch(() => caches.match(req, { ignoreSearch: true }).then(hit => hit ||
    (req.mode === "navigate" ? caches.match("index.html") : new Response("", { status: 503, statusText: "Offline" })))));
});
