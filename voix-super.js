/* BLESS – moteur « Supertonic 3 » (Supertone, licence OpenRAIL-M), dans un « worker ». Prépare le texte, puis quatre petits réseaux calculent le son.
   Tout se calcule sur l'appareil, le texte du livre n'est envoyé nulle part. */
'use strict';
var V = 'vendor/voix/', M = null, pret = null, file = Promise.resolve(), tour = 0;
var HZ = 44100, TRANCHE = 512 * 6, DIM = 24 * 6, STYLES = ['F1', 'F2', 'F3', 'F4', 'F5', 'M1', 'M2', 'M3', 'M4', 'M5'];

function T(t, d, s) { return new ort.Tensor(t, d, s); }
function charger(v) {
  if (!pret) pret = Promise.resolve().then(function () {
    if (typeof ort === 'undefined') { importScripts(V + 'ort.wasm.min.js'); ort.env.wasm.numThreads = 1; ort.env.wasm.wasmPaths = new URL(V, self.location.href).href; }
    var m = {}, f = v.fichiers;
    return Promise.all([f['unicode_indexer.bin'].arrayBuffer(), f['voice.bin'].arrayBuffer()]).then(function (b) {
      m.index = new Int32Array(b[0]);
      m.ttl = new Float32Array(b[1], 48, 10 * 50 * 256); m.dp = new Float32Array(b[1], 48 + 10 * 50 * 256 * 4, 10 * 8 * 16);
      /* un fichier après l'autre : la mémoire du téléphone respire */
      return ['duration_predictor', 'text_encoder', 'vector_estimator', 'vocoder'].reduce(function (p, n) {
        return p.then(function () { return f[n + '.int8.onnx'].arrayBuffer(); }).then(function (x) { return ort.InferenceSession.create(new Uint8Array(x), { executionProviders: ['wasm'] }); }).then(function (s) { m[n] = s; });
      }, Promise.resolve());
    }).then(function () { M = m; });
  }).catch(function (e) { pret = null; throw e; });
  return pret;
}
/* Règles de préparation du texte : celles de l'éditeur de la voix. */
function preparer(t, lg) {
  t = t.normalize('NFKD').replace(/[\u{1F1E6}-\u{1F1FF}\u{1F300}-\u{1FAFF}\u{2600}-\u{27BF}]+/gu, '')
    .replace(/[–‑—]/g, '-').replace(/[_[\]|/#→←]/g, ' ').replace(/[“”«»„]/g, '"').replace(/[‘’´`]/g, "'").replace(/[♥☆♡©\\]/g, '').replace(/@/g, ' at ')
    .replace(/ ([,.!?;:'])/g, '$1').replace(/"{2,}/g, '"').replace(/'{2,}/g, "'").replace(/\s+/g, ' ').trim();
  if (!/[.!?;:,'")\]}…؟۔。]$/.test(t)) t += '.';
  return '<' + lg + '>' + t + '</' + lg + '>';
}
function dire(m) {
  var x = preparer(m.texte, m.lang), l = [], i, c;
  for (i = 0; i < x.length; i++) { c = M.index[x.charCodeAt(i)]; if (c !== undefined && c >= 0) l.push(c); }
  var n = l.length, s = Math.max(0, STYLES.indexOf(m.voix.style));
  var ids = T('int64', BigInt64Array.from(l, function (k) { return BigInt(k); }), [1, n]), masque = T('float32', new Float32Array(n).fill(1), [1, 1, n]);
  var ttl = T('float32', M.ttl.slice(s * 12800, (s + 1) * 12800), [1, 50, 256]), dp = T('float32', M.dp.slice(s * 128, (s + 1) * 128), [1, 8, 16]), pas = m.pas || 5, duree, emb;
  return M.duration_predictor.run({ text_ids: ids, style_dp: dp, text_mask: masque }).then(function (r) {
    duree = Math.max(0.2, r.duration.data[0] / 1.05);
    return M.text_encoder.run({ text_ids: ids, style_ttl: ttl, text_mask: masque });
  }).then(function (r) {
    emb = r.text_emb;
    var L = Math.ceil(duree * HZ / TRANCHE), z = new Float32Array(DIM * L), k;
    for (k = 0; k < z.length; k++) z[k] = Math.sqrt(-2 * Math.log(Math.max(1e-4, Math.random()))) * Math.cos(2 * Math.PI * Math.random());
    var lat = T('float32', z, [1, DIM, L]), lm = T('float32', new Float32Array(L).fill(1), [1, 1, L]), p = Promise.resolve(lat);
    for (k = 0; k < pas; k++) p = p.then(function (k, y) {
      return M.vector_estimator.run({ noisy_latent: y, text_emb: emb, style_ttl: ttl, latent_mask: lm, text_mask: masque, current_step: T('float32', [k], [1]), total_step: T('float32', [pas], [1]) }).then(function (r) { return r.denoised_latent; });
    }.bind(null, k));
    return p;
  }).then(function (y) { return M.vocoder.run({ latent: y }); }).then(function (r) {
    var w = r.wav_tts.data, n = Math.min(w.length, Math.floor(duree * HZ)), max = 0.05, k;
    for (k = 0; k < n; k++) if (Math.abs(w[k]) > max) max = Math.abs(w[k]);
    var g = Math.min(3, 0.85 / max), o = new Int16Array(n);
    for (k = 0; k < n; k++) o[k] = Math.max(-1, Math.min(1, w[k] * g)) * 32767;
    return o;
  });
}
self.onmessage = function (ev) {
  var m = ev.data;
  if (m.quoi === 'vider') { tour = m.tour; return; }
  file = file.then(function () {
    if (m.tour < tour) return self.postMessage({ n: m.n, annule: true });
    return charger(m.voix).then(function () { var t = Date.now(); return dire(m).then(function (s) { self.postMessage({ n: m.n, son: s, hz: HZ, ms: Date.now() - t }, [s.buffer]); }); });
  }).catch(function (e) { self.postMessage({ n: m.n, erreur: String((e && e.message) || e) }); });
};
