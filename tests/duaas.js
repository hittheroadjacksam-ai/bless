/* node tests/duaas.js [dossier images] : ayahs et duaas, dans les notifications et dans l'onglet Duaas. Aucun appel vers l'extérieur. */
const { chromium } = require('playwright'), http = require('http'), fs = require('fs'), path = require('path');
const R = path.join(__dirname, '..'), out = process.argv[2], PORT = 8893, N = Date.parse('2027-01-02T01:30:00Z');
const T = { html: 'text/html', js: 'text/javascript', css: 'text/css', woff2: 'font/woff2', json: 'application/json', webmanifest: 'application/json', png: 'image/png', jpg: 'image/jpeg', webp: 'image/webp' };
const srv = http.createServer((q, r) => { const u = q.url.split('?')[0], p = path.join(R, u === '/' ? 'index.html' : u); if (!fs.existsSync(p)) return r.writeHead(404).end(); r.writeHead(200, { 'content-type': T[p.split('.').pop()] || 'text/plain' }); r.end(fs.readFileSync(p)); }).listen(PORT);
let ko = 0; const dit = (ok, t) => { console.log((ok ? 'OK   ' : 'RATE ') + t); if (!ok) ko++; };
(async () => {
  const b = await chromium.launch(), c = await b.newContext({ viewport: { width: 375, height: 812 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true, locale: 'fr-FR', timezoneId: 'UTC' });
  await c.clock.setFixedTime(new Date(N));
  await c.addInitScript(() => {
    Object.defineProperty(navigator, 'standalone', { get: () => true });
    if (!localStorage.getItem('mes-comprimes-v1')) localStorage.setItem('mes-comprimes-v1', JSON.stringify({ v: 1, meds: [], entries: [], tasks: [], nextId: 4, firstDay: '2026-12-28', lastPress: [], show: {}, ville: 'Sefrou', geo: false, morning: '2027-01-02', evening: '2027-01-02', seen: { ayah: [], mot: [], avis: [] },
      notif: { on: true, id: 'x', cle: 'y', graine: 41, mc26: true, choix: { salat: true, medoc: false, ayah: true, mot: true } } }));
  });
  await c.route('**/*', (r) => r.request().url().startsWith('http://localhost:' + PORT) ? r.continue() : r.abort());
  const p = await c.newPage(), er = []; p.setDefaultTimeout(5000); p.on('pageerror', (x) => { if (!/localStorage|sandbox/.test(x.message)) er.push(x.message); });
  const photo = async (n) => { if (out) await p.screenshot({ path: path.join(out, n + '.png') }); };
  await p.goto('http://localhost:' + PORT + '/'); await p.waitForTimeout(900);
  const s = await p.evaluate((N) => {
    const f = window.BLESS_ESSAI.aEnvoyer, sept = f(new Date(N)), D = window.DATA, vus = {};
    for (let k = 0; k < 130; k++) f(new Date(N + k * 864e5)).filter((x) => /^(ayah|duaa):/.test(x.tag)).forEach((x) => { const h = x.tag.slice(0, 4) + new Date(x.t).getUTCHours() + new Date(x.t).getUTCMinutes(); (vus[h] = vus[h] || {})[x.tag + '@' + x.t] = x; });
    const long = Object.values(vus).flatMap((o) => Object.values(o));
    const dist = (h, n) => { const l = Object.values(vus[h]).sort((a, b) => a.t - b.t).slice(0, n).map((x) => x.tag); return new Set(l).size; };
    const plat = (t) => t.replace(/\u08f0/g, '\u064b').replace(/\u08f1/g, '\u064c').replace(/\u08f2/g, '\u064d');
    return { heures: Object.keys(vus).sort(), nb: sept.filter((x) => /^duaa:/.test(x.tag)).length, max: Math.max(...long.map((x) => x.texte.length)), titre: Math.max(...long.map((x) => x.titre.length)),
      entier: long.every((x) => { const o = (x.tag.startsWith('a') ? D.ayahs : D.duaas)[+x.tag.slice(5)]; return x.texte.startsWith(plat(o.ar) + '\n') && (x.titre + x.texte).includes(o.ref); }),
      poids: new Blob([JSON.stringify(sept)]).size, n: sept.length, ayahs: [dist('ayah80', D.ayahs.length), D.ayahs.length],
      m: [dist('duaa70', D.duaas.filter((x) => x.m === 'm').length), D.duaas.filter((x) => x.m === 'm').length], s: [dist('duaa1930', D.duaas.filter((x) => x.m === 's').length), D.duaas.filter((x) => x.m === 's').length],
      stable: JSON.stringify(f(new Date(N)).filter((x) => x.tag.startsWith('duaa')).slice(2, 4)) === JSON.stringify(f(new Date(N + 864e5)).filter((x) => x.tag.startsWith('duaa')).slice(0, 2)),
      choix: JSON.parse(localStorage.getItem('mes-comprimes-v1')).notif.choix, long: long.sort((a, b) => b.texte.length - a.texte.length)[0], ex: sept.filter((x) => x.tag.startsWith('duaa')).slice(0, 2) };
  }, N);
  console.log(JSON.stringify({ ...s, long: s.long.tag }, null, 1));
  dit(s.nb === 14 && s.heures.join() === 'ayah80,duaa1930,duaa70', 'deux duaas par jour, 7 h et 19 h 30, ayah à 8 h');
  dit(s.max <= 600 && s.titre <= 120 && s.n <= 400 && s.poids < 55000, 'longueurs acceptées par le facteur');
  dit(s.entier, 'arabe entier et source dans chaque notification');
  dit(s.ayahs[0] === s.ayahs[1] && s.m[0] === s.m[1] && s.s[0] === s.s[1], 'tout passe avant qu’un seul revienne');
  dit(s.stable, 'la duaa de demain ne change pas quand demain arrive');
  await p.evaluate(() => { const x = document.createElement('button'); x.dataset.act = 'voirduaas'; x.id = 'zz'; document.querySelector('.ecran').append(x); x.click(); }); await p.waitForTimeout(400);
  dit(await p.locator('details.duaa').count() === s.m[1] + s.s[1], 'toutes les duaas dans l’onglet');
  dit(await p.evaluate(() => document.documentElement.scrollWidth <= innerWidth && [...document.querySelectorAll('.coran-onglets .choix')].every((e) => e.getBoundingClientRect().right <= innerWidth)), 'rien ne dépasse de l’écran');
  await p.locator('details.duaa summary').first().click(); await p.waitForTimeout(200); await photo('onglet');
  for (const [nom, tag] of [['duaa', s.long.tag.startsWith('d') ? s.long.tag : 'duaa:0'], ['ayah', 'ayah:60']]) {
    await p.evaluate((t) => window.BLESS_ESSAI.voirNotif && window.BLESS_ESSAI.voirNotif({ id: 1, at: Date.now(), titre: 'Titre', texte: 'x', tag: t }), tag);
    await p.waitForTimeout(300); await photo('notif-' + nom);
    const ar = await p.evaluate((t) => { const o = (t.startsWith('a') ? window.DATA.ayahs : window.DATA.duaas)[+t.slice(5)], e = document.querySelector('#notif-plein .arabe'); return !!e && e.textContent === o.ar; }, tag);
    dit(ar, nom + ' : texte entier quand on touche la notification');
    await p.click('#notif-plein [data-np="aller"]'); await p.waitForTimeout(400); await photo('ouvert-' + nom);
    dit(await p.evaluate((t) => t.startsWith('a') ? document.querySelector('.matin .arabe').textContent === window.DATA.ayahs[+t.slice(5)].ar : document.getElementById('duaa-' + t.slice(5)).open, tag), nom + ' : le bouton ouvre la bonne');
  }
  dit(!er.length, 'aucune erreur ' + er.join(' | '));
  await b.close(); srv.close(); process.exit(ko ? 1 : 0);
})();
