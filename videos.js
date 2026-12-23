/* BLESS : vidéos de formation importées par l'utilisateur, gardées sur l'appareil, et leur lecteur plein écran.
   Base à part (« bless-videos ») : les gros fichiers ne touchent ni la musique ni les livres.
   Clés : « v:<id> » = le fichier, « i:<id> » = son image. Les fiches sont dans state.formations (app.js). Rien n'est envoyé. */
var Videos = (function () {
  'use strict';
  var BASE = 'bless-videos', ST = 'fichiers';

  function ouvrirBase() {
    return new Promise(function (oui, non) {
      if (!window.indexedDB) return non(new Error('pas de base'));
      var r = indexedDB.open(BASE, 1);
      r.onupgradeneeded = function () { if (!r.result.objectStoreNames.contains(ST)) r.result.createObjectStore(ST); };
      r.onsuccess = function () { oui(r.result); };
      r.onerror = function () { non(r.error); };
    });
  }
  function op(mode, faire) {
    return ouvrirBase().then(function (db) {
      return new Promise(function (oui, non) {
        var t, r;
        function rate() { db.close(); non(t && t.error || r && r.error || new Error('base')); }
        try { t = db.transaction(ST, mode); r = faire(t.objectStore(ST)); } catch (e) { db.close(); return non(e); }
        t.oncomplete = function () { db.close(); oui(r && r.result); };
        t.onerror = t.onabort = rate;
      });
    });
  }
  function garder(cle, blob) { return op('readwrite', function (s) { return s.put(blob, cle); }); }
  /* Après une longue mise en veille, l'iPhone peut avoir coupé la base : on réessaie une fois. */
  function lire(cle) {
    function f() { return op('readonly', function (s) { return s.get(cle); }); }
    return f().catch(function () { return new Promise(function (oui) { setTimeout(oui, 300); }).then(f); });
  }
  function effacer(ids) { return op('readwrite', function (s) { ids.forEach(function (id) { s.delete('v:' + id); s.delete('i:' + id); }); }); }
  function cles() { return op('readonly', function (s) { return s.getAllKeys(); }).then(function (l) { return l.filter(function (k) { return /^v:/.test(k); }).map(function (k) { return k.slice(2); }); }); }

  /* ---------- noms et ordre ---------- */
  var LISIBLE = /\.(mp4|m4v|mov)$/i, AUTRE = /\.(mkv|avi|wmv|flv|webm|mpe?g|m?ts|vob|ogv|3gp|rmvb|divx)$/i;
  var tri = new Intl.Collator('fr', { numeric: true, sensitivity: 'base' });
  function sorte(f) { return /^\./.test(f.name) ? '' : LISIBLE.test(f.name) || /^video\/(mp4|quicktime|x-m4v)$/.test(f.type) ? 'ok' : AUTRE.test(f.name) || /^video\//.test(f.type) ? 'autre' : ''; }
  function chemin(f) { return (f.webkitRelativePath || '').split('/').slice(0, -1); }
  function propre(n) { return n.replace(/\.[a-z0-9]{2,4}$/i, '').replace(/_+/g, ' ').replace(/\s+/g, ' ').trim().slice(0, 120) || 'Vidéo'; }
  /* Dossier par dossier, puis par numéro (« 2 » avant « 10 »). */
  function ordonner(l) {
    return l.slice().sort(function (a, b) {
      var x = chemin(a), y = chemin(b), i, c;
      for (i = 0; i < Math.max(x.length, y.length); i++) { c = tri.compare(x[i] || '', y[i] || ''); if (c) return c; }
      return tri.compare(a.name, b.name);
    });
  }
  /* Nom proposé : celui du dossier choisi, sinon rien. */
  function nomDossier(l) { return l.length ? (chemin(l[0])[0] || '').replace(/_+/g, ' ').trim().slice(0, 80) : ''; }
  function section(f) { return chemin(f).slice(1).join(' · ').replace(/_+/g, ' ').slice(0, 80); }

  /* ---------- durée et image, lues sans rien envoyer ---------- */
  function infos(blob) {
    return new Promise(function (oui) {
      var v = document.createElement('video'), u = URL.createObjectURL(blob), fini = false, r = { duree: 0, image: null, lisible: null }, garde;
      function fin() {
        if (fini) return; fini = true; clearTimeout(garde);
        v.removeAttribute('src'); try { v.load(); } catch (e) { /* rien */ } v.remove(); URL.revokeObjectURL(u); oui(r);
      }
      function photo() {
        try {
          var k = Math.min(1, 480 / v.videoWidth), c = document.createElement('canvas');
          c.width = Math.round(v.videoWidth * k); c.height = Math.round(v.videoHeight * k);
          c.getContext('2d').drawImage(v, 0, 0, c.width, c.height);
          c.toBlob(function (b) { r.image = b; fin(); }, 'image/jpeg', 0.75);
        } catch (e) { fin(); }
      }
      v.muted = true; v.setAttribute('playsinline', ''); v.preload = 'auto';
      v.style.cssText = 'position:fixed;left:0;top:0;width:2px;height:2px;opacity:.01;pointer-events:none';
      v.onloadedmetadata = function () {
        r.duree = isFinite(v.duration) ? Math.round(v.duration) : 0;
        r.lisible = v.videoWidth > 0;
        if (!r.lisible) return fin();
        v.onseeked = function () { setTimeout(photo, 60); };
        try { v.currentTime = Math.min(20, (v.duration || 0) * 0.1); } catch (e) { fin(); }
      };
      v.onerror = function () { if (r.lisible === null) r.lisible = false; fin(); };
      garde = setTimeout(fin, 8000);
      document.body.appendChild(v); v.src = u;
      try { v.load(); } catch (e) { /* rien */ }
    });
  }

  /* ---------- import ---------- */
  var imp = null;
  /* o : fichiers (déjà dans l'ordre), avance(i, n, nom), ajoute(fiche) ; rend { ok, illisibles, plein, erreurs, arret } */
  function importer(o) {
    var n = o.fichiers.length, r = { ok: 0, illisibles: [], plein: false, erreurs: 0, arret: false }, veille = null;
    imp = { i: 0, n: n, nom: '', stop: false };
    if (navigator.wakeLock) navigator.wakeLock.request('screen').then(function (w) { if (imp) veille = w; else w.release(); }).catch(function () {});
    return o.fichiers.reduce(function (ch, f, i) {
      return ch.then(function () {
        if (imp.stop) { r.arret = true; return; }
        if (r.plein) return;
        imp.i = i + 1; imp.nom = propre(f.name); o.avance(imp);
        return infos(f).then(function (x) {
          if (x.lisible === false) { r.illisibles.push(f.name); return; }
          var id = 'vd' + Date.now().toString(36) + Math.random().toString(36).slice(2, 6);
          return garder('v:' + id, f).then(function () {
            return x.image ? garder('i:' + id, x.image).catch(function () {}) : null;
          }).then(function () {
            r.ok++;
            o.ajoute({ id: id, nom: propre(f.name), f: f.name, taille: f.size, duree: x.duree, sect: section(f), pos: 0, vu: false });
          });
        }).catch(function (e) { if (e && e.name === 'QuotaExceededError') r.plein = true; else r.erreurs++; });
      });
    }, Promise.resolve()).then(function () { imp = null; if (veille) veille.release().catch(function () {}); return r; });
  }

  /* ---------- lecteur ---------- */
  var cal = null, v = null, url = null, O = null, cur = null, numero = 0, cache = null, dernier = 0, essaye = false, glisse = false, pret = false;
  var VIT = [0.75, 1, 1.25, 1.5, 2];
  function mn(s) { s = Math.max(0, Math.floor(s || 0)); var h = Math.floor(s / 3600), m = Math.floor(s / 60) % 60, x = String(s % 60).padStart(2, '0'); return h ? h + ':' + String(m).padStart(2, '0') + ':' + x : m + ':' + x; }
  function esc(s) { return String(s).replace(/[&<>"']/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); }
  function $(c) { return cal && cal.querySelector(c); }
  function rang() { return O.videos.indexOf(cur); }
  var I = {
    lire: '<svg viewBox="0 0 24 24" width="34" aria-hidden="true"><path d="M8 5v14l11-7z" fill="currentColor"/></svg>',
    pause: '<svg viewBox="0 0 24 24" width="34" aria-hidden="true"><rect x="6.5" y="5" width="4" height="14" rx="1.2" fill="currentColor"/><rect x="13.5" y="5" width="4" height="14" rx="1.2" fill="currentColor"/></svg>',
    plein: '<svg viewBox="0 0 24 24" width="22" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="2.3" stroke-linecap="round" stroke-linejoin="round"><path d="M4 9V4h5M20 9V4h-5M4 15v5h5M20 15v5h-5"/></svg>'
  };
  function ouvrir(o) {
    fermer();
    O = o;
    cal = document.createElement('div');
    cal.className = 'vd-calque'; cal.setAttribute('role', 'dialog'); cal.setAttribute('aria-label', 'Lecteur vidéo');
    cal.innerHTML = '<div class="vd-haut"><button data-v="fermer" aria-label="Fermer la vidéo">‹ <span dir="auto">' + esc(o.nom) + '</span></button><small id="vd-n"></small></div>' +
      '<div class="vd-corps"><div class="vd-ecran"><video playsinline preload="auto"></video><div class="vd-cmd">' +
        '<button data-v="moins" aria-label="Reculer de 10 secondes">−10</button><button class="g" data-v="jouer" aria-label="Lecture">' + I.lire + '</button><button data-v="plus" aria-label="Avancer de 10 secondes">+10</button>' +
        '<div class="vd-temps"><span id="vd-a">0:00</span><input id="vd-r" type="range" min="0" max="1000" value="0" aria-label="Place dans la vidéo"><span id="vd-b">0:00</span><button data-v="plein" aria-label="Plein écran">' + I.plein + '</button></div>' +
      '</div></div><div class="vd-infos"><div class="note vd-msg" id="vd-msg" role="status" hidden></div><h2 id="vd-t" dir="auto"></h2>' +
        '<div class="vd-vit" role="group" aria-label="Vitesse">' + VIT.map(function (x) { return '<button class="choix" data-v="vit" data-x="' + x + '">' + String(x).replace('.', ',') + '×</button>'; }).join('') + '</div>' +
        '<div class="rang"><button class="puce" data-v="vu" id="vd-vu"></button><button class="puce" data-v="suiv" id="vd-s">Vidéo suivante ›</button></div>' +
        '<div id="vd-l"></div></div></div>';
    document.body.appendChild(cal);
    document.documentElement.classList.add('vd-ouvert');
    v = $('video');
    v.addEventListener('timeupdate', temps);
    v.addEventListener('play', function () { bouton(); montrer(); media(); });
    v.addEventListener('playing', function () { essaye = false; message(''); });
    v.addEventListener('pause', function () { bouton(); montrer(); noter(true); });
    v.addEventListener('ended', fini);
    v.addEventListener('error', panne);
    v.addEventListener('ratechange', function () { if (v.readyState && VIT.indexOf(v.playbackRate) >= 0 && v.playbackRate !== O.vitesse()) O.vitesse(v.playbackRate); vitesse(); });
    cal.addEventListener('click', clic);
    var r = $('#vd-r');
    r.addEventListener('input', function () { glisse = true; montrer(); if (v.duration) $('#vd-a').textContent = mn(v.duration * r.value / 1000); });
    r.addEventListener('change', function () { glisse = false; if (isFinite(v.duration)) aller(v.duration * r.value / 1000); });
    document.addEventListener('keydown', clavier);
    charger(o.videos.filter(function (x) { return x.id === o.depart; })[0] || o.videos[0]);
    $('[data-v=fermer]').focus({ preventScroll: true });
  }
  function charger(x) {
    noter(true);
    cur = x; essaye = false; pret = false; dernier = 0;
    O.choisie(x); dessiner(); message('');
    v.pause(); $('#vd-r').value = 0; $('#vd-a').textContent = mn(x.pos); $('#vd-b').textContent = mn(x.duree);
    try { v.load(); } catch (e) { /* rien */ }   /* dans le toucher même : l'iPhone accepte ensuite de jouer quand le fichier arrive */
    brancher(x.vu ? 0 : x.pos);
  }
  function brancher(t) {
    var n = ++numero, x = cur;
    lire('v:' + x.id).then(function (b) {
      if (n !== numero || !cal) return;
      if (!b) { message('Le fichier de cette vidéo n’est plus sur cet appareil. Supprime-la, puis importe-la à nouveau.'); return; }
      if (url) URL.revokeObjectURL(url);
      url = URL.createObjectURL(b);
      v.addEventListener('loadedmetadata', function () {
        if (n !== numero || !cal) return;
        pret = true;
        v.playbackRate = O.vitesse();
        if (t > 1 && t < v.duration - 5) v.currentTime = t;
        if (!x.duree && isFinite(v.duration)) { x.duree = Math.round(v.duration); O.note(true); dessiner(); }
      }, { once: true });
      v.defaultPlaybackRate = O.vitesse();
      v.src = url;
      lancer();
    }).catch(function () { if (n === numero && cal) message('Cette vidéo n’a pas pu être lue. Ferme BLESS, rouvre-la et réessaie.'); });
  }
  function lancer() {
    O.silence();
    var p = v.play();
    if (p && p.catch) p.catch(function () { if (cal) { bouton(); montrer(); } });
  }
  /* L'iPhone peut perdre le fichier après une veille : on le relit une fois, à la même seconde. */
  function panne() {
    if (!cal || !v.getAttribute('src')) return;
    if (essaye) { message('L’appareil n’arrive pas à lire cette vidéo.'); return; }
    essaye = true; brancher(cur.pos);
  }
  function aller(t) {
    if (!pret || !isFinite(v.duration)) return;
    v.currentTime = Math.max(0, Math.min(v.duration - 0.2, t)); cur.pos = v.currentTime; temps(); montrer();
  }
  function temps() {
    if (!cal || !pret || !v.duration || !v.readyState || v.seeking) return;
    var t = v.currentTime, d = v.duration;
    if (!glisse) { $('#vd-r').value = Math.round(1000 * t / d); $('#vd-a').textContent = mn(t); $('#vd-b').textContent = mn(d); }
    if (t > 0) cur.pos = t;
    if (!cur.vu && t / d > 0.95) { cur.vu = true; O.note(true); dessiner(); }
    else if (Date.now() - dernier > 5000) noter(true);
  }
  function noter(ecrire) { if (cur && O) { dernier = Date.now(); O.note(ecrire); } }
  function fini() {
    if (!pret) return;
    cur.vu = true; cur.pos = 0; O.note(true);
    var s = O.videos[rang() + 1];
    if (s) charger(s); else { dessiner(); bouton(); montrer(); message('Formation terminée. Bravo !'); }
  }
  function message(t) { var m = $('#vd-msg'); if (m) { m.textContent = t; m.hidden = !t; } }
  function bouton() {
    var b = $('[data-v=jouer]'); if (!b) return;
    b.innerHTML = v.paused ? I.lire : I.pause; b.setAttribute('aria-label', v.paused ? 'Lecture' : 'Pause');
  }
  /* Les boutons s'effacent après 3 secondes de lecture ; un toucher sur l'image les ramène. */
  function montrer() {
    if (!cal) return;
    clearTimeout(cache); cal.classList.remove('vd-nu');
    cache = setTimeout(function () { if (cal && !v.paused && !glisse) cal.classList.add('vd-nu'); }, 3000);
  }
  function vitesse() { Array.prototype.forEach.call(cal ? cal.querySelectorAll('[data-v=vit]') : [], function (b) { var on = +b.getAttribute('data-x') === O.vitesse(); b.classList.toggle('actif', on); b.setAttribute('aria-pressed', on); }); }
  function dessiner() {
    if (!cal) return;
    var i = rang(), suite = O.videos.slice(i + 1);
    $('#vd-n').textContent = (i + 1) + ' sur ' + O.videos.length;
    $('#vd-t').textContent = cur.nom;
    $('#vd-vu').textContent = cur.vu ? '✓ Vue : remettre à voir' : '✓ Marquer comme vue';
    $('#vd-s').hidden = !suite.length;
    $('#vd-l').innerHTML = suite.length ? '<h3>À suivre</h3>' + suite.map(function (x) { return O.ligne(x, 'data-v="video" data-x="' + esc(x.id) + '"'); }).join('') : '';
    vitesse(); bouton();
  }
  function plein() {
    var e = $('.vd-ecran');
    if (document.fullscreenElement) return document.exitFullscreen();
    if (e.requestFullscreen) { var p = e.requestFullscreen(); if (p && p.catch) p.catch(function () { if (v.webkitEnterFullscreen) v.webkitEnterFullscreen(); }); }
    else if (v.webkitEnterFullscreen) { try { v.webkitEnterFullscreen(); } catch (x) { /* pas encore chargée */ } }
  }
  function basculer() { if (v.paused) { if (v.error || !v.getAttribute('src')) brancher(cur.pos); else lancer(); } else v.pause(); }
  var FAIRE = {
    fermer: fermer, jouer: basculer, plein: plein,
    moins: function () { aller(v.currentTime - 10); }, plus: function () { aller(v.currentTime + 10); },
    vit: function (x) { O.vitesse(+x); v.playbackRate = v.defaultPlaybackRate = +x; vitesse(); },
    vu: function () { cur.vu = !cur.vu; O.note(true); dessiner(); },
    suiv: function () { var s = O.videos[rang() + 1]; if (s) charger(s); },
    video: function (id) { var x = O.videos.filter(function (y) { return y.id === id; })[0]; if (x) { charger(x); $('.vd-corps').scrollTop = 0; } }
  };
  function clic(ev) {
    var b = ev.target.closest('[data-v]');
    if (b) {
      /* Bouton effacé : le premier toucher ne fait que le ramener. */
      if (cal.classList.contains('vd-nu') && b.closest('.vd-cmd')) return montrer();
      return FAIRE[b.getAttribute('data-v')](b.getAttribute('data-x'));
    }
    if (ev.target.closest('.vd-temps')) return;
    if (ev.target.closest('.vd-ecran')) { if (cal.classList.contains('vd-nu') || v.paused) montrer(); else cal.classList.add('vd-nu'); }
  }
  function clavier(ev) {
    if (!cal || ev.metaKey || ev.ctrlKey || ev.altKey) return;
    var surBouton = /^(BUTTON|INPUT)$/.test(ev.target.tagName);
    if (ev.key === 'Escape' && !document.fullscreenElement) fermer();
    else if (ev.key === ' ' && !surBouton) { ev.preventDefault(); basculer(); }
    else if (ev.key === 'ArrowLeft' && ev.target.id !== 'vd-r') aller(v.currentTime - 10);
    else if (ev.key === 'ArrowRight' && ev.target.id !== 'vd-r') aller(v.currentTime + 10);
  }
  var MEDIA = ['play', 'pause', 'seekbackward', 'seekforward', 'seekto', 'previoustrack', 'nexttrack', 'stop'];
  function media() {
    if (!('mediaSession' in navigator)) return;
    var ms = navigator.mediaSession, h = { play: function () { if (cal) lancer(); }, pause: function () { if (cal) v.pause(); }, seekbackward: function () { FAIRE.moins(); }, seekforward: function () { FAIRE.plus(); }, seekto: function (d) { if (d && d.seekTime != null) aller(d.seekTime); } };
    try { ms.metadata = new MediaMetadata({ title: cur.nom, artist: O.nom, album: 'BLESS', artwork: [{ src: 'img/icone-512.png', sizes: '512x512', type: 'image/png' }] }); ms.playbackState = 'playing'; } catch (e) { /* ancien iPhone */ }
    MEDIA.forEach(function (k) { try { ms.setActionHandler(k, h[k] || null); } catch (e) { /* action inconnue */ } });
  }
  function fermer() {
    if (!cal) return;
    var o = O;
    numero++; clearTimeout(cache); noter(true);
    if (document.fullscreenElement) document.exitFullscreen().catch(function () {});
    var c = cal; cal = null;
    v.pause(); v.removeAttribute('src'); v.load();
    if (url) { URL.revokeObjectURL(url); url = null; }
    if ('mediaSession' in navigator) { MEDIA.forEach(function (k) { try { navigator.mediaSession.setActionHandler(k, null); } catch (e) { /* rien */ } }); try { navigator.mediaSession.metadata = null; navigator.mediaSession.playbackState = 'none'; } catch (e) { /* rien */ } }
    document.removeEventListener('keydown', clavier); document.documentElement.classList.remove('vd-ouvert');
    c.remove(); O = null; cur = null; v = null;
    o.ferme();
  }
  /* BLESS quittée ou écran verrouillé : la place est écrite tout de suite. */
  function abri() { if (cal && cur) noter(true); }
  document.addEventListener('visibilitychange', function () { if (document.hidden) abri(); });
  window.addEventListener('pagehide', abri);

  return { lire: lire, effacer: effacer, cles: cles, sorte: sorte, ordonner: ordonner, nomDossier: nomDossier, propre: propre, infos: infos, importer: importer, enCours: function () { return imp; }, arreter: function () { if (imp) imp.stop = true; }, mn: mn,
    ouvrir: ouvrir, fermer: fermer, ouvert: function () { return !!cal; }, jouant: function () { return cal ? cur && cur.id : null; } };
})();
