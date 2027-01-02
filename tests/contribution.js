/* node tests/contribution.js [dossier images] : page Portefeuille, contribution de chaque valeur (faux portefeuille). */
const { chromium } = require('playwright'), http = require('http'), fs = require('fs'), path = require('path'), assert = require('assert');
const R = path.join(__dirname, '..'), out = process.argv[2], U = 'http://localhost:8899', N = Date.parse('2026-12-28T11:00:00Z');
const T = { html: 'text/html', js: 'text/javascript', css: 'text/css', png: 'image/png', jpg: 'image/jpeg', webp: 'image/webp', woff2: 'font/woff2' };
const s = http.createServer((q, r) => { const u = q.url.split('?')[0], p = path.join(R, u === '/' ? 'index.html' : u); if (!fs.existsSync(p)) return r.writeHead(404).end(); r.writeHead(200, { 'content-type': T[p.split('.').pop()] || 'text/plain' }); r.end(fs.readFileSync(p)); }).listen(8899);
const mk = (p, nom, l) => { let v = 0, ve = 0, a = 0; const titres = l.map(([n, q, prmp, c, x, f]) => { v += q * c; ve += q * c / (1 + x / 100); a += q * prmp; return { n, q, prmp, c, v: x, fonds: !!f }; }); return { p, nom, at: N, v, jour: v - ve, pct: (v - ve) / ve * 100, achat: a, latent: v - a, pctTotal: (v - a) / a * 100, manque: [], vl: {}, titres, releve: '2026-12-16' }; };
const pfs = [mk(1, 'Z', [['TGCC', 20, 700, 850, 2.4], ['AKDITAL', 10, 1200, 1100, 1.9], ['ITISSALAT AL-MAGHRIB', 50, 110, 104, -0.6], ['CIH', 20, 380, 400, -1.1], ['SODEP MARSA MAROC', 8, 700, 820, 0], ['ATTIJARI GOLD', 5, 2000, 2360, 0, 1]]), mk(2, 'M', [['SGTM', 10, 420, 500, 1.2]]), mk(3, 'T', [['SGTM', 5, 400, 500, 1.2]])];
const num = (t) => +t.replace('−', '-').replace(/[^\d,-]/g, '').replace(',', '.');
(async () => {
  const b = await chromium.launch();
  for (const l of [390, 320]) {
    const c = await b.newContext({ viewport: { width: l, height: 844 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true, locale: 'fr-FR', timezoneId: 'UTC', serviceWorkers: 'block' });
    await c.clock.setFixedTime(new Date(N));
    await c.addInitScript((x) => { Object.defineProperty(navigator, 'standalone', { get: () => true }); localStorage.setItem('bless-pf', JSON.stringify(x)); localStorage.setItem('bless-cote', JSON.stringify({ at: x.recu, source: 'essai', valeurs: x.pfs[0].titres.slice(0, 5).concat([{ n: 'WATEC', c: 120, v: 1.5 }, { n: 'M2M Group', c: 500, v: -2 }]).map((t) => ({ n: t.n, c: t.c, v: t.v, vol: 120000, q: 300, st: 'T' })) }));
      localStorage.setItem('mes-comprimes-v1', JSON.stringify({ v: 1, meds: [], entries: [], tasks: [], nextId: 4, firstDay: '2026-12-28', lastPress: [], show: { masi: true, or: true, brent: true }, marches: true, ville: 'Sefrou', geo: false, morning: '2026-12-28', evening: '2026-12-28', docs: [], sauve: { at: Date.parse('2026-12-28') }, seen: { ayah: [], mot: [], avis: [] }, photo: { day: null, index: 0, used: [], ordre: ['b:1'] } })); }, { pfs, recu: N });
    await c.route('**/*', (r) => r.request().url().startsWith(U) ? r.continue() : /symbol-logo.*(akdital|total|cih)/.test(r.request().url()) ? r.fulfill({ contentType: 'image/svg+xml', body: '<svg xmlns="http://www.w3.org/2000/svg" width="18" height="18"><path fill="#c2185b" d="M0 0h18v18H0z"/><path d="M4 9h10v3H4z" fill="#fff"/></svg>' }) : r.abort());
    const p = await c.newPage(), er = []; p.on('pageerror', (x) => { if (!/localStorage|sandbox/.test(x.message)) er.push(x.message); }); await p.goto(U); await p.waitForTimeout(1500);
    /* Accueil : bouton de la cote et deux ronds, sous les portefeuilles, chacun ouvre son écran. */
    const y = async (q) => (await p.locator(q).boundingBox()).y;
    assert(await y('.pf') < await y('.cote-mini') && await y('.cote-mini') < await y('.ronds-mini'));
    if (out) await p.screenshot({ path: out + '/accueil-' + l + '.png' });
    /* Avec le petit lecteur : tout passe sur une ligne, et le reste de l'accueil ne descend pas. */
    const mini = await p.evaluate(() => { const h = () => document.querySelector('.raccourcis').getBoundingClientRect().top, a = h(), d = document.createElement('div'); d.className = 'mini-son'; d.innerHTML = '<button class="mini-haut"><span class="mini-img">♪</span><span class="mini-txt"><b>Essai</b></span></button><div class="mini-b"><button class="grand">▶</button></div>'; document.querySelector('.acces-marche').after(d); const b = h(), x = document.querySelector('.acces-marche').getBoundingClientRect().height; window.otermini = () => d.remove(); return [a, b, x]; });
    if (out) await p.screenshot({ path: out + '/mini-' + l + '.png' });
    await p.evaluate(() => window.otermini()); assert(mini[1] - mini[0] <= 1 && mini[2] < 45, 'mini lecteur ' + l + ' ' + mini);
    for (const [arg, titre] of [['cote', 'Toutes les valeurs'], ['matieres', 'Matières premières'], ['calendrier', 'Calendrier']]) { await p.click(arg === 'cote' ? '.cote-mini' : 'header [data-arg=' + arg + ']'); await p.waitForTimeout(200); assert((await p.textContent('h1')).includes(titre), arg); if (arg === 'cote') assert.deepEqual((await p.locator('.cote .titre-d small:not(.vol)').allTextContents()).slice(0, 2), ['▲ 2,40 %', '▲ 1,90 %']); if (out && arg === 'cote') await p.screenshot({ path: out + '/cote-' + l + '.png' }); await p.click('[data-act=retour]'); await p.waitForTimeout(200); }
    await p.evaluate(() => { const x = document.createElement('button'); x.dataset.act = 'voir'; x.dataset.arg = 'pf'; document.querySelector('#app').append(x); x.click(); });
    assert.equal(await p.locator('.contrib .ct').count(), 0, 'contribution fermée au départ');
    assert.equal(await p.locator('.mes-titres .sigle').count(), 6);
    assert(/850,00/.test(await p.textContent('.mes-titres .titre:has-text("TGCC") .cours-vif')));
    assert.equal(await p.locator('.mes-titres .ct-coin').count(), 4); // pas de barre pour un titre sans effet
    assert.equal(await p.evaluate(() => [...document.querySelectorAll('.mes-titres .titre')].filter((t) => { const a = t.querySelector('.titre-d').getBoundingClientRect(), g = [...t.querySelectorAll('.titre-g > *')].some((x) => { const r = document.createRange(); r.selectNodeContents(x); return r.getBoundingClientRect().right > a.left + 1 && getComputedStyle(x).overflow !== 'hidden'; }); return g; }).length), 0, 'texte sous la contribution ' + l);
    if (out) await p.screenshot({ path: out + '/ferme-' + l + '.png', fullPage: true });
    await p.click('.contrib-tete');
    for (const mode of ['jour', 'achat']) {
      await p.click('[data-arg=' + mode + '][data-act=pfcontrib]'); await p.waitForTimeout(300);
      const v = (await p.locator('.contrib .ct b').allTextContents()).map(num), tot = v.pop(), somme = v.reduce((a, x) => a + x, 0);
      assert(Math.abs(somme - tot) < 0.005 * (v.length + 1) + 1e-9, mode + ' : somme ' + somme + ' / total ' + tot); assert.deepEqual(v, v.slice().sort((a, b) => b - a));
      const w = pfs[0]; assert(Math.abs(tot - (mode === 'jour' ? w.pct : w.pctTotal)) < 0.006);
      if (mode === 'jour') assert(/Sans effet : SODEP MARSA MAROC, ATTIJARI GOLD/.test(await p.textContent('.contrib')));
      assert(await p.evaluate(() => document.documentElement.scrollWidth <= innerWidth), 'déborde ' + l);
      if (out) await p.locator('.contrib').screenshot({ path: out + '/' + mode + '-' + l + '.png' });
    }
    await p.click('[data-arg=jour][data-act=pfcontrib]'); if (out) { await p.evaluate(() => scrollTo(0, 0)); await p.screenshot({ path: out + '/page-' + l + '.png' }); }
    await p.click('[data-act=pfchoix][data-arg="2"]'); assert.equal(await p.locator('.contrib .ct').count(), 2);
    assert.deepEqual(er, []); await c.close();
  }
  await b.close(); s.close(); console.log('OK');
})().catch((e) => { console.error(e); process.exit(1); });
