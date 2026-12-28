/* Service worker avec de faux caches : attente, ménage, outils des livres gardés, erreurs jamais gardées. */
const test = require('node:test'), assert = require('node:assert'), fs = require('fs'), path = require('path'), vm = require('vm');
function monde(depart, reseau) {
  const C = new Map(Object.entries(depart).map(([n, l]) => [n, new Map(l.map((u) => [u, new Response('x')]))])), url = (r) => new URL(r.url || r, 'https://x.io/bless/').href;
  const un = (m) => ({ addAll: async (l) => { for (const r of l) m.set(url(r), new Response('neuf')); }, put: async (r, x) => { m.set(url(r), x); }, keys: async () => [...m.keys()].map((u) => ({ url: u })), match: async (r) => m.get(url(r)) });
  const caches = { open: async (n) => { if (!C.has(n)) C.set(n, new Map()); return un(C.get(n)); }, has: async (n) => C.has(n), keys: async () => [...C.keys()], delete: async (n) => C.delete(n), match: async (r) => { for (const m of C.values()) if (m.has(url(r))) return m.get(url(r)); } };
  const ev = {}, etat = { saute: 0 }, self = { addEventListener: (n, f) => { ev[n] = f; }, skipWaiting: async () => { etat.saute++; }, clients: { claim: async () => {} } };
  vm.runInNewContext(fs.readFileSync(path.join(__dirname, '../sw.js'), 'utf8'), { self, caches, URL, Response, Promise, location: { origin: 'https://x.io' }, fetch: async () => reseau, Request: class { constructor(u) { this.url = url(u); } } });
  const lancer = (n, o = {}) => { let p; ev[n](Object.assign({ waitUntil: (x) => { p = x; }, respondWith: (x) => { p = x; } }, o)); return p; };
  return { C, etat, lancer };
}
const OUTIL = 'https://x.io/bless/vendor/livres/epub.min.js', req = { method: 'GET', url: OUTIL, headers: new Headers() };
test('depuis mc-79 : prend la main tout de suite et sauve les outils des livres', async () => {
  const m = monde({ 'mc-79': [OUTIL, 'https://x.io/bless/app.js'], 'bless-moteur-voix-1': [] }); await m.lancer('install'); assert.equal(m.etat.saute, 1); await m.lancer('activate');
  assert.deepEqual([...m.C.keys()].sort(), ['bless-moteur-voix-1', 'bless-outils-livres-1', 'mc-85']); assert.deepEqual([...m.C.get('bless-outils-livres-1').keys()], [OUTIL]);
});
test('ensuite aussi : ne reste jamais en attente (Safari oublie une version en attente)', async () => { const m = monde({ 'mc-83': [], 'bless-outils-livres-1': [OUTIL] }); await m.lancer('install'); assert.equal(m.etat.saute, 1); });
test('un reste d’ancienne version ne passe pas devant la version en service', async () => { const m = monde({ 'mc-80': ['https://x.io/bless/app.js'] }); await m.lancer('install'); assert.equal(await (await m.lancer('fetch', { request: { method: 'GET', url: 'https://x.io/bless/app.js', headers: new Headers() } })).text(), 'neuf'); });
test('une erreur HTTP n’est jamais gardée, une bonne réponse oui', async () => {
  for (const [code, n] of [[503, 0], [200, 1]]) { const m = monde({}, new Response('r', { status: code })); assert.equal((await m.lancer('fetch', { request: req })).status, code); await new Promise((o) => setTimeout(o, 5)); assert.equal((m.C.get('bless-outils-livres-1') || new Map()).size, n); }
});
test('tous les fichiers annoncés existent', () => { const t = fs.readFileSync(path.join(__dirname, '../sw.js'), 'utf8'), l = t.match(/const FICHIERS = \[([\s\S]*?)\];/)[1].match(/'[^']+'/g).map((x) => x.slice(1, -1)); l.forEach((f) => assert.ok(fs.existsSync(path.join(__dirname, '..', f)), f)); });
test('le numéro affiché par l’app est celui du service worker', () => { const lis = (f) => fs.readFileSync(path.join(__dirname, '..', f), 'utf8'); assert.equal('mc-' + lis('app.js').match(/VERSION_APP = (\d+)/)[1], lis('sw.js').match(/VERSION = '([^']+)'/)[1]); });
