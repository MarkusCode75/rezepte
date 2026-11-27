/* Service Worker: App komplett offline verfügbar. Rezepte selbst liegen in IndexedDB, nicht hier. */
const VERSION = 'rezepte-v3';
const SHELL = [
  './', './index.html', './app.css', './manifest.webmanifest',
  './js/app.js', './js/db.js', './js/parser.js', './js/units.js',
  './icons/icon.svg', './icons/icon-192.png', './icons/icon-512.png',
  './vendor/fonts/fonts.css', './vendor/fonts/inter-400.woff2', './vendor/fonts/inter-500.woff2', './vendor/fonts/inter-600.woff2',
  './vendor/fonts/fraunces-latin.woff2', './vendor/fonts/fraunces-latin-ext.woff2'
];

self.addEventListener('install', (e) => {
  e.waitUntil(caches.open(VERSION).then((c) => c.addAll(SHELL)).then(() => self.skipWaiting()));
});
self.addEventListener('activate', (e) => {
  e.waitUntil(caches.keys().then((keys) => Promise.all(keys.filter((k) => k !== VERSION).map((k) => caches.delete(k)))).then(() => self.clients.claim()));
});
self.addEventListener('fetch', (e) => {
  if (e.request.method !== 'GET') return;
  const url = new URL(e.request.url);
  if (url.origin !== location.origin) return;
  // Android „Teilen → Rezepte" (…/?text=…): Seite direkt aus dem Cache liefern. Der (evtl. sehr lange) Text
  // geht so nie an den Server – Server lehnen zu lange Adressen sonst mit „414 URI too long" ab.
  if (e.request.mode === 'navigate' && url.search) {
    e.respondWith(caches.match('./index.html').then((r) => r || fetch(url.origin + url.pathname)));
    return;
  }
  // Teilen-Ziel (…/?text=…) und alle eigenen Dateien: erst Netz (Updates kommen sofort an), offline aus dem Cache
  e.respondWith(fetch(e.request).then((r) => {
    if (r.ok && !url.search) { const copy = r.clone(); caches.open(VERSION).then((c) => c.put(e.request, copy)); }
    return r;
  }).catch(() => caches.match(e.request, { ignoreSearch: true })));
});
