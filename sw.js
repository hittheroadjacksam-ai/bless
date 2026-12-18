/* L'app s'ouvre sans internet. Changer VERSION à chaque mise à jour. */
const VERSION = 'mc-27';
const FICHIERS = ['./', 'index.html', 'porte.js', 'style.css', 'logic.js', 'data.js', 'adhan.js', 'priere.js', 'son/adhan-azeez.mp3', 'live.js', 'pdf.js', 'vendor/html2canvas.min.js', 'app.js', 'manifest.webmanifest',
  'img/photo0.jpg', 'img/icone-180.png', 'img/icone-192.png', 'img/icone-512.png', 'polices/amiri-quran.woff2'];

self.addEventListener('install', (e) => {
  e.waitUntil(caches.open(VERSION).then((c) => c.addAll(FICHIERS.map((f) => new Request(f, { cache: 'reload' })))).then(() => self.skipWaiting()));
});
self.addEventListener('activate', (e) => {
  e.waitUntil(caches.keys().then((ks) => Promise.all(ks.filter((k) => k !== VERSION).map((k) => caches.delete(k)))).then(() => self.clients.claim()));
});
self.addEventListener('fetch', (e) => {
  if (e.request.method !== 'GET' || new URL(e.request.url).origin !== location.origin) return;
  const plage = e.request.headers.get('range');
  if (plage) { e.respondWith(morceau(e.request, plage)); return; }
  e.respondWith(caches.match(e.request, { ignoreSearch: true }).then((r) => r || fetch(e.request)));
});
/* Safari lit les sons par morceaux : on découpe le fichier gardé. */
function morceau(req, plage) {
  return caches.match(req.url, { ignoreSearch: true }).then((r) => {
    if (!r) return fetch(req);
    return r.arrayBuffer().then((buf) => {
      const m = /bytes=(\d*)-(\d*)/.exec(plage) || [], n = buf.byteLength;
      let debut = m[1] ? Number(m[1]) : 0, fin = m[2] ? Number(m[2]) : n - 1;
      if (!m[1] && m[2]) { debut = Math.max(0, n - Number(m[2])); fin = n - 1; }
      fin = Math.min(fin, n - 1);
      return new Response(buf.slice(debut, fin + 1), { status: 206, headers: {
        'Content-Type': r.headers.get('Content-Type') || 'audio/mpeg', 'Content-Range': 'bytes ' + debut + '-' + fin + '/' + n, 'Content-Length': String(fin - debut + 1), 'Accept-Ranges': 'bytes' } });
    });
  });
}

/* Notifications envoyées par le facteur. */
self.addEventListener('push', (e) => {
  let m = {};
  try { m = e.data.json(); } catch (err) { m = { titre: 'BLESS', texte: e.data ? e.data.text() : '' }; }
  const montrer = self.registration.showNotification(m.titre || 'BLESS', { body: m.texte || '', tag: m.tag || undefined, icon: 'img/icone-192.png', badge: 'img/icone-192.png' });
  /* 3 tapotements : si BLESS est ouverte, elle va chercher la prise tout de suite. */
  const prevenir = (m.tag || '').indexOf('prise:') === 0
    ? self.clients.matchAll({ type: 'window', includeUncontrolled: true }).then((l) => l.forEach((c) => c.postMessage({ prise: 'oui' })))
    : Promise.resolve();
  e.waitUntil(Promise.all([montrer, prevenir]));
});
self.addEventListener('notificationclick', (e) => {
  e.notification.close();
  const t = e.notification.tag || '', adhan = t.indexOf('adhan:') === 0 ? t.slice(6) : null;
  const prise = /^prise:\d+$/.test(t) ? t.slice(6) : null;
  e.waitUntil(self.clients.matchAll({ type: 'window', includeUncontrolled: true }).then((l) => {
    if (l.length) { if (adhan) l[0].postMessage({ adhan }); if (prise) l[0].postMessage({ prise }); return l[0].focus(); }
    return self.clients.openWindow(adhan ? './?adhan=' + encodeURIComponent(adhan) : prise ? './?prise=' + prise : './');
  }));
});
