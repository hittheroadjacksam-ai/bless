/* BLESS : musique et récitations du Coran importées par l'utilisateur, gardées sur l'iPhone, et le lecteur.
   Le lecteur est UN seul élément <audio> posé hors de l'écran de l'app : il continue quand on change d'écran.
   Écran verrouillé (iPhone, app posée sur l'écran d'accueil) :
   - le son continue tant qu'il joue, et l'écran verrouillé montre le titre avec Lecture/Pause, Précédent, Suivant ;
   - quand un morceau finit tout seul, l'iPhone ferme la « session son » d'une page web et refuse de lancer le suivant
     tant que l'app est en arrière-plan. Astuce : le lecteur tourne en boucle (loop) ; quand il revient à 0:00,
     on passe nous-mêmes au morceau suivant, sans que le son se soit arrêté. Le morceau suivant est préparé à l'avance. */
var Sons = (function () {
  'use strict';
  var BASE = 'bless-sons', ST = 'pistes';
  var COPIE = 'img/icone-512.png';

  function ouvrir() {
    return new Promise(function (oui, non) {
      if (!window.indexedDB) return non(new Error('pas de base'));
      var r = indexedDB.open(BASE, 1);
      r.onupgradeneeded = function () { if (!r.result.objectStoreNames.contains(ST)) r.result.createObjectStore(ST); };
      r.onsuccess = function () { oui(r.result); };
      r.onerror = function () { non(r.error); };
    });
  }
  function op(mode, faire) {
    return ouvrir().then(function (db) {
      return new Promise(function (oui, non) {
        var t = db.transaction(ST, mode), r = faire(t.objectStore(ST));
        t.oncomplete = function () { db.close(); oui(r && r.result); };
        t.onerror = t.onabort = function () { db.close(); non(t.error); };
      });
    });
  }
  function garder(id, blob) { return op('readwrite', function (s) { return s.put(blob, id); }); }
  function lire(id) { return op('readonly', function (s) { return s.get(id); }); }
  function effacer(id) { return op('readwrite', function (s) { return s.delete(id); }); }
  function cles() { return op('readonly', function (s) { return s.getAllKeys(); }); }

  /* Durée d'un fichier son (secondes), lue sans le jouer. */
  function duree(blob) {
    return new Promise(function (oui) {
      var a = document.createElement('audio'), u = URL.createObjectURL(blob), fini = false;
      function fin(d) { if (fini) return; fini = true; URL.revokeObjectURL(u); oui(isFinite(d) ? Math.round(d) : 0); }
      a.preload = 'metadata';
      a.onloadedmetadata = function () { fin(a.duration); };
      a.onerror = function () { fin(0); };
      setTimeout(function () { fin(0); }, 4000);
      a.src = u;
    });
  }

  /* ---------- le lecteur ---------- */
  var el = null, file = [], pos = -1, genre = null, url = null, suivantPret = null, monSaut = false, dernierT = 0, ecouteurs = [];
  var infos = function () { return null; };   /* l'app donne le nom d'une piste à partir de son id */

  function audio() {
    if (el) return el;
    el = document.createElement('audio');
    el.id = 'lecteur-bless';
    el.setAttribute('playsinline', '');
    el.preload = 'auto';
    el.loop = true;   /* voir plus haut : ne jamais atteindre « fin » */
    el.style.display = 'none';
    document.body.appendChild(el);
    el.addEventListener('timeupdate', function () {
      var t = el.currentTime, d = el.duration;
      /* Retour à 0:00 alors qu'on était tout au bout : le morceau est fini. */
      if (!monSaut && file.length > 1 && dernierT > 1.5 && t < 1 && isFinite(d) && dernierT > d - 2.5) { dernierT = 0; aller(pos + 1, true); return; }
      monSaut = false; dernierT = t; prevenir('temps');
    });
    el.addEventListener('playing', function () { actions(); prevenir('etat'); });
    el.addEventListener('pause', function () { prevenir('etat'); });
    el.addEventListener('waiting', function () { if (flux()) prevenir('etat'); });
    el.addEventListener('canplay', function () { if (flux()) prevenir('etat'); });
    el.addEventListener('ended', function () { if (flux()) { prevenir('etat'); return; } aller(pos + 1, true); });
    el.addEventListener('error', function () { prevenir('erreur'); });
    return el;
  }
  /* mc-35 : une radio en direct ou un épisode de podcast (une adresse sur internet), pas un fichier gardé sur l'iPhone. */
  function flux() { var x = file[pos]; return x && typeof x === 'object' ? x : null; }
  function cle(x) { return x && typeof x === 'object' ? x.id : x; }
  function prevenir(quoi) { ecouteurs.forEach(function (f) { try { f(quoi); } catch (e) { /* écran fermé */ } }); }

  /* Boutons de l'écran verrouillé et du Centre de contrôle. Refaits à chaque « playing » (l'iPhone les oublie sinon). */
  function actions() {
    if (!('mediaSession' in navigator)) return;
    var ms = navigator.mediaSession, f = flux(), x = f || infos(file[pos]) || {};
    try {
      ms.metadata = new MediaMetadata({ title: x.nom || 'BLESS', artist: f ? (f.artiste || 'BLESS · Radio') : genre === 'coran' ? 'BLESS · Coran' : 'BLESS · Musique', album: 'BLESS',
        artwork: f && f.image ? [{ src: f.image, sizes: '600x600' }, { src: COPIE, sizes: '512x512', type: 'image/png' }] : [{ src: COPIE, sizes: '512x512', type: 'image/png' }] });
    } catch (e) { /* ancien iPhone */ }
    var h = { play: function () { jouer(); }, pause: function () { pause(); }, nexttrack: function () { aller(pos + 1); }, previoustrack: function () { precedent(); },
      seekto: f && f.direct ? null : function (d) { if (d && d.seekTime != null) { monSaut = true; el.currentTime = d.seekTime; } }, seekbackward: null, seekforward: null, stop: function () { pause(); } };
    Object.keys(h).forEach(function (k) { try { ms.setActionHandler(k, h[k]); } catch (e) { /* action inconnue */ } });
    try { ms.playbackState = el.paused ? 'paused' : 'playing'; } catch (e) { /* rien */ }
  }

  function preparerSuivant() {
    suivantPret = null;
    if (file.length < 2 || flux()) return;
    var id = file[(pos + 1) % file.length];
    lire(id).then(function (b) { if (b) suivantPret = { id: id, blob: b }; }).catch(function () {});
  }
  function poser(blob) {
    var a = audio();
    a.pause();
    if (url) URL.revokeObjectURL(url);
    url = URL.createObjectURL(blob);
    monSaut = true; dernierT = 0;
    a.src = url;
    a.loop = true;
    var p = a.play();
    if (p && p.catch) p.catch(function () { prevenir('etat'); });
    preparerSuivant();
    prevenir('piste');
  }
  /* Joue la piste n° i de la file (fait le tour). auto = passage tout seul à la fin d'un morceau. */
  function poserFlux(x) {
    var a = audio();
    a.pause();
    if (url) { URL.revokeObjectURL(url); url = null; }
    monSaut = true; dernierT = 0;
    a.loop = false;
    a.src = x.url;
    var p = a.play();
    if (p && p.catch) p.catch(function () { prevenir('etat'); });
    prevenir('piste');
  }
  function aller(i, auto) {
    if (!file.length) return;
    pos = ((i % file.length) + file.length) % file.length;
    var id = file[pos];
    if (id && typeof id === 'object') return poserFlux(id);
    if (suivantPret && suivantPret.id === id) { var b = suivantPret.blob; suivantPret = null; return poser(b); }
    if (auto && file.length === 1) { monSaut = true; el.currentTime = 0; return; }
    lire(id).then(function (b) { if (b) poser(b); else { prevenir('absent'); } }).catch(function () { prevenir('erreur'); });
  }
  function precedent() {
    var a = audio();
    if (a.currentTime > 4) { monSaut = true; a.currentTime = 0; return; }
    aller(pos - 1);
  }
  function jouer() {
    var a = audio(), f = flux();
    /* Un direct repris après une pause : on repart du direct (pas d'un son vieux de plusieurs minutes). */
    if (f && (f.direct || !a.src)) { reveiller(); return poserFlux(f); }
    if (!url && !f) { reveiller(); return aller(Math.max(0, pos)); }
    var p = a.play(); if (p && p.catch) p.catch(function () {});
  }
  function pause() { if (el) el.pause(); }
  /* L'iPhone ne laisse jouer un son qu'à la suite d'un toucher. Le fichier vient de la mémoire (un peu plus tard) :
     on « réveille » donc le lecteur tout de suite avec un silence, dans le toucher même. */
  var reveille = false;
  function reveiller() {
    if (reveille) return;
    var a = audio();
    try {
      var n = 800, buf = new Uint8Array(44 + n), v = new DataView(buf.buffer);
      [82, 73, 70, 70].forEach(function (c, i) { buf[i] = c; }); v.setUint32(4, 36 + n, true);
      [87, 65, 86, 69, 102, 109, 116, 32].forEach(function (c, i) { buf[8 + i] = c; });
      v.setUint32(16, 16, true); v.setUint16(20, 1, true); v.setUint16(22, 1, true); v.setUint32(24, 8000, true); v.setUint32(28, 8000, true); v.setUint16(32, 1, true); v.setUint16(34, 8, true);
      [100, 97, 116, 97].forEach(function (c, i) { buf[36 + i] = c; }); v.setUint32(40, n, true);
      for (var i = 44; i < buf.length; i++) buf[i] = 128;
      a.src = URL.createObjectURL(new Blob([buf], { type: 'audio/wav' }));
      var p = a.play(); if (p && p.catch) p.catch(function () {});
      reveille = true;
    } catch (e) { /* on essaiera quand même */ }
  }
  /* Lance une liste : ids dans l'ordre, en commençant par « depart ». À appeler pendant un toucher. */
  /* Radios et podcasts : items = [{ id, url, nom, artiste, image, direct }], à appeler pendant un toucher. */
  function lancerFlux(g, items, depart) {
    reveiller();
    genre = g; file = items.slice(); suivantPret = null;
    var i = 0; file.forEach(function (x, k) { if (x.id === depart) i = k; });
    aller(i);
  }
  /* Volume : l'iPhone le réserve aux boutons du côté (la valeur reste à 1). Ailleurs, il se règle ici. */
  var volOk = null;
  function volumeReglable() {
    if (volOk !== null) return volOk;
    try { var t = document.createElement('audio'); t.volume = 0.5; volOk = Math.abs(t.volume - 0.5) < 0.01; } catch (e) { volOk = false; }
    return volOk;
  }
  function volume(v) { var a = audio(); if (v != null) { try { a.volume = Math.max(0, Math.min(1, v)); } catch (e) { /* iPhone */ } } return a.volume; }
  function lancer(g, ids, depart) {
    reveiller();
    genre = g; file = ids.slice(); suivantPret = null;
    aller(Math.max(0, file.indexOf(depart)));
  }
  function etat() {
    var a = el;
    var f = flux();
    return { genre: genre, id: cle(file[pos]) || null, joue: !!(a && a.src && !a.paused), t: a ? a.currentTime : 0, d: a && isFinite(a.duration) ? a.duration : 0, n: file.length,
      direct: !!(f && f.direct), flux: f, attente: !!(a && f && !a.paused && a.readyState < 3) };
  }
  function avancer(frac) { if (el && isFinite(el.duration)) { monSaut = true; el.currentTime = Math.max(0, Math.min(el.duration - 0.5, el.duration * frac)); } }
  function arreter() { if (el) { el.pause(); el.removeAttribute('src'); el.load(); } if (url) { URL.revokeObjectURL(url); url = null; } file = []; pos = -1; genre = null; prevenir('etat'); }
  /* Une piste retirée de la liste pendant qu'elle joue. */
  function retirer(id) {
    var i = -1; file.forEach(function (x, k) { if (cle(x) === id) i = k; });
    if (i < 0) return;
    if (i === pos) { arreter(); return; }
    file.splice(i, 1); if (i < pos) pos--;
    preparerSuivant();
  }

  return { garder: garder, lire: lire, effacer: effacer, cles: cles, duree: duree,
    lancer: lancer, lancerFlux: lancerFlux, volume: volume, volumeReglable: volumeReglable, jouer: jouer, pause: pause, precedent: precedent, suivant: function () { aller(pos + 1); }, avancer: avancer, arreter: arreter, retirer: retirer,
    etat: etat, ecouter: function (f) { ecouteurs.push(f); }, nommer: function (f) { infos = f; } };
})();
