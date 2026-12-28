/* node tests/news.js [dossier images] : bouton « Actualiser » des news d'une valeur, fausses données, aucun appel extérieur. */
const { chromium } = require('playwright'), http = require('http'), fs = require('fs'), path = require('path');
const R = path.join(__dirname, '..'), out = process.argv[2], U = 'http://localhost:8891', N = Date.parse('2026-12-28T10:00:00Z'), J = 86400000;
const T = { html: 'text/html', js: 'text/javascript', css: 'text/css', png: 'image/png', jpg: 'image/jpeg', woff2: 'font/woff2' };
http.createServer((q, r) => { const u = q.url.split('?')[0], p = path.join(R, u === '/' ? 'index.html' : u); if (!fs.existsSync(p)) return r.writeHead(404).end(); r.writeHead(200, { 'content-type': T[p.split('.').pop()] || 'text/plain' }); r.end(fs.readFileSync(p)); }).listen(8891);
let ko = 0; const dit = (ok, t) => { console.log((ok ? 'OK   ' : 'RATE ') + t); if (!ok) ko++; };
const x = (titre, source, d, o) => Object.assign({ titre, source, d, langue: 'fr', type: 'presse', lien: 'https://exemple.ma/' + encodeURIComponent(titre.slice(0, 20)) }, o);
const L = [x('TGCC : émission obligataire par placement privé', 'Médias24', N - 4 * J, { type: 'officiel' }), x('TGCC Middle East en passe de décrocher un marché de 4 milliards de dirhams à Riyad', 'Boursenews', N - 7 * J), x('TGCC : un article dont la source ne donne pas la date', 'boursenews', 0)];
const rep = (l, o) => Object.assign({ at: N - 25 * 60000, nom: 'TGCC', mois: 12, liste: l, sources: { 'Bing News FR': 9, Boursenews: 100 } }, o);
(async () => {
  const b = await chromium.launch();
  for (const [nom, vue] of [['iphone', { width: 390, height: 844 }], ['petit', { width: 320, height: 640 }], ['ordinateur', { width: 1280, height: 850 }]]) {
    const c = await b.newContext({ viewport: vue, deviceScaleFactor: 2, locale: 'fr-FR', timezoneId: 'UTC', serviceWorkers: 'block' }); await c.clock.setFixedTime(new Date(N));
    await c.addInitScript(() => { Object.defineProperty(navigator, 'standalone', { get: () => true }); if (!localStorage.getItem('mes-comprimes-v1')) localStorage.setItem('mes-comprimes-v1', JSON.stringify({ v: 1, meds: [{ id: 'm1', name: 'M', removed: null, doses: [{ from: '2026-12-14', matin: 1, midi: 1, soir: 1 }] }], entries: [], tasks: [], nextId: 4, firstDay: '2026-12-28', lastPress: [], show: { masi: true, or: true, brent: true }, marches: true, ville: 'Sefrou', geo: false, morning: '2026-12-28', evening: '2026-12-28', docs: [], sauve: { at: Date.parse('2026-12-28') }, seen: { ayah: [], mot: [], avis: [] }, photo: { day: null, index: 0, used: [], ordre: ['b:1'] }, notif: { on: true, id: 'i', cle: 'c', graine: 1, at: 0, choix: {} } })); });
    let r = rep(L), attente = 0; const urls = [];
    await c.route('**/*', async (q) => { const u = q.request().url(); if (u.startsWith(U)) return q.continue(); if (!u.includes('bless-facteur')) return q.abort(); if (!/\/news\?/.test(u)) return q.fulfill({ json: { ok: true } }); urls.push(u); await new Promise((o) => setTimeout(o, attente)); return r ? q.fulfill({ json: r, headers: { 'access-control-allow-origin': '*' } }) : q.abort(); });
    const p = await c.newPage(), er = []; p.on('pageerror', (e) => { if (!/localStorage|sandbox/.test(e.message)) er.push(e.message); }); p.setDefaultTimeout(5000); await p.goto(U); await p.waitForTimeout(1200);
    const va = () => p.evaluate(() => { const y = document.createElement('button'); y.dataset.act = 'news'; y.dataset.arg = 'TGCC'; document.querySelector('#app').append(y); y.click(); });
    const cap = async (n) => { dit(await p.evaluate(() => document.documentElement.scrollWidth <= innerWidth), nom + ' ' + n + ' : rien ne déborde'); if (out) await p.screenshot({ path: `${out}/${nom}-${n}.png` }); };
    const barre = () => p.textContent('.news-barre'), clic = () => p.click('[data-act=newsfrais]');
    await va(); await p.waitForTimeout(500); let t = await barre();
    dit(/La plus récente : il y a 4 jours/.test(t) && /Cherchées à 09:35/.test(t), nom + ' : âge et heure de recherche'); dit(!/frais=1/.test(urls[0]), nom + ' : ouverture sans forcer'); await cap('1-avant');
    attente = 900; r = rep([x('TGCC décroche un nouveau contrat à Casablanca', 'Boursenews', N - 3600000)].concat(L), { at: N }); const d = urls.length;
    await clic(); await p.evaluate(() => { const z = document.querySelector('[data-act=newsfrais]'); z.click(); z.click(); }); await p.waitForTimeout(200); dit(/Recherche en cours/.test(await barre()), nom + ' : recherche en cours'); await cap('2-pendant');
    await p.waitForTimeout(1200); t = await barre(); dit(urls.length === d + 1 && /frais=1/.test(urls[d]), nom + ' : 3 appuis, une seule demande forcée'); dit(/1 nouvelle news/.test(t) && await p.locator('.tag.neuf').count() === 1, nom + ' : nouvelle news marquée'); await cap('3-apres');
    attente = 0; await clic(); await p.waitForTimeout(400); dit(/Rien de nouveau/.test(await barre()) && await p.locator('.tag.neuf').count() === 0, nom + ' : rien de nouveau');
    r = null; await clic(); await p.waitForTimeout(400); dit(/Pas de réponse/.test(await barre()) && await p.locator('.nouv').count() === 4, nom + ' : panne, anciennes news gardées');
    r = rep(L, { sources: { A: 'erreur 503', B: 'erreur' } }); await clic(); await p.waitForTimeout(400); dit(/Pas de réponse/.test(await barre()), nom + ' : toutes les sources muettes, dit clairement');
    dit(/date inconnue/.test(await p.textContent('.nouv:last-child')), nom + ' : date inconnue en bas'); dit(!er.length, nom + ' : aucune erreur ' + er.join('|')); await c.close();
  }
  await b.close(); console.log(ko ? ko + ' raté(s)' : 'tout est bon'); process.exit(ko ? 1 : 0);
})().catch((e) => { console.log('ARRET', e.message.slice(0, 500)); process.exit(1); });
