/* node --test tests/ : cours affichés (cache, anciens, faux). Les sources elles-mêmes sont testées avec le facteur, hors de ce dépôt. */
const test = require('node:test'), assert = require('node:assert'), L = require('../logic.js');
const N = Date.parse('2026-12-28T10:00:00Z'), OR = { v: 3637, pct: 0.3, t: N - 60000, src: 'TradingView', type: 'comptant' };
test('un cours manquant ou faux garde l’ancien, marqué cache', () => {
  for (const faux of [null, { v: 0 }, { v: -1 }, { v: '12' }, { v: NaN }, { v: 10, pct: 'x' }]) {
    const r = L.coursFusion({ or: OR }, { masi: { v: 16147, pct: 0 }, or: faux }, N);
    assert.equal(r.or.v, 3637); assert.equal(r.or.cache, true); assert.equal(r.masi.v, 16147); assert.equal(r._recu, N);
  }
});
test('rien de bon : la réponse est refusée', () => { assert.equal(L.coursFusion({ or: OR }, {}, N), null); assert.equal(L.coursFusion(null, null, N), null); });
test('état : bon, ancien, hors ligne, clôture', () => {
  assert.equal(L.coursEtat('or', OR, N, true, false), '');
  assert.equal(L.coursEtat('or', { ...OR, t: N - 3600000 }, N, true, false), 'vieux');
  assert.equal(L.coursEtat('or', { ...OR, ancien: true }, N, true, false), 'vieux');
  assert.equal(L.coursEtat('or', { ...OR, cache: true }, N, true, false), 'vieux');
  assert.equal(L.coursEtat('or', OR, N, true, true), 'vieux');
  assert.equal(L.coursEtat('masi', { v: 1, t: N - 9e7 }, N, false, false), 'ferme');
  assert.equal(L.coursEtat('or', { ...OR, t: N - 9e7 }, Date.parse('2026-12-27T10:00:00Z'), false, false), 'ferme');
});
test('source : différé et contrat à terme écrits', () => {
  assert.equal(L.coursSource({ src: 'Yahoo', type: 'terme', differe: 10 }), 'Yahoo · contrat à terme · différé 10 min');
  assert.equal(L.coursSource(OR), 'TradingView · prix au comptant'); assert.equal(L.coursSource({}), '');
});
