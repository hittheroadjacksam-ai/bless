/* BLESS – moteur des voix importées (format Piper), dans un « worker » : l'écran ne se fige pas pendant le calcul.
   Tout se calcule sur l'appareil, le texte du livre n'est envoyé nulle part. */
'use strict';
var V = 'vendor/voix/', prets = null, phon = null, lignes = [], session = null, conf = null, idVoix = null, file = Promise.resolve(), tour = 0;

function outils() {
  if (!prets) prets = Promise.resolve().then(function () {
    importScripts(V + 'ort.wasm.min.js', V + 'piper_phonemize.js');
    ort.env.wasm.numThreads = 1;
    ort.env.wasm.wasmPaths = new URL(V, self.location.href).href;
    return Promise.all(['piper_phonemize.wasm', 'piper_phonemize.data'].map(function (f) {
      return fetch(V + f).then(function (r) { if (!r.ok) throw new Error('moteur'); return r.arrayBuffer(); });
    }));
  }).then(function (b) {
    return createPiperPhonemize({ wasmBinary: b[0], getPreloadedPackage: function () { return b[1]; }, locateFile: function (f) { return V + f; },
      print: function (x) { lignes.push(x); }, printErr: function () {} });
  }).then(function (m) { phon = m; }).catch(function (e) { prets = null; throw e; });
  return prets;
}
function charger(m) {
  if (idVoix === m.id && session) return Promise.resolve();
  return outils().then(function () { var s = session; session = null; idVoix = null; return s && s.release ? s.release() : null; })
    .then(function () { return m.onnx.arrayBuffer(); })
    .then(function (b) { return ort.InferenceSession.create(new Uint8Array(b), { executionProviders: ['wasm'] }); })
    .then(function (s) { session = s; conf = m.conf; idVoix = m.id; });
}
/* Texte -> sons de la langue (espeak-ng) -> numéros attendus par CETTE voix. */
function numeros(texte) {
  lignes = [];
  try { phon.callMain(['-l', conf.espeak.voice, '--input', JSON.stringify([{ text: texte }]), '--espeak_data', '/espeak-ng-data']); }
  catch (e) { if (!lignes.length) throw e; }
  var map = conf.phoneme_id_map, vide = map._ || [0], ids = [].concat(map['^'] || [1], vide);
  lignes.forEach(function (l) {
    var o; try { o = JSON.parse(l); } catch (e) { return; }
    (o.phonemes || []).forEach(function (p) { if (map[p]) ids = ids.concat(map[p], vide); });
  });
  return ids.concat(map.$ || [2]);
}
function dire(m) {
  var ids = numeros(m.texte), i = conf.inference || {}, n = ids.length;
  var e = {
    input: new ort.Tensor('int64', BigInt64Array.from(ids, function (x) { return BigInt(x); }), [1, n]),
    input_lengths: new ort.Tensor('int64', BigInt64Array.from([BigInt(n)]), [1]),
    scales: new ort.Tensor('float32', Float32Array.from([i.noise_scale == null ? 0.667 : i.noise_scale, (i.length_scale || 1) / m.vitesse, i.noise_w == null ? 0.8 : i.noise_w]), [3])
  };
  if (conf.num_speakers > 1) e.sid = new ort.Tensor('int64', BigInt64Array.from([BigInt(0)]), [1]);
  return session.run(e).then(function (r) {
    var d = r[session.outputNames[0]].data, max = 0.05, k;
    for (k = 0; k < d.length; k++) if (Math.abs(d[k]) > max) max = Math.abs(d[k]);
    var g = Math.min(3, 0.9 / max), s = new Int16Array(d.length);
    for (k = 0; k < d.length; k++) s[k] = Math.max(-1, Math.min(1, d[k] * g)) * 32767;
    return s;
  });
}
self.onmessage = function (ev) {
  var m = ev.data;
  if (m.quoi === 'vider') { tour = m.tour; return; }
  file = file.then(function () {
    if (m.tour < tour) return self.postMessage({ n: m.n, annule: true });
    return charger(m.voix).then(function () { return dire(m); }).then(function (s) {
      self.postMessage({ n: m.n, son: s, hz: conf.audio.sample_rate }, [s.buffer]);
    });
  }).catch(function (e) { self.postMessage({ n: m.n, erreur: String((e && e.message) || e) }); });
};
