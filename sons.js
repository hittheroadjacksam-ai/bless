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
  /* Après une longue mise en veille, l'iPhone peut avoir coupé la base : on réessaie une fois. */
  function lire(id) {
    function f() { return op('readonly', function (s) { return s.get(id); }); }
    return f().catch(function () { return new Promise(function (oui) { setTimeout(oui, 300); }).then(f); });
  }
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


  /* mc-36 : titre, artiste et pochette écrits dans le fichier (MP3 : ID3 ; M4A/MP4 : atomes iTunes). Rien n'est envoyé ailleurs. */
  function morceau(b, debut, fin) { return b.slice(debut, fin).arrayBuffer ? b.slice(debut, fin).arrayBuffer() : new Response(b.slice(debut, fin)).arrayBuffer(); }
  function texte(u8, enc) {
    try {
      if (enc === 1 || enc === 2) {
        var le = enc === 1 ? !(u8[0] === 0xFE && u8[1] === 0xFF) : false, d = (u8[0] === 0xFF && u8[1] === 0xFE) || (u8[0] === 0xFE && u8[1] === 0xFF) ? 2 : 0;
        return new TextDecoder(le ? 'utf-16le' : 'utf-16be').decode(u8.subarray(d)).replace(/\u0000.*$/s, '').trim();
      }
      return new TextDecoder(enc === 3 ? 'utf-8' : 'latin1').decode(u8).replace(/\u0000.*$/s, '').trim();
    } catch (e) { return ''; }
  }
  function id3(buf) {
    var u = new Uint8Array(buf), r = {};
    if (u[0] !== 73 || u[1] !== 68 || u[2] !== 51) return r;
    var v = u[3], taille = (u[6] << 21) | (u[7] << 14) | (u[8] << 7) | u[9], i = 10, fin = Math.min(u.length, 10 + taille);
    if (u[5] & 0x40 && v > 2) { var ext = v === 4 ? ((u[10] << 21) | (u[11] << 14) | (u[12] << 7) | u[13]) : ((u[10] << 24) | (u[11] << 16) | (u[12] << 8) | u[13]) + 4; i += ext; }
    var court = v === 2;
    while (i + (court ? 6 : 10) < fin) {
      var nom = String.fromCharCode.apply(null, u.subarray(i, i + (court ? 3 : 4)));
      if (!/^[A-Z0-9]+$/.test(nom)) break;
      var t = court ? (u[i + 3] << 16) | (u[i + 4] << 8) | u[i + 5]
        : v === 4 ? (u[i + 4] << 21) | (u[i + 5] << 14) | (u[i + 6] << 7) | u[i + 7] : ((u[i + 4] << 24) | (u[i + 5] << 16) | (u[i + 6] << 8) | u[i + 7]) >>> 0;
      var d = i + (court ? 6 : 10), data = u.subarray(d, Math.min(fin, d + t));
      if ((nom === 'TIT2' || nom === 'TT2') && !r.titre) r.titre = texte(data.subarray(1), data[0]);
      if ((nom === 'TPE1' || nom === 'TP1') && !r.artiste) r.artiste = texte(data.subarray(1), data[0]);
      if ((nom === 'TALB' || nom === 'TAL') && !r.album) r.album = texte(data.subarray(1), data[0]);
      if ((nom === 'APIC' || nom === 'PIC') && !r.image) {
        var enc = data[0], k = 1, mime = 'image/jpeg';
        if (court) { mime = /png/i.test(String.fromCharCode(data[1], data[2], data[3])) ? 'image/png' : 'image/jpeg'; k = 4; }
        else { var m0 = k; while (k < data.length && data[k] !== 0) k++; mime = texte(data.subarray(m0, k), 0) || mime; if (mime.indexOf('/') < 0) mime = 'image/' + mime.toLowerCase(); k++; }
        k++;   /* type d'image */
        if (enc === 1 || enc === 2) { while (k + 1 < data.length && !(data[k] === 0 && data[k + 1] === 0)) k += 2; k += 2; }
        else { while (k < data.length && data[k] !== 0) k++; k++; }
        if (k < data.length) r.image = new Blob([data.slice(k)], { type: mime });
      }
      if (t <= 0) break;
      i = d + t;
    }
    return r;
  }
  /* M4A / MP4 : on cherche moov > udta > meta > ilst sans lire tout le fichier. */
  function mp4(blob) {
    var r = {};
    function atomes(u, debut, fin, f) {
      var i = debut;
      while (i + 8 <= fin) {
        var dv = new DataView(u.buffer, u.byteOffset + i, 8), t = dv.getUint32(0), nom = String.fromCharCode(u[i + 4], u[i + 5], u[i + 6], u[i + 7]);
        if (t < 8 || i + t > fin) break;
        f(nom, i + 8, i + t); i += t;
      }
    }
    function chercherMoov(pos, n) {
      if (n > 40 || pos + 8 > blob.size) return Promise.resolve(null);
      return morceau(blob, pos, pos + 16).then(function (b) {
        var u = new Uint8Array(b); if (u.length < 8) return null;
        var t = new DataView(b).getUint32(0), nom = String.fromCharCode(u[4], u[5], u[6], u[7]);
        if (t === 1 && u.length >= 16) t = new DataView(b).getUint32(12);   /* taille sur 64 bits (petits fichiers seulement) */
        if (nom === 'moov') return t > 32 * 1048576 ? null : morceau(blob, pos, pos + t);
        if (t < 8) return null;
        return chercherMoov(pos + t, n + 1);
      });
    }
    return chercherMoov(0, 0).then(function (b) {
      if (!b) return r;
      var u = new Uint8Array(b);
      atomes(u, 8, u.length, function (n, d, f) {
        if (n !== 'udta') return;
        atomes(u, d, f, function (n2, d2, f2) {
          if (n2 !== 'meta') return;
          atomes(u, d2 + 4, f2, function (n3, d3, f3) {
            if (n3 !== 'ilst') return;
            atomes(u, d3, f3, function (cle, d4, f4) {
              atomes(u, d4, f4, function (n5, d5, f5) {
                if (n5 !== 'data') return;
                var val = u.subarray(d5 + 8, f5);
                if (cle === '\u00a9nam') r.titre = texte(val, 3);
                if (cle === '\u00a9ART' || (cle === 'aART' && !r.artiste)) r.artiste = texte(val, 3);
                if (cle === '\u00a9alb') r.album = texte(val, 3);
                if (cle === 'covr' && !r.image) { var ty = new DataView(u.buffer, u.byteOffset + d5, 4).getUint32(0) & 0xffffff; r.image = new Blob([val.slice()], { type: ty === 14 ? 'image/png' : 'image/jpeg' }); }
              });
            });
          });
        });
      });
      return r;
    });
  }
  function etiquettes(blob, nom) {
    var ext = (nom || '').split('.').pop().toLowerCase();
    var p = /^(m4a|mp4|m4v|mov|aac|m4b)$/.test(ext) || /mp4|m4a|quicktime/.test(blob.type) ? mp4(blob)
      : morceau(blob, 0, Math.min(blob.size, 4 * 1048576)).then(function (b) {
        var u = new Uint8Array(b, 0, 10);
        if (u[0] === 73 && u[1] === 68 && u[2] === 51) {
          var t = 10 + ((u[6] << 21) | (u[7] << 14) | (u[8] << 7) | u[9]);
          return t > b.byteLength ? morceau(blob, 0, Math.min(blob.size, t)).then(id3) : id3(b);
        }
        return {};
      });
    return p.catch(function () { return {}; });
  }
  /* Une image, réduite à 300 px de côté (JPEG), pour ne pas encombrer la mémoire. */
  function reduire(img) {
    return new Promise(function (oui) {
      var u = URL.createObjectURL(img), im = new Image();
      im.onload = function () {
        var c = document.createElement('canvas'), k = Math.min(1, 300 / Math.max(im.width, im.height));
        c.width = Math.max(1, Math.round(im.width * k)); c.height = Math.max(1, Math.round(im.height * k));
        c.getContext('2d').drawImage(im, 0, 0, c.width, c.height); URL.revokeObjectURL(u);
        c.toBlob(function (b) { oui(b); }, 'image/jpeg', 0.82);
      };
      im.onerror = function () { URL.revokeObjectURL(u); oui(null); };
      im.src = u;
    });
  }

  /* ---------- le lecteur ---------- */
  var el = null, file = [], pos = -1, genre = null, url = null, suivantPret = null, monSaut = false, dernierT = 0, ecouteurs = [];
  /* mc-61 : aléatoire, et que faire à la fin : 'tout' = la liste recommence, 'un' = le même morceau, 'non' = on s'arrête après le dernier.
     Seulement pour les fichiers de l'iPhone, pas la radio. « base » garde l'ordre d'origine pendant l'aléatoire. */
  var mode = { alea: false, rep: 'tout' }, base = [], finie = false;
  var arretFin = false;   /* mc-62, minuteur « à la fin du morceau » : ce morceau est le dernier, puis on se tait */
  function melanger(l) { for (var i = l.length - 1; i > 0; i--) { var j = Math.floor(Math.random() * (i + 1)), x = l[i]; l[i] = l[j]; l[j] = x; } return l; }
  function ordonner(id) {   /* refait l'ordre de passage sans toucher au morceau « id » */
    file = mode.alea ? [id].concat(melanger(base.filter(function (x) { return x !== id; }))) : base.slice();
    pos = Math.max(0, file.indexOf(id));
  }
  function boucler() { return !flux() && !arretFin && !(mode.rep === 'non' && pos === file.length - 1); }   /* le dernier morceau d'une lecture « une fois » a le droit de finir */
  function regler(m) {
    var change = !!m.alea !== mode.alea;
    mode = { alea: !!m.alea, rep: /^(un|non)$/.test(m.rep) ? m.rep : 'tout' };
    if (pos < 0 || flux()) return;
    if (change) ordonner(file[pos]);
    finie = false;
    if (el) el.loop = boucler();
    preparerSuivant();
  }
  function finPiste(oui) { arretFin = !!oui && pos >= 0 && !flux(); if (el && pos >= 0) el.loop = boucler(); }
  function terminer() { finie = arretFin ? 'suite' : true; arretFin = false; pauseVoulue = true; repere = 0; dernierT = 0; monSaut = true; if (el) { el.pause(); el.currentTime = 0; } etatEcran(); prevenir('etat'); }
  var infos = function () { return null; };   /* l'app donne le nom d'une piste à partir de son id */

  /* mc-52 : reprise après un appel (ou Siri, une alarme, une autre app qui prend le son).
     L'iPhone coupe alors le lecteur, et ensuite play() peut répondre « oui » sans qu'aucun son ne sorte, ou ne jamais répondre
     (bugs WebKit 295518 et 243258). On ne lui fait donc pas confiance : on rebranche le morceau (même fichier, même seconde),
     puis on vérifie que le temps avance vraiment. Sinon, on refait un lecteur tout neuf. */
  var blobCourant = null;      /* le fichier en cours, gardé pour rebrancher tout de suite, dans le toucher même */
  var repere = 0;              /* dernière seconde vraiment entendue */
  var reprise = null;          /* seconde à retrouver pendant qu'on rebranche */
  var coupe = false;           /* le son a été coupé par l'iPhone, pas par l'utilisateur */
  var coupeLe = 0;
  var suspect = false;         /* le lecteur a pu être débranché : rebrancher avant de rejouer */
  var neuf = false;            /* le rebranchement simple n'a pas suffi : lecteur neuf au prochain essai */
  var pauseVoulue = false;
  var essai = 0;               /* numéro de l'essai en cours : un essai plus récent annule les anciens */
  var enEssai = false;
  var REPRISE_AUTO = 30 * 60000;   /* au-delà, on ne relance pas tout seul à l'ouverture de l'app */

  function audio() {
    if (el) return el;
    var a = el = document.createElement('audio');
    a.id = 'lecteur-bless';
    a.setAttribute('playsinline', '');
    a.preload = 'auto';
    a.loop = true;   /* voir plus haut : ne jamais atteindre « fin » */
    a.style.display = 'none';
    document.body.appendChild(a);
    /* Un ancien lecteur remplacé ne doit plus rien dire. */
    function sur(nom, f) { a.addEventListener(nom, function () { if (a === el) f(); }); }
    sur('timeupdate', function () {
      var t = a.currentTime, d = a.duration;
      if (reprise !== null || (coupe && a.paused) || !a.readyState) return;   /* débranché : ce 0:00 n'est pas une vraie position */
      /* Retour à 0:00 alors qu'on était tout au bout : le morceau est fini. */
      if (!monSaut && file.length > 1 && dernierT > 1.5 && t < 1 && isFinite(d) && dernierT > d - 2.5 && mode.rep !== 'un') { dernierT = 0; aller(pos + 1, true); return; }
      monSaut = false; dernierT = t; repere = t; prevenir('temps');
    });
    sur('playing', function () { if (!enEssai) coupe = false; actions(); prevenir('etat'); });
    sur('pause', function () {
      if (a.paused && !pauseVoulue && !a.ended && a.src && pos >= 0 && !enEssai) noterCoupure();
      etatEcran(); prevenir('etat');
    });
    sur('waiting', function () { if (flux()) prevenir('etat'); });
    sur('canplay', function () { if (flux()) prevenir('etat'); });
    sur('ended', function () { if (flux()) { prevenir('etat'); return; }
      if (mode.rep === 'un' && !arretFin) return aller(pos, true);
      if (!boucler()) return terminer();
      aller(pos + 1, true); });
    sur('error', function () {
      if (enEssai || !a.getAttribute('src')) return;   /* l'essai en cours s'en occupe */
      if (flux() || !blobCourant) { prevenir('erreur'); return; }
      var t = repere; noterCoupure(); neuf = true; relire(t, false, 'erreur');
    });
    return a;
  }
  function noterCoupure() { if (!coupe) coupeLe = Date.now(); coupe = true; suspect = true; }
  function nouveauLecteur() {
    var vieux = el, v = 1;
    el = null;
    if (vieux) { v = vieux.volume; try { vieux.pause(); vieux.removeAttribute('src'); vieux.load(); } catch (e) { /* déjà mort */ } vieux.remove(); }
    try { audio().volume = v; } catch (e) { /* iPhone */ }
  }
  /* Remet le morceau en cours à la seconde t et joue. Tout se fait sans attendre, pour rester dans le toucher (l'iPhone l'exige). */
  function rebrancher(t, touche, dernier, message) {
    var f = flux(), n = ++essai, source;
    if (!f && !blobCourant) { relire(t, touche, message); return; }
    if (neuf) { nouveauLecteur(); neuf = false; }
    var a = audio();
    enEssai = true; pauseVoulue = false; monSaut = true; dernierT = 0; repere = t; reprise = t;
    a.pause();
    if (url) { URL.revokeObjectURL(url); url = null; }
    source = f ? f.url : (url = URL.createObjectURL(blobCourant));
    a.loop = boucler();
    a.addEventListener('loadedmetadata', function () {
      if (n !== essai || a !== el) return;
      monSaut = true;
      if (t > 0.5) { try { a.currentTime = t; } catch (e) { /* on repart du début */ } }
      reprise = null;
    }, { once: true });
    a.src = source;
    var fini = false, depart = null, debut = Date.now(), limite = f ? 12000 : 3000;
    function fin(ok, refuse) {
      if (fini || n !== essai) return;
      fini = true; clearInterval(minuteur); a.removeEventListener('error', surErreur);
      if (ok) { enEssai = false; coupe = false; suspect = false; reprise = null; actions(); prevenir('etat'); return; }
      /* Refus de l'iPhone (il veut un toucher, ou l'appel dure encore) : inutile d'insister. */
      if (refuse || dernier || f) { abandonner(t, touche, refuse, message); return; }
      neuf = true; relire(t, touche, message);
    }
    function surErreur() { fin(false, false); }
    a.addEventListener('error', surErreur);
    /* La seule preuve que le son est revenu : le temps avance. */
    var minuteur = setInterval(function () {
      if (n !== essai) { clearInterval(minuteur); return; }
      if (reprise === null && !a.paused && !a.seeking) {
        if (depart === null || a.currentTime < depart) depart = a.currentTime;
        else if (a.currentTime > depart + 0.15) { fin(true); return; }
      }
      if (Date.now() - debut > limite) fin(false, false);
    }, 150);
    var p = a.play();
    if (p && p.catch) p.catch(function (e) { fin(false, !!e && e.name === 'NotAllowedError'); });
    prevenir('etat');
  }
  /* Deuxième chance : le fichier est relu dans la mémoire de l'iPhone, et le lecteur refait à neuf. */
  function relire(t, touche, message) {
    var n = ++essai, id = file[pos];
    enEssai = true; reprise = t;
    lire(id).then(function (b) {
      if (n !== essai) return;
      if (!b) { abandonner(t, touche, true, 'absent'); return; }
      blobCourant = b; rebrancher(t, touche, true, message);
    }).catch(function () { if (n === essai) abandonner(t, touche, false, message); });
  }
  function abandonner(t, touche, refuse, message) {
    essai++; enEssai = false; reprise = null; repere = t; noterCoupure(); neuf = !refuse;
    if (el && !el.paused) el.pause();
    etatEcran(); prevenir('etat');
    if (message) prevenir(message); else if (touche) prevenir('coupe');
  }
  /* Un autre morceau, une pause ou un arrêt : on oublie l'essai et la coupure. */
  function oublier() { essai++; enEssai = false; reprise = null; coupe = false; suspect = false; }
  /* mc-35 : une radio en direct ou un épisode de podcast (une adresse sur internet), pas un fichier gardé sur l'iPhone. */
  function flux() { var x = file[pos]; return x && typeof x === 'object' ? x : null; }
  function cle(x) { return x && typeof x === 'object' ? x.id : x; }
  function prevenir(quoi) { ecouteurs.forEach(function (f) { try { f(quoi); } catch (e) { /* écran fermé */ } }); }

  /* Boutons de l'écran verrouillé et du Centre de contrôle. Refaits à chaque « playing » (l'iPhone les oublie sinon). */
  function actions() {
    if (!('mediaSession' in navigator)) return;
    var ms = navigator.mediaSession, f = flux(), x = f || infos(file[pos]) || {};
    try {
      ms.metadata = new MediaMetadata({ title: x.nom || 'BLESS', artist: f ? (f.artiste || 'BLESS · Radio') : x.artiste || (genre === 'coran' ? 'BLESS · Coran' : 'BLESS · Musique'), album: 'BLESS',
        artwork: x.image ? [{ src: x.image, sizes: '300x300' }, { src: COPIE, sizes: '512x512', type: 'image/png' }] : [{ src: COPIE, sizes: '512x512', type: 'image/png' }] });
    } catch (e) { /* ancien iPhone */ }
    var h = { play: function () { jouer(); }, pause: function () { pause(); }, nexttrack: function () { aller(pos + 1); }, previoustrack: function () { precedent(); },
      seekto: f && f.direct ? null : function (d) { if (d && d.seekTime != null) sauter(d.seekTime); }, seekbackward: null, seekforward: null, stop: function () { pause(); } };
    Object.keys(h).forEach(function (k) { try { ms.setActionHandler(k, h[k]); } catch (e) { /* action inconnue */ } });
    etatEcran();
  }
  /* Sans cela, l'écran verrouillé croit que ça joue encore après un appel, et son bouton envoie « pause » au lieu de « lecture ». */
  function etatEcran() {
    if (!('mediaSession' in navigator)) return;
    try { navigator.mediaSession.playbackState = pos < 0 ? 'none' : !el || el.paused ? 'paused' : 'playing'; } catch (e) { /* rien */ }
  }

  function preparerSuivant() {
    suivantPret = null;
    if (file.length < 2 || flux()) return;
    var id = file[(pos + 1) % file.length];
    lire(id).then(function (b) { if (b) suivantPret = { id: id, blob: b }; }).catch(function () {});
  }
  function poser(blob) {
    oublier(); pauseVoulue = false; finie = false;
    if (neuf) { neuf = false; nouveauLecteur(); }
    var a = audio();
    a.pause();
    if (url) URL.revokeObjectURL(url);
    blobCourant = blob; repere = 0;
    url = URL.createObjectURL(blob);
    monSaut = true; dernierT = 0;
    a.src = url;
    a.loop = boucler();
    var p = a.play();
    if (p && p.catch) p.catch(function () { prevenir('etat'); });
    preparerSuivant();
    prevenir('piste');
  }
  /* Joue la piste n° i de la file (fait le tour). auto = passage tout seul à la fin d'un morceau. */
  function poserFlux(x) {
    oublier(); pauseVoulue = false;
    if (neuf) { neuf = false; nouveauLecteur(); }
    var a = audio();
    a.pause();
    if (url) { URL.revokeObjectURL(url); url = null; }
    blobCourant = null; repere = 0;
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
    if (a.currentTime > 4) { sauter(0); return; }
    aller(pos - 1);
  }
  function jouer() {
    var a = audio(), f = flux();
    /* Un direct repris après une pause : on repart du direct (pas d'un son vieux de plusieurs minutes). */
    if (f && (f.direct || !a.src)) { reveiller(); return poserFlux(f); }
    if (finie && !f) { var ou = mode.rep === 'un' ? pos : finie === 'suite' ? pos + 1 : 0; finie = false; return aller(ou); }   /* liste terminée : on repart du début */
    if (!url && !f) { reveiller(); return aller(Math.max(0, pos)); }
    pauseVoulue = false;
    /* Simple pause reprise depuis l'écran verrouillé : lecture normale d'abord (elle est surveillée juste après). */
    if (coupe || neuf || a.error || (suspect && document.visibilityState === 'visible')) { rebrancher(repere, true); return; }
    var n = ++essai, p = a.play();
    if (p && p.catch) p.catch(function () { if (n === essai && !pauseVoulue) rebrancher(repere, true); });
    if (!f) surveiller(n, true);
  }
  /* Le lecteur dit qu'il joue : on vérifie que le temps avance. Sinon, on rebranche. */
  function surveiller(n, touche) {
    var a = el, t = a.currentTime;
    setTimeout(function () {
      if (n !== essai || a !== el || pauseVoulue || enEssai || a.paused || a.seeking || a.currentTime !== t) return;
      noterCoupure(); rebrancher(repere, touche);
    }, 1500);
  }
  function pause() { pauseVoulue = true; essai++; enEssai = false; if (reprise !== null) { repere = reprise; reprise = null; suspect = true; } coupe = false; if (el) el.pause(); etatEcran(); }
  /* Retour dans l'app (fin de l'appel) : on reprend là où ça s'est arrêté, sauf si l'utilisateur avait mis pause. */
  function retour() {
    if (document.visibilityState !== 'visible' || !el || pos < 0 || pauseVoulue || enEssai) return;
    if (el.paused) {
      if (!coupe || Date.now() - coupeLe > REPRISE_AUTO) return;
      var f = flux();
      if (f && f.direct) poserFlux(f); else rebrancher(repere, false);
    } else if (!flux()) surveiller(essai, false);
  }
  document.addEventListener('visibilitychange', function () {
    /* Passé en arrière-plan : au prochain « Lecture » dans l'app, on rebranche par sécurité (le son peut être muet sans le dire). */
    if (document.visibilityState === 'hidden') { if (pos >= 0 && !(flux() && flux().direct)) suspect = true; return; }
    retour();
  });
  window.addEventListener('pageshow', retour);
  window.addEventListener('focus', retour);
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
    genre = g; base = ids.slice(); suivantPret = null;
    ordonner(ids.indexOf(depart) >= 0 ? depart : ids[0]);
    aller(pos);
  }
  function etat() {
    var a = el;
    var f = flux();
    return { genre: genre, id: cle(file[pos]) || null, joue: !!(a && a.src && !a.paused) || enEssai, t: reprise !== null ? reprise : coupe ? repere : a ? a.currentTime : 0, d: a && isFinite(a.duration) ? a.duration : 0, n: file.length, finPiste: arretFin,
      direct: !!(f && f.direct), flux: f, attente: !!(a && f && !a.paused && a.readyState < 3) };
  }
  function avancer(frac) { if (el && isFinite(el.duration)) sauter(Math.max(0, Math.min(el.duration - 0.5, el.duration * frac))); }
  function sauter(t) { monSaut = true; finie = false; repere = t; el.currentTime = t; }
  function arreter() { oublier(); neuf = false; pauseVoulue = true; blobCourant = null; repere = 0; if (el) { el.pause(); el.removeAttribute('src'); el.load(); } if (url) { URL.revokeObjectURL(url); url = null; } file = []; base = []; finie = false; arretFin = false; pos = -1; genre = null; etatEcran(); prevenir('etat'); }
  /* Une piste retirée de la liste pendant qu'elle joue. */
  function retirer(id) {
    var i = -1; file.forEach(function (x, k) { if (cle(x) === id) i = k; });
    if (i < 0) return;
    if (i === pos) { arreter(); return; }
    file.splice(i, 1); if (i < pos) pos--;
    base = base.filter(function (x) { return x !== id; });
    if (el) el.loop = boucler();
    preparerSuivant();
  }

  return { etiquettes: etiquettes, reduire: reduire, garder: garder, lire: lire, effacer: effacer, cles: cles, duree: duree,
    regler: regler, finPiste: finPiste, lancer: lancer, lancerFlux: lancerFlux, volume: volume, volumeReglable: volumeReglable, jouer: jouer, pause: pause, precedent: precedent, suivant: function () { aller(pos + 1); }, avancer: avancer, arreter: arreter, retirer: retirer,
    etat: etat, ecouter: function (f) { ecouteurs.push(f); }, nommer: function (f) { infos = f; } };
})();
