/* BLESS – catalogue des voix pour les livres : écouter, installer, choisir, supprimer.
   Une voix installée est gardée dans IndexedDB (« voix:<id> ») ; un fichier déjà reçu d'un téléchargement interrompu aussi (« voixpart:<id>:<fichier> »).
   Sources publiques, sans compte ni paiement ; chaque gros fichier est vérifié par son empreinte SHA-256. */
var CataVoix = (function () {
  'use strict';
  var HF = 'https://huggingface.co/', PIPER = HF + 'rhasspy/piper-voices/resolve/v1.0.0/', SUPER = HF + 'csukuangfj2/sherpa-onnx-supertonic-3-tts-int8-2026-05-11/resolve/cca5a0e6c96e1d2c720986bf7e75fcc81dee3ae4/';
  var STYLES = ['F1', 'F2', 'F3', 'F4', 'F5', 'M1', 'M2', 'M3', 'M4', 'M5'];
  var LANGS_SUPER = ['en', 'fr', 'ar', 'es', 'de', 'it', 'pt', 'nl', 'tr', 'ru', 'el', 'ja', 'ko', 'bg', 'cs', 'da', 'et', 'fi', 'hi', 'hr', 'hu', 'id', 'lt', 'lv', 'pl', 'ro', 'sk', 'sl', 'sv', 'uk', 'vi'];
  var NOMS = { en: 'English', fr: 'Français', ar: 'العربية', es: 'Español', de: 'Deutsch', it: 'Italiano', pt: 'Português', nl: 'Nederlands', tr: 'Türkçe', ru: 'Русский', el: 'Ελληνικά', he: 'עברית', zh: '中文', ja: '日本語', ko: '한국어' };
  function P(id, nom, acc, genre, q, t, sha, lic, dit) {
    var x = id.split('-'), l = x[0].split('_')[0];
    return { id: id, nom: nom, moteur: 'piper', lang: l, acc: acc, genre: genre, q: q, t: t, lic: lic, dit: dit || '', page: HF + 'rhasspy/piper-voices/tree/v1.0.0/' + l + '/' + x[0] + '/' + x[1] + '/' + x[2],
      base: PIPER + l + '/' + x[0] + '/' + x[1] + '/' + x[2] + '/', fichiers: [[id + '.onnx.json', 0, ''], [id + '.onnx', t, sha]] };
  }
  var CATALOGUE = [
    { id: 'supertonic-3', nom: 'Supertonic · 10 voix', moteur: 'super', lang: '*', acc: 'en_US', genre: 'fh', q: 'Haute (44 kHz)', lic: 'OpenRAIL-M', page: HF + 'Supertone/supertonic-3', base: SUPER, dit: 'La plus naturelle des voix gratuites essayées.',
      fichiers: [['unicode_indexer.bin', 262144, '8402ca48e5189a8950138580b0fff64db6f072f24ac07cd54ba8b2fbb9883b30'], ['voice.bin', 517168, '67d5209b0ee8ce6c74105ffbe12fe6a7628aea3b4ba2fcb308a4a67938a93ce8'],
        ['duration_predictor.int8.onnx', 3700147, 'c3eb91414d5ff8a7a239b7fe9e34e7e2bf8a8140d8375ffb14718b1c639325db'], ['vocoder.int8.onnx', 25991073, 'e923d60f53f95eb1ce235f1dc33ec56d9c057823c96fa6f8acf98f32b0da6152'],
        ['text_encoder.int8.onnx', 36416150, 'c7befd5ea8c3119769e8a6c1486c4edc6a3bc8365c67621c881bbb774b9902ff'], ['vector_estimator.int8.onnx', 78400833, '20cd86fa5c6effedfda0e7cffe5b0569ca401c440a0c3a1d72bf39286c0db3fd']] },
    P('en_US-ljspeech-high', 'LJSpeech', 'en_US', 'f', 'Haute', 114199011, '5d4f08ba6a2a48c44592eed3ce56bf85e9de3dd4e20df90541ae68a8310c029a', 'Domaine public', 'Plus longue à calculer.'),
    P('en_US-ljspeech-medium', 'LJSpeech', 'en_US', 'f', 'Moyenne', 63531379, '6f52a751e2349abe7a76735eb09dc1875298c77ea2342ffd2fef79ff81b87f22', 'Domaine public'),
    P('en_US-kristin-medium', 'Kristin', 'en_US', 'f', 'Moyenne', 63531379, '5849957f929cbf720c258f8458692d6103fff2f0e3d3b19c8259474bb06a18d4', 'Domaine public'),
    P('en_US-norman-medium', 'Norman', 'en_US', 'h', 'Moyenne', 63531379, 'b9739443232a80a59c7d18810dd856899bf16a7964725f5ab81ea49b1351cb71', 'Domaine public'),
    P('en_US-john-medium', 'John', 'en_US', 'h', 'Moyenne', 63531379, '789c6c875726e627ddee93d51d8727859abe9c091c3d141591f4b83c2072e988', 'Domaine public'),
    P('en_US-bryce-medium', 'Bryce', 'en_US', 'h', 'Moyenne', 63531379, 'dc9caa6c313199ffb5ac698b6e542fa6cba388aeaf2731e25262e33b9810aef1', 'Domaine public'),
    P('en_US-joe-medium', 'Joe', 'en_US', 'h', 'Moyenne', 63201294, '58afce0321b8d9c46d7cdf9c16500cc55a793b4220212dba6b70fb788b3baf06', 'CC0 (libre)'),
    P('en_GB-cori-high', 'Cori', 'en_GB', 'f', 'Haute', 114219352, '470b4dd634c98f8a4850d7626ffc3dfc90774628eeef6605a6dd8f88f30a5903', 'Domaine public', 'Plus longue à calculer.'),
    P('en_GB-cori-medium', 'Cori', 'en_GB', 'f', 'Moyenne', 63531379, '1899f98e5fb8310154f3c2973f4b8a929ba7245e722b3d3a85680b833d95f10d', 'Domaine public'),
    P('en_GB-alba-medium', 'Alba', 'en_GB', 'f', 'Moyenne', 63201294, '401369c4a81d09fdd86c32c5c864440811dbdcc66466cde2d64f7133a66ad03b', 'CC-BY 4.0'),
    P('en_GB-northern_english_male-medium', 'Nord de l’Angleterre', 'en_GB', 'h', 'Moyenne', 63201294, '57a219ae8e638873db7d18893304be5069c42868f392bb95c3ff17f0690d0689', 'CC-BY-SA 4.0'),
    P('en_GB-alan-medium', 'Alan', 'en_GB', 'h', 'Moyenne', 63201294, '0a309668932205e762801f1efc2736cd4b0120329622adf62be09e56339d3330', 'Non précisée par l’éditeur'),
    P('fr_FR-siwis-medium', 'Siwis', 'fr_FR', 'f', 'Moyenne', 63201294, '641d1ab097da2b81128c076810edb052b385decc8be3381814802a64a73baf99', 'CC-BY 4.0'),
    P('fr_FR-tom-medium', 'Tom', 'fr_FR', 'h', 'Moyenne', 63511038, 'bf65074ccdeeeeaa832e75edb1c0a513c01c9a972bdf085ff8a6e71ea234fd41', 'AGPLv3'),
    P('ar_JO-kareem-medium', 'Kareem', 'ar_JO', 'h', 'Moyenne', 63201294, '9e95cab07b679da603bba17c4dec7ab3111320571964ee95c0379603c086491e', 'Non précisée par l’éditeur'),
    P('es_ES-davefx-medium', 'Dave', 'es_ES', 'h', 'Moyenne', 63201294, '6658b03b1a6c316ee4c265a9896abc1393353c2d9e1bca7d66c2c442e222a917', 'CC0 (libre)'),
    P('de_DE-thorsten-medium', 'Thorsten', 'de_DE', 'h', 'Moyenne', 63201294, '7e64762d8e5118bb578f2eea6207e1a35a8e0c30595010b666f983fc87bb7819', 'CC0 (libre)')
  ];
  CATALOGUE.forEach(function (c) { c.t = c.fichiers.reduce(function (a, f) { return a + f[1]; }, 0); });
  var ACC = { en_US: ['🇺🇸', 'Anglais US', 'Américaine'], en_GB: ['🇬🇧', 'Anglais GB', 'Britannique'], fr_FR: ['🇫🇷', 'Français', 'Française'], ar_JO: ['', 'العربية', 'Arabe'], es_ES: ['🇪🇸', 'Español', 'Espagnole'], de_DE: ['🇩🇪', 'Deutsch', 'Allemande'] };
  function esc(s) { return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); }
  function mo(n) { return Math.max(1, Math.round(n / 1e6)) + ' Mo'; }
  function nomLangue(l) { return NOMS[l] || (l || '?').toUpperCase(); }
  function nomStyle(s) { return (s[0] === 'F' ? 'femme ' : 'homme ') + 'ABCDE'[+s[1] - 1]; }
  function entree(id) { return CATALOGUE.filter(function (c) { return c.id === id; })[0]; }

  /* ---------- voix installées ---------- */
  var liste = null;
  function installees(relire) {
    if (liste && !relire) return Promise.resolve(liste);
    return Sons.cles().then(function (c) { return Promise.all(c.filter(function (k) { return String(k).indexOf('voix:') === 0; }).map(function (k) { return Sons.lire(k); })); })
      .then(function (l) { liste = l.filter(Boolean); return liste; }).catch(function () { return liste || []; });
  }
  /* Toutes les voix calculées sur l'appareil qui parlent cette langue. */
  function pour(lg, l) {
    var r = [];
    (l || liste || []).forEach(function (v) {
      if (v.moteur === 'super') { if (LANGS_SUPER.indexOf(lg) >= 0) STYLES.forEach(function (s) { r.push({ sorte: 'calc', cle: 'sup:' + s, v: v, style: s, nom: nomStyle(s).replace(/^./, function (c) { return c.toUpperCase(); }), court: nomStyle(s).replace(/^./, function (c) { return c.toUpperCase(); }), sous: 'Supertonic' }); }); }
      else if (v.lang === lg) r.push({ sorte: 'calc', cle: 'imp:' + v.id, v: v, nom: v.nom.split(' · ')[0], sous: (v.nom.split(' · ')[1] || 'installée') + ' · ' + mo(v.taille) });
    });
    return r;
  }
  /* La voix choisie pour cette langue ; sinon la voix par défaut ; sinon une voix installée ; sinon celle de l'appareil. */
  function courante(prefs, lg, l) {
    var p = prefs.voix || {}, c = p[lg] || '', calc = pour(lg, l), tel = Voix.voixTel(lg);
    function trouve(k) { return calc.filter(function (x) { return x.cle === k; })[0]; }
    var t = trouve(c); if (t) return t;
    var a = c.indexOf('tel:') === 0 && tel.filter(function (x) { return 'tel:' + x.voiceURI === c; })[0];
    if (!a) { t = trouve(p['*']) || calc[0]; if (t) return t; a = tel.filter(function (x) { return x.default; })[0] || tel[0]; }
    return a ? { sorte: 'tel', v: a, cle: 'tel:' + a.voiceURI, nom: a.name.replace(/\s*\(.*$/, '') } : null;
  }

  /* ---------- téléchargement : reprise, empreinte, annulation ---------- */
  var enCours = {}, parts = {}, pannes = {};
  function compatible() {
    try { if (typeof WebAssembly !== 'object' || !window.Worker || !window.indexedDB || !window.BigInt64Array) return false; return WebAssembly.validate(new Uint8Array([0, 97, 115, 109, 1, 0, 0, 0, 1, 5, 1, 96, 0, 1, 123, 3, 2, 1, 0, 10, 10, 1, 8, 0, 65, 0, 253, 15, 253, 98, 11])); } catch (e) { return false; }
  }
  function place(besoin) {
    if (!navigator.storage || !navigator.storage.estimate) return Promise.resolve(true);
    return navigator.storage.estimate().then(function (e) { return !e.quota || e.quota - (e.usage || 0) > besoin; }).catch(function () { return true; });
  }
  function erreur(m) { var e = new Error(m); return e; }
  function empreinte(b) { return b.arrayBuffer().then(function (x) { return crypto.subtle.digest('SHA-256', x); }).then(function (h) { return Array.prototype.map.call(new Uint8Array(h), function (x) { return ('0' + x.toString(16)).slice(-2); }).join(''); }); }
  function visible() { return !document.hidden ? Promise.resolve() : new Promise(function (oui) { document.addEventListener('visibilitychange', function f() { if (!document.hidden) { document.removeEventListener('visibilitychange', f); oui(); } }); }); }
  function attendre(ms, signal) { return new Promise(function (oui, non) { var t = setTimeout(oui, ms); signal.addEventListener('abort', function () { clearTimeout(t); non(erreur('annule')); }); }); }
  function recevoir(url, taille, signal, avance) {
    var bouts = [], n = 0, essais = 0;
    function tente() {
      if (signal.aborted) return Promise.reject(erreur('annule'));
      return fetch(url, { signal: signal, headers: n ? { Range: 'bytes=' + n + '-' } : {} }).then(function (r) {
        if (!r.ok) throw erreur(r.status === 404 ? 'absent' : 'reseau');
        if (n && r.status !== 206) { bouts = []; n = 0; }
        if (!r.body || !r.body.getReader) return r.blob().then(function (b) { bouts.push(b); n += b.size; });
        var lec = r.body.getReader();
        return (function suite() { return lec.read().then(function (x) { if (x.done) return; bouts.push(x.value); n += x.value.length; essais = 0; if (taille && n > taille) { lec.cancel(); throw erreur('empreinte'); } avance(n); return suite(); }); })();
      }).then(function () { if (taille && n < taille) throw erreur('reseau'); return new Blob(bouts); }).catch(function (e) {
        if (signal.aborted) throw erreur('annule');
        if (e.message === 'absent' || e.message === 'empreinte') throw e;
        if (++essais > 4) throw erreur('reseau');
        return attendre(CataVoix.pause * Math.pow(2, essais), signal).then(visible).then(tente);
      });
    }
    return tente();
  }
  function cleP(c, f) { return 'voixpart:' + c.id + ':' + f; }
  function nettoyer(id) { return Sons.cles().then(function (k) { return Promise.all(k.filter(function (x) { return String(x).indexOf('voixpart:' + id + ':') === 0; }).map(Sons.effacer)); }).then(function () { delete parts[id]; }).catch(function () {}); }
  function lireParts() { return Sons.cles().then(function (k) { parts = {}; k.forEach(function (x) { var m = /^voixpart:([^:]+):(.+)$/.exec(String(x)); if (m) { var c = entree(m[1]), f = c && c.fichiers.filter(function (y) { return y[0] === m[2]; })[0]; parts[m[1]] = (parts[m[1]] || 0) + (f ? f[1] : 0); } }); }).catch(function () {}); }
  function confValide(c) { return !!(c && c.audio && c.audio.sample_rate && c.espeak && c.espeak.voice && c.phoneme_id_map && c.phoneme_id_map._); }
  function confUtile(c) { return { audio: c.audio, espeak: c.espeak, inference: c.inference, num_speakers: c.num_speakers, phoneme_id_map: c.phoneme_id_map }; }
  /* Le moteur se garde aussi tout de suite, pour lire sans internet. */
  var MOTEURS = { 'super': ['ort.wasm.min.js', 'ort-wasm-simd-threaded.mjs', 'ort-wasm-simd-threaded.wasm'], piper: ['ort.wasm.min.js', 'ort-wasm-simd-threaded.mjs', 'ort-wasm-simd-threaded.wasm', 'piper_phonemize.js', 'piper_phonemize.wasm', 'piper_phonemize.data'] };
  function chauffer(m) { return MOTEURS[m].reduce(function (p, f) { return p.then(function () { return fetch('vendor/voix/' + f); }).then(function (r) { if (!r.ok) throw erreur('reseau'); return r.arrayBuffer(); }); }, Promise.resolve()); }
  function installer(c) {
    if (enCours[c.id]) return enCours[c.id].fait;
    var ctl = new AbortController(), E = enCours[c.id] = { pct: 0, ctl: ctl, etape: '' }, faits = 0, f = {}, verrou = null; delete pannes[c.id];
    if (navigator.wakeLock) navigator.wakeLock.request('screen').then(function (w) { if (enCours[c.id]) verrou = w; else w.release(); }).catch(function () {});
    if (navigator.storage && navigator.storage.persist) navigator.storage.persist().catch(function () {});
    E.fait = installees().then(function (l) {
      if (l.some(function (v) { return v.id === c.id; })) throw erreur('deja');
      if (!compatible()) throw erreur('vieux');
      if (navigator.onLine === false) throw erreur('horsligne');
      return place(c.t * 1.15 + 40e6);
    }).then(function (ok) {
      if (!ok) throw erreur('place');
      return c.fichiers.reduce(function (p, x) {
        return p.then(function () { return Sons.lire(cleP(c, x[0])).catch(function () { return null; }); }).then(function (deja) {
          if (deja && (!x[1] || deja.size === x[1])) return deja;
          return recevoir(c.base + x[0], x[1], ctl.signal, function (n) { avancer(c, (faits + (x[1] ? n : 0)) / c.t); }).then(function (b) {
            if (!x[2]) return b;
            E.etape = 'Vérification…'; dessinerAvance(c);
            return empreinte(b).then(function (h) { E.etape = ''; if (h !== x[2]) throw erreur('empreinte'); return b; });
          }).then(function (b) { if (ctl.signal.aborted) throw erreur('annule'); return Sons.garder(cleP(c, x[0]), b).then(function () { return b; }); });
        }).then(function (b) { f[x[0]] = b; faits += x[1]; avancer(c, faits / c.t); });
      }, Promise.resolve());
    }).then(function () { E.etape = 'Dernière étape…'; dessinerAvance(c); return chauffer(c.moteur); }).then(function () {
      if (ctl.signal.aborted) throw erreur('annule');
      var v = { id: c.id, moteur: c.moteur, taille: c.t, ajout: Date.now(), lic: c.lic, page: c.page };
      if (c.moteur === 'super') { v.nom = 'Supertonic'; v.lang = '*'; v.fichiers = f; return v; }
      return f[c.id + '.onnx.json'].text().then(function (t) {
        var k; try { k = JSON.parse(t); } catch (e) { throw erreur('format'); } if (!confValide(k)) throw erreur('format');
        v.nom = c.nom + ' · ' + ACC[c.acc][2].toLowerCase() + ', ' + (c.genre === 'f' ? 'femme' : 'homme'); v.lang = c.lang; v.conf = confUtile(k); v.onnx = f[c.id + '.onnx']; return v;
      });
    }).then(function (v) { return Sons.garder('voix:' + c.id, v).then(function () { return nettoyer(c.id); }).then(function () { return installees(true); }).then(function () { return v; }); });
    function fin() { delete enCours[c.id]; if (verrou) verrou.release().catch(function () {}); }
    E.fait = E.fait.then(function (v) { fin(); return v; }, function (e) {
      fin(); if (e.message === 'annule' || e.message === 'empreinte' || e.message === 'format') return nettoyer(c.id).then(function () { throw e; });
      return lireParts().then(function () { throw e; });
    });
    return E.fait;
  }
  function panne(e) {
    var m = e && e.message;
    return { vieux: 'Cet appareil est trop ancien pour calculer cette voix.', horsligne: 'Pas d’internet pour le moment. Réessaie une fois connecté.', place: 'Pas assez de place libre sur cet appareil pour cette voix.', empreinte: 'Le fichier reçu n’est pas celui attendu : rien n’a été gardé. Réessaie.', format: 'Ces fichiers ne sont pas une voix « Piper ».',
      absent: 'Cette voix n’est plus à cette adresse.', deux: 'Choisis les deux fichiers ensemble : .onnx et .onnx.json.', trop: 'Ce fichier est trop gros pour ce téléphone (200 Mo au plus).' }[m] || (e && e.name === 'QuotaExceededError' ? 'Plus assez de place sur cet appareil.' : 'Connexion coupée. Ce qui est déjà reçu est gardé : touche « Reprendre ».');
  }
  function importer(fs) {
    var modele = fs.filter(function (f) { return /\.onnx$/i.test(f.name); })[0], js = fs.filter(function (f) { return /\.json$/i.test(f.name); })[0];
    if (!modele || !js) return Promise.reject(erreur('deux'));
    if (modele.size > 200e6) return Promise.reject(erreur('trop'));
    var id = modele.name.replace(/\.onnx$/i, '');
    return Promise.all([js.text(), modele.slice(0, 1).arrayBuffer(), place(modele.size + 20e6)]).then(function (r) {
      var c; try { c = JSON.parse(r[0]); } catch (e) { throw erreur('format'); }
      if (!confValide(c) || new Uint8Array(r[1])[0] !== 8) throw erreur('format');
      if (!r[2]) throw erreur('place');
      var v = { id: id, moteur: 'piper', nom: id.replace(/[_-]+/g, ' '), lang: String((c.language && c.language.family) || c.espeak.voice).toLowerCase().split(/[-_]/)[0], taille: modele.size, onnx: modele, conf: confUtile(c), ajout: Date.now(), lic: 'Importée par toi' };
      return Sons.garder('voix:' + id, v).then(function () { return installees(true); }).then(function () { return v; });
    });
  }

  /* ---------- écran ---------- */
  var E = null, son = null, joue = null, vitesse = {};
  function ouvrir(o) {
    fermer(true);
    var d = document.createElement('div'); d.className = 'cv-calque'; d.setAttribute('role', 'dialog'); d.setAttribute('aria-label', 'Catalogue des voix');
    d.innerHTML = '<div class="cv-page"><div class="cv-tete"><button data-c="ferme" aria-label="Retour">‹</button><h1>Catalogue des voix</h1></div><div class="cv-corps"></div></div>';
    document.body.appendChild(d); document.documentElement.classList.add('cv-ouvert');
    E = { o: o, d: d, corps: d.querySelector('.cv-corps'), onglet: o.onglet || 'decouvrir', acc: { fr: 'fr_FR', ar: 'ar_JO', es: 'es_ES', de: 'de_DE' }[o.lang] || 'en_US', genre: '', dispo: '', note: '' };
    d.addEventListener('click', clic); d.addEventListener('change', change); document.addEventListener('keydown', echap);
    dessiner(); Promise.all([installees(true), lireParts()]).then(dessiner);
  }
  function echap(ev) { if (ev.key === 'Escape') fermer(); }
  function fermer(muet) {
    if (!E) return; silence(); document.removeEventListener('keydown', echap);
    E.d.remove(); document.documentElement.classList.remove('cv-ouvert'); var o = E.o; E = null; if (!muet && o.ferme) o.ferme();
  }
  function prefs() { var r = E.o.reglages; if (!r.voix) r.voix = {}; return r; }
  function chip(cle, v, t) { return '<button class="cv-chip' + (E[cle] === v ? ' on' : '') + '" data-c="filtre" data-k="' + cle + '" data-v="' + v + '" aria-pressed="' + (E[cle] === v) + '">' + t + '</button>'; }
  function lireB(id, txt) { return '<button class="cv-b" data-c="ecoute" data-id="' + esc(id) + '">' + (joue === id ? '⏸ Arrêter' : txt || '▶ Écouter') + '</button>'; }
  function langueFiltre() { return E.acc.split('_')[0]; }
  function carte(c) {
    var inst = (liste || []).some(function (v) { return v.id === c.id; }), en = enCours[c.id], sup = c.moteur === 'super', sous;
    sous = sup ? 'Anglais, français, arabe… 31 langues · 5 femmes, 5 hommes' : ACC[c.acc][2] + ' · ' + (c.genre === 'f' ? 'femme' : 'homme') + ' · Piper';
    return '<article class="cv-carte' + (sup ? ' une' : '') + '" data-carte="' + c.id + '"><h3>' + esc(c.nom) + (inst ? ' <em>Installée</em>' : '') + '</h3><p>' + sous + '<br>Qualité ' + c.q.toLowerCase().replace('khz', 'kHz') + ' · ' + mo(c.t) + (sup ? ' pour les 10' : '') + ' · licence : ' + esc(c.lic) + (c.dit ? '<br>' + c.dit : '') + '</p>' +
      (pannes[c.id] ? '<p class="cv-panne" role="alert">' + pannes[c.id] + '</p>' : '') +
      (E.demande === c.id && !en && !inst ? '<div class="cv-demande"><p><b>' + mo(c.t - (parts[c.id] || 0)) + ' à télécharger</b>, plus le moteur de calcul la première fois (' + (sup ? '15' : '34') + ' Mo). De préférence en Wi-Fi, en gardant BLESS ouverte.</p><div class="cv-r"><button class="cv-b plein" data-c="oui" data-id="' + c.id + '">Télécharger ' + mo(c.t - (parts[c.id] || 0)) + '</button><button class="cv-b" data-c="non">Pas maintenant</button></div></div>'
        : '<div class="cv-r">' + (sup ? '<button class="cv-b" data-c="deplie">' + (E.deplie ? 'Fermer les extraits' : '▶ Écouter les 10') + '</button>' : lireB(c.id)) +
          (en ? '<button class="cv-avance" data-c="annule" data-id="' + c.id + '" aria-label="Annuler le téléchargement"><i style="width:' + Math.round(en.pct * 100) + '%"></i><span>' + texteAvance(en) + '</span></button>' : inst ? '<button class="cv-b" data-c="mes">Mes voix ›</button>' : '<button class="cv-b plein" data-c="installe" data-id="' + c.id + '">' + (parts[c.id] != null ? 'Reprendre' : 'Installer') + '</button>') + '</div>') +
      (sup && E.deplie ? '<div class="cv-dix">' + STYLES.map(function (s) { return lireB('ex:' + s, '▶ ' + nomStyle(s)[0].toUpperCase() + nomStyle(s).slice(1)); }).join('') + '</div><small>Extraits fabriqués avec cette voix par BLESS, pas par l’éditeur.</small>' : '') + '</article>';
  }
  function texteAvance(en) { return en.etape || Math.round(en.pct * 100) + ' % · Annuler'; }
  function avancer(c, x) { var en = enCours[c.id]; if (en) { en.pct = Math.min(1, x); dessinerAvance(c); } }
  function dessinerAvance(c) { var en = enCours[c.id], z = E && E.d.querySelector('[data-carte="' + c.id + '"] .cv-avance'); if (!z || !en) return; z.firstChild.style.width = Math.round(en.pct * 100) + '%'; z.lastChild.textContent = texteAvance(en); }
  function decouvrir() {
    var lg = langueFiltre(), l = CATALOGUE.filter(function (c) {
      var inst = (liste || []).some(function (v) { return v.id === c.id; });
      return (c.lang === '*' ? E.acc !== 'en_GB' && LANGS_SUPER.indexOf(lg) >= 0 : c.acc === E.acc) && (!E.genre || c.genre.indexOf(E.genre) >= 0) && (!E.dispo || (E.dispo === 'oui') === inst);
    });
    return '<div class="cv-chips">' + Object.keys(ACC).map(function (a) { return chip('acc', a, (ACC[a][0] + ' ' + ACC[a][1]).trim()); }).join('') + '</div><div class="cv-chips">' + [['f', 'Femme'], ['h', 'Homme']].map(function (x) { return chip('genre', x[0], x[1]); }).join('') + chip('dispo', 'non', 'Non installées') + chip('dispo', 'oui', 'Installées') + '</div>' +
      (l.length ? l.map(carte).join('') : '<p class="cv-vide">Aucune voix avec ces filtres.</p>') +
      '<small>Rien n’est envoyé : la voix est calculée sur ton téléphone. Les extraits « Piper » sont ceux de l’éditeur, lus sur internet.</small>';
  }
  function options(lg, defaut) {
    var c = prefs().voix[lg] || '', calc = lg === '*' ? pour('en').filter(function (x) { return x.style; }) : pour(lg), tel = lg === '*' ? [] : Voix.voixTel(lg);
    function g(t, l) { return l.length ? '<optgroup label="' + t + '">' + l.map(function (x) { return '<option value="' + esc(x[0]) + '"' + (x[0] === c ? ' selected' : '') + '>' + esc(x[1]) + '</option>'; }).join('') + '</optgroup>' : ''; }
    return '<option value="">' + defaut + '</option>' + g('Installées', calc.map(function (x) { return [x.cle, x.nom]; })) + g('De cet appareil', tel.map(function (x) { return ['tel:' + x.voiceURI, x.name]; }));
  }
  function mesVoix() {
    var l = liste || [], langs = ['en', 'fr', 'ar']; l.forEach(function (v) { if (v.lang !== '*' && langs.indexOf(v.lang) < 0) langs.push(v.lang); }); if (E.o.lang && langs.indexOf(E.o.lang) < 0) langs.push(E.o.lang);
    Object.keys(prefs().voix).forEach(function (k) { if (k !== '*' && langs.indexOf(k) < 0) langs.push(k); });
    var sup = l.some(function (v) { return v.moteur === 'super'; }), tot = l.reduce(function (a, v) { return a + (v.taille || 0); }, 0);
    return '<h2>Voix par langue</h2>' + (sup ? '<label class="cv-ligne"><span>Par défaut</span><select data-l="*">' + options('*', 'Supertonic, femme A') + '</select></label>' : '') +
      langs.map(function (x) { var v = courante(prefs(), x); return '<label class="cv-ligne"><span>' + esc(nomLangue(x)) + '</span><select data-l="' + x + '">' + options(x, 'Auto' + (v && !prefs().voix[x] ? ' : ' + esc(v.nom) : v ? '' : ' : aucune voix')) + '</select></label>'; }).join('') +
      '<h2>Installées · ' + (tot ? mo(tot) : '0 Mo') + ' sur cet appareil</h2>' + (l.length ? l.map(function (v) {
        var c = entree(v.id), nl = v.moteur === 'super' ? '31 langues, 10 voix' : nomLangue(v.lang);
        return '<article class="cv-carte" data-carte="' + esc(v.id) + '"><h3>' + esc(v.nom) + '</h3><p>' + nl + ' · ' + mo(v.taille) + '<br>Licence : ' + esc(v.lic || (c && c.lic) || 'non connue') + (c ? ' · <a href="' + c.page + '" target="_blank" rel="noopener">page de l’éditeur</a>' : '') + (vitesse[v.id] ? '<br>' + vitesse[v.id] : '') + '</p>' +
          '<div class="cv-r">' + lireB('mv:' + v.id) + '<button class="cv-b rouge" data-c="suppr" data-id="' + esc(v.id) + '">' + (E.sure === v.id ? 'Oui, supprimer' : 'Supprimer') + '</button></div></article>';
      }).join('') : '<p class="cv-vide">Aucune pour le moment. Va dans « Découvrir ».</p>') +
      Object.keys(parts).filter(function (id) { return !enCours[id] && entree(id); }).map(function (id) { return '<article class="cv-carte"><h3>' + esc(entree(id).nom) + '</h3><p>Téléchargement interrompu · ' + mo(parts[id]) + ' déjà reçus</p><div class="cv-r"><button class="cv-b plein" data-c="oui" data-id="' + id + '">Reprendre</button><button class="cv-b rouge" data-c="efface" data-id="' + id + '">Effacer</button></div></article>'; }).join('') +
      '<label class="cv-carte cv-import"><h3>＋ Importer une voix à moi</h3><p>Voix « Piper » : le fichier .onnx et le fichier .onnx.json, choisis ensemble. Un MP3 ou un mémo vocal ne peut pas devenir une voix.</p><input type="file" multiple data-fichiers hidden></label>' +
      '<small>Supprimer l’icône de BLESS efface aussi les voix. Les voix de l’appareil ne prennent pas de place, mais peuvent se taire quand l’écran se verrouille.</small>';
  }
  function dessiner() {
    if (!E) return; var y = E.d.scrollTop, n = (liste || []).length;
    E.corps.innerHTML = '<div class="cv-onglets" role="tablist"><button role="tab" data-c="onglet" data-v="decouvrir" aria-selected="' + (E.onglet === 'decouvrir') + '">Découvrir</button><button role="tab" data-c="onglet" data-v="mes" aria-selected="' + (E.onglet === 'mes') + '">Mes voix ' + n + '</button></div>' +
      '<p class="cv-note" role="status"' + (E.note ? '' : ' hidden') + '>' + esc(E.note) + '</p>' + (E.onglet === 'mes' ? mesVoix() : decouvrir());
    E.d.scrollTop = y;
  }
  function note(t) { if (E) { E.note = t; dessiner(); if (t) E.d.scrollTop = 0; } }
  function silence() { joue = null; if (son) { son.pause(); if (son._u) { URL.revokeObjectURL(son._u); son._u = null; } } }
  var MUET = 'data:audio/wav;base64,UklGRiQAAABXQVZFZm10IBAAAAABAAEAQB8AAIA+AAACABAAZGF0YQAAAAA=';
  function ecouter(id) {
    var deja = joue === id; silence(); if (deja) return dessiner();
    Sons.pause(); Voix.pause();
    if (!son) { son = document.createElement('audio'); son.setAttribute('playsinline', ''); son.onended = function () { if (joue && joue.indexOf('mv:') === 0 && !son._u) return;   /* fin du son muet : la voix se prépare encore */ silence(); dessiner(); }; }
    joue = id; E.note = ''; var mien = id;
    function rate(e) { if (joue !== mien || (e && e.name === 'AbortError')) return; silence(); note(navigator.onLine === false ? 'Pas d’internet : cet extrait ne peut pas être lu.' : 'Cet extrait n’a pas pu être lu.'); }
    if (id.indexOf('mv:') === 0) {
      var v = liste.filter(function (x) { return x.id === id.slice(3); })[0], lg = v.lang === '*' ? (E.o.lang && LANGS_SUPER.indexOf(E.o.lang) >= 0 ? E.o.lang : 'en') : v.lang, c = pour(lg, [v])[0], p = courante(prefs(), lg);
      if (p && p.v === v) c = p;
      son.src = MUET; son.play().catch(function () {});   /* réveille le son dans le toucher */
      E.note = 'Je prépare la voix…'; dessiner();
      Voix.echantillon(c, lg).then(function (x) {
        if (joue !== mien || !E) { URL.revokeObjectURL(x.url); return; }
        if (x.ms) vitesse[v.id] = 'Sur cet appareil : ' + (Math.round(x.fin / (x.ms / 1000) * 10) / 10).toString().replace('.', ',') + ' s de voix calculées par seconde.';
        E.note = '🔊 ' + c.nom + ' parle.'; dessiner(); son._u = x.url; son.src = x.url; return son.play();
      }).catch(function (e) { if (joue === mien) { silence(); note(e.name === 'NotAllowedError' ? 'La voix est prête. Touche « Écouter » encore une fois.' : 'Cette voix n’a pas pu parler sur cet appareil.'); } });
      return;
    }
    var lf = langueFiltre();
    son.src = id.indexOf('ex:') === 0 ? 'voix-extraits/' + id.slice(3) + '-' + (/^(en|fr|ar)$/.test(lf) ? lf : 'en') + '.mp3' : entree(id).base + 'samples/speaker_0.mp3';
    son.onerror = function () { if (joue === mien) rate(); };
    son.play().catch(rate); dessiner();
  }
  function change1() { if (E) { E.o.regle(); if (E.o.change) E.o.change(); } }
  function installe(id) {
    var c = entree(id), o = E.o; E.demande = null; E.note = '';
    installer(c).then(function (v) {
      var p = o.reglages.voix || (o.reglages.voix = {});
      /* la nouvelle voix prend la main ; une voix déjà installée et choisie reste */
      if (v.lang === '*') { Object.keys(p).forEach(function (k) { if (p[k].indexOf('tel:') === 0) delete p[k]; }); if (!p['*']) p['*'] = 'sup:F1'; }
      else p[v.lang] = 'imp:' + v.id;
      o.regle(); if (o.change) o.change();
      note(v.lang === '*' ? 'Supertonic est installée. Elle lira tes livres ; choisis ta voix préférée dans « Mes voix ».' : 'Voix « ' + v.nom + ' » installée et choisie pour tes livres en ' + nomLangue(v.lang) + '.');
    }).catch(function (e) { if (e.message !== 'annule' && e.message !== 'deja') pannes[id] = panne(e); dessiner(); });
    dessiner();
  }
  function clic(ev) {
    var b = ev.target.closest('[data-c]'); if (!b || !E) return; var a = b.dataset.c, id = b.dataset.id;
    if (a !== 'suppr') E.sure = null;
    if (a === 'ferme') fermer();
    else if (a === 'onglet') { E.onglet = b.dataset.v; E.note = ''; dessiner(); E.d.scrollTop = 0; }
    else if (a === 'mes') { E.onglet = 'mes'; dessiner(); E.d.scrollTop = 0; }
    else if (a === 'filtre') { var k = b.dataset.k, v = b.dataset.v; E[k] = E[k] === v && k !== 'acc' ? '' : v; dessiner(); }
    else if (a === 'deplie') { E.deplie = !E.deplie; dessiner(); }
    else if (a === 'ecoute') ecouter(id);
    else if (a === 'installe') { E.demande = id; dessiner(); }
    else if (a === 'non') { E.demande = null; dessiner(); }
    else if (a === 'oui') { if (E.onglet === 'mes') { E.onglet = 'decouvrir'; if (entree(id).lang !== '*') E.acc = entree(id).acc; else if (E.acc === 'en_GB') E.acc = 'en_US'; E.genre = E.dispo = ''; } installe(id); }
    else if (a === 'annule') { if (enCours[id]) enCours[id].ctl.abort(); }
    else if (a === 'efface') nettoyer(id).then(dessiner);
    else if (a === 'suppr') {
      if (E.sure !== id) { E.sure = id; return dessiner(); }
      E.sure = null; silence(); var p = prefs().voix; Object.keys(p).forEach(function (k) { if (p[k] === 'imp:' + id || (id === 'supertonic-3' && p[k].indexOf('sup:') === 0)) delete p[k]; });
      Sons.effacer('voix:' + id).then(function () { return installees(true); }).then(function () { Voix.oublierMoteur(); change1(); note('Voix supprimée. La place est libérée.'); });
    }
  }
  function change(ev) {
    var t = ev.target; if (!E) return;
    if (t.dataset.l) { var p = prefs().voix; if (t.value) p[t.dataset.l] = t.value; else delete p[t.dataset.l]; change1(); dessiner(); }
    else if ('fichiers' in t.dataset && t.files.length) importer(Array.prototype.slice.call(t.files)).then(function (v) { if (!E) return; prefs().voix[v.lang] = 'imp:' + v.id; change1(); note('Voix « ' + v.nom + ' » ajoutée et choisie pour tes livres en ' + nomLangue(v.lang) + '.'); }).catch(function (e) { note(panne(e)); });
  }
  return { ouvrir: ouvrir, fermer: fermer, installees: installees, pour: pour, courante: courante, mo: mo, langues: NOMS, entree: entree, pause: 1000 };
})();
