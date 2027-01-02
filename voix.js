/* BLESS – lecture des livres à voix haute, dans la langue du livre.
   Deux sortes de voix : celles de l'appareil (iPhone, PC) et celles du catalogue (voix-catalogue.js), calculées sur l'appareil.
   Le lecteur (livres.js) donne les phrases, chapitre après chapitre, et montre celle qui est lue. */
var Voix = (function () {
  'use strict';
  var LANGUES = { fr: 'Français', ar: 'العربية', en: 'English', es: 'Español', de: 'Deutsch', it: 'Italiano', pt: 'Português', nl: 'Nederlands', tr: 'Türkçe', ru: 'Русский', el: 'Ελληνικά', he: 'עברית', zh: '中文', ja: '日本語', ko: '한국어' };
  var VMIN = 0.25, VMAX = 3;   /* vitesse : une barre à glisser, par pas de 0,05 */
  var FANTAISIE = /^(albert|bad news|bahh|bells|boing|bubbles|cellos|good news|jester|organ|superstar|trinoids|whisper|wobble|zarvox|fred|junior|kathy|ralph)\b/i;
  var synth = window.speechSynthesis || null;
  function esc(s) { return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); }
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

  /* ---------- voix de l'appareil (les voix installées sont dans voix-catalogue.js) ---------- */
  function voixTel(lg) {
    var l = [], vu = {};
    try { l = synth ? synth.getVoices() : []; } catch (e) { l = []; }
    return l.filter(function (v) {
      if (String(v.lang).toLowerCase().split(/[-_]/)[0] !== lg || FANTAISIE.test(v.name) || vu[v.voiceURI]) return false;
      vu[v.voiceURI] = 1; return true;
    });
  }

  /* ---------- moteurs de calcul : Piper (voix-moteur.js) ou Supertonic (voix-super.js), un seul à la fois ---------- */
  var ouvrier = null, sorteOuvrier = '', demandes = {}, num = 0, tour = 0;
  function moteur(sorte) {
    if (ouvrier && sorteOuvrier === sorte) return ouvrier;
    arreterMoteur();
    ouvrier = new Worker(sorte === 'super' ? 'voix-super.js' : 'voix-moteur.js'); sorteOuvrier = sorte;
    ouvrier.onmessage = function (e) {
      var d = demandes[e.data.n]; if (!d) return; delete demandes[e.data.n];
      if (e.data.annule) d.non(new Error('annule')); else if (e.data.erreur) d.non(new Error(e.data.erreur)); else d.oui(e.data);
    };
    ouvrier.onerror = function (e) { if (e.preventDefault) e.preventDefault(); arreterMoteur('moteur'); };
    return ouvrier;
  }
  function arreterMoteur(m) {
    if (ouvrier) { ouvrier.terminate(); ouvrier = null; }
    var l = demandes; demandes = {}; Object.keys(l).forEach(function (k) { l[k].non(new Error(m || 'annule')); });
  }
  function vider() { tour++; if (ouvrier) ouvrier.postMessage({ quoi: 'vider', tour: tour }); }
  /* c = voix choisie ; le son est toujours calculé à vitesse normale, le lecteur accélère ou ralentit ensuite sans changer le ton. */
  function calculer(texte, c, lg, pas) {
    var t0 = Date.now(), v = c.v;
    return new Promise(function (oui, non) {
      var n = ++num, sup = v.moteur === 'super', w = moteur(sup ? 'super' : 'piper'); demandes[n] = { oui: oui, non: non };   /* changer de moteur annule les demandes d'avant, pas celle-ci */
      w.postMessage({ n: n, tour: tour, texte: texte, vitesse: 1, lang: lg, pas: pas, voix: sup ? { id: v.id, style: c.style, fichiers: v.fichiers } : { id: v.id, conf: v.conf, onnx: v.onnx } });
    }).then(function (r) { return { url: URL.createObjectURL(wav(r.son, r.hz)), fin: r.son.length / r.hz, ms: r.ms || Date.now() - t0 }; });
  }
  /* Le son est suivi d'un silence : le lecteur tourne en boucle dessus en attendant la phrase suivante, sans jamais s'arrêter
     (sinon l'iPhone refuse de repartir quand l'écran est verrouillé). */
  var QUEUE = 4;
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
  function rythme() { if (!son) return; son.defaultPlaybackRate = son.playbackRate = S ? vitesse() : 1; }
  function surveiller() {
    if (!S || !S.joue || !S.cours) return;
    var t = son.currentTime, c = S.cours;
    if (!c.fini && (t >= c.fin || t + 1 < c.dernier)) { c.fini = true; if (t < c.fin) son.currentTime = c.fin; suivante(); return; }
    if (c.fini && (t > c.fin + QUEUE - 1.3 || t < c.fin)) son.currentTime = c.fin + 0.05;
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
  function changerVitesse(x) {
    x = Math.round(Math.max(VMIN, Math.min(VMAX, x)) * 20) / 20; if (x === vitesse()) return maj();
    prefs().vitesses[S.lang] = x; S.o.regle(prefs());
    var v = voixCourante(); if (v && v.sorte === 'calc') { rythme(); maj(); avance(); } else reprendre();
  }
  function vitesse() { return prefs().vitesses[S.lang] || 1; }
  function voixCourante() { return CataVoix.courante(prefs(), S.lang, S.installees); }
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
    S.bar.querySelector('[data-x=voix]').setAttribute('aria-label', 'Voix : ' + (v ? v.nom : 'aucune'));
    S.bar.querySelector('.lv-pil').textContent = fois(vitesse());
    var proches = voixProches(v), cle = proches.map(function (x) { return x.cle; }).join() + (v && v.cle);
    if (S.segCle !== cle) { S.segCle = cle; S.bar.querySelector('.lv-e-seg').innerHTML = proches.map(function (x) { return '<button data-voix="' + esc(x.cle) + '" aria-pressed="' + (x.cle === (v && v.cle)) + '">' + esc(x.court || x.nom) + '</button>'; }).join('') + '<button data-x="voix">' + (proches.length ? 'Autres' : 'Choisir une voix') + '</button>'; }
    var g = S.bar.querySelector('[data-vitesse]'); if (!S.glisse) { g.value = vitesse(); S.bar.querySelector('[data-x=un]').textContent = fois(vitesse()); }
    if ('mediaSession' in navigator) navigator.mediaSession.playbackState = S.joue ? 'playing' : 'paused';
    avance(); place(); lune(); prevenir();
  }
  /* Minuteur de sommeil : il est tenu par l'app (window.Minuteur), le même que pour la musique. */
  var luneSuivie = false, DUREES = [[15, '15 min'], [30, '30 min'], [45, '45 min'], [60, '1 h'], [90, '1 h 30'], [120, '2 h']];
  function lune() {
    if (!S) return; var b = S.bar.querySelector('.lv-lune'), M = window.Minuteur; b.hidden = !M; if (!M) return;
    if (!luneSuivie) { luneSuivie = true; M.ecouter(lune); }
    var t = M.texte() || ''; if (!/^\d/.test(t)) t = '';   /* « À la fin » ne vaut que pour la musique */
    var h = trait('M20 14.5A8.5 8.5 0 1 1 9.5 4 7 7 0 0 0 20 14.5z') + (t ? '<span>' + esc(t) + '</span>' : '');
    if (b._t !== t || !b.firstChild) { b._t = t; b.innerHTML = h; b.classList.toggle('on', !!t); b.setAttribute('aria-label', t ? 'Minuteur de sommeil : arrêt dans ' + t : 'Minuteur de sommeil'); }
    var p = !S.pan.hidden && S.pan.dataset.cle === 'lune' && S.pan.querySelector('[data-reste]'); if (p) p.textContent = t ? 'La lecture s’arrêtera dans ' + t + '.' : 'La lecture s’arrêtera toute seule. Ta place dans le livre est gardée.';
  }
  function panLune() {
    var M = window.Minuteur; if (!M) return;
    ouvrirPan('<b class="lv-pt">Minuteur de sommeil<button class="lv-b" data-ferme aria-label="Fermer">✕</button></b><small data-reste role="status"></small><div class="lv-durees">' + DUREES.map(function (d) { return '<button data-min="' + d[0] + '">' + d[1] + '</button>'; }).join('') + '</div>' + (/^\d/.test(M.texte() || '') ? '<button class="lv-b large" data-min="0">Annuler le minuteur</button>' : ''));
    S.pan.dataset.cle = 'lune'; S.pan.classList.remove('lv-grand'); lune();
  }
  /* La voix choisie et une autre, pour changer d'un toucher. */
  function voixProches(v) {
    var l = CataVoix.pour(S.lang, S.installees).concat(voixTel(S.lang).map(function (x) { return { cle: 'tel:' + x.voiceURI, nom: x.name.replace(/\s*\(.*$/, '') }; })), i = -1;
    l.forEach(function (x, k) { if (v && x.cle === v.cle) i = k; }); if (!l.length) return [];
    if (i < 0) return l.slice(0, 2);
    var a = l[i], b = a.style ? l.filter(function (x) { return x.style && x.style[0] !== a.style[0]; })[0] : l[i + 1] || l[i - 1];
    return b ? [a, b].sort(function (x, y) { return l.indexOf(x) - l.indexOf(y); }) : [a];
  }

  /* ----- l'avance : les phrases suivantes sont calculées d'avance, même téléphone verrouillé ----- */
  var AVANCE = 600, AVANCE_PAUSE = 300;   /* secondes de voix gardées prêtes, en lecture / en pause */
  function prete() { var k = S.i, s = 0; if (S.liste) while (k < S.liste.length && S.liste[k].son && S.liste[k].dur) { s += S.liste[k].dur; k++; } return { k: k, s: s }; }
  function avance() {
    if (!S) return; var v = voixCourante(), t = '', z = S.bar.querySelector('.lv-av');
    if (v && v.sorte === 'tel') t = S.joue ? 'Voix du téléphone : elle peut se taire quand l’écran se verrouille.' : '';
    else if (v && S.liste) {
      var p = prete(), min = Math.floor(p.s / vitesse() / 60), debit = S.cms > 4000 ? S.cson / (S.cms / 1000) : 0;
      if (S.finie && p.k >= S.liste.length && p.k > S.i) t = '🔒 Tout est prêt jusqu’à la fin';
      else if (min >= 1) t = '🔒 ' + min + ' min d’avance : tu peux verrouiller le téléphone';
      else if (debit && debit < vitesse() * 1.05) t = 'Calcul plus lent que la lecture : baisse la vitesse, ou laisse en pause pour prendre de l’avance.';
      else if (S.joue) t = 'Je prends de l’avance… ' + Math.round(p.s / vitesse()) + ' s';
    }
    if (z.textContent !== t) { z.textContent = t; z.hidden = !t; }
  }
  function jeter(p) { if (!p.son) return; var x = p.son; p.son = null; p.dur = 0; x.then(function (r) { if (!S || S.url !== r.url) URL.revokeObjectURL(r.url); }, function () {}); }
  function oublier() { if (!S) return; S.four++; (S.liste || []).forEach(jeter); S.pompe = false; vider(); }
  function cuire(p, v) {
    if (!p.son) {
      var s = S, f = S.four, moi;
      /* réseau de confiance : peu d'étapes pour démarrer vite, plus d'étapes (plus joli) dès qu'il y a de l'avance */
      moi = p.son = calculer(p.texte, v, s.lang, prete().s > 90 ? 8 : 5);
      moi.then(function (r) { if (S !== s || f !== s.four) { if (p.son !== moi) URL.revokeObjectURL(r.url); return; } p.dur = r.fin; s.cson += r.fin; s.ccar += p.texte.length; s.cms += r.ms; avance(); }, function () { if (p.son === moi) p.son = null; });
    }
    return p.son;
  }
  function pomper() {
    if (!S || S.pompe || S.panne || !S.liste) return;
    var v = voixCourante(), s = S, f = S.four; if (!v || v.sorte !== 'calc') return;
    var p = prete(); while (p.k < S.liste.length && S.liste[p.k].son) p.k++;
    if (p.s >= (S.joue ? AVANCE : AVANCE_PAUSE)) return avance();
    if (p.k >= S.liste.length && S.finie) return avance();
    S.pompe = true;
    (p.k >= S.liste.length ? etendre() : cuire(S.liste[p.k], v)).then(function () { return true; }, function (e) { if (e.message !== 'annule' && S === s) S.panne = true; return false; }).then(function () { if (S === s && f === s.four) { s.pompe = false; pomper(); } });
  }
  /* Ajoute la suite du livre (page ou chapitre suivant), lue en coulisse. */
  function etendre() {
    if (S.suite) return S.suite;
    var s = S, l = S.liste;
    return (s.suite = s.lec.apres(s.dernier, s.lang).then(function (r) {
      s.suite = null; if (S !== s || s.liste !== l) return false;
      if (!r || !r.length) { s.finie = true; return false; }
      Array.prototype.push.apply(l, r); s.dernier = r[r.length - 1].u; paroles(); return true;
    }, function (e) { s.suite = null; throw e; }));
  }

  /* Arrête la voix en cours, sans fermer la barre ; ce qui est calculé reste prêt. */
  function taire() {
    if (!S) return;
    S.jeton++; S.cours = null; clearTimeout(S.garde);
    try { if (synth) synth.cancel(); } catch (e) { /* rien */ }
  }
  function veille(oui) {
    if (S && S.verrou) { S.verrou.release().catch(function () {}); S.verrou = null; }
    if (oui && navigator.wakeLock && S) { var s = S; navigator.wakeLock.request('screen').then(function (w) { if (S === s && s.joue) s.verrou = w; else w.release(); }).catch(function () {}); }
  }
  function pause() {
    if (!S) return; var c = S.joue && S.cours && !S.cours.fini ? S.cours : S.repos; S.joue = false; taire(); if (son) son.pause();
    S.repos = c && c.p === (S.liste || [])[S.i] ? c : null;   /* on repartira au milieu de la phrase */
    veille(false); dit(''); maj(); pomper();
  }
  function erreur(t) { pause(); dit(t); }
  function jouer() {
    if (!S || S.joue) return;
    Sons.pause(); S.panne = false;
    var c = S.repos; S.repos = null;
    if (c && son && son.src === c.url && S.liste && S.liste[S.i] === c.p) {
      S.joue = true; S.cours = c; rythme(); dit(''); maj();
      son.play().catch(function () { S.cours = null; erreur('Touche Lecture encore une fois.'); }); pomper(); return;
    }
    reveiller(); S.joue = true; dit(''); maj();
    var j = ++S.jeton;
    S.attente.then(function () { if (S && j === S.jeton) { if (S.liste) lire(); else depuisPage(); } });
  }
  function depuisPage() {
    if (!S) return;
    taire(); oublier(); S.liste = null; S.repos = null; S.finie = false; S.suite = null; var j = S.jeton;
    S.lec.phrases(S.lang).then(function (r) {
      if (!S || j !== S.jeton) return;
      S.liste = r.liste; S.i = r.debut || 0; S.dernier = r.u; S.finieDite = false; if (S.joue) lire(); else { paroles(); place(); }
    }).catch(function () { if (S && j === S.jeton) erreur('Cette page n’a pas pu être lue.'); });
  }
  function suivante() { if (!S) return; S.i++; lire(); }
  function sauter(n) {
    if (!S || !S.liste) return;
    var joue = S.joue; taire(); S.repos = null;
    if (S.i + n < 0) {
      var s = S, j = S.jeton, l = S.liste, u = l.length ? l[0].u : S.dernier;
      S.lec.avant(u, S.lang).then(function (r) {
        if (S !== s || s.liste !== l || j !== s.jeton) return;
        if (r && r.length) { Array.prototype.unshift.apply(l, r); s.i = r.length - 1; } else s.i = 0;
        if (joue) lire(); else if (l[s.i]) S.lec.montrer(l[s.i].ref, document.hidden); paroles(); place();
      }).catch(function () { if (S === s && joue) lire(); });
      if (joue) reveiller(); return;
    }
    S.i = Math.min(S.i + n, S.liste.length); S.panne = false;
    if (joue) { reveiller(); lire(); } else if (S.liste[S.i]) S.lec.montrer(S.liste[S.i].ref, document.hidden);
    paroles(); maj();
  }
  function lire() {
    if (!S || !S.joue || !S.liste) return;
    var j = S.jeton, i = S.i;
    if (i >= S.liste.length) {
      if (S.finie) { S.i = S.liste.length; S.finieDite = true; S.liste.forEach(jeter); S.liste = null; return erreur(!S.dite ? 'Aucun texte à lire : ce livre est sans doute scanné en images.' : 'Fin du livre.'); }
      return void etendre().then(function () { if (S && j === S.jeton) lire(); }, function () { if (S && j === S.jeton) erreur('La suite n’a pas pu être lue.'); });
    }
    var ph = S.liste[i], v = voixCourante();
    if (!v) { erreur('Pas de voix en ' + nomLangue(S.lang) + ' ici. Touche « Voix », puis « Catalogue des voix ».'); return; }
    S.dite = true; paroles(); place();
    if (S.liste.length - i < 6 && !S.finie) etendre().catch(function () {});
    if (v.sorte === 'tel') {
      if (son && !son.paused) son.pause();
      if (!S.verrou) veille(true);
      S.lec.montrer(ph.ref, document.hidden);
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
    if (S.verrou) veille(false);
    var tard = setTimeout(function () { if (S && j === S.jeton && S.i === i) dit(S.cson ? 'Je prépare la suite…' : 'Je prépare la voix… La première fois, cela peut prendre une minute.'); }, 500);
    cuire(ph, v).then(function (x) {
      clearTimeout(tard);
      if (!S || !S.joue || j !== S.jeton || S.i !== i) return;
      dit(''); S.lec.montrer(ph.ref, document.hidden);
      var a = lecteurSon(), k; S.url = x.url; S.cours = { p: ph, url: x.url, fin: x.fin, dernier: 0, fini: false };
      a.src = x.url; rythme();
      var q = a.play(); rythme(); if (q && q.catch) q.catch(function (e) { if (S && S.joue && j === S.jeton && e.name === 'NotAllowedError') erreur('Touche Lecture encore une fois.'); });
      for (k = i - 4; k < i - 2; k++) if (S.liste[k]) jeter(S.liste[k]);
      avance(); pomper();
    }).catch(function (e) { clearTimeout(tard); if (S && S.joue && j === S.jeton && S.i === i && e.message !== 'annule') erreur('Cette voix n’a pas pu parler sur cet appareil. Choisis-en une autre avec « Voix ».'); });
    pomper();
  }
  /* Un réglage change : on reprend la phrase en cours avec le nouveau. */
  function reprendre() { if (!S) return; var joue = S.joue; taire(); S.repos = null; S.panne = false; S.cson = S.cms = S.ccar = 0; oublier(); maj(); if (joue) { reveiller(); if (S.liste) lire(); else depuisPage(); } }

  /* ---------- barre et panneau ---------- */
  function svg(d) { return '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="' + d + '"/></svg>'; }
  var LIRE = svg('M8 5v14l11-7z'), PAUSE = svg('M6 5h4v14H6zM14 5h4v14h-4z');
  function ouvrirPan(html) { S.pan.innerHTML = html; S.pan.dataset.cle = 'voix'; S.pan.hidden = false; S.pan.classList.add('lv-grand'); S.pan.onclick = clicPan; S.pan.onchange = changePan; S.pan.oninput = null; }
  function panVoix() {
    var v = voixCourante(), cle = v && v.cle, tel = voixTel(S.lang), calc = CataVoix.pour(S.lang, S.installees), sup = S.installees.some(function (x) { return x.moteur === 'super'; });
    var principales = ['fr', 'ar', 'en'], autre = principales.indexOf(S.lang) < 0;
    function ligne(c, nom, sous) { return '<div class="lv-voix' + (c === cle ? ' actif' : '') + '"><button class="lv-voix-c" data-voix="' + esc(c) + '" aria-pressed="' + (c === cle) + '">' + esc(nom) + '<small>' + esc(sous) + (c === cle ? ' · choisie' : '') + '</small></button><button class="lv-p" data-essai="' + esc(c) + '">Essayer</button></div>'; }
    ouvrirPan('<b class="lv-pt">Voix<button class="lv-b" data-ferme aria-label="Fermer">✕</button></b><p class="lv-note lv-dit" data-dit role="status" hidden></p>' +
      '<h4>Langue du livre</h4><div class="lv-seg">' + principales.map(function (l) { return '<button data-lang="' + l + '"' + (l === S.lang ? ' class="actif"' : '') + '>' + LANGUES[l] + '</button>'; }).join('') +
      '<select data-langs aria-label="Autre langue"' + (autre ? ' class="actif"' : '') + '><option value="">Autre</option>' + Object.keys(LANGUES).filter(function (l) { return principales.indexOf(l) < 0; }).map(function (l) { return '<option value="' + l + '"' + (l === S.lang ? ' selected' : '') + '>' + LANGUES[l] + '</option>'; }).join('') + '</select></div>' +
      '<button class="lv-or" data-cata>🎙️ Catalogue des voix' + (sup ? '' : ' : des voix plus naturelles') + '</button>' +
      '<h4>Voix installées</h4>' + (calc.length ? calc.map(function (x) { return ligne(x.cle, x.nom, x.sous); }).join('') : '<small>Aucune dans cette langue. Une voix installée continue de lire téléphone verrouillé.</small>') +
      '<h4>Voix de cet appareil</h4>' + (tel.length ? tel.map(function (x) { return ligne('tel:' + x.voiceURI, x.name, x.lang + ' · rien à télécharger'); }).join('') : '<small>Aucune voix en ' + esc(nomLangue(S.lang)) + ' sur cet appareil.</small>') +
      '<small>BLESS retient ta voix et ta vitesse pour chaque langue.</small>');
  }
  function choisir(c) { prefs().voix[S.lang] = c; S.o.regle(prefs()); }
  /* Une voix a été installée, supprimée ou choisie dans le catalogue. */
  function rafraichir() {
    if (!S) return Promise.resolve(); var s = S, avant = (voixCourante() || {}).cle;
    return CataVoix.installees().then(function (l) { if (S !== s) return; s.installees = l; if ((voixCourante() || {}).cle !== avant) reprendre(); else maj(); if (!s.pan.hidden && s.pan.dataset.cle === 'voix') garderPlace(panVoix); });
  }
  function clicPan(ev) {
    var b = ev.target.closest('button'); if (!b || !S) return; var d = b.dataset;
    if ('ferme' in d) S.pan.hidden = true;
    else if (d.min) { S.pan.hidden = true; window.Minuteur.regler(+d.min); lune(); }
    else if ('cata' in d) CataVoix.ouvrir({ reglages: prefs(), regle: S.o.regle, lang: S.lang, change: rafraichir });
    else if (d.lang) changerLangue(d.lang);
    else if (d.voix) { choisir(d.voix); reprendre(); garderPlace(panVoix); }
    else if (d.essai) essayer(d.essai);
  }
  function garderPlace(f) { var y = S.pan.scrollTop; f(); S.pan.scrollTop = y; }
  function changePan(ev) { var t = ev.target; if (t.matches('[data-langs]') && t.value) changerLangue(t.value); }
  function changerLangue(l) { S.lang = l; S.o.livre.langue = l; S.o.regle(prefs()); var joue = S.joue; taire(); oublier(); S.liste = null; S.repos = null; maj(); if (joue) { reveiller(); depuisPage(); } garderPlace(panVoix); }
  var EXEMPLE = { fr: 'Bonjour. Voici la voix qui te lira ce livre.', ar: 'السلام عليكم. هذا هو الصوت الذي سيقرأ لك الكتاب.', en: 'Hello. This is the voice that will read your book.', es: 'Hola. Esta es la voz que leerá tu libro.', de: 'Hallo. Diese Stimme liest dir das Buch vor.', it: 'Ciao. Questa è la voce che leggerà il tuo libro.', pt: 'Olá. Esta é a voz que vai ler o seu livro.', nl: 'Hallo. Dit is de stem die je boek voorleest.', tr: 'Merhaba. Kitabını okuyacak ses bu.', ru: 'Здравствуйте. Этот голос прочитает вам книгу.' };
  /* Une phrase d'exemple avec une voix installée (catalogue). */
  function echantillon(c, lg) { if (!S) vider(); return calculer(EXEMPLE[lg] || EXEMPLE.en, c, lg, 8); }
  function voixDe(c) { var k = CataVoix.pour(S.lang, S.installees).filter(function (x) { return x.cle === c; })[0], t = voixTel(S.lang).filter(function (x) { return 'tel:' + x.voiceURI === c; })[0]; return k || (t && { sorte: 'tel', v: t, cle: c, nom: t.name.replace(/\s*\(.*$/, '') }); }
  /* « Essayer » : une phrase d'exemple, puis silence, sans changer la voix choisie. Le panneau dit toujours ce qui se passe. */
  function essayer(cle) {
    pause(); S.repos = null; Sons.pause(); maj();
    var v = voixDe(cle), texte = EXEMPLE[S.lang] || (S.liste && S.liste[0] && S.liste[0].texte) || S.o.livre.titre, j = S.jeton;
    function ici() { return S && j === S.jeton && !S.joue; }
    if (!v) { dit('Cette voix n’est plus sur cet appareil.'); return; }
    if (v.sorte === 'tel') { dit('Un instant…'); parler(1); return; }
    reveiller(); dit(ouvrier ? 'Je prépare la voix…' : 'Je prépare la voix… La première fois, cela peut prendre une minute.');
    oublier(); calculer(texte, v, S.lang, 8).then(function (x) {
      if (!ici()) return URL.revokeObjectURL(x.url);
      var a = lecteurSon(); a.src = x.url; rythme();
      return a.play().then(function () {
        rythme(); dit('🔊 ' + v.nom + ' parle. Rien entendu ? Vérifie le volume.');
        setTimeout(function () { if (ici()) { a.pause(); dit(''); pomper(); } URL.revokeObjectURL(x.url); }, x.fin / vitesse() * 1000 + 400);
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

  /* o = { livre, reglages, regle } ; lec = { phrases(langue) -> { liste, debut, u }, apres(u, langue), avant(u, langue), montrer(ref, verrouille), effacer(), texte(), langue() } ; u = page ou chapitre */
  function ouvrir(o, lec, zone, pan) {
    if (S) { vue('paroles'); if (!S.joue) jouer(); return; }
    var bar = document.createElement('div'); bar.className = 'lv-ecoute'; bar.dataset.vue = 'paroles';
    bar.innerHTML = '<div class="lv-e-haut"><button class="lv-b lv-e-bas0" data-x="paroles" aria-label="Fermer le grand lecteur">' + trait('M5 9l7 7 7-7') + '</button>' +
      '<button class="lv-e-titre" data-x="grand" aria-label="Voix, vitesse et couverture"><span class="lv-vign"></span><span><b dir="auto"></b><small dir="auto">' + esc(o.livre.titre) + '</small></span></button>' +
      (lec.couleur ? '<button class="lv-b lv-coul" data-x="couleur" aria-label="Couleur de fond"><i></i></button>' : '') + '<button class="lv-b lv-lune" data-x="lune" aria-label="Minuteur de sommeil" hidden></button><button class="lv-b" data-x="liste" aria-label="Chapitres, marque-pages et recherche">' + trait('M4 7h16M4 12h16M4 17h10') + '</button><button class="lv-b" data-x="texte" aria-label="Voir la page du livre">' + trait('M6 3.5h9l3.5 3.5v13.5H6zM9 11h6.5M9 14h6.5M9 17h4') + '</button></div>' +
      '<div class="lv-paroles" aria-label="Texte lu"><div class="lv-fil"></div></div>' +
      '<div class="lv-pochette"><span class="lv-vign"></span><b dir="auto">' + esc(o.livre.titre) + '</b><small dir="auto">' + esc(o.livre.auteur || '') + '</small><div class="lv-e-l"><span>Voix</span><div class="lv-e-seg"></div></div>' +
      '<label class="lv-e-l lv-vit"><span>Vitesse</span><input type="range" data-vitesse min="' + VMIN + '" max="' + VMAX + '" step="0.05" aria-label="Vitesse de la voix"><button data-x="un" type="button" title="Revenir à 1×" aria-label="Revenir à la vitesse normale"></button></label></div>' +
      '<div class="lv-e-bas"><div class="lv-info2" role="status" hidden></div><button class="lv-e-prog" data-x="aller" aria-label="Avancer ou reculer"><span><i></i></span></button><div class="lv-e-t"><span></span><span></span></div>' +
      '<div class="lv-e-c"><button data-x="grand" class="lv-pil" aria-label="Régler la vitesse"></button><button data-x="avant" aria-label="Phrase précédente">' + svg('M6 5h2.4v14H6zM20 5v14L9.5 12z') + '</button><button data-x="jouer" class="lv-gros"></button><button data-x="apres" aria-label="Phrase suivante">' + svg('M15.6 5H18v14h-2.4zM4 5v14l10.5-7z') + '</button><button data-x="voix" class="lv-pil">' + trait('M5 10v4M9 7v10M13 4v16M17 8v8M21 11v2') + '</button></div><div class="lv-av" hidden></div></div>';
    zone.parentNode.insertBefore(bar, pan);
    S = { o: o, lec: lec, bar: bar, pan: pan, info: bar.querySelector('.lv-info2'), par: bar.querySelector('.lv-paroles'), fil: bar.querySelector('.lv-fil'), fen: 14, ccar: 0, lang: o.livre.langue || 'fr', installees: [], jeton: 0, four: 0, cson: 0, cms: 0, i: 0, liste: null, joue: false };
    var s = S;
    /* pendant qu'on glisse, on montre le chiffre ; la voix change quand on lâche */
    var barre = bar.querySelector('[data-vitesse]');
    barre.addEventListener('input', function () { if (S) { S.glisse = true; bar.querySelector('[data-x=un]').textContent = fois(+barre.value); } });
    barre.addEventListener('change', function () { if (S) { S.glisse = false; changerVitesse(+barre.value); } });
    ['touchstart', 'wheel'].forEach(function (t) { S.par.addEventListener(t, figer, { passive: true }); });
    S.par.addEventListener('scroll', function () {   /* la personne fait défiler : on montre plus de phrases, et la voix ne ramène pas l'écran tout de suite */
      if (S !== s || Date.now() < s.auto) return; s.touche = Date.now();
      var z = s.par; if (z.scrollTop < 300 || z.scrollTop + z.clientHeight > z.scrollHeight - 300) { if (!s.plus) s.plus = setTimeout(function () { s.plus = 0; if (S === s) { s.fen += 15; if (s.liste && s.i + s.fen > s.liste.length && !s.finie) etendre().then(paroles, function () {}); paroles(); } }, 120); }
    }, { passive: true });
    bar.onclick = function (ev) {
      var ph = ev.target.closest('.lv-paroles p'); if (ph && ph._p && S.liste) { var k = S.liste.indexOf(ph._p); if (k >= 0) { S.touche = 0; if (k !== S.i) sauter(k - S.i); if (!S.joue) jouer(); } return; }
      var vx = ev.target.closest('[data-voix]'); if (vx) { choisir(vx.dataset.voix); reprendre(); return; }
      var b = ev.target.closest('[data-x]'); if (!b) return; var x = b.dataset.x;
      if (x === 'jouer') { if (S.joue) pause(); else jouer(); }
      else if (x === 'avant') sauter(-1); else if (x === 'apres') sauter(1);
      else if (x === 'un') { ev.preventDefault(); changerVitesse(1); }
      else if (x === 'paroles' || x === 'grand') vue(x); else if (x === 'texte') vue('');
      else if (x === 'lune') panLune(); else if (x === 'couleur') lec.couleur(); else if (x === 'liste') { if (lec.table) lec.table(); }
      else if (x === 'aller') { var z = b.getBoundingClientRect(); if (z.width && ev.clientX) allerA(Math.max(0, Math.min(1, (ev.clientX - z.left) / z.width))); }
      else if (!pan.hidden && pan.dataset.cle === 'voix') pan.hidden = true; else panVoix();
    };
    S.attente = Promise.all([CataVoix.installees(), o.livre.langue ? null : Promise.all([lec.texte(), lec.langue()]).then(function (r) { return langue(r[0], r[1]); }).catch(function () { return 'fr'; })]).then(function (r) {
      if (S !== s) return; s.installees = r[0]; if (r[1]) s.lang = r[1]; maj();
    });
    if (synth && synth.addEventListener) { S.chg = maj; synth.addEventListener('voiceschanged', maj); }
    if ('mediaSession' in navigator) {
      try { navigator.mediaSession.metadata = new MediaMetadata({ title: o.livre.titre, artist: 'Lecture à voix haute', artwork: [{ src: 'img/icone-512.png', sizes: '512x512', type: 'image/png' }] }); } catch (e) { /* rien */ }
      [['play', jouer], ['pause', pause], ['previoustrack', function () { sauter(-1); }], ['nexttrack', function () { sauter(1); }]].forEach(function (h) { try { navigator.mediaSession.setActionHandler(h[0], h[1]); } catch (e) { /* rien */ } });
    }
    maj(); jouer(); prevenir();
  }
  function trait(d) { return '<svg class="tr" viewBox="0 0 24 24" aria-hidden="true"><path d="' + d + '"/></svg>'; }
  /* Trois façons de voir l'écoute : « paroles » (grandes phrases), « grand » (couverture et réglages), '' (la page du livre). */
  function vue(v) {
    if (!S) return; S.bar.dataset.vue = v; S.bar.hidden = !v; S.pan.hidden = true; S.touche = 0;
    if (v && !S.liste && !S.joue && !S.finieDite) depuisPage();
    if (v) { maj(); paroles(); var b = S.bar.querySelector('[data-x=jouer]'); try { b.focus({ preventScroll: true }); } catch (e) { /* rien */ } }
    prevenir();
  }
  /* Les phrases autour de celle qui est lue.
     mc-90 : le texte monte en glissant, sans saut. On range d'abord tout à sa place finale, puis on fait glisser l'ensemble depuis l'endroit où la personne le voyait (un « transform », fluide même quand l'iPhone calcule la voix). Si une phrase arrive pendant le mouvement, il repart de là où il en est. */
  function glisser(f, dy, ms, lance) {
    if (Math.abs(dy) < 1 || !f.animate) return;
    var g = f._g = f.animate([{ transform: 'translate3d(0,' + dy + 'px,0)' }, { transform: 'none' }], { duration: ms, easing: lance ? 'cubic-bezier(.2,.5,.35,1)' : 'cubic-bezier(.45,.05,.35,1)' });   /* déjà en route : on garde l'élan */
    g.onfinish = function () { if (f._g === g) f._g = null; };
  }
  /* Le doigt se pose pendant le mouvement : le texte s'arrête là où il est. */
  function figer() {
    if (!S || !S.fil._g) return;
    var z = S.par, h = S.fil.getBoundingClientRect().top; S.fil._g.cancel(); S.fil._g = null;
    S.auto = Date.now() + 150; S.touche = Date.now(); z.scrollTop += S.fil.getBoundingClientRect().top - h;
  }
  function paroles() {
    if (!S || S.bar.hidden || S.bar.dataset.vue !== 'paroles' || document.hidden || !S.liste) return;
    var z = S.par, f = S.fil, a = Math.max(0, S.i - Math.min(S.fen, 40)), l = S.liste.slice(a, S.i + S.fen), la = S.liste[S.i], vus = new Map(), n, repere = null, y = 0, haut = function (e) { return e.getBoundingClientRect().top; };
    Array.prototype.forEach.call(f.children, function (e) { vus.set(e._p, e); });
    var garde = la && vus.has(la) ? la : l.filter(function (p) { return vus.has(p); })[0]; if (garde) { repere = vus.get(garde); y = haut(repere); }
    Array.prototype.slice.call(f.children).forEach(function (e) { if (l.indexOf(e._p) < 0) e.remove(); });
    n = f.firstChild;
    l.forEach(function (p, k) {
      var e = vus.get(p), c = p === la ? 'on' : a + k === S.i + 1 ? 'suite' : '';
      if (!e || !e.isConnected) { e = document.createElement('p'); e._p = p; e.dir = 'auto'; e.textContent = p.texte; e.lang = S.lang; f.insertBefore(e, n); } else n = e.nextSibling;
      if (e.className !== c) { e.className = c; if (c === 'on') e.setAttribute('aria-current', 'true'); else e.removeAttribute('aria-current'); }
    });
    var suit = la && Date.now() - (S.touche || 0) > 5000, c = suit && f.querySelector('.on');
    if (!c) {   /* la personne lit ailleurs : on ne bouge rien sous ses yeux */
      if (repere) { var ec = haut(repere) - y; if (Math.abs(ec) > 1) { S.auto = Date.now() + 150; z.scrollTop += ec; } }
      return;
    }
    var encours = f._g, depuis = repere ? y : null;
    if (encours && f._p === la && repere && Math.abs(haut(repere) - y) < 1) return;   /* la suite du livre vient d'être ajoutée plus bas : le mouvement continue */
    f._p = la;
    if (encours) { encours.cancel(); f._g = null; }   /* les mesures qui suivent se font texte posé */
    var but = Math.max(0, z.scrollTop + haut(c) - z.getBoundingClientRect().top - Math.max(24, (z.clientHeight - c.offsetHeight) * 0.36));
    S.auto = Date.now() + 200; if (Math.abs(but - z.scrollTop) > 1) z.scrollTop = but;
    var dy = depuis === null ? 0 : depuis - haut(repere), loin = depuis === null || Math.abs(dy) > z.clientHeight * 1.5;
    if (loin) { if (f.animate) f.animate([{ opacity: 0 }, { opacity: 1 }], { duration: 500, easing: 'ease-out' }); }   /* autre chapitre : le texte apparaît en fondu */
    else glisser(f, dy, Math.max(encours ? 400 : 600, Math.min(1700, la.texte.length / 14.5 / vitesse() * 750, 900 + Math.abs(dy) * 3)), !!encours);
  }
  /* Où on en est : dans le chapitre (EPUB) ou dans le livre (PDF). Le temps est estimé d'après la longueur du texte. */
  function duree(car) { var m = car / (S.cson > 30 ? S.ccar / S.cson : 14.5) / vitesse() / 60; return m < 1 ? 'moins d’1 min' : m < 60 ? Math.round(m) + ' min' : Math.floor(m / 60) + ' h ' + ('0' + Math.round(m % 60)).slice(-2); }
  function place() {
    if (!S || S.bar.hidden) return;
    var t = S.bar.querySelectorAll('.lv-e-t span'), f = 0, g = '', d = '', x = S.lec.place && S.lec.place();
    if (x) { f = x.f; g = x.g; d = x.d; }
    else if (S.liste && S.liste[S.i]) {
      var u = S.liste[S.i].u, a = 0, b = 0; S.liste.forEach(function (p, k) { if (p.u === u) { if (k < S.i) a += p.texte.length; else b += p.texte.length; } });
      f = a / (a + b || 1); g = duree(a); d = duree(b); d = /^moins/.test(d) ? 'chapitre presque fini' : 'encore ' + d + ' dans ce chapitre';
    }
    t[0].textContent = g; t[1].textContent = d; S.bar.querySelector('.lv-e-prog i').style.width = (f * 100).toFixed(1) + '%';
    S.bar.querySelector('.lv-e-titre b').textContent = (S.lec.chapitre && S.lec.chapitre()) || S.o.livre.titre;
  }
  function allerA(f) {
    if (S.lec.place) return S.lec.fraction(f);
    if (!S.liste || !S.liste[S.i]) return;
    var u = S.liste[S.i].u, l = [], n = 0, k = 0; S.liste.forEach(function (p, i) { if (p.u === u) { l.push([i, n]); n += p.texte.length; } });
    while (k + 1 < l.length && l[k + 1][1] <= f * n) k++;
    S.touche = 0; if (l[k][0] !== S.i) sauter(l[k][0] - S.i);
  }
  function fermer() {
    if (!S) return;
    S.panne = true; pause(); oublier(); S.lec.effacer(); S.bar.remove(); if (S.pan.classList.contains('lv-grand')) { S.pan.hidden = true; S.pan.classList.remove('lv-grand'); S.pan.onclick = S.pan.onchange = null; }
    if (synth && synth.removeEventListener) synth.removeEventListener('voiceschanged', maj);
    if (S.url) URL.revokeObjectURL(S.url);
    if (son) { son.removeAttribute('src'); son.load(); }
    if ('mediaSession' in navigator) { ['play', 'pause', 'previoustrack', 'nexttrack'].forEach(function (h) { try { navigator.mediaSession.setActionHandler(h, null); } catch (e) { /* rien */ } }); navigator.mediaSession.metadata = null; navigator.mediaSession.playbackState = 'none'; }
    S = null; arreterMoteur(); prevenir();
  }
  /* L'utilisateur a tourné la page lui-même : on lit à partir de là. */
  function page() { if (!S) return; if (S.joue) { reveiller(); depuisPage(); } else { taire(); oublier(); S.liste = null; S.repos = null; S.lec.effacer(); avance(); } }
  document.addEventListener('visibilitychange', function () {
    if (document.hidden || !S) return;
    if (S.liste && S.liste[S.i]) S.lec.montrer(S.liste[S.i].ref, false);   /* l'écran rattrape la voix */
    paroles(); place(); avance(); if (!S.joue) return;
    var v = voixCourante(); if (!v) return;
    if (v.sorte === 'tel') { S.verrou = null; if (!synth.speaking) { S.jeton++; lire(); } }
    else if (son && son.paused && S.cours) son.play().catch(function () { erreur('Touche Lecture pour reprendre.'); });
  });

  return { ouvrir: ouvrir, fermer: fermer, jouer: jouer, pause: pause, sauter: sauter, ecouter: function (f) { ecouteurs.push(f); }, page: page, vue: function (v) { if (v === undefined) return S && !S.bar.hidden ? S.bar.dataset.vue : ''; vue(v); }, langue: langue, voixTel: voixTel, echantillon: echantillon, oublierMoteur: function () { if (S) oublier(); arreterMoteur(); }, decouper: decouper, ouverte: function () { return !!S; }, etat: function () { return S && { joue: S.joue, id: S.o.livre.id, info: S.info.textContent, i: S.i, n: S.liste ? S.liste.length : 0, texte: S.liste && S.liste[S.i] ? S.liste[S.i].texte : '', lang: S.lang, voix: (voixCourante() || {}).cle || null, voixNom: (voixCourante() || {}).nom || '', vitesse: vitesse(), avance: S.liste ? prete().s : 0 }; } };
})();
