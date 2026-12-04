// Garde l'app entière sur le téléphone : après la première visite, elle s'ouvre sans réseau.
// Changer VERSION à chaque publication : c'est ce qui fait télécharger la nouvelle version.
const VERSION = "prism-2026-12-04-1";
const FILES = ["./", "index.html", "app.css", "manrope.woff2", "app.js", "engine.mjs", "prism.wasm", "manifest.webmanifest", "icon-192.png", "icon-512.png"];
self.addEventListener("install", (event) => {
  event.waitUntil(caches.open(VERSION).then((cache) => cache.addAll(FILES.map((f) => new Request(f, { cache: "reload" })))).then(() => self.skipWaiting()));
});
self.addEventListener("activate", (event) => {
  event.waitUntil(caches.keys().then((keys) => Promise.all(keys.filter((k) => k !== VERSION).map((k) => caches.delete(k)))).then(() => self.clients.claim()));
});
self.addEventListener("fetch", (event) => {
  if (event.request.method !== "GET") return;
  event.respondWith(caches.match(event.request, { ignoreSearch: true }).then((hit) => hit || fetch(event.request)));
});
