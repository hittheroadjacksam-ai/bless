/* BLESS – lecture des livres à voix haute, dans la langue du livre.
   Deux sortes de voix : celles de l'appareil (iPhone, PC) et des voix gratuites « Piper » importées, gardées dans IndexedDB
   (« voix:<id> » = { nom, lang, taille, conf, onnx }). Le lecteur (livres.js) donne les phrases et montre celle qui est lue. */
var Voix = (function () {
  'use strict';
  var LANGUES = { fr: 'Français', ar: 'العربية', en: 'English', es: 'Español', de: 'Deutsch', it: 'Italiano', pt: 'Português', nl: 'Nederlands', tr: 'Türkçe', ru: 'Русский', el: 'Ελληνικά', he: 'עברית', zh: '中文', ja: '日本語', ko: '한국어' };
  var VMIN = 0.25, VMAX = 3;   /* vitesse : une barre à glisser, par pas de 0,05 */
  var SOURCE = 'https://huggingface.co/rhasspy/piper-voices/resolve/v1.0.0/';
  var CATALOGUE = [
    { id: 'fr_FR-siwis-medium', nom: 'Siwis', qui: 'français, femme', lang: 'fr', d: 'fr/fr_FR/siwis/medium/', t: 63201294 },
    { id: 'fr_FR-tom-medium', nom: 'Tom', qui: 'français, homme', lang: 'fr', d: 'fr/fr_FR/tom/medium/', t: 63511038 },
    { id: 'ar_JO-kareem-medium', nom: 'Kareem', qui: 'arabe, homme', lang: 'ar', d: 'ar/ar_JO/kareem/medium/', t: 63201294 },
    { id: 'en_GB-alba-medium', nom: 'Alba', qui: 'anglais, femme', lang: 'en', d: 'en/en_GB/alba/medium/', t: 63201294 },
    { id: 'en_GB-alan-medium', nom: 'Alan', qui: 'anglais, homme', lang: 'en', d: 'en/en_GB/alan/medium/', t: 63201294 },
    { id: 'es_ES-davefx-medium', nom: 'Dave', qui: 'espagnol, homme', lang: 'es', d: 'es/es_ES/davefx/medium/', t: 63201294 },
    { id: 'de_DE-thorsten-medium', nom: 'Thorsten', qui: 'allemand, homme', lang: 'de', d: 'de/de_DE/thorsten/medium/', t: 63201294 }
  ];
  var FANTAISIE = /^(albert|bad news|bahh|bells|boing|bubbles|cellos|good news|jester|organ|superstar|trinoids|whisper|wobble|zarvox|fred|junior|kathy|ralph)\b/i;
  var synth = window.speechSynthesis || null;
  function esc(s) { return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); }
  function mo(n) { return Math.round(n / 1048576) + ' Mo'; }
  function nomLangue(l) { return LANGUES[l] || (l || '?').toUpperCase(); }

  /* ---------- langue du livre ---------- */
  var MOTS = {
    fr: 'le la les des une est dans que qui pour pas sur avec il elle nous vous mais être était cette au du', en: 'the and of to in is was that it for with he she his her you not they had have are this but',
    es: 'el los las que una por con para no se su del es como más pero sus le ya este había muy', de: 'der die das und ist nicht ein eine zu den mit von sich auf für im dem er sie es war auch',
    it: 'il che di la non una per sono con del è più gli della nel ma si le come era anche', pt: 'o que não uma os para com por mais dos como mas foi ao ele das tem seu sua ou são', nl: 'de het een van en dat niet is zijn op te met voor hij ook was maar aan er',
    tr: 've bir bu için ile da de çok ne gibi daha ama olarak kadar sonra ben her o'
  };
  function langue(texte, secours) {
    var t = String(texte || '').slice(0, 6000), sec = String(secours || '').toLowerCase().split(/[-_]/)[0];
    function n(re) { return (t.match(re) || []).length; }
    var lettres = n(/[A-Za-zÀ-ɏ]/g), autres = [['ar', n(/[\u0600-\u06FF]/g)], ['he', n(/[\u0590-\u05FF]/g)], ['ru', n(/[\u0400-\u04FF]/g)], ['el', n(/[\u0370-\u03FF]/g)], ['ko', n(/[\uAC00-\uD7AF]/g)], ['ja', n(/[\u3040-\u30FF]/g) * 3], ['zh', n(/[\u4E00-\u9FFF]/g)]];
    autres.sort(function (a, b) { return b[1] - a[1]; });
    if (autres[0][1] > lettres && autres[0][1] > 3) return autres[0][0];
    var mots = t.toLowerCase().split(/[^a-zà-ɏ]+/), pts = [];
    Object.keys(MOTS).forEach(function (l) { var s = {}, p = 0; MOTS[l].split(' ').forEach(function (m) { s[m] = 1; }); mots.forEach(function (m) { if (s[m]) p++; }); pts.push([l, p]); });
    pts.sort(function (a, b) { return b[1] - a[1]; });
    if (pts[0][1] >= 4 && pts[0][1] > pts[1][1] * 1.25) return pts[0][0];
    return sec && sec !== 'und' ? sec : (pts[0][1] ? pts[0][0] : 'fr');
  }

  /* ---------- phrases : positions [début, fin] dans le texte ---------- */
  var MAX = 230;
  function decouper(texte, lg) {
    var l = [], r = [];
    if (window.Intl && Intl.Segmenter) {
      var it = new Intl.Segmenter(lg || 'fr', { granularity: 'sentence' }).segment(texte)[Symbol.iterator](), x;
      while (!(x = it.next()).done) l.push([x.value.index, x.value.index + x.value.segment.length]);
    } else {
      var re = /[^.!?…؟۔。！？]+[.!?…؟۔。！？]*["»”’)\]]*\s*/g, m;
      while ((m = re.exec(texte))) l.push([m.index, m.index + m[0].length]);
    }
    /* « M. », « p. 4 », « 1. » : trop court pour être une phrase, on colle à la suite. */
    for (var i = 0; i < l.length; i++) {
      while (i + 1 < l.length && (l[i][1] - l[i][0] < 6 || /(^|\s)(M|MM|Mme|Mlle|Dr|Mr|Mrs|Ms|St|cf|p|vol|art|n°|[A-Z])\.\s*$/.test(texte.slice(l[i][0], l[i][1])))) { l[i + 1][0] = l[i][0]; i++; }
      var d = l[i][0], f = l[i][1];
      while (f - d > MAX) {
        var bout = texte.slice(d, d + MAX), k = Math.max(bout.lastIndexOf('; '), bout.lastIndexOf(': '), bout.lastIndexOf(', '), bout.lastIndexOf('، '), bout.lastIndexOf('؛ '), bout.lastIndexOf(' — '));
        if (k < 60) k = bout.lastIndexOf(' '); if (k < 20) k = MAX - 1;
        r.push([d, d + k + 1]); d += k + 1;
      }
      r.push([d, f]);
    }
    return r.map(function (p) { while (p[0] < p[1] && /\s/.test(texte[p[0]])) p[0]++; while (p[1] > p[0] && /\s/.test(texte[p[1] - 1])) p[1]--; return p; })
      .filter(function (p) { return /[\p{L}\p{N}]/u.test(texte.slice(p[0], p[1])); });
  }

  /* ---------- voix disponibles ---------- */
  function voixTel(lg) {
    var l = [], vu = {};
    try { l = synth ? synth.getVoices() : []; } catch (e) { l = []; }
    return l.filter(function (v) {
      if (String(v.lang).toLowerCase().split(/[-_]/)[0] !== lg || FANTAISIE.test(v.name) || vu[v.voiceURI]) return false;
      vu[v.voiceURI] = 1; return true;
    });
  }
  function voixImportees() {
    return Sons.cles().then(function (c) { return Promise.all(c.filter(function (k) { return String(k).indexOf('voix:') === 0; }).map(function (k) { return Sons.lire(k); })); })
      .then(function (l) { return l.filter(Boolean); }).catch(function () { return []; });
  }
  function confValide(c) { return !!(c && c.audio && c.audio.sample_rate && c.espeak && c.espeak.voice && c.phoneme_id_map && c.phoneme_id_map._); }
  function enregistrer(id, nom, onnx, conf) {
    if (!confValide(conf)) return Promise.reject(new Error('format'));
    var v = { id: id, nom: nom, lang: String((conf.language && conf.language.family) || conf.espeak.voice).toLowerCase().split(/[-_]/)[0], taille: onnx.size, onnx: onnx, ajout: Date.now(),
      conf: { audio: conf.audio, espeak: conf.espeak, inference: conf.inference, num_speakers: conf.num_speakers, phoneme_id_map: conf.phoneme_id_map } };
    return Sons.garder('voix:' + id, v).then(function () { return v; });
  }
  function telecharger(c, avance) {
    var u = SOURCE + c.d + c.id + '.onnx';
    return fetch(u + '.json').then(function (r) { if (!r.ok) throw new Error('reseau'); return r.json(); }).then(function (conf) {
      return fetch(u).then(function (r) {
        if (!r.ok) throw new Error('reseau');
        if (!r.body || !r.body.getReader) return r.blob();
        var lec = r.body.getReader(), bouts = [], n = 0;
        return (function suite() { return lec.read().then(function (x) { if (x.done) return new Blob(bouts); bouts.push(x.value); n += x.value.length; avance(Math.min(99, Math.round(n / c.t * 100))); return suite(); }); })();
      }).then(function (b) {
        if (b.size !== c.t) throw new Error('incomplet');   /* fichier coupé ou différent : refusé */
        return enregistrer(c.id, c.nom + ' · ' + c.qui, b, conf);
      });
    });
  }
  function importerFichiers(fs) {
    var modele = fs.filter(function (f) { return /\.onnx$/i.test(f.name); })[0], js = fs.filter(function (f) { return /\.json$/i.test(f.name); })[0];
    if (!modele || !js) return Promise.reject(new Error('deux'));
    return js.text().then(function (t) { var c; try { c = JSON.parse(t); } catch (e) { throw new Error('format'); } return enregistrer(modele.name.replace(/\.onnx$/i, ''), modele.name.replace(/\.onnx$/i, '').replace(/[_-]+/g, ' '), modele, c); });
  }

  /* ---------- moteur des voix importées ---------- */
  var ouvrier = null, demandes = {}, num = 0, tour = 0;
  function moteur() {
    if (ouvrier) return ouvrier;
    ouvrier = new Worker('voix-moteur.js');
    ouvrier.onmessage = function (e) {
      var d = demandes[e.data.n]; if (!d) return; delete demandes[e.data.n];
      if (e.data.annule) d.non(new Error('annule')); else if (e.data.erreur) d.non(new Error(e.data.erreur)); else d.oui(e.data);
    };
    ouvrier.onerror = function (e) { if (e.preventDefault) e.preventDefault(); var l = demandes; demandes = {}; arreterMoteur(); Object.keys(l).forEach(function (k) { l[k].non(new Error('moteur')); }); };
    return ouvrier;
  }
  function arreterMoteur() { if (ouvrier) { ouvrier.terminate(); ouvrier = null; } }
  function vider() { tour++; if (ouvrier) ouvrier.postMessage({ quoi: 'vider', tour: tour }); }
  function calculer(texte, v, vitesse) {
    return new Promise(function (oui, non) {
      var n = ++num; demandes[n] = { oui: oui, non: non };
      moteur().postMessage({ n: n, tour: tour, texte: texte, vitesse: vitesse, voix: { id: v.id, conf: v.conf, onnx: v.onnx } });
    }).then(function (r) { return { url: URL.createObjectURL(wav(r.son, r.hz)), fin: r.son.length / r.hz }; });
  }
  /* Le son est suivi d'un silence : le lecteur tourne en boucle dessus en attendant la phrase suivante, sans jamais s'arrêter
     (sinon l'iPhone refuse de repartir quand l'écran est verrouillé). */
  var QUEUE = 1.5;
  function wav(s, hz) {
    var n = s.length + Math.round(hz * QUEUE), b = new ArrayBuffer(44 + n * 2), v = new DataView(b);
    [[0, 'RIFF'], [8, 'WAVEfmt '], [36, 'data']].forEach(function (x) { for (var i = 0; i < x[1].length; i++) v.setUint8(x[0] + i, x[1].charCodeAt(i)); });
    v.setUint32(4, 36 + n * 2, true); v.setUint32(16, 16, true); v.setUint16(20, 1, true); v.setUint16(22, 1, true); v.setUint32(24, hz, true); v.setUint32(28, hz * 2, true); v.setUint16(32, 2, true); v.setUint16(34, 16, true); v.setUint32(40, n * 2, true);
    new Int16Array(b, 44).set(s);
    return new Blob([b], { type: 'audio/wav' });
  }

  /* ---------- la lecture ---------- */
  var S = null, son = null, silence = null;
  function lecteurSon() {
    if (son) return son;
    son = document.createElement('audio'); son.id = 'lecteur-voix'; son.loop = true; son.setAttribute('playsinline', ''); son.style.display = 'none'; document.body.appendChild(son);
    son.addEventListener('timeupdate', surveiller);
    return son;
  }
  function surveiller() {
    if (!S || !S.joue || !S.cours) return;
    var t = son.currentTime, c = S.cours;
    if (!c.fini && (t >= c.fin || t + 1 < c.dernier)) { c.fini = true; if (t < c.fin) son.currentTime = c.fin; suivante(); return; }
    if (c.fini && (t > c.fin + QUEUE - 0.6 || t < c.fin)) son.currentTime = c.fin + 0.05;
    c.dernier = t;
  }
  /* L'iPhone ne laisse sortir un son qu'à la suite d'un toucher : on réveille les deux lecteurs dans le toucher même. */
  var IOS = /iPhone|iPad|iPod/.test(navigator.userAgent) || (/Mac/.test(navigator.platform || '') && navigator.maxTouchPoints > 1);
  function reveiller() {
    /* Le blanc muet n'est utile que là : sur PC, certaines voix ne finissent jamais de « dire » un blanc et bloquent toute la suite. */
    try { if (IOS && synth && !synth.speaking) { var u = new SpeechSynthesisUtterance(' '); u.volume = 0; synth.speak(u); } } catch (e) { /* rien */ }
    try {
      if (!silence) silence = URL.createObjectURL(wav(new Int16Array(800), 8000));
      var a = lecteurSon(); if (a.paused) { a.src = silence; var p = a.play(); if (p && p.catch) p.catch(function () {}); }
    } catch (e) { /* rien */ }
  }
  function prefs() { var r = S.o.reglages; if (!r.voix) r.voix = {}; if (!r.vitesses) r.vitesses = {}; return r; }
  function fois(x) { return String(Math.round(x * 100) / 100).replace('.', ',') + '×'; }
  function changerVitesse(x) { x = Math.round(Math.max(VMIN, Math.min(VMAX, x)) * 20) / 20; if (x === vitesse()) return maj(); prefs().vitesses[S.lang] = x; S.o.regle(prefs()); reprendre(); }
  function vitesse() { return prefs().vitesses[S.lang] || 1; }
  /* La voix choisie pour cette langue ; sinon une voix importée ; sinon celle de l'appareil. */
  function voixCourante() {
    var c = prefs().voix[S.lang] || '', imp = S.importees.filter(function (v) { return v.lang === S.lang; }), tel = voixTel(S.lang);
    var v = c.indexOf('imp:') === 0 ? S.importees.filter(function (x) { return 'imp:' + x.id === c; })[0] : null;
    if (v) return { sorte: 'imp', v: v, cle: c, nom: v.nom.split(' · ')[0] };
    var t = tel.filter(function (x) { return 'tel:' + x.voiceURI === c; })[0];
    if (!t && imp.length) return { sorte: 'imp', v: imp[0], cle: 'imp:' + imp[0].id, nom: imp[0].nom.split(' · ')[0] };
    t = t || tel.filter(function (x) { return x.default; })[0] || tel[0];
    return t ? { sorte: 'tel', v: t, cle: 'tel:' + t.voiceURI, nom: t.name.replace(/\s*\(.*$/, '') } : null;
  }
  function dit(t) {
    if (!S) return; S.info.textContent = t || ''; S.info.hidden = !t;
    var n = S.pan.hidden ? null : S.pan.querySelector('[data-dit]'); if (n) { n.textContent = t || ''; n.hidden = !t; }   /* le panneau cache la barre */
    prevenir();
  }
  /* Le petit lecteur d'Aujourd'hui suit la voix quand le livre est rangé. */
  var ecouteurs = [];
  function prevenir() { ecouteurs.forEach(function (f) { try { f(); } catch (e) { /* écran fermé */ } }); }
  function maj() {
    if (!S) return;
    var v = voixCourante();
    S.bar.querySelector('[data-x=jouer]').innerHTML = S.joue ? PAUSE : LIRE;
    S.bar.querySelector('[data-x=jouer]').setAttribute('aria-label', S.joue ? 'Pause' : 'Lire à voix haute');
    S.bar.querySelector('[data-x=voix]').innerHTML = 'Voix : <b>' + esc(v ? v.nom : 'aucune') + '</b>';
    var g = S.bar.querySelector('[data-vitesse]'); if (!S.glisse) { g.value = vitesse(); S.bar.querySelector('[data-x=un]').textContent = fois(vitesse()); }
    S.bar.querySelector('[data-x=lang]').innerHTML = '<b>' + esc(nomLangue(S.lang)) + '</b>';
    if ('mediaSession' in navigator) navigator.mediaSession.playbackState = S.joue ? 'playing' : 'paused';
    prevenir();
  }
  function oublier() { if (!S) return; Object.keys(S.prets).forEach(function (k) { S.prets[k].then(function (x) { URL.revokeObjectURL(x.url); }, function () {}); }); S.prets = {}; vider(); }
  /* Arrête la voix en cours, sans fermer la barre. */
  function taire() {
    if (!S) return;
    S.jeton++; S.cours = null; clearTimeout(S.garde);
    try { if (synth) synth.cancel(); } catch (e) { /* rien */ }
    oublier();
  }
  function veille(oui) {
    if (S && S.verrou) { S.verrou.release().catch(function () {}); S.verrou = null; }
    if (oui && navigator.wakeLock && S) { var s = S; navigator.wakeLock.request('screen').then(function (w) { if (S === s && s.joue) s.verrou = w; else w.release(); }).catch(function () {}); }
  }
  function pause() { if (!S) return; S.joue = false; taire(); if (son) son.pause(); veille(false); dit(''); maj(); }
  function erreur(t) { pause(); dit(t); }
  function jouer() {
    if (!S || S.joue) return;
    Sons.pause(); reveiller(); S.joue = true; dit(''); maj();
    var j = ++S.jeton;
    S.attente.then(function () { if (S && j === S.jeton) { if (S.liste) lire(); else depuisPage(); } });
  }
  function depuisPage() {
    if (!S) return;
    taire(); S.liste = null; var j = S.jeton;
    S.lec.phrases(true, S.lang).then(function (r) { if (S && j === S.jeton) poser(r); }).catch(function () { if (S && j === S.jeton) erreur('Cette page n’a pas pu être lue.'); });
  }
  function poser(r) {
    oublier(); S.liste = r.liste; S.i = r.debut || 0;
    if (S.joue) lire();
  }
  function changerUnite(sens) {
    var j = S.jeton;
    S.vides = S.vides || 0;
    S.lec.suite(sens).then(function (ok) {
      if (!S || j !== S.jeton) return;
      if (!ok) { S.liste = null; return erreur(!S.dite ? 'Aucun texte à lire : ce livre est sans doute scanné en images.' : 'Fin du livre.'); }
      return S.lec.phrases(false, S.lang).then(function (r) {
        if (!S || j !== S.jeton) return;
        if (!r.liste.length) { S.vides++; if (S.vides > 40) { S.liste = null; return erreur('Aucun texte à lire : ce livre est sans doute scanné en images.'); } return changerUnite(sens); }
        S.vides = 0; if (sens < 0) r.debut = r.liste.length - 1; poser(r);
      });
    }).catch(function () { if (S && j === S.jeton) erreur('La suite n’a pas pu être lue.'); });
  }
  function suivante() { if (!S) return; S.i++; lire(); }
  function sauter(n) {
    if (!S || !S.liste) return;
    var joue = S.joue; taire(); S.i += n;
    if (S.i < 0) { S.i = 0; if (joue) changerUnite(-1); return; }
    if (joue) { reveiller(); lire(); } else if (S.liste[S.i]) S.lec.montrer(S.liste[S.i].ref);
  }
  function preparer(k, v) {
    if (!S.liste[k]) return null;
    if (!S.prets[k]) { S.prets[k] = calculer(S.liste[k].texte, v, vitesse()); S.prets[k].catch(function () {}); }
    return S.prets[k];
  }
  function lire() {
    if (!S || !S.joue || !S.liste) return;
    if (S.i >= S.liste.length) return changerUnite(1);
    var ph = S.liste[S.i], v = voixCourante(), j = S.jeton, i = S.i;
    if (!v) { erreur('Pas de voix en ' + nomLangue(S.lang) + ' ici. Touche « Voix » pour en importer une.'); return; }
    S.vides = 0; S.dite = true;
    if (v.sorte === 'tel') {
      if (son && !son.paused) son.pause();
      if (!S.verrou) veille(true);
      S.lec.montrer(ph.ref);
      var u = new SpeechSynthesisUtterance(ph.texte), parti = false; S.u = u;   /* gardée : Safari l'oublie sinon */
      u.voice = v.v; u.lang = v.v.lang; u.rate = vitesse();
      u.onstart = function () { parti = true; };
      u.onend = function () { if (S && S.joue && j === S.jeton) { clearTimeout(S.garde); suivante(); } };
      u.onerror = function (e) { if (S && S.joue && j === S.jeton && !/interrupted|canceled/.test(e.error || '')) erreur('Cette voix ne répond pas. Essaie-en une autre.'); };
      setTimeout(function () { if (S && S.joue && j === S.jeton && S.i === i) { try { synth.resume(); } catch (e) { /* rien */ } synth.speak(u); } }, synth.speaking || synth.pending ? 80 : 0);
      clearTimeout(S.garde);
      S.garde = setTimeout(function () { if (!parti && S && S.joue && j === S.jeton && !document.hidden) erreur('Cette voix ne répond pas. Essaie-en une autre.'); }, 6000);
      return;
    }
    veille(false);
    var p = preparer(i, v.v), tard = setTimeout(function () { if (S && j === S.jeton && S.i === i) dit('Je prépare la voix…'); }, 350);
    p.then(function (x) {
      clearTimeout(tard);
      if (!S || !S.joue || j !== S.jeton || S.i !== i) return;
      dit(''); S.lec.montrer(ph.ref);
      var a = lecteurSon(), avant = S.url;
      a.src = x.url; S.url = x.url; S.cours = { fin: x.fin, dernier: 0, fini: false }; delete S.prets[i];
      var q = a.play(); if (q && q.catch) q.catch(function (e) { if (S && S.joue && j === S.jeton && e.name === 'NotAllowedError') erreur('Touche Lecture encore une fois.'); });
      if (avant) setTimeout(function () { URL.revokeObjectURL(avant); }, 1000);
    }).catch(function (e) { clearTimeout(tard); if (S && j === S.jeton && e.message !== 'annule') erreur('Cette voix importée n’a pas pu parler sur cet appareil. Choisis une voix de l’appareil.'); });
    preparer(i + 1, v.v); preparer(i + 2, v.v); preparer(i + 3, v.v);
  }
  /* Un réglage change : on reprend la phrase en cours avec le nouveau. */
  function reprendre() { if (!S) return; var joue = S.joue; taire(); maj(); if (joue) { reveiller(); if (S.liste) lire(); else depuisPage(); } }

  /* ---------- barre et panneaux ---------- */
  function svg(d) { return '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="' + d + '"/></svg>'; }
  var LIRE = svg('M8 5v14l11-7z'), PAUSE = svg('M6 5h4v14H6zM14 5h4v14h-4z');
  function ouvrirPan(html) { S.pan._html = null; S.pan.innerHTML = html; S.pan.hidden = false; S.pan.classList.add('lv-grand'); S.pan.onclick = clicPan; S.pan.onchange = changePan; }
  function panVoix(note) {
    var v = voixCourante(), cle = v && v.cle, tel = voixTel(S.lang), imp = S.importees.filter(function (x) { return x.lang === S.lang; });
    var principales = ['fr', 'ar', 'en'], autre = principales.indexOf(S.lang) < 0;
    function ligne(c, nom, sous) { return '<div class="lv-voix' + (c === cle ? ' actif' : '') + '"><button class="lv-voix-c" data-voix="' + esc(c) + '" aria-pressed="' + (c === cle) + '">' + esc(nom) + '<small>' + esc(sous) + (c === cle ? ' · choisie' : '') + '</small></button><button class="lv-p" data-essai="' + esc(c) + '">Essayer</button></div>'; }
    ouvrirPan('<b class="lv-pt">Voix<button class="lv-b" data-ferme aria-label="Fermer">✕</button></b>' + (note ? '<p class="lv-note">' + esc(note) + '</p>' : '') + '<p class="lv-note lv-dit" data-dit role="status" hidden></p>' +
      '<h4>Langue du livre</h4><div class="lv-seg">' + principales.map(function (l) { return '<button data-lang="' + l + '"' + (l === S.lang ? ' class="actif"' : '') + '>' + LANGUES[l] + '</button>'; }).join('') +
      '<select data-langs aria-label="Autre langue"' + (autre ? ' class="actif"' : '') + '><option value="">Autre</option>' + Object.keys(LANGUES).filter(function (l) { return principales.indexOf(l) < 0; }).map(function (l) { return '<option value="' + l + '"' + (l === S.lang ? ' selected' : '') + '>' + LANGUES[l] + '</option>'; }).join('') + '</select></div>' +
      '<h4>Voix de cet appareil</h4>' + (tel.length ? tel.map(function (x) { return ligne('tel:' + x.voiceURI, x.name, x.lang + ' · rien à télécharger'); }).join('') : '<small>Aucune voix en ' + esc(nomLangue(S.lang)) + ' sur cet appareil.</small>') +
      '<h4>Mes voix importées</h4>' + (imp.length ? imp.map(function (x) { return ligne('imp:' + x.id, x.nom, mo(x.taille)); }).join('') : '<small>Aucune en ' + esc(nomLangue(S.lang)) + ' pour le moment.</small>') +
      '<button class="lv-or" data-import>＋ Importer une voix</button><small>BLESS retient ta voix et ta vitesse pour chaque langue.</small>');
  }
  var charge = {};
  function panImport(note) {
    var ids = {}; S.importees.forEach(function (v) { ids[v.id] = 1; });
    var l = CATALOGUE.slice().sort(function (a, b) { return (b.lang === S.lang) - (a.lang === S.lang); });
    ouvrirPan('<b class="lv-pt"><button class="lv-b" data-retour aria-label="Retour">‹</button>Importer une voix<button class="lv-b" data-ferme aria-label="Fermer">✕</button></b>' + (note ? '<p class="lv-note">' + esc(note) + '</p>' : '') +
      '<h4>Voix gratuites proposées</h4>' + l.map(function (c) {
        return '<div class="lv-voix"><span class="lv-voix-c">' + esc(c.nom + ' · ' + c.qui) + '<small>' + mo(c.t) + '</small></span>' + (ids[c.id] ? '<small>Ajoutée</small>' : charge[c.id] != null ? '<small data-av="' + c.id + '">' + charge[c.id] + ' %</small>' : '<button class="lv-p" data-tel="' + c.id + '">Télécharger</button>') + '</div>';
      }).join('') + '<small>De préférence en Wi-Fi. Au premier usage, le moteur (environ 34 Mo) se télécharge aussi, une seule fois.</small>' +
      '<h4>Depuis mes fichiers</h4><label class="lv-or">Choisir les 2 fichiers d’une voix<input type="file" multiple data-fichiers hidden></label><small>Voix au format « Piper » : le fichier .onnx et le fichier .onnx.json, choisis ensemble. Un MP3 ou un mémo vocal ne peut pas devenir une voix.</small>' +
      (S.importees.length ? '<h4>Sur cet appareil · ' + mo(S.importees.reduce(function (a, v) { return a + v.taille; }, 0)) + '</h4>' + S.importees.map(function (v) { return '<div class="lv-voix"><span class="lv-voix-c">' + esc(v.nom) + '<small>' + esc(nomLangue(v.lang)) + ' · ' + mo(v.taille) + '</small></span><button class="lv-p" data-suppr="' + esc(v.id) + '">' + (S.sure === v.id ? 'Oui, retirer' : 'Retirer') + '</button></div>'; }).join('') : ''));
  }
  function ajoutee(v) {
    if (!S) return;
    prefs().voix[v.lang] = 'imp:' + v.id; S.o.regle(prefs());
    return voixImportees().then(function (l) {
      if (!S) return; S.importees = l;
      if (v.lang === S.lang) reprendre(); else maj();
      if (!S.pan.hidden && S.pan.querySelector('[data-retour]')) panImport('Voix « ' + v.nom + ' » ajoutée' + (v.lang === S.lang ? ' et choisie.' : ', pour tes livres en ' + nomLangue(v.lang) + '.'));
    });
  }
  function pbImport(e) {
    var m = e && e.message;
    return m === 'deux' ? 'Choisis les deux fichiers ensemble : .onnx et .onnx.json.' : m === 'format' ? 'Ces fichiers ne sont pas une voix « Piper ».' : m === 'incomplet' ? 'Téléchargement incomplet : rien n’a été gardé. Réessaie.' :
      e && e.name === 'QuotaExceededError' ? 'Plus assez de place sur cet appareil.' : 'La voix n’a pas pu être téléchargée. Vérifie internet et réessaie.';
  }
  function choisir(c) { prefs().voix[S.lang] = c; S.o.regle(prefs()); }
  function clicPan(ev) {
    var b = ev.target.closest('button'); if (!b || !S) return; var d = b.dataset;
    if ('ferme' in d) S.pan.hidden = true;
    else if ('retour' in d) panVoix();
    else if ('import' in d) { S.sure = null; panImport(); }
    else if (d.lang) changerLangue(d.lang);
    else if (d.voix) { choisir(d.voix); reprendre(); garderPlace(panVoix); }
    else if (d.essai) { choisir(d.essai); garderPlace(panVoix); essayer(); }
    else if (d.tel) {
      var c = CATALOGUE.filter(function (x) { return x.id === d.tel; })[0]; charge[c.id] = 0; garderPlace(panImport);
      telecharger(c, function (p) { charge[c.id] = p; var z = S && S.pan.querySelector('[data-av="' + c.id + '"]'); if (z) z.textContent = p + ' %'; })
        .then(function (v) { delete charge[c.id]; return ajoutee(v); }, function (e) { delete charge[c.id]; if (S && !S.pan.hidden && S.pan.querySelector('[data-retour]')) panImport(pbImport(e)); else dit(pbImport(e)); });
    } else if (d.suppr) {
      if (S.sure !== d.suppr) { S.sure = d.suppr; return garderPlace(panImport); }
      S.sure = null; Sons.effacer('voix:' + d.suppr).then(voixImportees).then(function (l) { if (!S) return; S.importees = l; reprendre(); panImport('Voix retirée.'); });
    }
  }
  function garderPlace(f) { var y = S.pan.scrollTop; f(); S.pan.scrollTop = y; }
  function changePan(ev) {
    var t = ev.target;
    if (t.matches('[data-langs]') && t.value) changerLangue(t.value);
    if (t.matches('[data-fichiers]') && t.files.length) importerFichiers(Array.prototype.slice.call(t.files)).then(ajoutee).catch(function (e) { if (S) panImport(pbImport(e)); });
  }
  function changerLangue(l) { S.lang = l; S.o.livre.langue = l; S.o.regle(prefs()); reprendre(); garderPlace(panVoix); }
  var EXEMPLE = { fr: 'Bonjour. Voici la voix qui te lira ce livre.', ar: 'السلام عليكم. هذا هو الصوت الذي سيقرأ لك الكتاب.', en: 'Hello. This is the voice that will read your book.', es: 'Hola. Esta es la voz que leerá tu libro.', de: 'Hallo. Diese Stimme liest dir das Buch vor.', it: 'Ciao. Questa è la voce che leggerà il tuo libro.' };
  /* « Essayer » : une phrase d'exemple, puis silence. Le panneau dit toujours ce qui se passe. */
  function essayer() {
    pause(); Sons.pause(); maj();
    var v = voixCourante(), texte = EXEMPLE[S.lang] || (S.liste && S.liste[0] && S.liste[0].texte) || S.o.livre.titre, j = S.jeton;
    function ici() { return S && j === S.jeton && !S.joue; }
    if (!v) { dit('Cette voix n’est plus sur cet appareil.'); return; }
    if (v.sorte === 'tel') { dit('Un instant…'); parler(1); return; }
    reveiller(); dit(ouvrier ? 'Je prépare la voix…' : 'Je prépare la voix… La première fois, cela peut prendre une minute.');
    calculer(texte, v.v, vitesse()).then(function (x) {
      if (!ici()) return;
      var a = lecteurSon(); a.src = x.url;
      return a.play().then(function () {
        dit('🔊 ' + v.nom + ' parle. Rien entendu ? Vérifie le volume.');
        setTimeout(function () { if (ici()) { a.pause(); dit(''); } URL.revokeObjectURL(x.url); }, x.fin * 1000 + 400);
      });
    }).catch(function (e) { if (ici()) dit(e.message === 'annule' ? '' : e.name === 'NotAllowedError' ? 'La voix est prête. Touche « Essayer » encore une fois.' : 'Cette voix n’a pas pu parler sur cet appareil.'); });
    /* Voix de l'appareil : tout de suite dans le toucher ; sans réponse, un second essai, puis un message clair. */
    function parler(essai) {
      var u = S.u = new SpeechSynthesisUtterance(texte), parti = false;
      u.voice = v.v; u.lang = v.v.lang; u.rate = vitesse();
      u.onstart = function () { parti = true; clearTimeout(S && S.garde); if (ici()) dit('🔊 ' + v.nom + ' parle. Rien entendu ? Vérifie le volume.'); };
      u.onend = function () { if (S && S.u === u && ici()) { clearTimeout(S.garde); dit(''); } };
      u.onerror = function (e) { if (S && S.u === u && ici() && !/interrupted|canceled/.test(e.error || '')) rate(); };
      function rate() {
        clearTimeout(S.garde); S.u = null;
        try { synth.cancel(); } catch (e) { /* rien */ }
        if (essai < 2) return setTimeout(function () { if (ici()) parler(2); }, 250);
        dit(v.v.localService === false ? 'Cette voix passe par internet et ne répond pas. Essaie-en une autre.' : 'Cette voix ne répond pas sur cet appareil. Essaie-en une autre.');
      }
      function va() { if (!ici()) return; try { synth.resume(); } catch (e) { /* rien */ } synth.speak(u); }
      if (synth.speaking || synth.pending) { synth.cancel(); setTimeout(va, 120); } else va();
      clearTimeout(S.garde); S.garde = setTimeout(function () { if (!parti && ici()) rate(); }, 3500);
    }
  }

  /* o = { livre, reglages, regle } ; lec = { phrases(depuisPage, langue), suite(sens), montrer(ref), effacer(), texte(), langue() } */
  function ouvrir(o, lec, zone, pan) {
    if (S) { if (S.joue) pause(); else jouer(); return; }
    var bar = document.createElement('div'); bar.className = 'lv-lect';
    bar.innerHTML = '<div class="lv-info2" role="status" hidden></div><div class="lv-lect-r"><button data-x="ferme" aria-label="Arrêter la lecture à voix haute">✕</button><button data-x="avant" aria-label="Phrase précédente">' + svg('M6 5h2v14H6zM20 5v14L9 12z') + '</button><button data-x="jouer" class="lv-gros"></button><button data-x="apres" aria-label="Phrase suivante">' + svg('M16 5h2v14h-2zM4 5v14l11-7z') + '</button><button data-x="lang" class="lv-lg"></button></div>' +
      '<div class="lv-lect-c"><button data-x="voix"></button><div class="lv-vit"><span>Vitesse</span><input type="range" data-vitesse min="' + VMIN + '" max="' + VMAX + '" step="0.05" aria-label="Vitesse de la voix"><button data-x="un" title="Revenir à 1×" aria-label="Revenir à la vitesse normale"></button></div></div>';
    zone.after(bar);
    S = { o: o, lec: lec, bar: bar, pan: pan, info: bar.firstChild, lang: o.livre.langue || 'fr', importees: [], prets: {}, jeton: 0, i: 0, liste: null, joue: false };
    var s = S;
    /* pendant qu'on glisse, on montre le chiffre ; la voix change quand on lâche */
    var barre = bar.querySelector('[data-vitesse]');
    barre.addEventListener('input', function () { if (S) { S.glisse = true; bar.querySelector('[data-x=un]').textContent = fois(+barre.value); } });
    barre.addEventListener('change', function () { if (S) { S.glisse = false; changerVitesse(+barre.value); } });
    bar.onclick = function (ev) {
      var b = ev.target.closest('[data-x]'); if (!b) return; var x = b.dataset.x;
      if (x === 'jouer') { if (S.joue) pause(); else jouer(); }
      else if (x === 'avant') sauter(-1); else if (x === 'apres') sauter(1);
      else if (x === 'ferme') fermer(); else if (x === 'un') changerVitesse(1);
      else if (!pan.hidden && pan.querySelector('[data-essai],[data-import]')) pan.hidden = true; else panVoix();
    };
    S.attente = Promise.all([voixImportees(), o.livre.langue ? null : Promise.all([lec.texte(), lec.langue()]).then(function (r) { return langue(r[0], r[1]); }).catch(function () { return 'fr'; })]).then(function (r) {
      if (S !== s) return; s.importees = r[0]; if (r[1]) s.lang = r[1]; maj();
    });
    if (synth && synth.addEventListener) { S.chg = maj; synth.addEventListener('voiceschanged', maj); }
    if ('mediaSession' in navigator) {
      try { navigator.mediaSession.metadata = new MediaMetadata({ title: o.livre.titre, artist: 'Lecture à voix haute', artwork: [{ src: 'img/icone-512.png', sizes: '512x512', type: 'image/png' }] }); } catch (e) { /* rien */ }
      [['play', jouer], ['pause', pause], ['previoustrack', function () { sauter(-1); }], ['nexttrack', function () { sauter(1); }]].forEach(function (h) { try { navigator.mediaSession.setActionHandler(h[0], h[1]); } catch (e) { /* rien */ } });
    }
    maj(); jouer();
  }
  function fermer() {
    if (!S) return;
    pause(); S.lec.effacer(); S.bar.remove(); if (S.pan.classList.contains('lv-grand')) { S.pan.hidden = true; S.pan.classList.remove('lv-grand'); S.pan.onclick = S.pan.onchange = null; }
    if (synth && synth.removeEventListener) synth.removeEventListener('voiceschanged', maj);
    if (S.url) URL.revokeObjectURL(S.url);
    if (son) { son.removeAttribute('src'); son.load(); }
    if ('mediaSession' in navigator) { ['play', 'pause', 'previoustrack', 'nexttrack'].forEach(function (h) { try { navigator.mediaSession.setActionHandler(h, null); } catch (e) { /* rien */ } }); navigator.mediaSession.metadata = null; navigator.mediaSession.playbackState = 'none'; }
    S = null; arreterMoteur(); demandes = {}; prevenir();
  }
  /* L'utilisateur a tourné la page lui-même : on lit à partir de là. */
  function page() { if (!S) return; if (S.joue) { reveiller(); depuisPage(); } else { S.liste = null; S.lec.effacer(); } }
  document.addEventListener('visibilitychange', function () {
    if (document.hidden || !S || !S.joue) return;
    var v = voixCourante(); if (!v) return;
    if (v.sorte === 'tel') { S.verrou = null; if (!synth.speaking) { S.jeton++; lire(); } }
    else if (son && son.paused && S.cours) son.play().catch(function () { erreur('Touche Lecture pour reprendre.'); });
  });

  return { ouvrir: ouvrir, fermer: fermer, jouer: jouer, pause: pause, sauter: sauter, ecouter: function (f) { ecouteurs.push(f); }, page: page, langue: langue, decouper: decouper, ouverte: function () { return !!S; }, etat: function () { return S && { joue: S.joue, id: S.o.livre.id, info: S.info.textContent, i: S.i, n: S.liste ? S.liste.length : 0, texte: S.liste && S.liste[S.i] ? S.liste[S.i].texte : '', lang: S.lang, voix: (voixCourante() || {}).cle || null, vitesse: vitesse() }; } };
})();
