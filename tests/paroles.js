/* node tests/paroles.js <dossier de l app> <dossier des images>. LRCLIB et le facteur sont imités ; les paroles sont inventées. */
const { chromium } = require('playwright'), fs = require('fs'), http = require('http'), path = require('path');
const root = process.argv[2], out = process.argv[3], T = { html: 'text/html', js: 'text/javascript', css: 'text/css', png: 'image/png', jpg: 'image/jpeg', json: 'application/json', woff2: 'font/woff2' };
const srv = http.createServer((q, r) => {
  const u = q.url.split('?')[0], p = path.join(root, u === '/' ? 'index.html' : u);
  if (!fs.existsSync(p)) return r.writeHead(404).end();
  r.writeHead(200, { 'content-type': T[p.split('.').pop()] || 'text/plain' }); r.end(fs.readFileSync(p));
}).listen(8768);
const V = ['morning river carries every lantern home', 'seven quiet windows open over town', 'paper boats are sailing under silver rain', 'grandmother counts the stones along the wall', 'summer leaves a letter folded in the grass', 'nobody told the garden winter was near', 'copper bells are ringing down the narrow street', 'children draw a compass out of yellow chalk', 'harbour lights keep turning till the fishermen return', 'someone hums a waltz behind the kitchen door', 'feathers fall like answers on the wooden floor', 'tomorrow brings the ladder and the orange tree'];
const F = ['broken engine sleeping near the factory gate', 'ticket number ninety for the evening train', 'marble statues argue in the empty square', 'velvet curtains hiding all the summer dust'];
const deux = (n) => String(n).padStart(2, '0');
const lrc = (l) => l.map((x, i) => { const t = 6 + i * 9; return '[' + deux(Math.floor(t / 60)) + ':' + deux(t % 60) + '.00] ' + x; }).join('\n');
const fiche = (id, t, a, d, l) => ({ id, trackName: t, artistName: a, albumName: '', duration: d, instrumental: false, plainLyrics: l.join('\n'), syncedLyrics: lrc(l) });
function wav(sec) {
  const hz = 8000, n = sec * hz, b = Buffer.alloc(44 + n * 2);
  b.write('RIFF'); b.writeUInt32LE(36 + n * 2, 4); b.write('WAVEfmt ', 8); b.writeUInt32LE(16, 16); b.writeUInt16LE(1, 20); b.writeUInt16LE(1, 22);
  b.writeUInt32LE(hz, 24); b.writeUInt32LE(hz * 2, 28); b.writeUInt16LE(2, 32); b.writeUInt16LE(16, 34); b.write('data', 36); b.writeUInt32LE(n * 2, 40);
  for (let i = 0; i < n; i++) b.writeInt16LE(Math.round(9000 * Math.sin(i * 0.35)), 44 + i * 2);
  return b;
}
const DEC = 2; /* le fichier démarre 2 s plus tard que le texte */
let ko = 0;
const dit = (ok, t) => { console.log((ok ? 'OK   ' : 'RATE ') + t); if (!ok) ko++; };

async function tour(b, w, h) {
  const c = await b.newContext({ viewport: { width: w, height: h }, deviceScaleFactor: 2, isMobile: true, hasTouch: true, colorScheme: 'dark', locale: 'fr-FR', serviceWorkers: 'block' });
  await c.addInitScript(() => {
    Object.defineProperty(navigator, 'standalone', { get: () => true });
    if (!location.href.includes('8768') || localStorage.getItem('mes-comprimes-v1')) return;
    const d = new Date().toISOString().slice(0, 10);
    localStorage.setItem('mes-comprimes-v1', JSON.stringify({ v: 1, meds: [], entries: [], tasks: [], nextId: 2, firstDay: '2026-12-01', lastPress: [], show: {}, ville: 'Fès', geo: false, morning: d, evening: d, docs: [], pfAcces: { id: 'essai', cle: 'essai' }, seen: { ayah: [], mot: [], avis: [] }, photo: { day: null, index: 0, used: [] }, notif: { on: false } }));
  });
  const S = { mode: 'bon', env: 0, urls: [], corps: [], t0s: [] };
  await c.route('**/*', async (r) => {
    const u = r.request().url();
    if (u.startsWith('http://localhost:8768')) return r.continue();
    if (u.includes('lrclib.net')) {
      S.urls.push(u); const q = decodeURIComponent(u);
      if (S.mode === 'panne') return r.abort();
      if (/Essai Un/i.test(q)) return r.fulfill({ json: [fiche(2, 'Essai Un', 'Autre Voix', 120, F), fiche(1, 'Essai Un', 'Artiste Un', 120, V)] });
      if (/Essai Deux/i.test(q)) return r.fulfill({ json: [fiche(3, 'Essai Deux', 'Artiste Deux', 120, F), fiche(4, 'Essai Deux (live)', 'Artiste Deux', 118, V)] });
      return r.fulfill({ json: [] });
    }
    if (u.includes('/versets')) {
      S.env++; S.corps.push({ auto: u.includes('langue=auto'), n: r.request().postData().length });
      if (S.mode === 'quota') return r.fulfill({ status: 429, json: { erreur: 'quota' } });
      if (S.mode === 'vieux') return r.fulfill({ json: { m: [] } });
      const t0 = S.t0s[(S.env - 1) % 2], m = [];
      if (S.mode === 'bon') V.forEach((x, i) => x.split(' ').forEach((mot, k) => { const t = 6 + DEC + i * 9 + k * 0.5 - t0; if (t >= 0 && t < 28) m.push([mot, t, t + 0.4]); }));
      else m.push(['zzz', 1, 2], ['la', 3, 4]);
      return r.fulfill({ json: { m, auto: true } });
    }
    return r.abort();
  });
  const p = await c.newPage(), er = [];
  p.on('pageerror', (e) => { if (!/localStorage/.test(e.message)) er.push(e.message); });
  const musique = async () => { await p.goto('http://localhost:8768/'); await p.waitForTimeout(1200); await p.click('[data-act="voir"][data-arg="musique"]'); };
  const piste = (n) => p.locator('.piste').nth(n);
  const menu = async (n) => { if (!(await piste(n).locator('.piste-menu').count())) await piste(n).locator('.piste-plus').click(); await p.waitForTimeout(150); return piste(n); };
  const fini = async () => { await p.waitForTimeout(700); await p.waitForFunction(() => !document.querySelector('.par-prog'), null, { timeout: 40000 }); await p.waitForTimeout(300); };
  await musique();
  await p.setInputFiles('#musique-fichier', [['Artiste Un - Essai Un (Official Video).wav', 120], ['Artiste Deux - Essai Deux.wav', 119], ['Piste 04.wav', 70]].map((x) => ({ name: x[0], mimeType: 'audio/wav', buffer: wav(x[1]) })));
  await p.waitForFunction(() => document.querySelectorAll('.piste').length === 3); await p.waitForTimeout(500);
  dit(S.urls.length === 0 && S.env === 0, w + ' rien n’est envoyé avant l’appui');
  S.t0s = await p.evaluate((l) => Paroles._.extraits(120, { lignes: Paroles._.lignes(l) }), lrc(V));

  /* un seul morceau, depuis le lecteur */
  await piste(0).locator('.piste-jouer').click(); await p.waitForTimeout(400);
  dit(await p.locator('[data-act="paroles"]').count() === 1, w + ' un seul bouton, pour le morceau ouvert'); await p.screenshot({ path: out + '/bouton-' + w + '.png' }); await p.click('.par-un button'); await p.waitForSelector('#par-texte', { timeout: 20000 });
  dit(/Vérifiées/.test(await p.textContent('.par-etat')), w + ' confirmé à l’écoute');
  dit(S.env === 2 && S.corps.every((x) => x.auto && x.n < 650000), w + ' deux extraits seulement (' + S.corps.map((x) => x.n).join(', ') + ' caractères)');
  const lu = await p.evaluate(() => Sons.lire('paroles:' + document.querySelector('.piste-jouer').getAttribute('data-arg')));
  dit(lu.cal.a >= 1.5 && lu.cal.a <= 2.5 && lu.choix[lu.i].id === 1, w + ' bonne fiche, décalage corrigé : ' + lu.cal.a + ' s');
  await p.evaluate(() => { const r = document.querySelector('#lect-r'); r.value = 250; r.dispatchEvent(new Event('input', { bubbles: true })); r.dispatchEvent(new Event('change', { bubbles: true })); });
  await p.waitForTimeout(1500);
  const l1 = await p.textContent('#par-texte .on'); dit(l1 === V[2], w + ' à 30 s, la bonne ligne : ' + l1);
  await p.waitForTimeout(6500);
  const l2 = await p.textContent('#par-texte .on'); dit(l2 === V[3], w + ' puis la suivante toute seule : ' + l2);
  await p.screenshot({ path: out + '/ecoute-' + w + '.png' });
  await p.click('[data-act="parolesvue"]'); dit(await p.locator('#par-texte p').count() === 12, w + ' tout le texte'); await p.click('[data-act="parolesvue"]');
  await p.click('.paroles [data-act="paroleschoix"]');
  dit(await p.locator('.par-version').count() === 2 && await p.locator('#par-titre').count() === 1, w + ' pas la bonne chanson : 2 versions, un seul formulaire');
  await p.screenshot({ path: out + '/choix-' + w + '.png', fullPage: false });
  await p.click('[data-act="paroleschoix"][data-arg=""]');


  const main = () => p.evaluate(() => Sons.lire('paroles:' + document.querySelector('.piste-jouer').getAttribute('data-arg')));
  const on = () => p.textContent('.par-lignes .on');
  const temps = async () => p.evaluate(() => Sons.etat().t);
  dit(await p.locator('.par-lien').count() === 0, w + ' calé : pas de message « pas encore calées »');
  await p.click('.par-icos [data-act="paroleschrono"]');
  dit(await p.locator('.par-lignes button').count() === 12 && await p.locator('.par-lignes .on').isVisible(), w + ' chrono : 12 lignes, celle en cours visible');
  await p.locator('.par-lignes button').nth(7).click(); await p.waitForTimeout(400);
  dit(await on() === V[7], w + ' ligne touchée = ligne en cours : ' + await on());
  const t1 = await temps(), r1 = await main(); dit(Math.abs(6 + 7 * 9 + r1.cal.a + r1.main - t1) < 1.2, w + ' réglage gardé : ' + r1.main);
  await p.waitForTimeout(9300); dit(await on() === V[8], w + ' et ça continue à suivre : ' + await on());
  await p.click('[data-act="parolesdecaler"][data-arg$=":0.5"]'); await p.waitForTimeout(300);
  dit(Math.abs((await main()).main - r1.main - 0.5) < 0.01, w + ' plus tard : +0,5 s');
  await p.screenshot({ path: out + '/caler-' + w + '.png' }); await p.evaluate(() => document.querySelector('.boite.paroles').scrollIntoView({ block: 'end' })); await p.screenshot({ path: out + '/caler2-' + w + '.png' });
  const env0 = S.env, u0 = S.urls.length; await p.click('[data-act="parolesrecaler"]'); await fini();
  const r2 = await main(); dit(r2.main === 0 && Math.abs(r2.cal.a - 2) < 0.5 && S.env === env0 + 2 && S.urls.length === u0, w + ' recaler tout seul : ' + JSON.stringify(r2.cal) + ', deux extraits, rien d’autre');
  S.mode = 'quota'; await p.locator('.par-lignes button').nth(3).click(); const r3 = await main(); await p.click('[data-act="parolesrecaler"]'); await fini();
  dit((await main()).main === r3.main && /Quota/.test(await p.textContent('#par-note')), w + ' quota atteint : mon réglage reste, message clair');
  await p.click('.par-icos [data-act="pleinson"]'); await p.waitForTimeout(700); const e1 = await p.evaluate(() => document.querySelector('#plein-son p.on').textContent); await p.click('[data-act="pleinfermer"]'); await p.waitForTimeout(200); dit(e1 === await on(), w + ' plein écran : même ligne'); 
  /* ancien morceau, trouvé avant mc-81 */
  await p.click('.par-icos [data-act="paroleschrono"]');
  await p.evaluate(async () => { const id = document.querySelector('.piste-jouer').getAttribute('data-arg'), r = await Sons.lire('paroles:' + id); delete r.cal; delete r.main; r.choix.forEach((f) => delete f.cal); r.decal = 0; await Sons.garder('paroles:' + id, r); });
  await musique(); await piste(0).locator('.piste-jouer').click(); await p.waitForSelector('#par-texte p'); S.mode = 'bon'; S.env = 0;
  dit(/Pas encore calées/.test(await p.textContent('.boite.paroles')), w + ' ancien morceau : « pas encore calées »'); await p.screenshot({ path: out + '/ancien-' + w + '.png' });
  await p.click('.par-lien'); await p.click('[data-act="parolesrecaler"]'); await fini(); await p.click('.par-icos [data-act="paroleschrono"]');
  dit(await p.locator('.par-lien').count() === 0 && Math.abs((await main()).cal.a - 2) < 0.5, w + ' ancien morceau recalé');
  dit(await p.evaluate(() => document.documentElement.scrollWidth <= innerWidth), w + ' rien ne dépasse');
  dit(!er.length, w + ' aucune erreur ' + er.join(' | '));
  await c.close();
}
(async () => {
  const b = await chromium.launch();
  await Promise.all([[390, 844], [375, 667]].map(([w, h]) => tour(b, w, h)));
  await b.close(); srv.close(); console.log(ko ? ko + ' raté(s)' : 'tout est bon'); process.exit(ko ? 1 : 0);
})().catch((e) => { console.log('ARRET', e.message.slice(0, 700)); process.exit(1); });
