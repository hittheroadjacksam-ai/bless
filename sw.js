/* L'app s'ouvre sans internet. Changer VERSION à chaque mise à jour. */
const VERSION = 'mc-90';
/* Moteur des voix importées : gardé à part, il ne se retélécharge pas à chaque version. Changer ce nom si vendor/voix change. */
const MOTEUR = 'bless-moteur-voix-1';
/* Outils des livres et extraits de voix : gardés à part, sinon il faudrait internet pour rouvrir un livre après chaque mise à jour. Changer ce nom si vendor/livres change. */
const LIVRES = 'bless-outils-livres-1';
const FICHIERS = ['./', 'index.html', 'porte.js', 'style.css', 'logic.js', 'data.js', 'adhan.js', 'priere.js', 'son/adhan-azeez.mp3', 'live.js', 'pdf.js', 'sons.js', 'radio.js', 'synchro.js', 'voix-catalogue.js', 'voix.js', 'voix-moteur.js', 'voix-super.js', 'livres.js', 'videos.js', 'versets.js', 'paroles.js', 'tajwid.js', 'apprendre-data.js', 'apprendre-ar.js', 'apprendre.js', 'coran/coran.json', 'vendor/html2canvas.min.js', 'app.js', 'manifest.webmanifest',
  'img/photo0.jpg', 'img/meteo/jour-brouillard-2.webp', 'img/meteo/jour-brouillard-3.webp', 'img/meteo/jour-brouillard.webp', 'img/meteo/jour-neige-2.webp', 'img/meteo/jour-neige-3.webp', 'img/meteo/jour-neige.webp', 'img/meteo/jour-nuages-2.webp', 'img/meteo/jour-nuages-3.webp', 'img/meteo/jour-nuages-4.webp', 'img/meteo/jour-nuages-5.webp', 'img/meteo/jour-nuages-6.webp', 'img/meteo/jour-nuages-7.webp', 'img/meteo/jour-nuages.webp', 'img/meteo/jour-orage.webp', 'img/meteo/jour-pluie-2.webp', 'img/meteo/jour-pluie-3.webp', 'img/meteo/jour-pluie.webp', 'img/meteo/jour-soleil-2.webp', 'img/meteo/jour-soleil-3.webp', 'img/meteo/jour-soleil-4.webp', 'img/meteo/jour-soleil-5.webp', 'img/meteo/jour-soleil-6.webp', 'img/meteo/jour-soleil-7.webp', 'img/meteo/jour-soleil.webp', 'img/meteo/lune.webp', 'img/meteo/matin-1.webp', 'img/meteo/matin-2.webp', 'img/meteo/matin-3.webp', 'img/meteo/matin-4.webp', 'img/meteo/matin-5.webp', 'img/meteo/nuit-brouillard.webp', 'img/meteo/nuit-neige-2.webp', 'img/meteo/nuit-neige.webp', 'img/meteo/nuit-nuages-2.webp', 'img/meteo/nuit-nuages-3.webp', 'img/meteo/nuit-nuages.webp', 'img/meteo/nuit-orage.webp', 'img/meteo/nuit-pluie.webp', 'img/meteo/nuit-soleil-2.webp', 'img/meteo/nuit-soleil-3.webp', 'img/meteo/nuit-soleil-4.webp', 'img/meteo/nuit-soleil-5.webp', 'img/meteo/nuit-soleil-6.webp', 'img/meteo/nuit-soleil-7.webp', 'img/meteo/nuit-soleil.webp', 'img/meteo/soir-2.webp', 'img/meteo/soir-3.webp', 'img/meteo/soir-4.webp', 'img/meteo/soir-5.webp', 'img/meteo/soir-6.webp', 'img/meteo/soir.webp', 'img/icone-180.png', 'img/icone-192.png', 'img/icone-512.png', 'polices/amiri-quran.woff2', 'polices/warsh-kfgqpc-10.woff2', 'polices/literata.woff2', 'polices/literata-italique.woff2', 'polices/schibsted.woff2'];

self.addEventListener('install', (e) => {
  /* mc-84 : la nouvelle version prend la main dès qu'elle est prête. Avant, elle attendait le geste « Actualiser », mais Safari oublie une version en attente quand l'app passe en arrière-plan : le bouton rechargeait alors l'ancienne. La page ouverte ne bouge pas ; « Actualiser » (ou rouvrir l'app) affiche la nouvelle. */
  e.waitUntil(caches.open(VERSION).then((c) => c.addAll(FICHIERS.map((f) => new Request(f, { cache: 'reload' })))).then(() => self.skipWaiting()));
});
self.addEventListener('message', (e) => { if (e.data && e.data.prendre) self.skipWaiting(); });
self.addEventListener('activate', (e) => {
  e.waitUntil(caches.keys().then((ks) => {
    const vieux = ks.filter((k) => /^mc-/.test(k) && k !== VERSION);
    return caches.open(LIVRES).then((l) => Promise.all(vieux.map((k) => recuperer(k, l)))).then(() => Promise.all(ks.filter((k) => k !== VERSION && k !== MOTEUR && k !== LIVRES).map((k) => caches.delete(k))));
  }).then(() => self.clients.claim()));
});
/* Reprend les outils des livres rangés dans le cache d'une ancienne version. */
function recuperer(nom, l) {
  return caches.open(nom).then((c) => c.keys().then((rs) => Promise.all(rs.filter((r) => /\/(vendor\/livres|voix-extraits)\//.test(r.url)).map((r) => c.match(r).then((x) => x && l.put(r, x)))))).catch(() => {});
}
self.addEventListener('fetch', (e) => {
  if (e.request.method !== 'GET' || new URL(e.request.url).origin !== location.origin) return;
  const plage = e.request.headers.get('range');
  if (plage) { e.respondWith(morceau(e.request, plage)); return; }
  /* Lecteurs de livres : gardés au premier usage, pour lire sans internet ensuite. */
  const chemin = new URL(e.request.url).pathname, voix = chemin.indexOf('/vendor/voix/') >= 0;
  if (voix || chemin.indexOf('/vendor/livres/') >= 0 || chemin.indexOf('/voix-extraits/') >= 0) {
    e.respondWith(caches.match(e.request, { ignoreSearch: true }).then((r) => r || fetch(e.request).then((rep) => {
      if (rep.ok) { const c = rep.clone(); caches.open(voix ? MOTEUR : LIVRES).then((k) => k.put(e.request, c)); }
      return rep;
    })));
    return;
  }
  /* D'abord les fichiers de cette version : si l'iPhone a coupé le ménage, une ancienne copie peut encore traîner. */
  e.respondWith(caches.open(VERSION).then((c) => c.match(e.request, { ignoreSearch: true })).then((r) => r || caches.match(e.request, { ignoreSearch: true })).then((r) => r || fetch(e.request)));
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

/* Celles qui ouvrent directement l'app, sans l'affichage en entier. */
const DIRECTES = /^(salat|adhan:|prise|medoc)/;
/* Notifications envoyées par le facteur. */
self.addEventListener('push', (e) => {
  let m = {};
  try { m = e.data.json(); } catch (err) { m = { titre: 'BLESS', texte: e.data ? e.data.text() : '' }; }
  /* mc-71 : chaque notification garde sa place sur l'iPhone (avant, une nouvelle « flash » remplaçait la précédente). Salats, médocs et prises : inchangés. */
  const at = Date.now(), t = String(m.tag || ''), seule = !DIRECTES.test(t);
  const montrer = self.registration.showNotification(m.titre || 'BLESS', { body: m.texte || '', tag: seule ? t + '#' + at : t, icon: 'img/icone-192.png', badge: 'img/icone-192.png', data: { at: seule ? at : 0, lien: lienSur(m.lien), liens: liensSurs(m.liens), tag: t } });
  /* 3 tapotements : si BLESS est ouverte, elle va chercher la prise tout de suite. */
  const prevenir = (m.tag || '').indexOf('prise:') === 0
    ? self.clients.matchAll({ type: 'window', includeUncontrolled: true }).then((l) => l.forEach((c) => c.postMessage({ prise: 'oui' })))
    : Promise.resolve();
  e.waitUntil(Promise.all([montrer, prevenir, garder(m, at)]));
});
/* mc-33 : l'adresse d'un article (facultative) : seulement https. */
function lienSur(u) { return typeof u === 'string' && /^https:\/\/[^\s"'<>]{4,600}$/.test(u) ? u : null; }
function liensSurs(l) { return Array.isArray(l) ? l.slice(0, 12).map((x) => ({ titre: String((x && x.titre) || '').slice(0, 200), lien: lienSur(x && x.lien) })).filter((x) => x.lien) : []; }
/* mc-31 : chaque notification (sauf les salats) est gardée pour la cloche : 7 jours, 300 au plus, et toujours les 40 dernières. */
function journalDB() {
  return new Promise((ok, ko) => {
    const r = indexedDB.open('bless-journal', 1);
    r.onupgradeneeded = () => r.result.createObjectStore('notifs', { keyPath: 'id', autoIncrement: true });
    r.onsuccess = () => ok(r.result); r.onerror = () => ko(r.error);
  });
}
function garder(m, at) {
  const tag = String(m.tag || '');
  if (tag === 'salat' || tag.indexOf('adhan:') === 0) return Promise.resolve();
  const n = { at, titre: String(m.titre || 'BLESS').slice(0, 200), texte: String(m.texte || '').slice(0, 800), tag: tag.slice(0, 80) };
  const lien = lienSur(m.lien); if (lien) n.lien = lien;
  if (Array.isArray(m.liens)) n.liens = liensSurs(m.liens);
  return journalDB().then((db) => new Promise((ok) => {
    const tx = db.transaction('notifs', 'readwrite'), st = tx.objectStore('notifs');
    st.add(n);
    const tous = st.getAll();
    tous.onsuccess = () => {
      const l = tous.result.sort((a, b) => b.at - a.at), limite = Date.now() - 7 * 86400000;
      l.forEach((x, i) => { if (i >= 300 || (i >= 40 && x.at < limite)) st.delete(x.id); });
    };
    tx.oncomplete = () => { db.close(); ok(); }; tx.onerror = () => { db.close(); ok(); };
  })).then(() => self.clients.matchAll({ type: 'window', includeUncontrolled: true }))
    .then((l) => l.forEach((c) => c.postMessage({ journal: 1 })))
    .catch(() => { /* rien : la notification s'affiche quand même */ });
}
/* Marque dans la base la notification touchée : l'app l'ouvre même si iOS la relance sans l'adresse demandée. */
function marquer(at) {
  return journalDB().then((db) => new Promise((ok) => {
    const tx = db.transaction('notifs', 'readwrite'), st = tx.objectStore('notifs'), q = st.getAll();
    q.onsuccess = () => { const x = q.result.filter((y) => y.at === at)[0]; if (x) { x.clic = Date.now(); st.put(x); } };
    tx.oncomplete = tx.onerror = () => { db.close(); ok(); };
  })).catch(() => {});
}
self.addEventListener('notificationclick', (e) => {
  e.notification.close();
  const t = e.notification.tag || '', adhan = t.indexOf('adhan:') === 0 ? t.slice(6) : null;
  const prise = /^prise:\d+$/.test(t) ? t.slice(6) : null;
  /* mc-71 : toucher une notification l'ouvre en entier dans BLESS ; l'article s'ouvre de là. */
  const d = e.notification.data || {};
  if (d.at) {
    const n = { at: d.at, titre: e.notification.title, texte: e.notification.body, tag: d.tag, lien: d.lien, liens: d.liens };
    e.waitUntil(marquer(d.at).then(() => self.clients.matchAll({ type: 'window', includeUncontrolled: true })).then((l) => {
      if (l.length) { l[0].postMessage({ notif: d.at, n }); return l[0].focus(); }
      return self.clients.openWindow('./?notif=' + d.at);
    }));
    return;
  }
  e.waitUntil(self.clients.matchAll({ type: 'window', includeUncontrolled: true }).then((l) => {
    if (l.length) { if (/^medoc/.test(t)) l[0].postMessage({ accueil: 1 }); if (adhan) l[0].postMessage({ adhan }); if (prise) l[0].postMessage({ prise }); return l[0].focus(); }
    return self.clients.openWindow(adhan ? './?adhan=' + encodeURIComponent(adhan) : prise ? './?prise=' + prise : './');
  }));
});
