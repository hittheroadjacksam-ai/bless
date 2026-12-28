/* node tests/parcours.js [1 à 4 ou 0 = tout] [dossier images] : la vraie app dans Chromium (Playwright), fausses données, aucun appel vers l'extérieur. */
const { chromium } = require('playwright'), http = require('http'), fs = require('fs'), path = require('path');
const R = path.join(__dirname, '..'), partie = Number(process.argv[2]) || 0, out = process.argv[3], PORT = 8877 + partie, U = 'http://localhost:' + PORT, N = Date.parse('2026-12-28T10:00:00Z');
const T = { html: 'text/html', js: 'text/javascript', mjs: 'text/javascript', css: 'text/css', png: 'image/png', jpg: 'image/jpeg', webp: 'image/webp', woff2: 'font/woff2', json: 'application/json', webmanifest: 'application/json' };
let version = null, ko = 0;
http.createServer((q, r) => {
  const u = q.url.split('?')[0], p = path.join(R, u === '/' ? 'index.html' : u);
  if (!fs.existsSync(p)) return r.writeHead(404).end();
  let b = fs.readFileSync(p); if (u === '/sw.js' && version) b = String(b).replace(/const VERSION = '[^']+'/, "const VERSION = '" + version + "'");
  r.writeHead(200, { 'content-type': T[p.split('.').pop()] || 'text/plain' }); r.end(b);
}).listen(PORT);
const dit = (ok, t) => { console.log((ok ? 'OK   ' : 'RATE ') + t); if (!ok) ko++; }, dors = (ms) => new Promise((o) => setTimeout(o, ms));
const K1 = 'B' + 'A'.repeat(86), K2 = 'BF' + 'c'.repeat(84) + 'A';
const bon = () => ({ at: N, masi: { v: 16147.65, pct: -0.23, t: N - 120000, src: 'Bourse', type: 'indice' }, or: { v: 3646.7, pct: 0.31, t: N - 60000, src: 'TradingView', type: 'comptant' }, brent: { v: 88.22, pct: -1.02, t: N - 660000, src: 'Yahoo', type: 'terme', differe: 10 } });
(async () => {
  const b = await chromium.launch();
  async function app(o = {}) {
    const c = await b.newContext({ viewport: o.pc ? { width: 1280, height: 850 } : { width: o.l || 390, height: 844 }, deviceScaleFactor: 2, isMobile: !o.pc, hasTouch: !o.pc, locale: 'fr-FR', timezoneId: 'UTC', serviceWorkers: o.sw ? 'allow' : 'block' });
    if (!o.sw) await c.clock.setFixedTime(new Date(N));
    await c.addInitScript(([k, notif, sw]) => {
      if (window !== window.top) return;
      Object.defineProperty(navigator, 'standalone', { get: () => true });
      if (!localStorage.getItem('mes-comprimes-v1')) localStorage.setItem('mes-comprimes-v1', JSON.stringify({ v: 1, meds: [{ id: 'm1', name: 'Médicament', removed: null, doses: [{ from: '2026-12-14', matin: 1, midi: 1, soir: 1 }] }], entries: [], tasks: [], nextId: 4, firstDay: '2026-12-28', lastPress: [], show: { masi: true, or: true, brent: true }, marches: true, ville: 'Sefrou', geo: false, morning: '2026-12-28', evening: '2026-12-28', docs: [], sauve: { at: Date.parse('2026-12-28') }, seen: { ayah: [], mot: [], avis: [] }, photo: { day: null, index: 0, used: [], ordre: ['b:1'] }, notif: notif ? { on: true, id: 'i', cle: 'c', graine: 1, at: 0, choix: { salat: true, medoc: true } } : undefined }));
      if (sw) return;
      const oct = (s) => Uint8Array.from(atob(s.replace(/-/g, '+').replace(/_/g, '/') + '='), (x) => x.charCodeAt(0)).buffer;
      window.push = []; const faire = (key) => ({ options: { applicationServerKey: key }, toJSON: () => ({ endpoint: 'https://x' }), unsubscribe: async () => { window.push.push('retire'); s = null; return true; } });
      let s = faire(oct(k)); const reg = { addEventListener() {}, pushManager: { getSubscription: async () => s, subscribe: async (x) => { window.push.push('abonne'); return (s = faire(x.applicationServerKey.buffer || x.applicationServerKey)); } } };
      Object.defineProperty(navigator.serviceWorker, 'ready', { get: () => Promise.resolve(reg) });
      window.Notification = { permission: 'granted', requestPermission: async () => 'granted' }; window.PushManager = window.PushManager || function () {};
    }, [K1, !!o.notif, !!o.sw]);
    const e = { cours: bon(), attente: 0, demandes: 0, cle: K1, posts: 0 };
    await c.route('**/*', async (r) => {
      const u = r.request().url(); if (u.startsWith(U)) return r.continue();
      if (!u.includes('bless-facteur')) return r.abort();
      if (/\/cours$/.test(u)) { e.demandes++; await dors(e.attente); return e.cours ? r.fulfill({ json: e.cours, headers: { 'access-control-allow-origin': '*' } }) : r.abort(); }
      if (/\/cle-push$/.test(u)) return r.fulfill({ json: { k: e.cle } });
      if (r.request().method() === 'POST') e.posts++;
      r.fulfill({ json: { ok: true } });
    });
    const p = await c.newPage(); p.setDefaultTimeout(5000); p.e = e; p.er = []; p.on('pageerror', (x) => { if (!/localStorage|sandbox/.test(x.message)) p.er.push(x.message); });
    await p.goto(U); await p.waitForTimeout(1500);
    p.va = async (v) => { await p.evaluate((v) => { const x = document.createElement('button'); x.dataset.act = 'voir'; x.dataset.arg = v; document.querySelector('#app').append(x); x.click(); }, v); await p.waitForTimeout(400); };
    p.txt = () => p.textContent('#app');
    p.cap = async (n, sel) => { dit(await p.evaluate(() => document.documentElement.scrollWidth <= innerWidth), n + ' : rien ne déborde'); if (!out) return; if (sel) await p.locator(sel).scrollIntoViewIfNeeded(); await p.screenshot({ path: out + '/' + n + '.png' }); };
    return p;
  }
  /* 1. cours : iPhone puis ordinateur */
  const fait = (n) => !partie || partie === n;
  if (fait(1)) for (const pc of [false, true]) {
    const nom = pc ? 'ordinateur' : 'iphone', p = await app({ pc }), bulle = () => p.evaluate(() => { const x = document.querySelector('.cours-refresh'); return x ? x.textContent : ''; });
    await p.va('marches'); let t = await p.textContent('.cours3d.grand');
    dit(/TradingView · prix au comptant/.test(t) && /Yahoo · contrat à terme · différé 10 min/.test(t) && /Bourse de Casablanca/.test(t), nom + ' : source, type et retard écrits'); dit(/Données reçues à/.test(t) && !/ancienne/.test(t), nom + ' : heure de réception'); await p.cap('cours-' + nom, '.cours-recu');
    p.e.attente = 900; const d = p.e.demandes; await p.evaluate(() => { const x = document.querySelector('[data-act=actualiser]'); x.click(); x.click(); x.click(); }); await p.waitForTimeout(300);
    dit(/Actualisation/.test(await bulle()), nom + ' : « Actualisation… » pendant l’attente'); if (out) await p.screenshot({ path: out + '/attente-' + nom + '.png' });
    await p.waitForTimeout(1300); dit(p.e.demandes === d + 1, nom + ' : 3 appuis, une seule demande'); dit(/Reçu à \d/.test(await bulle()), nom + ' : heure reçue affichée');
    p.e.attente = 0; p.e.cours = null; await p.waitForTimeout(3500); await p.click('[data-act=actualiser]'); await p.waitForTimeout(700); t = await p.textContent('.cours3d.grand');
    dit(/Anciens cours gardés/.test(await bulle()) && /Hors ligne/.test(t) && /ancienne donnée/.test(t) && /3.647/.test(t) && !/—/.test(t), nom + ' : panne, anciens cours gardés et signalés'); await p.cap('horsligne-' + nom, '.cours-recu');
    await p.va('main'); dit(/Hors ligne/.test(await p.textContent('.cours3d')) && /Or/.test(await p.textContent('.cours3d')), nom + ' : accueil hors ligne, or et Brent gardés'); await p.cap('accueil-horsligne-' + nom);
    p.e.cours = Object.assign(bon(), { or: { v: 0, pct: 0, t: N } }); await p.va('marches'); await p.waitForTimeout(3500); await p.click('[data-act=actualiser]'); await p.waitForTimeout(700); t = await p.textContent('.cours3d.grand');
    dit(/3.647/.test(t) && /ancienne donnée/.test(t) && !/Hors ligne/.test(t), nom + ' : or à 0 refusé, ancien gardé'); dit(!p.er.length, nom + ' : aucune erreur ' + p.er.join('|')); await p.context().close();
  }
  /* 2. geste tirer vers le bas */
  if (fait(2)) { const p = await app(); await p.va('marches'); const cdp = await p.context().newCDPSession(p), d = p.e.demandes; p.e.attente = 600;
    const tirer = async () => { await cdp.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [{ x: 60, y: 45 }] }); for (let y = 60; y <= 240; y += 15) { await cdp.send('Input.dispatchTouchEvent', { type: 'touchMove', touchPoints: [{ x: 60, y }] }); await dors(12); } await cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] }); };
    await tirer(); await tirer(); await p.waitForTimeout(900); dit(p.e.demandes === d + 1, 'tirer deux fois de suite : une seule demande (' + (p.e.demandes - d) + ')'); await p.context().close(); }
  if (fait(2)) { const p = await app({ l: 375 }); p.e.cours = null; await p.evaluate(() => 0); await p.va('marches'); await p.click('[data-act=actualiser]'); await p.waitForTimeout(500); await p.cap('petit-finances', '.cours-recu'); await p.waitForTimeout(3500); await p.va('main'); await p.cap('petit-accueil'); await p.context().close(); }
  /* 3. clé d'envoi changée : rien d'automatique, un bouton */
  if (fait(3)) { const p = await app({ notif: true }); dit(!/clé|n’arrivent plus/.test(await p.txt()), 'même clé : aucun message'); await p.context().close();
    const q = await app({ notif: true }); await q.evaluate(() => 0); q.e.cle = K2; await q.reload(); await q.waitForTimeout(1500);
    dit(/n’arrivent plus sur cet appareil/.test(await q.txt()) && await q.evaluate(() => window.push.length) === 0, 'clé changée : prévenu, abonnement intact'); await q.cap('renouveler');
    await q.click('[data-act=renouvelernotif]'); await q.waitForTimeout(800); dit(await q.evaluate(() => window.push.join()) === 'retire,abonne' && !/n’arrivent plus/.test(await q.txt()), 'un appui : ancien abonnement retiré, nouveau fait'); dit(await q.evaluate(() => JSON.parse(localStorage.getItem('mes-comprimes-v1')).notif.k) === K2 && q.e.posts > 0, 'nouvel abonnement envoyé au facteur'); dit(!q.er.length, 'aucune erreur ' + q.er.join('|')); await q.context().close(); }
  /* 4. EPUB : bon, abîmés, lecteur, puis service worker (mise à jour + hors ligne) */
  if (fait(4)) { const p = await app({ sw: true }); await p.evaluate(() => navigator.serviceWorker.ready); await p.reload(); await p.waitForTimeout(1500); await p.va('livres');
    await p.addScriptTag({ url: 'vendor/livres/' + fs.readdirSync(path.join(R, 'vendor/livres')).find((f) => /jszip.*js$/i.test(f)) });
    const epub = Buffer.from(await p.evaluate(async () => { const z = new JSZip(); z.file('mimetype', 'application/epub+zip'); z.file('META-INF/container.xml', '<?xml version="1.0"?><container version="1.0" xmlns="urn:oasis:names:tc:opendocument:xmlns:container"><rootfiles><rootfile full-path="c.opf" media-type="application/oebps-package+xml"/></rootfiles></container>');
      z.file('c.opf', '<?xml version="1.0"?><package xmlns="http://www.idpf.org/2007/opf" version="2.0" unique-identifier="i"><metadata xmlns:dc="http://purl.org/dc/elements/1.1/"><dc:title>Livre essai</dc:title><dc:creator>Auteur essai</dc:creator><dc:identifier id="i">x</dc:identifier><dc:language>fr</dc:language></metadata><manifest><item id="a" href="a.xhtml" media-type="application/xhtml+xml"/><item id="n" href="n.ncx" media-type="application/x-dtbncx+xml"/></manifest><spine toc="n"><itemref idref="a"/></spine></package>');
      z.file('n.ncx', '<?xml version="1.0"?><ncx xmlns="http://www.daisy.org/z3986/2005/ncx/" version="2005-1"><navMap><navPoint id="1" playOrder="1"><navLabel><text>Un</text></navLabel><content src="a.xhtml"/></navPoint></navMap></ncx>'); z.file('a.xhtml', '<html xmlns="http://www.w3.org/1999/xhtml"><head><title>Un</title></head><body><p>Bonjour le livre.</p></body></html>'); return z.generateAsync({ type: 'base64' }); }), 'base64');
    const f = (name, buffer) => ({ name, mimeType: 'application/epub+zip', buffer });
    const champ = p.locator('input[type=file][accept*=epub]').first(); await champ.setInputFiles([f('casse.epub', Buffer.from('PK pas un livre')), f('coupe.epub', epub.subarray(0, epub.length >> 1)), f('bon.epub', epub)]); await p.waitForTimeout(2500);
    const l = await p.evaluate(() => JSON.parse(localStorage.getItem('mes-comprimes-v1')).livres || []); dit(l.length === 1 && l[0].titre === 'Livre essai' && l[0].auteur === 'Auteur essai', '2 EPUB abîmés refusés, le bon importé (' + l.map((x) => x.titre) + ')'); await p.cap('livres');
    const cles = () => p.evaluate(() => new Promise((o) => { const r = indexedDB.open('bless-sons'); r.onsuccess = () => { const d = r.result, s = d.objectStoreNames[0], q = d.transaction(s).objectStore(s).getAllKeys(); q.onsuccess = () => o(q.result.filter((k) => /^livre:/.test(k)).length); }; })); dit(await cles() === 1, 'aucun fichier abîmé gardé');
    version = 'mc-99'; const url0 = await p.evaluate(() => { window.temoin = 1; return navigator.serviceWorker.getRegistration().then((r) => r.update()).then(() => 1); }); await p.waitForTimeout(3000); await p.va('main');
    dit(url0 && await p.evaluate(() => window.temoin) === 1 && /Nouvelle version prête/.test(await p.txt()), 'nouvelle version : annoncée, page pas rechargée toute seule'); await p.cap('nouvelle-version');
    await p.click('[data-act=majapp]'); await p.waitForTimeout(3000); dit(await p.evaluate(() => window.temoin) === undefined, '« Actualiser » : page rechargée'); const ks = await p.evaluate(() => caches.keys()); dit(ks.includes('mc-99') && ks.filter((k) => /^mc-/.test(k)).length === 1 && ks.includes('bless-outils-livres-1'), 'vieux cache effacé, outils des livres gardés'); dit(!/Nouvelle version prête/.test(await p.txt()), 'le bandeau disparaît');
    await p.context().setOffline(true); await p.reload(); await p.waitForTimeout(1500); await p.va('livres'); await p.locator('.livre, [data-act*=livre][data-arg^=l], [data-act=lvouvrir]').first().click(); await p.waitForTimeout(2500);
    dit(p.frames().length > 1 && (await Promise.all(p.frames().map((x) => x.textContent('body').catch(() => '')))).some((x) => /Bonjour le livre/.test(x)), 'hors ligne après mise à jour : le livre s’ouvre'); if (out) await p.screenshot({ path: out + '/livre-horsligne.png' }); dit(!p.er.length, 'aucune erreur ' + p.er.join('|')); }
  await b.close(); console.log(ko ? ko + ' raté(s)' : 'tout est bon'); process.exit(ko ? 1 : 0);
})().catch((e) => { console.log('ARRET', e.message.slice(0, 600)); process.exit(1); });
