/* L'app s'ouvre sans internet. Changer VERSION à chaque mise à jour. */
const VERSION = 'mc-3';
const FICHIERS = ['./', 'index.html', 'style.css', 'logic.js', 'data.js', 'adhan.js', 'priere.js', 'live.js', 'app.js', 'manifest.webmanifest',
  'img/photo0.jpg', 'img/icone-180.png', 'img/icone-192.png', 'img/icone-512.png', 'polices/amiri-quran.woff2'];

self.addEventListener('install', (e) => {
  e.waitUntil(caches.open(VERSION).then((c) => c.addAll(FICHIERS.map((f) => new Request(f, { cache: 'reload' })))).then(() => self.skipWaiting()));
});
self.addEventListener('activate', (e) => {
  e.waitUntil(caches.keys().then((ks) => Promise.all(ks.filter((k) => k !== VERSION).map((k) => caches.delete(k)))).then(() => self.clients.claim()));
});
self.addEventListener('fetch', (e) => {
  if (e.request.method !== 'GET' || new URL(e.request.url).origin !== location.origin) return;
  e.respondWith(caches.match(e.request, { ignoreSearch: true }).then((r) => r || fetch(e.request)));
});
