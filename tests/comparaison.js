/* node tests/comparaison.js [dossier images] : bloc « Comparé au MASI à parts égales » (faux chiffres). */
const { chromium } = require('playwright'), http = require('http'), fs = require('fs'), path = require('path'), assert = require('assert');
const R = path.join(__dirname, '..'), out = process.argv[2], U = 'http://localhost:8898', N = Date.parse('2027-01-02T11:00:00Z');
const T = { html: 'text/html', js: 'text/javascript', css: 'text/css', png: 'image/png', jpg: 'image/jpeg', webp: 'image/webp', woff2: 'font/woff2' };
const s = http.createServer((q, r) => { const u = q.url.split('?')[0], p = path.join(R, u === '/' ? 'index.html' : u); if (!fs.existsSync(p)) return r.writeHead(404).end(); r.writeHead(200, { 'content-type': T[p.split('.').pop()] || 'text/plain' }); r.end(fs.readFileSync(p)); }).listen(8898);
const mk = (p, nom, cmp) => ({ p, nom, at: N, v: 17000, jour: 100, pct: 0.6, achat: 14000, latent: 3000, pctTotal: 21.4, manque: [], vl: {}, titres: [{ n: 'TGCC', q: 20, prmp: 700, c: 850, v: 0.6 }], releve: '2026-12-16', cmp });
const c0 = { dep: '2025-03-03', maj: '2026-12-31' };
const pfs = [mk(1, 'Z', { ...c0, reel: 3.2, net: 1.1, egal: 12.4 }), mk(2, 'M', { ...c0, reel: 8.04, net: 8.04, egal: 8.1 }), mk(3, 'T', { ...c0, reel: 5, net: 5, egal: -4 }), mk(4, 'X', undefined)];
(async () => {
  const b = await chromium.launch();
  for (const l of [390, 320]) {
    const c = await b.newContext({ viewport: { width: l, height: 844 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true, locale: 'fr-FR', timezoneId: 'UTC', serviceWorkers: 'block' });
    await c.clock.setFixedTime(new Date(N));
    await c.addInitScript((x) => { Object.defineProperty(navigator, 'standalone', { get: () => true }); localStorage.setItem('bless-pf', JSON.stringify(x));
      localStorage.setItem('mes-comprimes-v1', JSON.stringify({ v: 1, meds: [], entries: [], tasks: [], nextId: 4, firstDay: '2026-12-28', lastPress: [], show: { masi: true, or: true, brent: true }, marches: true, ville: 'Sefrou', geo: false, morning: '2027-01-02', evening: '2027-01-02', docs: [], sauve: { at: x.recu }, seen: { ayah: [], mot: [], avis: [] }, photo: { day: null, index: 0, used: [], ordre: ['b:1'] } })); }, { pfs, recu: N });
    await c.route('**/*', (r) => r.request().url().startsWith(U) ? r.continue() : r.abort());
    const p = await c.newPage(), er = []; p.on('pageerror', (x) => { if (!/localStorage|sandbox/.test(x.message)) er.push(x.message); }); await p.goto(U); await p.waitForTimeout(1200);
    await p.evaluate(() => { const x = document.createElement('button'); x.dataset.act = 'voir'; x.dataset.arg = 'pf'; document.querySelector('#app').append(x); x.click(); });
    assert.equal(await p.locator('.compare').count(), 1); assert.equal(await p.locator('.compare .ct').count(), 0, 'fermé au départ');
    await p.click('[data-act=pfcmpvoir]');
    const t = async () => (await p.textContent('.compare')).replace(/\s/g, ' ');
    let x = await t(); assert(/Les parts égales gagnent de 9,2 points/.test(x) && /\+3,2 %/.test(x) && /\+12,4 %/.test(x) && /ventes : \+1,1 %/.test(x), x);
    assert(await p.evaluate(() => document.documentElement.scrollWidth <= innerWidth), 'déborde ' + l);
    if (out) await p.locator('.compare').screenshot({ path: out + '/cmp-' + l + '.png' });
    await p.click('[data-act=pfchoix][data-arg="2"]'); assert(/Presque à égalité/.test(await t()));
    await p.click('[data-act=pfchoix][data-arg="3"]'); x = await t(); assert(/Ton portefeuille gagne de 9,0 points/.test(x) && /−4,0 %/.test(x), x);
    await p.click('[data-act=pfchoix][data-arg="4"]'); assert.equal(await p.locator('.compare').count(), 0, 'rien si le facteur ne donne pas la comparaison');
    assert.deepEqual(er, []); await c.close();
  }
  await b.close(); s.close(); console.log('comparaison : tout est bon');
})().catch((e) => { console.error(e); process.exit(1); });
