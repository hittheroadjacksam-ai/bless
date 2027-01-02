/* Les écrans. Les règles des prises sont dans logic.js, les textes dans data.js, l'internet dans live.js. */
(function () {
  'use strict';
  var L = window.Logic, D = window.DATA, Live = window.Live, Priere = window.Priere;
  var KEY = 'mes-comprimes-v1';
  var app = document.getElementById('app');
  var NOM = { matin: 'Matin', midi: 'Midi', soir: 'Soir' };
  var LE = { matin: 'le matin', midi: 'le midi', soir: 'le soir' };
  var avertissement = '';

  function blank() {
    return { v: 1, meds: [], entries: [], tasks: [], nextId: 1, firstDay: null, lastPress: [],
      show: { masi: true, or: true, brent: true, fao: true }, ville: 'Sefrou', villePos: null, geo: true, geoRefus: false, pos: null, notif: null, adhan: { voix: null }, hijri: 0, seen: { ayah: [], mot: [], avis: [] },
      morning: null, evening: null, photo: { day: null, index: 0, used: [], ordre: null, aleatoire: false }, lastPressAt: 0, sauve: null, rappels: null, marches: false, docs: [], bio: L.bioVide(), sons: [], passages: [], radioFav: [], albums: [], livres: [], collections: [], formations: [], videoVit: 1 };
  }
  function load() { return avecRappels(lireEtat()); }
  function lireEtat() {
    var raw = null;
    try {
      localStorage.setItem(KEY + '-test', '1');
      localStorage.removeItem(KEY + '-test');
      raw = localStorage.getItem(KEY);
    } catch (e) {
      avertissement = 'Ce navigateur ne garde pas les données : elles seront perdues à la fermeture.';
      return blank();
    }
    if (!raw) return blank();
    try {
      var s = JSON.parse(raw);
      if (!s || !Array.isArray(s.meds) || !Array.isArray(s.entries)) throw new Error('format');
      var etat = Object.assign(blank(), s);
      if (s.marches === undefined) etat.marches = true;   /* une app déjà installée garde ses marchés */
      /* mc-26 : il a demandé l'ayah du matin et le mot du soir en notification : allumés une fois (il peut les couper dans Plus). */
      if (etat.notif && etat.notif.choix && !etat.notif.mc26) { etat.notif.choix.ayah = true; etat.notif.choix.mot = true; etat.notif.mc26 = true; }
      /* Les duaas arrivent seules une première fois ; ensuite, c'est le réglage qui décide. */
      if (etat.notif && etat.notif.choix && !etat.notif.duaas) { etat.notif.choix.duaa = true; etat.notif.duaas = true; }
      etat.bio = L.bioNormaliser(s.bio);   /* mc-12 : analyses de la thyroïde, vides au départ */
      return avecRappels(etat);
    } catch (e) {
      try { localStorage.setItem(KEY + '-abime', raw); } catch (e2) { /* plein */ }
      avertissement = 'Les anciennes données étaient illisibles : une copie est gardée, l’app repart de zéro.';
      return blank();
    }
  }
  /* Une copie ou une sauvegarde redevient l'état de l'app (une ancienne, sans analyses, en reçoit une liste vide). */
  function depuis(x) { var e = Object.assign(blank(), x); e.bio = L.bioNormaliser(x.bio); return avecRappels(e); }
  /* mc-76 : le rappel par créneau remplace celui des 9 h (coupé une seule fois, il peut le rallumer). */
  function avecRappels(e) {
    if (!e.rappels) { e.rappels = Object.assign({}, L.RAPPELS); if (e.notif && e.notif.choix) e.notif.choix.medoc = false; }
    return e;
  }
  var state = load();
  var mesPhotos = [];
  /* Copies de sécurité : une par jour, les 14 dernières.
     mc-76 : elles vivent dans la grande mémoire (IndexedDB, « jour:AAAA-MM-JJ »), plus dans la petite où sont écrites les prises.
     COPIESM en est l'image en mémoire ; l'ancienne case n'est vidée qu'une fois les copies relues dans la nouvelle. */
  var COPIES = 'bless-copies', ERREURS = 'bless-erreurs', COPIESM = copiesPetites();
  function copiesPetites() {
    try { var l = JSON.parse(localStorage.getItem(COPIES) || '[]'); return Array.isArray(l) ? l : []; } catch (e) { return []; }
  }
  function lireCopies() { return COPIESM; }
  function rangerCopie(c) {
    var t = JSON.stringify(c), k = 'jour:' + c.day;
    return Sons.garder(k, new Blob([t], { type: 'application/json' })).then(function () { return Sons.lire(k); }).then(function (b) { return b.text(); })
      .then(function (lu) { if (lu !== t) throw new Error('copie'); });
  }
  function copierAuto() {
    var auj = L.dayKey(new Date()), c = COPIESM.filter(function (x) { return x.day === auj; })[0];
    if (c && c.prises === state.entries.length && Date.now() - c.at < 10 * 60000) return;
    var n = L.copier(COPIESM, state, new Date());
    if (n === COPIESM) return;
    var parties = COPIESM.filter(function (x) { return !n.some(function (y) { return y.day === x.day; }); });
    COPIESM = n;
    rangerCopie(n.filter(function (x) { return x.day === auj; })[0]).then(function () {
      return Promise.all(parties.map(function (x) { return Sons.effacer('jour:' + x.day); }));
    }).catch(copiesSecours);
  }
  /* La grande mémoire refuse : les copies restent dans la petite, comme avant. */
  function copiesSecours() {
    var n = COPIESM;
    while (n.length) { try { localStorage.setItem(COPIES, JSON.stringify(n)); return; } catch (e) { n = n.slice(1); } }
  }
  /* Au démarrage : réunit les deux mémoires (la plus récente de chaque jour), range tout dans la grande, puis libère la petite. */
  function chargerCopies() {
    return Sons.cles().then(function (cl) {
      var ks = cl.filter(function (k) { return /^jour:\d{4}-\d\d-\d\d$/.test(k); });
      return Promise.all(ks.map(function (k) { return Sons.lire(k).then(function (b) { return b.text(); }).then(JSON.parse).catch(function () { return null; }); }));
    }).then(function (l) {
      var par = {}, dedans = {};
      l.forEach(function (c) { if (c && c.day && c.data) { par[c.day] = c; dedans[c.day] = c.at; } });
      COPIESM.forEach(function (c) { if (!par[c.day] || c.at > par[c.day].at) par[c.day] = c; });
      var tous = Object.keys(par).sort();
      COPIESM = tous.slice(-14).map(function (k) { return par[k]; });
      return Promise.all(COPIESM.filter(function (c) { return dedans[c.day] !== c.at; }).map(rangerCopie)).then(function () {
        try { localStorage.removeItem(COPIES); } catch (e) { /* rien */ }
        return Promise.all(tous.slice(0, -14).map(function (k) { return Sons.effacer('jour:' + k); }));
      });
    }).catch(function () { /* l'ancienne case reste en place */ }).then(function () { if (ui.view === 'main' || ui.view === 'sante') redessinerCopies(); });
  }
  function redessinerCopies() { if (ui.view === 'sante') render(); else if (L.aRestaurer(COPIESM, state)) redessiner(); }
  /* Écrit les données et les relit. Si la place manque : la plus vieille copie restée dans la petite mémoire part, et on réessaie. */
  var pasGarde = false;
  function ecrireEtat() {
    var t = JSON.stringify(state);
    for (;;) {
      try { localStorage.setItem(KEY, t); if (localStorage.getItem(KEY) === t) { pasGarde = false; return true; } } catch (e) { /* plein ou bloqué */ }
      var l = copiesPetites();
      if (!l.length) return false;
      try { localStorage.removeItem(COPIES); if (l.length > 1) localStorage.setItem(COPIES, JSON.stringify(l.slice(1))); } catch (e) { return false; }
    }
  }
  /* Rend vrai si c'est bien écrit dans la mémoire de l'iPhone. */
  function save() {
    var ok = ecrireEtat();
    if (!ok) pasGarde = true;
    if (ok) { copierAuto(); if (typeof apresSauvegarde === 'function') apresSauvegarde(); }
    if (state.notif && state.notif.on) setTimeout(function () { synchroniser(false); }, 0);
    return ok;
  }
  /* Place prise dans la petite mémoire, en % : 5 Mo au plus, 2 octets par lettre (le cas le moins favorable). */
  function placePrises() {
    var n = 0;
    try { for (var i = 0; i < localStorage.length; i++) { var k = localStorage.key(i); n += k.length + (localStorage.getItem(k) || '').length; } } catch (e) { return null; }
    return Math.min(100, Math.max(1, Math.round(n * 2 / 5242880 * 100)));
  }
  /* La dernière prise, relue dans la mémoire de l'iPhone (pas dans l'écran). */
  function dernierePriseGardee() {
    if (!state.entries.length) return null;
    var d = state.entries.reduce(function (a, b) { return b.at > a.at ? b : a; });
    try { return JSON.parse(localStorage.getItem(KEY)).entries.some(function (e) { return e.id === d.id && e.at === d.at; }) ? d : false; } catch (e) { return false; }
  }
  function notePasGarde() {
    if (!pasGarde && !ui.reessai) return '';
    return '<div class="note alerte avec-bouton pas-garde" role="alert"><span>' + (ui.reessai ? 'Ta prise n’a PAS été gardée.' : 'Le dernier changement n’a PAS été gardé.') +
      ' Ne ferme pas BLESS et touche « Réessayer ».</span><button class="pilule" data-act="reessayer">Réessayer</button></div>';
  }
  function noterErreur(m) {
    try {
      var l = JSON.parse(localStorage.getItem(ERREURS) || '[]');
      l.push({ at: Date.now(), m: String(m || 'erreur').slice(0, 160) });
      localStorage.setItem(ERREURS, JSON.stringify(l.slice(-10)));
    } catch (e) { /* tant pis */ }
  }
  window.addEventListener('error', function (ev) { noterErreur(ev.message); });
  window.addEventListener('unhandledrejection', function (ev) { noterErreur(ev.reason && ev.reason.message ? ev.reason.message : ev.reason); });
  /* Petite vibration : Android la permet ; sur iPhone, l'astuce d'un interrupteur caché (iOS 17.4 ou plus récent). */
  var interrupteur = null;
  function vibrer() {
    try {
      if (navigator.vibrate) { navigator.vibrate(35); return; }
      if (!interrupteur) {
        interrupteur = document.createElement('label');
        interrupteur.setAttribute('aria-hidden', 'true');
        interrupteur.style.cssText = 'position:fixed;left:-100px;top:0;width:1px;height:1px;opacity:0;pointer-events:none';
        var c = document.createElement('input'); c.type = 'checkbox'; c.setAttribute('switch', ''); c.tabIndex = -1;
        interrupteur.appendChild(c); document.body.appendChild(interrupteur);
      }
      interrupteur.click();
    } catch (e) { /* pas de vibration possible */ }
  }

  var ui = { view: 'main', masi: true, chosen: null, off: {}, msg: null, panel: null, k: 0, recapDays: 7, recapMed: null, doseMed: null,
    edit: null, sure: null, restaurer: null, h: '', ayah: 0, mot: 0, apres: null, lastAct: Date.now(), minute: '', cible: null, adhanProp: null, joue: null, editTache: null, cap: null, capOk: false,
    pile: [], maj: false, anim: false, version: null, stockage: null, restaurerCopie: null,
    docVue: 'date', docFiltre: null, docForm: null, docId: null, docSupprimer: null, docUrls: {},
    bioForm: null, bioParam: 'tsh', bioA: null, bioB: null };
  var TOP = { main: 1, recap: 1, infos: 1, marches: 1, pluie: 1, plus: 1 };

  /* ---------- petites aides ---------- */
  /* Un lien reçu de l'extérieur n'est suivi que s'il est en http(s) : jamais de javascript: ni data:. */
  function lienSur(u) { return /^https?:\/\//i.test(String(u || '').trim()) ? String(u).trim() : '#'; }
  function esc(s) { return String(s).replace(/[&<>"']/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); }
  function pad(n) { return String(n).padStart(2, '0'); }
  function hhmm(d) { d = new Date(d); return pad(d.getHours()) + ':' + pad(d.getMinutes()); }
  function fromKey(k) { var p = k.split('-').map(Number); return new Date(p[0], p[1] - 1, p[2], 12); }
  function cap(s) { return s.charAt(0).toUpperCase() + s.slice(1); }
  function dateHijri(d) {
    try {
      var x = new Date(d.getFullYear(), d.getMonth(), d.getDate() + (state.hijri || 0), 12);
      return new Intl.DateTimeFormat('fr-FR-u-ca-islamic-umalqura', { day: 'numeric', month: 'long', year: 'numeric' }).format(x).replace(/\s*AH$/, ' H');
    } catch (e) { return ''; }
  }
  function dateDeuxLignes(d) {
    return '<span>' + cap(d.toLocaleDateString('fr-FR', { weekday: 'long' })) + '</span><span>' + d.toLocaleDateString('fr-FR', { day: 'numeric', month: 'long' }) + '</span>';
  }
  function dateLongue(d) { return cap(d.toLocaleDateString('fr-FR', { weekday: 'long', day: 'numeric', month: 'long' })); }
  function dateCourte(k) { return fromKey(k).toLocaleDateString('fr-FR', { day: 'numeric', month: 'long' }); }
  function localValue(d) { return d.getFullYear() + '-' + pad(d.getMonth() + 1) + '-' + pad(d.getDate()) + 'T' + hhmm(d); }
  function today() { return L.dayKey(new Date()); }
  function actifs() { var t = today(); return state.meds.filter(function (m) { return !m.removed || m.removed > t; }); }
  function med(id) { return state.meds.find(function (m) { return m.id === id; }); }
  function plural(n, mot) { return n + ' ' + mot + (n > 1 ? 's' : ''); }
  function comprimes(n) {
    var e = Math.floor(n), t = n !== e ? (e ? e + '½' : '½') : String(e);
    return t + (n >= 2 ? ' comprimés' : ' comprimé');
  }

  var P = {
    photo: '<rect x="3" y="4" width="18" height="16" rx="3"/><circle cx="9" cy="10" r="1.5"/><path d="M4 18l5-5 4 4 3-3 4 4"/>',
    oeil: '<path d="M2 12s3.5-6 10-6 10 6 10 6-3.5 6-10 6-10-6-10-6z"/><circle cx="12" cy="12" r="3"/>',
    liste: '<path d="M4 6l1.5 1.5L8 5M4 12l1.5 1.5L8 11M4 18l1.5 1.5L8 17M11 6h9M11 12h9M11 18h9"/>',
    cloche: '<path d="M6 16v-5a6 6 0 0 1 12 0v5l2 2H4z"/><path d="M10 21h4"/>',
    soleil: '<circle cx="12" cy="12" r="4"/><path d="M12 2v3M12 19v3M2 12h3M19 12h3M5 5l2 2M17 17l2 2M19 5l-2 2M7 17l-2 2"/>',
    poubelle: '<path d="M4 7h16M10 11v6M14 11v6M6 7l1 13h10l1-13M9 7V4h6v3"/>',
    graphe: '<path d="M4 20V4M4 20h16M7 15l4-4 3 3 5-6"/>',
    maison: '<path d="M3 11.5 12 4l9 7.5"/><path d="M5.5 10v9.5h13V10"/><path d="M10 19.5v-5h4v5"/>',
    pilule: '<path d="M10.5 20.5a5 5 0 0 1-7-7l9-9a5 5 0 0 1 7 7z"/><path d="M8.5 8.5l7 7"/>',
    barres: '<path d="M5 20v-7M12 20V5M19 20v-10"/>',
    journal: '<path d="M4 5h13v14H6a2 2 0 0 1-2-2z"/><path d="M17 9h3v8a2 2 0 0 1-2 2h-1M7.5 9h6M7.5 12.5h6M7.5 16h3.5"/>',
    histo: '<circle cx="12" cy="12" r="9"/><path d="M12 7v5l3 2"/>',
    marches: '<path d="M3 17l6-6 4 4 8-8M15 7h6v6"/>',
    pluie: '<path d="M7 15a4 4 0 0 1-.6-7.95A5.5 5.5 0 0 1 17 7.5a3.75 3.75 0 0 1 .5 7.5"/><path d="M8 18l-1 2.5M12 18l-1 2.5M16 18l-1 2.5"/>',
    points: '<circle cx="5" cy="12" r="1.4"/><circle cx="12" cy="12" r="1.4"/><circle cx="19" cy="12" r="1.4"/>',
    gens: '<circle cx="9" cy="8" r="3.5"/><path d="M2.5 20c0-3.6 2.9-6 6.5-6s6.5 2.4 6.5 6"/><circle cx="17" cy="9" r="2.8"/><path d="M16.5 14.2c2.9.2 5 2.3 5 5.3"/>',
    boussole: '<circle cx="12" cy="12" r="9"/><path d="M15.5 8.5l-2 5-5 2 2-5z"/>',
    coeur: '<path d="M12 20s-7.5-4.6-9.3-9.5A5 5 0 0 1 12 6.4a5 5 0 0 1 9.3 4.1C19.5 15.4 12 20 12 20z"/>',
    page: '<path d="M7 3h7l5 5v13H7z"/><path d="M14 3v5h5M10 13h6M10 17h6"/>',
    dossier: '<path d="M3 7a2 2 0 0 1 2-2h4l2 2h8a2 2 0 0 1 2 2v9a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2z"/><path d="M8 13h8M8 16h5"/>',
    goutte: '<path d="M12 3s6 6.6 6 11a6 6 0 0 1-12 0c0-4.4 6-11 6-11z"/><path d="M9 14.5a3 3 0 0 0 3 3"/>',
    livre: '<path d="M12 6.5C10 5 7 4.5 4 5v13c3-.5 6 0 8 1.5 2-1.5 5-2 8-1.5V5c-3-.5-6 0-8 1.5z"/><path d="M12 6.5V19"/>',
    note: '<path d="M9 18V5l11-2v13"/><circle cx="6" cy="18" r="3"/><circle cx="17" cy="16" r="3"/>',
    reglages: '<path d="M4 7h10M18 7h2M4 17h2M10 17h10"/><circle cx="16" cy="7" r="2"/><circle cx="8" cy="17" r="2"/>'
  };
  function svg(n) { return '<svg width="22" height="22" viewBox="0 0 24 24" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">' + P[n] + '</svg>'; }

  /* ---------- photos ---------- */
  /* Toutes les photos, dans l'ordre choisi (les nouvelles à la fin). */
  function photos() {
    var cach = state.photo.cachees || [];
    var l = D.photos.filter(function (p) { return cach.indexOf(p.src) < 0; }).map(function (p) { return { cle: p.src, src: p.src, pos: p.pos }; })
      .concat(mesPhotos.map(function (p) { return { cle: p.cle, src: p.src, pos: '50% 50%' }; }));
    var o = state.photo.ordre;
    if (!o) return l;
    function rang(p) { var i = o.indexOf(p.cle); return i < 0 ? 1e6 : i; }
    return l.map(function (p, i) { return [p, i]; }).sort(function (a, b) { return rang(a[0]) - rang(b[0]) || a[1] - b[1]; }).map(function (x) { return x[0]; });
  }
  /* Clé du moment : le jour, et en plus la tranche de 2 heures si « Nouvelle photo toutes les 2 heures » est allumé. */
  function cleFond() { return today() + (state.photo.aleatoire ? '#' + Math.floor(new Date().getHours() / 2) : ''); }
  function photoDuJour() {
    var t = cleFond(), n = photos().length, ph = state.photo;
    if (ph.day !== t) {
      if (ph.day === null || n < 2) { ph.index = 0; ph.used = [0]; }
      else {
        var libres = [];
        for (var i = 0; i < n; i++) if (ph.used.indexOf(i) < 0) libres.push(i);
        if (!libres.length) { ph.used = []; for (var j = 0; j < n; j++) if (j !== ph.index) libres.push(j); }
        ph.index = libres[Math.floor(Math.random() * libres.length)];
        ph.used.push(ph.index);
      }
      ph.day = t;
      save();
    }
    return photos()[ph.index] || photos()[0];
  }
  /* Les couleurs de l'app suivent la photo du jour : on garde sa teinte, pas sa clarté, pour rester lisible. */
  var teinteFaite = {};
  function teinte(src) {
    var r = document.documentElement.style;
    function poser(t) {
      r.setProperty('--h', t.h); r.setProperty('--sk', t.sk);
      r.setProperty('--dl', (t.h > 15 && t.h < 200) ? '-12%' : '0%');
    }
    if (teinteFaite[src]) return poser(teinteFaite[src]);
    var img = new Image();
    img.onload = function () {
      try {
        var c = document.createElement('canvas'); c.width = 48; c.height = 48;
        var x = c.getContext('2d'); x.drawImage(img, 0, 0, 48, 48);
        var d = x.getImageData(0, 0, 48, 48).data, sx = 0, sy = 0, poids = 0, ssat = 0, n = 0;
        for (var i = 0; i < d.length; i += 4) {
          var R = d[i] / 255, G = d[i + 1] / 255, B = d[i + 2] / 255, mx = Math.max(R, G, B), mn = Math.min(R, G, B), ch = mx - mn;
          n++;
          if (ch < 0.08 || mx < 0.12) continue;
          var h = mx === R ? ((G - B) / ch) % 6 : mx === G ? (B - R) / ch + 2 : (R - G) / ch + 4;
          h = h * 60 * Math.PI / 180;
          var w = ch * ch;
          sx += Math.cos(h) * w; sy += Math.sin(h) * w; poids += w; ssat += ch;
        }
        var t = { h: 218, sk: 1 };
        if (poids && ssat / n > 0.06) {
          t.h = Math.round((Math.atan2(sy, sx) * 180 / Math.PI + 360) % 360);
          t.sk = Math.max(0.45, Math.min(1, ssat / n * 3.2)).toFixed(2);
        }
        teinteFaite[src] = t; poser(t);
      } catch (e) { /* image d'un autre site : on garde le bleu */ }
    };
    img.src = src;
  }
  function fond(classe) {
    var p = photoDuJour();
    teinte(p.src);
    return '<img class="fond ' + (classe || '') + '" src="' + esc(p.src) + '" alt="" style="object-position:' + p.pos + '"><div class="voile ' + (classe || '') + '" aria-hidden="true"></div>';
  }

  /* ---------- où suis-je ? ---------- */
  var SEFROU = { ville: 'Sefrou', lat: 33.83, lon: -4.83, nom: 'Sefrou', pays: 'MA' };
  /* La position du téléphone si elle est suivie, sinon la ville écrite à la main. */
  function lieu() {
    var p = state.pos;
    if (state.geo && p) return { cle: 'geo:' + p.lat + ',' + p.lon, lat: p.lat, lon: p.lon, nom: p.nom || 'Ma position', pays: p.pays };
    var v = state.villePos && state.villePos.ville === state.ville ? state.villePos : (state.ville === 'Sefrou' ? SEFROU : null);
    return { cle: state.ville, ville: state.ville, lat: v ? v.lat : null, lon: v ? v.lon : null, nom: v ? v.nom : state.ville, pays: v ? v.pays : null };
  }
  function redessiner() {
    var champ = document.activeElement && /^(INPUT|SELECT)$/.test(document.activeElement.tagName);
    if ((ui.view === 'main' || ui.view === 'matin' || ui.view === 'marches') && !champ) render();
  }
  var geoEnCours = false, geoEssai = 0;
  /* Redemande la position si elle a plus de 5 minutes (on voyage), ou tout de suite si on le demande.
     La nuit, une fois la position connue, on ne la redemande pas : aucune question de l'iPhone devant le gros bouton. */
  function actualiserPosition(force) {
    if (!state.geo || geoEnCours) return;
    if (!force) {
      var h = new Date().getHours();
      if (state.pos && (h >= 22 || h < 6 || Date.now() - state.pos.at < 4 * 60000)) return;
      if (Date.now() - geoEssai < 4 * 60000) return;
    }
    geoEnCours = true; geoEssai = Date.now();
    Live.position.lire().then(function (c) {
      var avant = state.pos, pareil = avant && avant.nom && Math.abs(avant.lat - c.lat) < 0.03 && Math.abs(avant.lon - c.lon) < 0.03;
      return (pareil ? Promise.resolve(avant) : Live.position.nommer(c.lat, c.lon).catch(function () { return { nom: null, pays: null }; })).then(function (n) {
        if (!state.geo) return;
        state.pos = { lat: c.lat, lon: c.lon, nom: n.nom, pays: n.pays, at: Date.now() };
        state.geoRefus = false;
        if (force) ui.msg = null;
        save();
      });
    }).catch(function (e) {
      if (e.refus) { state.geo = false; state.geoRefus = true; save(); }
      if (force) ui.msg = { text: e.refus ? 'Position refusée. Autorise-la dans les réglages de l’iPhone.' : 'Position introuvable pour le moment.' };
    }).then(function () {
      geoEnCours = false;
      meteo(); salat();
      if (ui.view === 'main' || ui.view === 'matin') { if (ui.panel === 'meteo') render(); else redessiner(); }
    });
  }
  function salat() {
    Priere.charger(lieu(), new Date()).then(function (r) { if (r === 'neuf') { redessiner(); synchroniser(false); } });
  }
  /* Les 5 prières du jour, la prochaine en évidence. Après Isha : le Fajr de demain. */
  function bandeSalat() {
    var l = lieu(), now = new Date(), j = Priere.jour(l, now);
    if (!j) return '<div class="salat"><small>Horaires de salat : en attente de la position</small></div>';
    var h = j.h.slice(), suivante = -1;
    for (var i = 0; i < 5; i++) if (h[i] > now) { suivante = i; break; }
    if (suivante < 0) {
      var demain = Priere.jour(l, new Date(now.getFullYear(), now.getMonth(), now.getDate() + 1, 12));
      if (demain) h[0] = demain.h[0];
      suivante = 0;
    }
    var note = { officiel: 'officiels (Habous)', secours: 'calculés, en attente des officiels', calcul: 'calculés (18° / 17°)' }[j.source];
    return '<div class="salat"><div class="cinq">' + Priere.NOMS.map(function (n, i) {
      return '<div class="priere' + (i === suivante ? ' suivante' : '') + '"><span>' + n + '</span><b>' + hhmm(h[i]) + '</b></div>';
    }).join('') + '</div><small>' + esc(j.ville) + ' · ' + note + '</small></div>';
  }

  /* ---------- notifications : le « facteur » sur Cloudflare les envoie à l'heure ---------- */
  var FACTEUR = 'https://bless-facteur.hittheroadjack-sam.workers.dev/';
  var PUBLIQUE = 'BMKGsyGebHzSek3dZd6Loznb6Vci3UMOOGkhm_Hv_Z3_hwfrrH6zqRUeyB7_8iKKMZkH7t_szJ12jMCFzgoBn_w';
  var CHOIX = [['salat', 'Salat (5 min avant et à l’heure)'], ['stock', 'Boîte presque vide (sans nom du médicament)'], ['duaa', 'Duaas (7 h et 19 h 30)'], ['ayah', 'Ayah du matin (8 h)'], ['mot', 'Mot du soir (21 h)'],
    ['masi', 'MASI après la clôture (lun.–ven.)'], ['semaine', 'Brent et or (vendredi soir)'], ['fao', 'Indice FAO (chaque mois)'], ['marches', 'Nouveau marché INDH à Sefrou'], ['news', 'News utiles de mon portefeuille (toutes les 30 min)'], ['monde', 'Monde (9 h, 17 h et urgences, 3 au plus)'], ['pluie', 'Pluie à Fès, El Hajeb, Sefrou (15 km)']];
  function choisi(k) { return !!(state.notif && state.notif.choix && state.notif.choix[k] !== false); }
  function installee() { return navigator.standalone === true || (window.matchMedia && matchMedia('(display-mode: standalone)').matches); }
  function auHasard() { var a = new Uint8Array(18); crypto.getRandomValues(a); return Array.prototype.map.call(a, function (x) { return ('0' + x.toString(16)).slice(-2); }).join(''); }
  function deb64u(t) {
    var b = atob(t.replace(/-/g, '+').replace(/_/g, '/') + '==='.slice((t.length + 3) % 4));
    return Uint8Array.from(b, function (c) { return c.charCodeAt(0); });
  }
  /* La clé publique du facteur : lue chez lui, celle d'ici sert de secours. La clé privée n'est jamais dans l'app. */
  var cleLue = ''; // déjà lue : l'appui sur « Renouveler » n'attend pas le réseau (l'iPhone exige un appui tout récent)
  function clePush() {
    return fetch(FACTEUR + 'cle-push', { cache: 'no-store' }).then(function (r) { return r.json(); }).then(function (r) { return (cleLue = /^B[\w-]{86}$/.test(r.k || '') ? r.k : PUBLIQUE); });
  }
  function cleDe(sub) {
    var k = sub && sub.options && sub.options.applicationServerKey;
    return k ? btoa(String.fromCharCode.apply(null, new Uint8Array(k))).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '') : (state.notif && state.notif.k) || PUBLIQUE;
  }
  /* Le facteur a changé de clé, ou l'abonnement a disparu ? On le dit, sans rien toucher : c'est l'utilisateur qui renouvelle. */
  var clePushAt = 0;
  function verifierClePush() {
    var n = state.notif;
    if (!FACTEUR || !n || !n.on || !navigator.serviceWorker || Date.now() - clePushAt < 30 * 60000) return;
    clePushAt = Date.now();
    Promise.all([clePush(), navigator.serviceWorker.ready.then(function (r) { return r.pushManager.getSubscription(); })]).then(function (x) {
      var v = !x[1] || cleDe(x[1]) !== x[0];
      if (v !== !!ui.clePerimee) { ui.clePerimee = v; redessiner(); }
    }).catch(function () { clePushAt = 0; });
  }
  function bandeCle() {
    return ui.clePerimee ? '<div class="note alerte avec-bouton"><span>Les notifications n’arrivent plus sur cet appareil. Un appui suffit.</span><button class="pilule" data-act="renouvelernotif">Renouveler les notifications</button></div>' : '';
  }
  /* L'élément du jour : on avance d'un pas fixe chaque jour, sans diviseur commun avec la longueur, donc tout passe avant qu'un seul revienne. */
  function rangDuJour(n, graine, d) {
    var pgcd = function (a, b) { return b ? pgcd(b, a % b) : a; }, pas = Math.max(1, Math.round(n * 0.618));
    while (pgcd(n, pas) !== 1) pas++;
    return (graine + Math.floor(Date.UTC(d.getFullYear(), d.getMonth(), d.getDate()) / 864e5) * pas) % n;
  }
  function arabeSimple(t) { return t.replace(/\u08f0/g, '\u064b').replace(/\u08f1/g, '\u064c').replace(/\u08f2/g, '\u064d'); }
  /* L'arabe n'est jamais coupé : s'il n'y a plus de place pour le sens, il se lit dans BLESS. */
  function texteSacre(ar, sens, fin) {
    ar = arabeSimple(ar);
    var t = ar + '\n' + sens + (fin ? '\n' + fin : '');
    if (t.length > 590) t = ar + '\nTouche pour lire le sens.' + (fin ? '\n' + fin : '');
    return t.length <= 600 ? t : ar + (fin ? '\n' + fin : '');
  }
  function finDuaa(x) { return (x.fois ? 'À dire ' + x.fois + ' fois · ' : '') + x.ref; }
  function duaasDe(m) { return (D.duaas || []).map(function (x, i) { return i; }).filter(function (i) { return D.duaas[i].m === m; }); }
  /* Ce que le facteur devra envoyer dans les 7 prochains jours. */
  function aEnvoyer(now) {
    var n = state.notif, c = n.choix, items = [], l = lieu(), j0 = new Date(now.getFullYear(), now.getMonth(), now.getDate(), 12);
    for (var k = 0; k < 7; k++) {
      var d = new Date(j0.getFullYear(), j0.getMonth(), j0.getDate() + k, 12);
      if (c.salat) {
        var j = Priere.jour(l, d);
        if (j) j.h.forEach(function (h, i) {
          var nom = Priere.NOMS[i], ou = hhmm(h) + ' à ' + j.ville;
          items.push({ t: h.getTime() - 5 * 60000, titre: nom + ' dans 5 minutes', texte: ou, tag: 'salat' });
          items.push({ t: h.getTime(), titre: 'C’est l’heure de ' + nom, texte: ou + (state.adhan.voix ? ' · touche pour l’adhan' : ''), tag: 'adhan:' + nom });
        });
      }
      if (c.ayah) {
        var ia = rangDuJour(D.ayahs.length, n.graine, d), a = D.ayahs[ia];
        items.push({ t: new Date(d.getFullYear(), d.getMonth(), d.getDate(), 8).getTime(), titre: (/^À /.test(a.theme) ? a.theme : 'Ayah du jour') + ' · ' + a.ref,
          texte: texteSacre(a.ar, a.sens), tag: 'ayah:' + ia });
      }
      if (c.duaa) {
        [['m', 7, 0], ['s', 19, 30]].forEach(function (q) {
          var l2 = duaasDe(q[0]); if (!l2.length) return;
          var id = l2[rangDuJour(l2.length, n.graine, d)], u = D.duaas[id];
          items.push({ t: new Date(d.getFullYear(), d.getMonth(), d.getDate(), q[1], q[2]).getTime(), titre: 'Duaa · ' + u.quand, texte: texteSacre(u.ar, u.sens, finDuaa(u)), tag: 'duaa:' + id });
        });
      }
      if (c.mot !== false && D.mots.length) {
        var w = D.mots[(n.graine * 3 + k + d.getDate() * 11) % D.mots.length];
        items.push({ t: new Date(d.getFullYear(), d.getMonth(), d.getDate(), 21).getTime(), titre: 'Mot du soir · ' + w.fr,
          texte: (w.ar + ' · ' + w.en + '\n' + w.sens + (w.frEx ? '\n« ' + w.frEx + ' »' : '')).slice(0, 590), tag: 'mot' });
      }
    }
    if (c.medoc && state.entries.length) {
      var der = Math.max.apply(null, state.entries.map(function (e) { return e.at; }));
      var r = new Date(der + 9 * 3600000);
      if (r.getHours() < 6) r = new Date(r.getFullYear(), r.getMonth(), r.getDate(), 6);
      items.push({ t: r.getTime(), titre: 'Rappel BLESS', texte: '9 h depuis ta dernière prise (' + hhmm(new Date(der)) + '). Pense à noter la suivante.', tag: 'medoc' });
    }
    /* mc-76 : prise oubliée. Le facteur les enlève lui-même après 3 tapotements (étiquette medoc:jour:créneau). Jamais de nom de médicament. */
    L.rappelsPrises(state, actifs(), state.rappels, now).forEach(function (x) {
      var titre = NOM[x.slot] + (x.reste < x.prevus ? ' : pas tout noté' : ' pas encore noté'), tag = 'medoc:' + x.day + ':' + x.slot;
      items.push({ t: x.t, titre: titre, texte: 'Touche pour ouvrir BLESS et noter la prise.', tag: tag });
      if (x.deux) items.push({ t: x.deux, titre: titre, texte: 'Deuxième rappel. Touche pour ouvrir BLESS et noter la prise.', tag: tag });
    });
    /* Stock bas : ces textes partent au facteur, donc jamais de nom de médicament, seulement un compte.
       Envoyé uniquement si « Boîte presque vide » est choisi. */
    if (c.stock !== false) {
      var bas = actifs().map(function (m) { return L.stock(state, m, now); })
        .filter(function (st) { return st && st.jours !== null && st.jours <= 7; });
      if (bas.length) {
        var mini = Math.min.apply(null, bas.map(function (st) { return st.jours; }));
        for (var k2 = 0; k2 < 2; k2++) {
          var t = new Date(now.getFullYear(), now.getMonth(), now.getDate() + k2, 10).getTime();
          items.push({ t: t, titre: 'Boîte presque vide', texte: (bas.length > 1 ? bas.length + ' médicaments arrivent' : 'Un médicament arrive') +
            ' bientôt en fin de boîte (environ ' + plural(Math.max(0, mini - k2), 'jour') + '). Ouvre BLESS pour voir lequel.', tag: 'stock' });
        }
      }
    }
    return items.filter(function (i) { return i.t > now.getTime(); });
  }
  /* Pour les 3 tapotements : le facteur doit savoir quels créneaux sont déjà notés (hier et aujourd'hui),
     pour répondre « déjà noté » sans attendre l'ouverture de BLESS. Aucun nom de médicament n'est envoyé. */
  function etatCreneaux(now) {
    var ids = actifs().map(function (m) { return m.id; }), j = L.dayKey(now), out = {};
    [L.addDays(j, -1), j].forEach(function (day) {
      out[day] = {};
      L.SLOTS.forEach(function (s) {
        var prevus = L.expected(state.meds, day, s).filter(function (m) { return ids.indexOf(m.id) >= 0; });
        out[day][s] = !prevus.length ? 'rien' : prevus.every(function (m) { return L.entryFor(state.entries, m.id, day, s); }) ? 'complet' : 'ouvert';
      });
    });
    return out;
  }
  function fuseau() { try { return Intl.DateTimeFormat().resolvedOptions().timeZone || ''; } catch (e) { return ''; } }
  var envoiEnCours = false, envoiARefaire = false;
  /* Donne la liste au facteur s'il y a du nouveau, ou toutes les 12 heures. */
  function synchroniser(force, sub, essai) {
    var n = state.notif;
    /* Une prise notée pendant un envoi : on renvoie juste après, sinon son rappel partirait quand même. */
    if (envoiEnCours) envoiARefaire = true;
    if (!FACTEUR || !n || !n.on || envoiEnCours) return Promise.resolve(null);
    var items = aEnvoyer(new Date()), choix = { masi: marchesOn() && choisi('masi'), semaine: marchesOn() && choisi('semaine'), fao: marchesOn() && choisi('fao'), marches: marchesOn() && choisi('marches'), news: marchesOn() && choisi('news'), monde: choisi('monde'), pluie: choisi('pluie') };
    var creneaux = etatCreneaux(new Date()), tz = fuseau();
    var empreinte = JSON.stringify([choix, items.map(function (i) { return [i.t, i.titre]; }), creneaux, tz]);
    if (!force && empreinte === n.empreinte && Date.now() - n.at < 12 * 3600000) return Promise.resolve(null);
    envoiEnCours = true;
    return (sub ? Promise.resolve(sub) : navigator.serviceWorker.ready.then(function (r) { return r.pushManager.getSubscription(); })).then(function (s) {
      if (!s) throw new Error('abonnement');
      var corps = JSON.stringify({ id: n.id, cle: n.cle, sub: s.toJSON(), items: items, choix: choix, creneaux: creneaux, tz: tz, essai: !!essai });
      /* keepalive : l'envoi finit même si BLESS est refermée aussitôt (l'iPhone l'accepte jusqu'à 64 Ko). */
      return fetch(FACTEUR, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: corps, keepalive: new Blob([corps]).size < 60000 });
    }).then(function (r) { return r.json(); }).then(function (r) {
      if (r.ok) { n.empreinte = empreinte; n.at = Date.now(); n.erreur = null; }
      else n.erreur = 'Le facteur a refusé (' + (r.erreur || r.code) + ').';
      return r;
    }).catch(function (e) {
      n.erreur = e.message === 'abonnement' ? 'Les notifications ne sont plus autorisées sur cet iPhone.' : 'Facteur injoignable pour le moment.';
      return null;
    }).then(function (r) {
      envoiEnCours = false;
      if (!pasGarde) ecrireEtat();
      if (envoiARefaire) { envoiARefaire = false; setTimeout(function () { synchroniser(false); }, 0); }
      return r;
    });
  }
  window.BLESS_ESSAI = { aEnvoyer: function (now) { var n = state.notif; state.notif = n || { choix: { salat: true, medoc: true, ayah: true, duaa: true }, graine: 1 }; var r = aEnvoyer(now); state.notif = n; return r; }, voirNotif: voirNotif };
  function activerNotif() {
    var k = PUBLIQUE;
    if (!installee()) { ui.msg = { text: 'Ouvre BLESS depuis son icône sur l’écran d’accueil, puis réessaie.' }; return render(); }
    if (!('PushManager' in window) || !window.Notification) { ui.msg = { text: 'Cet iPhone ne permet pas les notifications (iOS 16.4 ou plus récent requis).' }; return render(); }
    if (!FACTEUR) { ui.msg = { text: 'Le facteur n’est pas encore installé.' }; return render(); }
    ui.msg = { text: 'Un instant…' }; render();
    Notification.requestPermission().then(function (p) {
      if (p !== 'granted') throw new Error('refus');
      return Promise.all([navigator.serviceWorker.ready, ui.clePerimee && cleLue ? cleLue : clePush().catch(function () { return PUBLIQUE; })]);
    }).then(function (x) {
      var r = x[0]; k = x[1];
      return r.pushManager.getSubscription().then(function (s) {
        if (s && cleDe(s) === k) return s;
        /* Abonnement fait avec une ancienne clé : le téléphone refuse d'en changer, il faut le retirer puis le refaire. */
        return (s ? s.unsubscribe() : Promise.resolve()).then(function () { return r.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: deb64u(k) }); });
      });
    }).then(function (sub) {
      var n = state.notif || {};
      state.notif = { on: true, id: n.id || auHasard(), cle: n.cle || auHasard(), graine: n.graine || Math.floor(Math.random() * 1000),
        choix: n.choix || { salat: true, medoc: false, ayah: true, duaa: true }, duaas: true, empreinte: null, at: 0, k: k };
      ui.clePerimee = false;
      return synchroniser(true, sub, true);
    }).then(function (r) {
      ui.msg = { text: r && r.ok ? 'C’est prêt : une notification d’essai arrive.' : (state.notif.erreur || 'Le facteur ne répond pas.') };
      render();
    }).catch(function (e) {
      ui.msg = { text: e.message === 'refus' ? 'Notifications refusées. Autorise-les dans Réglages > Notifications > BLESS.' : 'Impossible d’activer les notifications.' };
      render();
    });
  }
  function couperNotif() {
    var n = state.notif;
    if (!n) return;
    n.on = false; save();
    if (FACTEUR) fetch(FACTEUR, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ id: n.id, cle: n.cle, sub: null, items: [] }) }).catch(function () {});
    ui.msg = { text: 'Notifications coupées.' }; render();
  }
  function blocNotif() {
    var n = state.notif, on = !!(n && n.on);
    return '<h2>Notifications</h2>' + bandeCle() +
      (on ? CHOIX.filter(function (x) { return marchesOn() || ['masi', 'semaine', 'fao', 'marches', 'news'].indexOf(x[0]) < 0; }).map(function (x) {
        return '<button class="ligne" data-act="choixnotif" data-arg="' + x[0] + '" aria-pressed="' + choisi(x[0]) + '"><span>' + x[1] + '</span><b>' + (choisi(x[0]) ? 'Oui' : 'Non') + '</b></button>';
      }).join('') + '<button class="ligne" data-act="voir" data-arg="rappels"><span>Rappels de prise</span><b>' + (state.rappels.on || choisi('medoc') ? 'Oui' : 'Non') + ' ›</b></button>' +
        '<button class="ligne" data-act="voir" data-arg="tapotements"><span>Noter avec 3 tapotements au dos</span><b>›</b></button>' +
        '<button class="ligne" data-act="coupernotif"><span>Tout couper</span></button>' +
        (n.erreur ? '<div class="note alerte">' + esc(n.erreur) + '</div>' : '')
        : '<button class="bleu" data-act="activernotif">Activer les notifications</button>') +
      (ui.msg ? '<div class="note">' + esc(ui.msg.text) + '</div>' : '') +
      '<small>Le facteur (Cloudflare) reçoit seulement les heures et les textes à envoyer.</small>';
  }

  /* ---------- mc-76 : rappels de prise oubliée ---------- */
  function interr(act, arg, on, titre, sous) {
    return '<button class="ligne interr" role="switch" aria-checked="' + !!on + '" data-act="' + act + '" data-arg="' + arg + '"><span>' + titre + (sous ? '<small>' + sous + '</small>' : '') + '</span><i class="inter' + (on ? ' on' : '') + '" aria-hidden="true"><b></b></i></button>';
  }
  function vRappels() {
    var r = state.rappels, n = state.notif, on = !!(n && n.on);
    return page('Rappels de prise', 'Seulement si la prise n’est pas notée.',
      (on ? '' : '<div class="note alerte avec-bouton"><span>Les notifications sont coupées : aucun rappel ne peut arriver.</span><button class="pilule" data-act="activernotif">Activer les notifications</button></div>') +
      (ui.msg ? '<div class="note">' + esc(ui.msg.text) + '</div>' : '') +
      interr('rappelon', '', r.on, 'Me rappeler une prise oubliée') +
      (r.on ? L.SLOTS.map(function (s) {
        return '<label class="ligne interr champ-heure"><span>' + NOM[s] + '<small>me prévenir à</small></span><input type="time" id="rappel-' + s + '" value="' + r[s] + '" aria-label="' + NOM[s] + ' : me prévenir à"></label>';
      }).join('') + '<label class="ligne interr champ-heure"><span>Deuxième rappel<small>si toujours rien de noté</small></span><select id="rappel-deux" aria-label="Deuxième rappel">' +
        [[0, 'Non'], [30, '30 min après'], [60, '1 h après'], [120, '2 h après']].map(function (o) { return '<option value="' + o[0] + '"' + (o[0] === r.deux ? ' selected' : '') + '>' + o[1] + '</option>'; }).join('') + '</select></label>' : '') +
      (on ? interr('choixnotif', 'medoc', choisi('medoc'), 'Ancien rappel', '9 h après la dernière prise') : '') +
      '<small>Le nom du médicament n’est jamais envoyé. Sans internet, un rappel peut arriver alors que la prise est déjà notée.</small>' + retour());
  }
  /* Sur l'accueil : une ligne pour le dernier créneau dont l'heure de rappel est passée. */
  function bandeOubli() {
    if (ui.chosen) return '';
    var now = Date.now(), l = L.rappelsPrises(state, actifs(), state.rappels, new Date()).filter(function (x) { return x.day === today() && x.t <= now; }), x = l[l.length - 1];
    return x ? '<div class="oubli"><b>' + NOM[x.slot] + (x.reste < x.prevus ? ' : pas tout noté' : ' pas encore noté') + '</b><button class="pilule" data-act="oublinote" data-arg="' + x.slot + '">Oui, je l’ai pris</button></div>' : '';
  }

  /* ---------- adhan : joué dans l'app (l'iPhone ne laisse pas une web app changer le son des notifications) ---------- */
  var VOIX = [
    { id: 'azeez', nom: 'Aaqib Azeez', src: 'son/adhan-azeez.mp3', note: 'inclus, marche sans internet' },
    { id: 'moi', nom: 'Mon adhan', src: null, note: 'un fichier audio de ton iPhone' }
  ];
  var son = new Audio(), sonPret = false, monAdhan = null, joues = {};
  son.preload = 'none';
  son.addEventListener('ended', function () { ui.joue = null; if (ui.view === 'main') render(); });
  function srcVoix(id) { return id === 'moi' ? monAdhan : (VOIX.filter(function (v) { return v.id === id; })[0] || {}).src; }
  /* Safari ne joue un son qu'après un toucher : on le prépare au premier toucher. */
  function preparerSon() {
    if (sonPret || !state.adhan.voix || !srcVoix(state.adhan.voix)) return;
    sonPret = true;
    son.src = srcVoix(state.adhan.voix); son.muted = true;
    var p = son.play();
    if (p && p.then) p.then(function () { if (!ui.joue) { son.pause(); son.currentTime = 0; } son.muted = false; }).catch(function () { son.muted = false; sonPret = false; });
    else son.muted = false;
  }
  function jouer(nom, voix) {
    var src = srcVoix(voix || state.adhan.voix);
    if (!src) return;
    if (son.getAttribute('src') !== src) son.src = src;
    son.muted = false; son.currentTime = 0;
    ui.joue = nom; ui.adhanProp = null;
    var p = son.play();
    if (p && p.catch) p.catch(function () { ui.joue = null; ui.adhanProp = nom === 'essai' ? null : nom; if (ui.view === 'main') render(); });
    if (ui.view === 'main') render();
  }
  function arreter() { son.pause(); ui.joue = null; render(); }
  /* Chaque seconde : si une salat commence et que BLESS est ouverte, l'adhan se lance. */
  function veilleAdhan() {
    if (!state.adhan.voix || document.hidden) return;
    var now = new Date(), j = Priere.jour(lieu(), now);
    if (!j) return;
    j.h.forEach(function (h, i) {
      var k = today() + i, d = now - h;
      if (d >= 0 && d < 90000 && !joues[k]) { joues[k] = true; jouer(Priere.NOMS[i]); }
    });
  }
  function blocAdhan() {
    var v = state.adhan.voix;
    return '<h2>Adhan</h2>' + [{ id: null, nom: 'Pas d’adhan', note: 'juste la notification' }].concat(VOIX).map(function (x) {
      var on = v === x.id;
      return '<div class="rang voix"><button class="ligne" data-act="voix" data-arg="' + (x.id || '') + '" aria-pressed="' + on + '"><span>' + x.nom + '<small>' + x.note + '</small></span><b>' + (on ? '✓' : '') + '</b></button>' +
        (x.id && (x.id !== 'moi' || monAdhan) ? '<button class="rond" data-act="ecouter" data-arg="' + x.id + '" aria-label="Écouter ' + x.nom + '">' + (ui.joue === 'essai' ? '■' : '▶') + '</button>' : '') + '</div>';
    }).join('') +
      '<label class="secondaire fichier">' + (monAdhan ? 'Changer mon adhan' : 'Ajouter mon adhan') + '<input id="mon-adhan" type="file" accept="audio/*"></label>' +
      '<small>L’adhan se joue à l’heure si BLESS est ouverte. Sinon, touche la notification puis ▶ Adhan.</small>';
  }

  /* ---------- écran principal ---------- */
  function idsCoches() { return actifs().filter(function (m) { return !ui.off[m.id]; }).map(function (m) { return m.id; }); }
  function contexte() {
    var when = ui.chosen || new Date(), p = ui.cible || L.placer(state, when, idsCoches()), day = p.day, slot = p.slot;
    var prevus = L.expected(state.meds, day, slot);
    var restants = prevus.filter(function (m) { return !L.entryFor(state.entries, m.id, day, slot); });
    var coches = restants.filter(function (m) { return !ui.off[m.id]; });
    return { when: when, day: day, slot: slot, prevus: prevus, restants: restants, coches: coches };
  }
  function carte(day, slot, courant, titre) {
    var prevus = L.expected(state.meds, day, slot);
    var pris = state.entries.filter(function (e) { return e.day === day && e.slot === slot; });
    var n = prevus.filter(function (m) { return L.entryFor(state.entries, m.id, day, slot); }).length;
    var cls = 'case' + (pris.length ? ' pleine' : (prevus.length ? ' attente' : ' vide')) + (courant ? ' courante' : '');
    var signe = '—', ligne = 'rien', bas = '';
    if (pris.length) {
      signe = n >= prevus.length ? '✓' : '…';
      ligne = hhmm(Math.max.apply(null, pris.map(function (e) { return e.at; })));
      bas = prevus.length ? n + ' sur ' + prevus.length : 'noté';
    } else if (prevus.length) {
      signe = '–'; ligne = 'à prendre'; bas = prevus.length + ' méd.';
    }
    return '<button class="' + cls + '" data-act="cible" data-arg="' + day + ':' + slot + '" aria-pressed="' + !!courant + '"><div>' + (titre || NOM[slot]) + '</div><div class="signe">' + signe + '</div><div class="quand">' + ligne + '</div><div class="petit">' + (bas || '&nbsp;') + '</div></button>';
  }
  /* ---------- portefeuille (PF) : demandé au facteur avec le lien personnel ; rien de privé dans le code ---------- */
  var PKEY = 'bless-pf', pfAt = 0;
  /* Plusieurs portefeuilles : le facteur renvoie { pfs: [ {p, nom, ...}, ... ] } avec ?p=tous. Ancien format (un seul) accepté. */
  function pfTous() {
    var x; try { x = JSON.parse(localStorage.getItem(PKEY) || 'null'); } catch (e) { x = null; }
    if (!x) return [];
    var l = x.pfs ? x.pfs : [Object.assign({ p: 1, nom: 'PF' }, x)];
    return l.filter(function (q) { return q && q.v > 0; }).map(function (q) { q.recu = x.recu; return q; });
  }
  function pfLire() {
    var l = pfTous();
    return l.filter(function (q) { return q.p === (ui.pfP || 1); })[0] || l[0] || null;
  }
  /* Séance de la Bourse de Casablanca : du lundi au vendredi, 9 h 30 - 15 h 30 (heure du Maroc), sauf jours fériés. */
  function seanceOuverte(d) {
    d = d || new Date(); var j = d.getDay(), mn = d.getHours() * 60 + d.getMinutes();
    return j >= 1 && j <= 5 && mn >= 570 && mn <= 935 && !L.bourseFermee(L.dayKey(d), D.releves.feries || []);
  }
  function delaiBourse() { return seanceOuverte() ? 25000 + Math.random() * 3000 : 10 * 60000; }
  function heureSec(t) { var d = new Date(t); return pad(d.getHours()) + ':' + pad(d.getMinutes()) + ':' + pad(d.getSeconds()); }
  function etatBourse(at) {
    var d = new Date(), ouv = seanceOuverte(d), mn = d.getHours() * 60 + d.getMinutes();
    var k = L.dayKey(d), cf = D.releves.feries || [], ferme = L.bourseFermee(k, cf), ferie = ferme && ferme !== 'week-end' ? ferme : '';
    var suite = !ferme && mn < 570 ? k : L.seanceVoisine(k, 1, cf), dans = L.ecart(k, suite), der = !ferme && mn >= 570 ? k : L.seanceVoisine(k, -1, cf);
    var reouv = (dans === 0 ? 'aujourd’hui' : dans === 1 ? 'demain' : dans < 7 ? fromKey(suite).toLocaleDateString('fr-FR', { weekday: 'long' }) : 'le ' + dateCourte(suite)) + ' à 9 h 30';
    return '<div class="etat-bourse' + (ouv ? ' ouverte' : '') + '"><span><b>' + (ouv ? '● Bourse ouverte' : '○ Bourse fermée' + (ferie ? ' · ' + ferie : '')) + '</b><small>' +
      (ouv ? (at ? 'Cours de ' + heureSec(at) + ' · ' : '') + 'actualisés toutes les 30 secondes' : 'Derniers cours de la séance ' + (der === k ? 'd’aujourd’hui' : 'du ' + dateCourte(der)) + '. Réouverture ' + reouv + '.') +
      '</small></span><button class="puce" data-act="actualiser" aria-label="Actualiser les cours">↻ Actualiser</button></div>';
  }
  /* Accès aux portefeuilles : celui donné par le mot de passe (2e téléphone), sinon celui des notifications (1er téléphone). */
  function accesPF() { var a = state.pfAcces; if (a && a.id && a.cle) return a; var n = state.notif; return n && n.id && n.cle ? n : null; }
  function chargerPF(force) {
    var n = accesPF();
    if (!FACTEUR || !marchesOn() || !n || !n.id || !n.cle) return;
    if (!force && Date.now() - pfAt < delaiBourse()) return;
    pfAt = Date.now();
    fetch(FACTEUR + 'pf?p=tous&id=' + encodeURIComponent(n.id) + '&cle=' + encodeURIComponent(n.cle)).then(function (r) { return r.ok ? r.json() : null; }).then(function (r) {
      if (!r || !((r.pfs && r.pfs.some(function (q) { return q && q.v > 0; })) || r.v > 0)) return;
      r.recu = Date.now();
      try { localStorage.setItem(PKEY, JSON.stringify(r)); } catch (e) { /* plein */ }
      if (ui.view === 'main' || ui.view === 'pf' || ui.view === 'marches') redessiner2();
    }).catch(function () {});
  }
  function redessiner2() { if (ui.view === 'pf') render(); else redessiner(); }
  function dh(x) { return Math.abs(x).toLocaleString('fr-FR', { maximumFractionDigits: 0 }) + ' DH'; }
  function fleche(x) { return x > 0 ? '▲ ' : x < 0 ? '▼ ' : '= '; }
  function pc(x) { return fleche(x) + Math.abs(x).toLocaleString('fr-FR', { minimumFractionDigits: 2, maximumFractionDigits: 2 }) + ' %'; }
  function casePF() {
    var l = pfTous(), p = l[0];
    if (!marchesOn() || !p) return '';
    if (l.length === 1) return '<button class="boite fao pf" data-act="voir" data-arg="pf" aria-label="Portefeuille"><small>Portefeuille</small>' +
      '<small class="pf-l">jour <span class="' + (p.pct >= 0 ? 'haut' : 'bas') + '">' + pc(p.pct) + '</span></small>' +
      '<small class="pf-l">achat <span class="' + (p.pctTotal >= 0 ? 'haut' : 'bas') + '">' + pc(p.pctTotal) + '</span></small>' + agePF(p) + '</button>';
    var court = function (x, d) { return '<span class="' + (x >= 0 ? 'haut' : 'bas') + '">' + (x > 0 ? '+' : x < 0 ? '−' : '') + Math.abs(x).toLocaleString('fr-FR', { minimumFractionDigits: d, maximumFractionDigits: d }) + '</span>'; };
    return '<button class="boite fao pf pf-multi" data-act="voir" data-arg="pf" aria-label="Portefeuilles"><small>Portefeuilles en %</small><span class="pf-g"><i></i><i>jour</i><i>achat</i>' + l.map(function (q) {
      return '<b>' + esc(q.nom) + '</b>' + court(q.pct, 1) + court(q.pctTotal, 1);
    }).join('') + '</span>' + agePF(p) + '</button>';
  }
  /* Accueil, sous les portefeuilles : toute la cote en %, puis matières premières et calendrier économique en petits ronds. */
  function boutonsMarche() {
    if (!marchesOn()) return '';
    return '<div class="acces-marche"><button class="cote-mini" data-act="cotepct" aria-label="Toutes les valeurs cotées, en %">' + svg('marches') + '<span>Valeurs cotées %</span></button>' +
      '<div class="ronds-mini"><button data-act="voir" data-arg="matieres" aria-label="Matières premières">' + RONDS.matieres + '</button><button data-act="voir" data-arg="calendrier" aria-label="Calendrier économique">' + RONDS.calendrier + '</button><button data-act="voir" data-arg="monde" aria-label="Monde : actualité, énergie, marchés">' + RONDS.monde + '</button></div></div>';
  }
  var RONDS = {
    monde: '<svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="12" cy="12" r="9" fill="#2f7fd1" stroke="#1b5596" stroke-width=".8"/><path d="M6 6.500c2-1 4-1 5 .3s-.4 2.200-1.600 3 .2 2.600-1.200 3.300S4.600 11.500 4 9.800zM13.500 4.200c2.500.3 4.600 1.700 5.800 3.800-1.300.9-3 .6-4-.4s-2.300-2-1.800-3.400zM13 12.500c1.800-.9 4.400-.5 5.300 1s-1.200 4.800-3.400 5.800c-1.300-1.100-.8-2.500-1.300-3.700s-1.600-2.200-.6-3.100z" fill="#57b36a"/></svg>',
    matieres: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M8.5 3.5C6 7 4 9.6 4 12.2a4.5 4.5 0 0 0 9 0C13 9.6 11 7 8.5 3.5z" fill="#39424e" stroke="#fff" stroke-width=".8"/><path d="M12.200 14h6.600l2.200 6.500H10z" fill="#f2bd3a" stroke="#8d5d05" stroke-width=".8" stroke-linejoin="round"/></svg>',
    calendrier: '<svg viewBox="0 0 24 24" aria-hidden="true"><rect x="3.500" y="5" width="17" height="15.500" rx="3" fill="#fff" stroke="#8a94a6" stroke-width=".8"/><path d="M3.500 9.500V8a3 3 0 0 1 3-3h11a3 3 0 0 1 3 3v1.500z" fill="#d8392b"/><path d="M8 3v4M16 3v4" stroke="#5a6475" stroke-width="1.600" stroke-linecap="round"/><path d="M7 17.500v-2.500M12 17.500v-5M17 17.500v-3.500" stroke="#1f5fd0" stroke-width="2" stroke-linecap="round"/></svg>'
  };
  /* Âge des cours du portefeuille : heure des cours de la Bourse (ou de la réception si elle manque). */
  function agePF(p) {
    var t = p && (p.at || p.recu);
    return t ? '<small class="age">' + age(t) + '</small>' : '';
  }
  /* Petit logo devant le nom d'une valeur : initiales en couleur dessinées ici (toujours là, même sans internet), recouvertes par le logo de la société quand TradingView le donne.
     La liste couvre toute la cote, pas un portefeuille. */
  var SIGLES = {}, sigleVu = {};
  'DOUJA PROM ADDOHA:douja-prom-addoha;ALLIANCES:alliances;AFRIC INDUSTRIES:afric-industries;AFMA:afma;AGMA:agma;AKDITAL:akdital-sa;ALUMINIUM DU MAROC:aluminium-du-maroc;ARADEI CAPITAL:aradei-capital;AUTO HALL:auto-hall;ATLANTASANAD:atlantasanad;ATTIJARIWAFA BANK:attijariwafa-bank;BALIMA:balima;BCP:bcp;BANK OF AFRICA:bank-of-africa;CASH PLUS:cash-plus-sa;CDM:cdm;CFG BANK:cfg-bank;CIH:cih;CIMENTS DU MAROC:ciments-du-maroc;CMGP GROUP:cmgp;MINIERE TOUISSIT:miniere-touissit;COLORADO:colorado;CARTIER SAADA:cartier-saada;COSUMAR:cosumar;CTM:ctm;DELTA HOLDING:delta;DARI COUSPATE:dari-couspate;DISWAY:disway;DISTY TECHNOLOGIES:disty-technologies;EQDOM:eqdom;FENIE BROSSETTE:fenie-brossette;AFRIQUIA GAZ:afriquia-gaz;SGTM:societe-generale-des-travaux-du-maroc;HPS:hps;ITISSALAT AL-MAGHRIB:itissalat-al-ma-inh-dh;IB MAROC.COM:ib-maroccom;IMMORENTE INVEST:immorente-invest;INVOLYS:involys;JET CONTRACTORS:jet-contractors;LESIEUR CRISTAL:lesieur-cristal;HOLCIM MAROC:lafargeholcim-bangladesh;M2M GROUP:m2m;MAGHREBAIL:maghrebail;MED PAPER:med-paper;MICRODATA:microdata;MAROC LEASING:maroc-leasing;MANAGEM:smi;MAGHREB OXYGENE:maghreb-oxygene;SODEP MARSA MAROC:sodep-marsa-maroc;MUTANDIS SCA:mutandis-sca;AUTO NEJMA:auto-nejma;ENNAKL:ennakl-automobiles;OULMES:oulmes;PROMOPHARM:promopharm-sa;RESIDENCES DAR SAADA:res-dar-saada;REBAB COMPANY:rebab-company;RISMA:risma;S.M MONETIQUE:sm-monetique;SANLAM MAROC:sanlam-limited;SOCIETE DES BOISSONS DU MAROC:societe-des-boissons-du-maroc;SONASID:sonasid;SALAFIN:salafin;SMI:smi;STOKVIS NORD AFRIQUE:stokvis-nord-afrique;SNEP:snep;SOTHEMA:sothema;REALISATIONS MECANIQUES:realisations-mecaniques;STROC INDUSTRIE:stroc-industrie;T2S GROUP HOLDING:t2s-group-holding;TGCC:travaux-generaux-de-constructions-de-casablanca;TOTALENERGIES MARKETING MAROC:total;TAQA MOROCCO:taqa-morocco;UNIMER:unimer;VICENNE:vicenne;WAFA ASSURANCE:wafa-assurance;ZELLIDJA:zellidja-sa'.split(';').forEach(function (x) { x = x.split(':'); SIGLES[x[0]] = x[1]; });
  function sigle(n) {
    var cle = String(n).toUpperCase(), f = SIGLES[cle], h = 0;
    for (var i = 0; i < cle.length; i++) h = (h * 31 + cle.charCodeAt(i)) % 360;
    var mots = cle.replace(/[^A-Z0-9 ]/g, ' ').split(' ').filter(Boolean), ini = mots.length > 1 ? mots[0][0] + mots[1][0] : cle.slice(0, 2);
    return '<span class="sigle" style="--sh:' + h + '" aria-hidden="true">' + esc(ini) +
      (f && sigleVu[f] !== -1 ? '<img src="https://s3-symbol-logo.tradingview.com/' + f + '.svg" alt="" decoding="async" referrerpolicy="no-referrer" data-sigle="' + f + '"' + (sigleVu[f] ? ' class="la"' : '') + '>' : '') + '</span>';
  }
  /* « load » et « error » d'une image ne remontent pas : on les écoute en capture. Un logo introuvable n'est pas redemandé avant la prochaine ouverture. */
  ['load', 'error'].forEach(function (ev) {
    document.addEventListener(ev, function (e) {
      var f = e.target && e.target.getAttribute && e.target.getAttribute('data-sigle');
      if (!f) return;
      if (ev === 'load') { sigleVu[f] = 1; e.target.classList.add('la'); } else { if (navigator.onLine !== false) sigleVu[f] = -1; e.target.remove(); }
    }, true);
  });
  /* Contribution de chaque valeur à la performance du portefeuille, en points de %. Jour : gain du jour / valeur de la veille.
     Achat : gain depuis l'achat / prix d'achat total. La somme des lignes = la performance affichée en haut. */
  function contributions(p, mode) {
    var achat = mode === 'achat', veille = 0, ach = 0;
    var l = (p.titres || []).map(function (t) {
      var val = t.q * t.c, avant = val / (1 + (t.v || 0) / 100), cout = t.q * t.prmp;
      veille += avant; ach += cout;
      return { n: t.n, g: achat ? val - cout : val - avant };
    });
    var base = achat ? ach : veille;
    return l.map(function (x) { return { n: x.n, pt: base ? x.g / base * 100 : 0 }; }).sort(function (a, b) { return b.pt - a.pt; });
  }
  function blocContribution(p) {
    var mode = ui.pfContrib === 'achat' ? 'achat' : 'jour', l = contributions(p, mode);
    if (!l.length) return '';
    var bouge = l.filter(function (x) { return Math.abs(x.pt) >= 0.005; }), fixe = l.filter(function (x) { return Math.abs(x.pt) < 0.005; });
    var max = bouge.reduce(function (a, x) { return Math.max(a, Math.abs(x.pt)); }, 0);
    var nb = function (x) { return (x < 0 ? '−' : '+') + Math.abs(x).toLocaleString('fr-FR', { minimumFractionDigits: 2, maximumFractionDigits: 2 }); };
    var choix = function (k, t) { return '<button class="choix' + (mode === k ? ' actif' : '') + '" data-act="pfcontrib" data-arg="' + k + '" aria-pressed="' + (mode === k) + '">' + t + '</button>'; };
    var perf = mode === 'achat' ? p.pctTotal : p.pct, ouvert = !!ui.pfContribOuvert;
    var tete = '<button class="contrib-tete" data-act="pfcontribvoir" aria-expanded="' + ouvert + '"><b>Contribution de chaque valeur</b><span aria-hidden="true">' + (ouvert ? '▴' : '▾') + '</span></button>';
    if (!ouvert) return '<div class="boite large contrib">' + tete + '</div>';
    return '<div class="boite large contrib">' + tete +
      '<div class="langues">' + choix('jour', 'Aujourd’hui') + choix('achat', 'Depuis l’achat') + '</div>' +
      bouge.map(function (x) {
        var w = (Math.abs(x.pt) / max * 50).toFixed(1), h = x.pt > 0;
        return '<div class="ct"><span class="ct-n">' + sigle(x.n) + esc(x.n) + '</span><span class="ct-b"><i class="' + (h ? 'plus' : 'moins') + '" style="width:' + w + '%"></i></span><b class="' + (h ? 'haut' : 'bas') + '">' + nb(x.pt) + '</b></div>';
      }).join('') +
      '<div class="ct ct-t"><span class="ct-n">Total du portefeuille</span><b class="' + (perf >= 0 ? 'haut' : 'bas') + '">' + nb(perf) + ' %</b></div>' +
      (fixe.length ? '<small>Sans effet : ' + esc(fixe.map(function (x) { return x.n; }).join(', ')) + '.</small>' : '') +
      '<small>En points de %. Toutes les lignes ensemble font le total (aux arrondis près).</small></div>';
  }
  /* Comparaison calculée par le facteur : ce portefeuille, et le même argent placé aux mêmes dates à parts égales dans toute la cote. Seuls des % arrivent ici. */
  function blocComparaison(p) {
    var c = p.cmp;
    if (!c || !isFinite(c.reel) || !isFinite(c.egal)) return '';
    var nb = function (x) { return (x < 0 ? '−' : '+') + Math.abs(x).toLocaleString('fr-FR', { minimumFractionDigits: 1, maximumFractionDigits: 1 }); };
    var e = Math.round(c.reel * 10) / 10 - Math.round(c.egal * 10) / 10, ouvert = !!ui.pfCmpOuvert, max = Math.max(Math.abs(c.reel), Math.abs(c.egal), 0.1);
    var tete = '<button class="contrib-tete" data-act="pfcmpvoir" aria-expanded="' + ouvert + '"><b>Comparé au MASI à parts égales</b><span aria-hidden="true">' + (ouvert ? '▴' : '▾') + '</span></button>';
    if (!ouvert) return '<div class="boite large contrib compare">' + tete + '</div>';
    var barre = function (t, x) { return '<div class="ct"><span class="ct-n">' + t + '</span><span class="ct-b"><i class="' + (x >= 0 ? 'plus' : 'moins') + '" style="width:' + (Math.abs(x) / max * 50).toFixed(1) + '%"></i></span><b class="' + (x >= 0 ? 'haut' : 'bas') + '">' + nb(x) + ' %</b></div>'; };
    var pts = Math.abs(e).toLocaleString('fr-FR', { minimumFractionDigits: 1, maximumFractionDigits: 1 }) + (Math.abs(e) >= 2 ? ' points' : ' point');
    return '<div class="boite large contrib compare">' + tete + '<div class="cmp-res">' +
      (Math.abs(e) < 0.5 ? '<b>Presque à égalité</b>' : e > 0 ? '<b class="haut">Ton portefeuille gagne de ' + pts + '</b>' : '<b class="bas">Les parts égales gagnent de ' + pts + '</b>') + '</div>' +
      barre('Ton portefeuille', c.reel) + barre('MASI à parts égales', c.egal) +
      '<small>Depuis le premier achat connu (' + dateCourte(c.dep) + ' ' + c.dep.slice(0, 4) + '). À chaque achat, le même montant est réparti à parts égales entre toutes les valeurs cotées ce jour-là ; à chaque vente, le même montant est retiré.</small>' +
      '<small>Gain ou perte en % de l’argent investi en moyenne, dividendes et frais d’achat et de vente compris' + (Math.abs(c.net - c.reel) >= 0.05 ? '. Après les taxes sur tes ventes : ' + nb(c.net) + ' %' : '') + '. Ce n’est pas le même calcul que « Depuis l’achat », qui ne compte que les titres encore détenus.</small>' +
      '<small>Cours suivis en direct. Achats, ventes et dividendes comptés jusqu’au ' + dateCourte(c.maj) + ' ' + c.maj.slice(0, 4) + '. Estimation : valeurs cotées et non liste officielle du MASI.</small></div>';
  }
  /* Une ligne par titre : cours maintenant, prix d'achat, variation depuis l'achat (en % et en DH). */
  function titresPF(p) {
    if (!p.titres || !p.titres.length) return '';
    var nb = function (x) { return x.toLocaleString('fr-FR', { minimumFractionDigits: 2, maximumFractionDigits: 2 }); };
    var l = p.titres.map(function (t) {
      var val = t.q * t.c, ach = t.q * t.prmp, lat = val - ach, pct = ach ? lat / ach * 100 : 0;
      return { t: t, val: val, lat: lat, pct: pct };
    }).sort(function (a, b) { return b.val - a.val; });
    /* Contribution : petite barre pâle dans le coin vide de la case (en bas à droite), jamais derrière le texte. */
    var mode = ui.pfContrib === 'achat' ? 'achat' : 'jour', pts = {}, max = 0;
    contributions(p, mode).forEach(function (x) { pts[x.n] = x.pt; max = Math.max(max, Math.abs(x.pt)); });
    var coin = function (n) {
      var pt = pts[n] || 0; if (Math.abs(pt) < 0.005) return '';
      return '<span class="ct-coin ' + (pt > 0 ? 'plus' : 'moins') + '" aria-label="Contribution ' + (mode === 'achat' ? 'depuis l’achat' : 'du jour') + ' : ' + (pt < 0 ? '−' : '+') + nb(Math.abs(pt)) + ' point"><i style="width:' + Math.max(4, Math.abs(pt) / max * 100).toFixed(0) + '%"></i><em>' + (pt < 0 ? '−' : '+') + nb(Math.abs(pt)) + ' pt</em></span>';
    };
    return '<div class="boite large titres mes-titres">' + l.map(function (x) {
      var t = x.t, cls = x.pct >= 0 ? 'haut' : 'bas', jour = t.v > 0 ? 'haut' : t.v < 0 ? 'bas' : '';
      return '<button class="titre' + (ui.pfTitre === t.n ? ' vise' : '') + '" data-act="news" data-arg="' + esc(t.n) + '"><div class="titre-g"><b>' + sigle(t.n) + esc(t.n) + ' <span class="fl">›</span></b>' +
        '<small class="mt-val">Valeur <strong>' + dh(x.val) + '</strong></small>' +
        '<small class="' + cls + '">' + (x.lat < 0 ? '−' : '+') + dh(x.lat) + ' · ' + pc(x.pct) + '</small>' +
        '<small>acheté ' + nb(t.prmp) + ' × ' + t.q.toLocaleString('fr-FR') + '</small>' +
        (t.pe || t.pb ? '<small>P/E ' + (t.pe ? t.pe.toLocaleString('fr-FR') : '—') + ' · P/B ' + (t.pb ? t.pb.toLocaleString('fr-FR') : '—') + '</small>' : '') + '</div>' +
        '<div class="titre-d"><b class="cours-vif">' + nb(t.c) + '<small> DH</small></b><small class="jour-vif ' + jour + '">' + (t.fonds ? 'VL de la semaine' : pc(t.v || 0) + ' jour') + '</small>' + coin(t.n) + '</div></button>';
    }).join('') + '</div>';
  }
  /* News d'un titre : le facteur cherche dans Google News et Bing News (français, arabe, anglais), Hespress et la presse marocaine, sur 12 mois, et garde le résultat 30 minutes. */
  var NEWS = {}, newsAt = {}, newsEtat = {}; // newsEtat[titre] = { cours, ok, neuves, at } : dernier appui sur « Actualiser »
  function chargerNews(nom, force) {
    var n = accesPF(), e = newsEtat[nom];
    if (!FACTEUR || !n || !n.id || !n.cle || !nom || (e && e.cours)) return;
    if (!force && Date.now() - (newsAt[nom] || 0) < 10 * 60000) return;
    newsAt[nom] = Date.now();
    if (force) newsEtat[nom] = { cours: true };
    var stop = window.AbortController ? new AbortController() : null, minuterie = setTimeout(function () { if (stop) stop.abort(); }, 45000);
    fetch(FACTEUR + 'news?id=' + encodeURIComponent(n.id) + '&cle=' + encodeURIComponent(n.cle) + '&t=' + encodeURIComponent(nom) + (force ? '&frais=1' : ''), { cache: 'no-store', signal: stop ? stop.signal : undefined }).then(function (r) { return r.ok ? r.json() : null; }).then(function (r) {
      if (!r || !r.liste) throw new Error('news indisponibles');
      var avant = NEWS[nom], src = Object.keys(r.sources || {}), muet = src.length > 0 && !src.some(function (k) { return typeof r.sources[k] === 'number'; });
      if (force) {
        var vues = {}; ((avant && avant.liste) || []).forEach(function (x) { vues[x.lien] = vues['t:' + x.titre] = 1; });
        r.neuves = avant ? r.liste.filter(function (x) { return !vues[x.lien] && !vues['t:' + x.titre]; }).map(function (x) { return x.lien; }) : [];
        newsEtat[nom] = { ok: !muet, neuves: r.neuves.length, at: Date.now() };
      }
      r.recu = Date.now(); NEWS[nom] = r;
      try { localStorage.setItem('bless-news', JSON.stringify(NEWS)); } catch (e) { /* plein */ }
    }).catch(function () {
      newsAt[nom] = 0; // on pourra redemander tout de suite
      if (force) newsEtat[nom] = { ok: false, at: Date.now() };
      else newsAt[nom] = Date.now() - 9 * 60000;
    }).then(function () {
      clearTimeout(minuterie);
      if (ui.view === 'news' && ui.newsNom === nom) render();
    });
  }
  /* Ligne du haut des news : ce qui a été cherché, l'âge de la plus récente, et le bouton. */
  function barreNews(nom, r) {
    var e = newsEtat[nom] || {}, der = r ? r.liste.reduce(function (m, x) { return Math.max(m, x.d || 0); }, 0) : 0;
    var t = e.cours ? 'Recherche en cours…' : e.at && !e.ok ? 'Pas de réponse' : e.at ? (e.neuves ? e.neuves + (e.neuves > 1 ? ' nouvelles news' : ' nouvelle news') : 'Rien de nouveau') : der ? 'La plus récente : ' + ilya(der) : 'News';
    var d = e.cours ? 'Une vingtaine de sources, quelques secondes.' : e.at && !e.ok ? (r ? 'Anciennes news gardées. Réessaie dans un moment.' : 'Vérifie la connexion, puis réessaie.') :
      (r ? 'Cherchées ' + quandRecu(r.at) : '') + (e.at && der ? ' · la plus récente : ' + ilya(der) : '');
    return '<div class="etat-bourse news-barre' + (e.cours ? ' cherche' : '') + '"><span role="status"><b>' + t + '</b><small>' + d + '</small></span>' +
      '<button class="puce" data-act="newsfrais"' + (e.cours ? ' disabled' : '') + ' aria-label="Actualiser les news"><i class="tourne">↻</i>&nbsp;Actualiser</button></div>';
  }
  function ilya(t) {
    var m = Math.round((Date.now() - t) / 60000);
    if (m < 60) return 'il y a ' + Math.max(m, 1) + ' min';
    if (m < 1440) return 'il y a ' + Math.round(m / 60) + ' h';
    var j = Math.round(m / 1440);
    return j === 1 ? 'hier' : j < 31 ? 'il y a ' + j + ' jours' : new Date(t).toLocaleDateString('fr-FR', { day: 'numeric', month: 'short' });
  }
  var NOM_NEWS = { MASI: 'MASI', OR: 'Or', BRENT: 'Brent' };
  function vNews() {
    var nom = ui.newsNom || '', titreN = NOM_NEWS[nom] ? 'News · ' + NOM_NEWS[nom] : nom;
    if (!Object.keys(NEWS).length) { try { NEWS = JSON.parse(localStorage.getItem('bless-news') || '{}') || {}; } catch (e) { NEWS = {}; } }
    chargerNews(nom);
    var r = NEWS[nom], f = ui.newsLangue || 'tout';
    if (!r) return page(esc(titreN), 'Recherche des news…', barreNews(nom, null) + '<div class="boite large"><small>Il faut internet. La recherche prend quelques secondes.</small></div>' + retour());
    var l = r.liste.filter(function (x) { return f === 'tout' || x.langue === f; });
    var n = function (k) { return r.liste.filter(function (x) { return k === 'tout' || x.langue === k; }).length; };
    var bouton = function (k, t) { return '<button class="choix' + (f === k ? ' actif' : '') + '" data-act="newslangue" data-arg="' + k + '">' + t + ' ' + n(k) + '</button>'; };
    var mois = r.mois || 3, periode = 'des ' + mois + ' derniers mois';
    return page(esc(titreN), 'News ' + periode + ' · ' + r.liste.length + ' trouvées.',
      barreNews(nom, r) + '<div class="langues">' + bouton('tout', 'Tout') + bouton('fr', 'Français') + bouton('ar', 'العربية') + bouton('en', 'English') + '</div>' +
      '<div class="boite large news">' + (l.length ? l.map(function (x) {
        var badge = x.type === 'officiel' ? '<span class="tag off">Officiel</span>' : x.type === 'doute' ? '<span class="tag dou">À confirmer</span>' : '';
        if (r.neuves && r.neuves.indexOf(x.lien) >= 0) badge = '<span class="tag neuf">Nouveau</span>' + badge;
        return '<a class="nouv" href="' + esc(lienSur(x.lien)) + '" target="_blank" rel="noopener"><b dir="auto">' + esc(x.titre) + '</b><small>' + badge + esc(x.source || '') + (x.d ? ' · ' + new Date(x.d).toLocaleDateString('fr-FR', { day: 'numeric', month: 'short', year: 'numeric' }) + ' (' + ilya(x.d) + ')' : ' · date inconnue') + '</small></a>';
      }).join('') : '<small>Aucune news trouvée ' + periode.replace(/^des /, 'ces ') + (f !== 'tout' ? ' dans cette langue' : '') + '.</small>') + '</div>' +
      '<small>Sources consultées à ' + hhmm(r.at) + ' : ' + esc(Object.keys(r.sources || {}).map(function (k) { var v = r.sources[k]; return k + (typeof v === 'number' ? '' : ' (indisponible)'); }).join(', ')) + '. ' +
      '« Date inconnue » : la source ne donne pas de date sûre, ces articles sont mis en bas. L’Économiste, Le Matin, MAP Business, CasaStocks, Borsalia, AlphaBourse et FNH bloquent les robots ou n’ont pas de flux : leurs articles arrivent par Google News. ' +
      '« Officiel » = communiqué ou source AMMC / Bourse. « À confirmer » = le titre parle de sources ou de rumeur. Le reste est de la presse : à vérifier avant d’agir. Pas d’actualité ici ne veut pas dire qu’il n’y en a pas. Ce ne sont pas des conseils.</small>' + retour());
  }
  function vPF() {
    chargerPF(Date.now() - pfAt > 30000);
    var p = pfLire(), tous = pfTous();
    if (!p) return page('Portefeuille', 'Pas encore reçu. Il faut internet et les notifications activées.', retour());
    var choixPF = tous.length > 1 ? '<div class="langues">' + tous.map(function (q) { return '<button class="choix' + (q.p === p.p ? ' actif' : '') + '" data-act="pfchoix" data-arg="' + q.p + '">' + esc(q.nom) + '</button>'; }).join('') + '<small class="astuce">ou glisser le doigt ← →</small></div>' : '';
    var gold = p.vl && p.vl['ATTIJARI GOLD'];
    var ligne = function (a, b, cls) { return '<div class="rang" style="justify-content:space-between"><span>' + a + '</span><b' + (cls ? ' class="' + cls + '"' : '') + '>' + b + '</b></div>'; };
    return page(tous.length > 1 ? esc(p.nom) : 'Portefeuille', 'Mis à jour à ' + hhmm(p.recu || Date.now()) + (p.at ? ' · cours de ' + hhmm(p.at) : '') + '.',
      etatBourse(p.at) + choixPF + '<div class="boite large">' +
        ligne('Valeur aujourd’hui', dh(p.v)) +
        ligne('Aujourd’hui', (p.jour < 0 ? '−' : '+') + dh(p.jour) + ' · ' + pc(p.pct), p.pct >= 0 ? 'haut' : 'bas') +
        ligne('Prix d’achat (PRMP)', dh(p.achat)) +
        ligne('Depuis l’achat', (p.latent < 0 ? '−' : '+') + dh(p.latent) + ' · ' + pc(p.pctTotal), p.pctTotal >= 0 ? 'haut' : 'bas') +
      '</div>' + blocContribution(p) + blocComparaison(p) + titresPF(p) +
      '<small>Cours des actions : Bourse de Casablanca (TradingView en secours), relus chaque minute pendant la séance. ' +
      (gold ? 'Attijari Gold : VL du ' + dateCourte(gold.d) + ', publiée une fois par semaine. ' : '') +
      'Quantités et prix d’achat (PRMP, frais compris) : relevé ' + (p.p > 1 ? '' : 'Wafa Bourse ') + (p.releve ? 'du ' + dateCourte(p.releve) : '') + ', puis tes achats et ventes envoyés à Claude.' +
      (p.manque && p.manque.length ? ' Cours introuvable aujourd’hui pour : ' + esc(p.manque.join(', ')) + ' (cours du relevé utilisé).' : '') + '</small>' + retour());
  }

  /* Interrupteur « Marchés » (Plus) : bourse, cours, FAO, cloche des marchés publics, graphe et notifications. */
  function marchesOn() { return state.marches !== false; }
  function coursVisibles() { return marchesOn() ? ['masi', 'or', 'brent'].filter(function (id) { return state.show[id]; }) : []; }
  /* Cours MASI, or, Brent : lus chez le facteur (/cours) chaque minute app ouverte, dessinés par l'app en touches avec un logo en relief. */
  var coursCoupe = false; // vrai si la dernière demande a échoué : les cours affichés sont ceux gardés sur l'appareil
  function sansReseau() { return coursCoupe || navigator.onLine === false; }
  var LOGOS = {
    masi: '<svg class="logo" viewBox="0 0 40 40" aria-hidden="true"><defs><radialGradient id="lg-r" cx=".35" cy=".3" r=".85"><stop offset="0" stop-color="#ff8a7a"/><stop offset=".45" stop-color="#d0281b"/><stop offset="1" stop-color="#6e0d06"/></radialGradient></defs><circle cx="20" cy="20" r="16" fill="url(#lg-r)"/><path d="M20 10.5 22.6 18.3H30.8L24.2 23.1 26.7 31 20 26.1 13.3 31 15.8 23.1 9.2 18.3H17.4Z" fill="none" stroke="#1f9b3b" stroke-width="2.2" stroke-linejoin="round"/><ellipse cx="14" cy="12" rx="6" ry="3.2" fill="#fff" opacity=".45" transform="rotate(-30 14 12)"/></svg>',
    or: '<svg class="logo" viewBox="0 0 40 40" aria-hidden="true"><defs><linearGradient id="lg-oh" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#fff6c4"/><stop offset="1" stop-color="#f2c94c"/></linearGradient><linearGradient id="lg-of" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#e9b533"/><stop offset="1" stop-color="#9c6a08"/></linearGradient></defs><path d="M4 33 9 25H19L22 33Z" fill="url(#lg-of)"/><path d="M9 25H19L18 23H10Z" fill="url(#lg-oh)"/><path d="M18 33 23 25H33L36 33Z" fill="url(#lg-of)"/><path d="M23 25H33L32 23H24Z" fill="url(#lg-oh)"/><path d="M11 24 16 15H26L29 24Z" fill="url(#lg-of)"/><path d="M16 15H26L25 12.5H17Z" fill="url(#lg-oh)"/><path d="M14 18 16.5 15.5M7 31 9.5 27" stroke="#fff" stroke-width="1.3" stroke-linecap="round" opacity=".7"/></svg>',
    brent: '<svg class="logo" viewBox="0 0 40 40" aria-hidden="true"><defs><radialGradient id="lg-n" cx=".35" cy=".35" r=".8"><stop offset="0" stop-color="#6b6b6b"/><stop offset=".35" stop-color="#1c1c1c"/><stop offset="1" stop-color="#000"/></radialGradient></defs><path d="M20 4C20 4 8 18 8 25a12 12 0 0 0 24 0C32 18 20 4 20 4Z" fill="url(#lg-n)"/><ellipse cx="15" cy="23" rx="2.6" ry="5" fill="#fff" opacity=".55" transform="rotate(20 15 23)"/><circle cx="25" cy="30" r="1.4" fill="#fff" opacity=".3"/></svg>'
  };
  var NOMC = { masi: 'MASI', or: 'Or', brent: 'Brent' };
  function valeurCours(id, v) {
    var n = v.toLocaleString('fr-FR', { maximumFractionDigits: id === 'brent' ? 2 : 0 });
    return id === 'masi' ? n : n + ' $';
  }
  /* Âge d'une mise à jour, en court : « à l'instant », « il y a 3 min », « il y a 2 h », « il y a 2 j ». */
  function age(t) {
    if (!t) return '';
    var m = Math.floor((Date.now() - t) / 60000);
    if (m < 1) return 'à l’instant';
    if (m < 60) return 'il y a ' + m + ' min';
    if (m < 1440) return 'il y a ' + Math.floor(m / 60) + ' h';
    return 'il y a ' + Math.floor(m / 1440) + ' j';
  }
  /* Touche d'un cours : MASI, or, Brent. La toucher ouvre ses news. grand = version de l'onglet Marchés. */
  var NEWSC = { masi: 'MASI', or: 'OR', brent: 'BRENT' };
  /* Cours TradingView de l'accueil. L'écran ne contient qu'une place vide (#tv-place) ; les cadres vivent dans #cours,
     hors de l'écran redessiné : sinon chaque mise à jour les rechargerait. */
  var TV = [['OANDA:XAUUSD', 'Or'], ['TVC:UKOIL', 'Brent'], ['OANDA:XAGUSD', 'Argent'], ['FX_IDC:USDMAD', 'Dollar en dirhams'], ['FX_IDC:EURMAD', 'Euro en dirhams']];
  /* Mesures du cadre TradingView, en px avant réduction : largeur utile pour lire « XAUUSD » en entier, haut coupé, hauteur gardée, marge coupée de chaque côté, écart entre deux cases. */
  var TVM = { large: 250, haut: 4, h: 55, marge: 9, ecart: 4 };
  function widgetTV() { return marchesOn() ? '<div id="tv-place" aria-hidden="true"></div>' : ''; }
  /* Sur l'accueil, or et Brent sont dans les cadres TradingView ; sans internet ils y sont vides, alors on montre les cours gardés. */
  function caseCours(grand) {
    var coupe = sansReseau(), ids = coursVisibles().filter(function (id) { return grand || coupe || id === 'masi'; });
    if (!ids.length) return '';
    var c = lireCache('bless-cours') || {};
    if (!grand) ids = ids.filter(function (id) { return id === 'masi' || c[id]; });
    return '<div class="cours3d' + (grand ? ' grand' : '') + '" aria-label="Cours du jour">' + ids.map(function (id) {
      var x = c[id], ok = x && typeof x.v === 'number', pct = ok && typeof x.pct === 'number' ? x.pct : null, t = ok ? (x.t || c.at) : 0;
      var et = ok ? L.coursEtat(id, Object.assign({}, x, { t: t }), Date.now(), seanceOuverte(), coupe) : '';
      var mot = et === 'vieux' ? (grand ? 'ancienne donnée · ' : '⚠ ') : et === 'ferme' ? (grand ? 'clôture · ' : '') : '', src = grand && ok ? L.coursSource(x) : '';
      return '<button class="touche" data-act="news" data-arg="' + NEWSC[id] + '" aria-label="News : ' + NOMC[id] + '">' + LOGOS[id] + '<span class="n">' + NOMC[id] + '<small>' + (ok ? valeurCours(id, x.v) : '—') + '</small>' + '</span>' +
        '<span class="p ' + (pct == null ? '' : pct >= 0 ? 'haut' : 'bas') + '">' + (pct == null ? '—' : (pct > 0 ? '+' : pct < 0 ? '−' : '') + Math.abs(pct).toLocaleString('fr-FR', { minimumFractionDigits: 2, maximumFractionDigits: 2 }) + ' %') +
        (t ? '<small class="age' + (et === 'vieux' ? ' vieux' : '') + '">' + mot + (mot === '⚠ ' ? age(t).replace('il y a ', '') : age(t)) + '</small>' : '') + '</span>' + (src ? '<small class="src">' + esc(src) + '</small>' : '') + '</button>';
    }).join('') + (c._recu ? '<small class="cours-recu">' + (coupe ? 'Hors ligne · reçu ' + quandRecu(c._recu) : 'Données reçues ' + quandRecu(c._recu)) + '</small>' : '') + '</div>';
  }
  function quandRecu(t) { return (L.dayKey(new Date(t)) === today() ? '' : 'le ' + dateCourte(L.dayKey(new Date(t))) + ' ') + 'à ' + heureSec(t); }
  var coursAt = 0, coursRequete = null;
  function chargerCours(force) {
    if (coursRequete) return coursRequete;
    if (!FACTEUR || !coursVisibles().length || (!force && Date.now() - coursAt < delaiBourse())) return Promise.resolve(false);
    coursAt = Date.now();
    coursRequete = fetch(FACTEUR + 'cours', { cache: force ? 'no-store' : 'default' }).then(function (r) {
      if (!r.ok) throw new Error('cours http ' + r.status);
      return r.json();
    }).then(function (r) {
      /* Un cours manquant ou faux ne remplace jamais l'ancien. */
      r = L.coursFusion(lireCache('bless-cours'), r, Date.now());
      if (!r) throw new Error('cours indisponibles');
      coursCoupe = false;
      try { localStorage.setItem('bless-cours', JSON.stringify(r)); } catch (e) { /* plein */ }
      if (ui.view === 'main' || ui.view === 'marches') redessiner();
      return true;
    }).catch(function () {
      coursAt = Date.now() - delaiBourse() / 2;
      if (!coursCoupe) { coursCoupe = true; if (ui.view === 'main' || ui.view === 'marches') redessiner(); }
      return false;
    }).then(function (ok) {
      coursRequete = null;
      return ok;
    });
    return coursRequete;
  }
  /* Fond de la case de la date : une vraie photo selon la météo déjà lue et l'heure (img/meteo, gardées hors ligne).
     Photos libres : Unsplash et Pexels ; lune : NASA. */
  /* Combien de photos par temps : on en change toutes les 4 heures, et chaque jour à la même heure (voir img/meteo/CREDITS.txt). */
  var PHOTOS_DATE = { matin: 5, soir: 6, 'jour-soleil': 7, 'jour-nuages': 7, 'jour-pluie': 3, 'jour-brouillard': 3, 'jour-neige': 3, 'nuit-soleil': 7, 'nuit-nuages': 3, 'nuit-neige': 2 };
  function photoDate(nom, d) {
    var n = PHOTOS_DATE[nom] || 1, k = (Math.floor(Date.UTC(d.getFullYear(), d.getMonth(), d.getDate()) / 864e5) + Math.floor(d.getHours() / 4)) % n;
    return 'img/meteo/' + nom + (nom === 'matin' ? '-' + (k + 1) : k ? '-' + (k + 1) : '') + '.webp';
  }
  function fondMeteo() {
    var m = Live.meteo.lire(lieu().cle), now = new Date(), s = Priere.soleil(lieu(), now), nuit = now < s.lever || now >= s.coucher;
    if (!m || m.code == null) { if (!nuit) return ''; m = { code: 0 }; }   /* la nuit, la lune se calcule sans internet */
    var c = m.code, type = c <= 1 ? 'soleil' : c <= 3 ? 'nuages' : (c === 45 || c === 48) ? 'brouillard' : c >= 95 ? 'orage' : ((c >= 71 && c <= 77) || c === 85 || c === 86) ? 'neige' : 'pluie';
    var ml = (now - s.lever) / 6e4, mc = (now - s.coucher) / 6e4, matin = c <= 3 && ml > -20 && ml < 60, soir = c <= 3 && mc > -40 && mc < 30;
    return '<span class="fond-meteo fm-' + type + (!nuit || soir || matin ? ' fm-jour' : ' fm-nuit') + '" aria-hidden="true"><img src="' + photoDate(soir ? 'soir' : matin ? 'matin' : (nuit ? 'nuit-' : 'jour-') + type, now) + '" alt="" decoding="sync">' +
      (nuit && !soir && !matin ? luneSVG(now) : '') + '</span>';
  }
  /* Angle de phase de la lune en degrés : 0 = pleine, 180 = nouvelle (Meeus, chap. 48). */
  function phaseLune(d) {
    var T = (d.getTime() / 864e5 + 2440587.5 - 2451545) / 36525, r = Math.PI / 180;
    var D = (297.8501921 + 445267.1114034 * T) % 360, M = (357.5291 + 35999.0503 * T) * r, m = (134.9634 + 477198.8675 * T) * r;
    if (D < 0) D += 360;
    return { i: 180 - D - 6.289 * Math.sin(m) + 2.1 * Math.sin(M) - 1.274 * Math.sin(2 * D * r - m) - .658 * Math.sin(2 * D * r) - .214 * Math.sin(2 * m) - .11 * Math.sin(D * r), monte: D < 180 };
  }
  /* La vraie lune du soir : photo entière, dont on n'éclaire que la partie visible aujourd'hui (à droite quand elle grandit). */
  function luneSVG(d) {
    var p = phaseLune(d), k = Math.cos(p.i * Math.PI / 180), part = (1 + k) / 2;
    var eclaire = 'M50 2A48 48 0 0 1 50 98A' + (48 * Math.abs(k)).toFixed(2) + ' 48 0 0 ' + (k > 0 ? 1 : 0) + ' 50 2Z', img = '<image href="img/meteo/lune.webp" width="100" height="100"';
    return '<svg class="fm-lune" data-part="' + Math.round(part * 100) + '" viewBox="0 0 100 100" style="--halo:' + (part * .75).toFixed(2) + ';--l:' + ([50, 44][Math.max(0, d.toLocaleDateString('fr-FR', { day: 'numeric', month: 'long' }).length - 9)] || 28) + 'px"><defs><mask id="fm-m"><path d="' + eclaire + '" fill="#fff"' + (p.monte ? '' : ' transform="matrix(-1 0 0 1 100 0)"') + '/></mask></defs>' +
      '<circle cx="50" cy="50" r="48" fill="rgba(8,14,28,.55)" stroke="rgba(255,255,255,.3)" stroke-width="1"/>' + img + ' opacity=".14"/>' + img + ' mask="url(#fm-m)" class="fm-clair"/></svg>';
  }
  /* « Dernier croissant, éclairée à 28 % » */
  function nomLune(d) {
    var p = phaseLune(d), part = Math.round((1 + Math.cos(p.i * Math.PI / 180)) * 50);
    return (part < 2 ? 'Nouvelle lune' : part > 98 ? 'Pleine lune' : part >= 45 && part <= 55 ? (p.monte ? 'Premier quartier' : 'Dernier quartier') : part < 45 ? (p.monte ? 'Premier croissant' : 'Dernier croissant') : (p.monte ? 'Lune gibbeuse croissante' : 'Lune gibbeuse décroissante')) + ', éclairée à ' + part + ' %';
  }
  function boutonMeteo() {
    var l = lieu(), m = Live.meteo.lire(l.cle);
    return '<button class="meteo" data-act="panneau" data-arg="meteo" aria-expanded="' + (ui.panel === 'meteo') + '" aria-label="Météo à ' + esc(l.nom) + '">' + svg('soleil') +
      '<span><b>' + (m ? m.t + '°' : '—°') + '</b><small>' + (m ? m.min + '° / ' + m.max + '°' : 'indisponible') + '</small></span></button>';
  }
  /* Avis ouverts : les BC relevés à la main + les marchés trouvés par le facteur. */
  var MOISC = { Jan: 0, 'Fév': 1, Fev: 1, Mar: 2, Avr: 3, Mai: 4, Juin: 5, Juil: 6, 'Aoû': 7, Aou: 7, Sep: 8, Oct: 9, Nov: 10, 'Déc': 11, Dec: 11 };
  function finMarche(d) {
    var m = /(\d{1,2}) (\S+) (\d{4}) (\d{1,2}):(\d{2})/.exec(d || '');
    return m && MOISC[m[2]] != null ? new Date(+m[3], MOISC[m[2]], +m[1], +m[4], +m[5]).getTime() : Infinity;
  }
  function lireCache(k) { try { return JSON.parse(localStorage.getItem(k) || 'null'); } catch (e) { return null; } }
  function avisOuverts() {
    var now = Date.now(), r = lireCache('bless-avis');
    var bc = D.releves.avis.liste.filter(function (a) { return new Date(a.fin).getTime() > now; });
    var ma = (r && r.liste || []).filter(function (a) { return finMarche(a.date) > now; }).map(function (a) { return { id: a.id, type: 'Marché', nom: a.nom, date: 'Plis : ' + a.date }; });
    return bc.concat(ma);
  }
  /* mc-31 : les notifications reçues (gardées par sw.js, sauf les salats), montrées dans la cloche. */
  var JOURNAL = [], JVU = 'bless-journal-vu';
  function journalDB() {
    return new Promise(function (ok, ko) {
      if (!window.indexedDB) return ko(new Error('pas de base'));
      var r = indexedDB.open('bless-journal', 1);
      r.onupgradeneeded = function () { r.result.createObjectStore('notifs', { keyPath: 'id', autoIncrement: true }); };
      r.onsuccess = function () { ok(r.result); }; r.onerror = function () { ko(r.error); };
    });
  }
  /* mc-71 : la cloche montre toujours au moins 20 notifications. Celles qu'il a retirées complètent la liste, en bas. */
  var JMIN = 20, RETIREES = [];
  function trierJournal(tous) {
    var cache = notifMasquees();
    tous = tous.filter(function (x) { return x.tag !== 'salat' && String(x.tag || '').indexOf('adhan:') !== 0; }).sort(function (a, b) { return b.at - a.at; });
    JOURNAL = tous.filter(function (x) { return !cache[x.id]; });
    RETIREES = tous.filter(function (x) { return cache[x.id]; }).slice(0, Math.max(0, JMIN - JOURNAL.length));
  }
  function chargerJournal() {
    return journalDB().then(function (db) {
      return new Promise(function (ok) {
        var tx = db.transaction('notifs', 'readwrite'), st = tx.objectStore('notifs'), q = st.getAll(), avant = JOURNAL.length + '|' + (JOURNAL[0] || {}).id, touchee = null;
        q.onsuccess = function () {
          var tous = q.result || [];
          /* sw.js marque la notification touchée sur l'iPhone : on l'ouvre une seule fois, même si iOS a relancé l'app. */
          tous.forEach(function (x) { if (!x.clic) return; if (Date.now() - x.clic < 120000 && (!touchee || x.clic > touchee.clic)) touchee = Object.assign({}, x); delete x.clic; st.put(x); });
          trierJournal(tous);
        };
        tx.oncomplete = function () { db.close(); if (avant !== JOURNAL.length + '|' + (JOURNAL[0] || {}).id) redessiner(); if (touchee) voirNotif(touchee); ok(); };
        tx.onerror = function () { db.close(); ok(); };
      });
    }).catch(function () { /* pas de base : la cloche montre seulement les marchés */ });
  }
  function notifPar(cle, v) { return JOURNAL.concat(RETIREES).filter(function (x) { return x[cle] === Number(v); })[0]; }
  /* v2 étape E : notifications masquées (glisser à gauche ou ✕). Masquer seulement : rien n'est effacé. */
  var NMASQ = 'bless-notif-masquees';
  function notifMasquees() { try { var o = {}; (JSON.parse(localStorage.getItem(NMASQ) || '[]')).forEach(function (i) { o[i] = 1; }); return o; } catch (e) { return {}; } }
  function masquerNotifs(ids) {
    var l; try { l = JSON.parse(localStorage.getItem(NMASQ) || '[]'); } catch (e) { l = []; }
    l = l.concat(ids.map(Number)).filter(function (x, i, a) { return a.indexOf(x) === i; }).slice(-500);
    try { localStorage.setItem(NMASQ, JSON.stringify(l)); } catch (e) { /* plein */ }
    trierJournal(JOURNAL.concat(RETIREES));
  }
  function journalVu() { return Number(localStorage.getItem(JVU) || 0); }
  function journalNeufs() { var v = journalVu(); return JOURNAL.filter(function (x) { return x.at > v; }).length; }
  function marquerJournalLu() { try { localStorage.setItem(JVU, String(Date.now())); } catch (e) { /* plein */ } }
  function effacerJournal() {
    JOURNAL = [];
    journalDB().then(function (db) { var tx = db.transaction('notifs', 'readwrite'); tx.objectStore('notifs').clear(); tx.oncomplete = function () { db.close(); }; }).catch(function () {});
  }
  function genreNotif(tag) {
    tag = String(tag || '');
    if (tag === 'flash') return 'Flash news';
    if (tag.indexOf('news:') === 0) return 'News PF';
    if (tag === 'pluie') return 'Pluie';
    if (tag.indexOf('medoc') === 0 || tag === 'stock' || tag === 'prise-info' || tag.indexOf('prise:') === 0) return 'Médocs';
    if (/^ayah(:|$)/.test(tag)) return 'Ayah';
    if (/^duaa(:|$)/.test(tag)) return 'Duaa';
    if (tag === 'mot') return 'Mot du soir';
    if (tag === 'masi' || tag === 'semaine' || tag === 'fao' || tag.indexOf('cours') === 0) return 'Marchés';
    if (tag === 'marches') return 'Marchés publics';
    if (tag === 'cal') return 'Calendrier';
    if (tag === 'monde') return 'Monde';
    return 'BLESS';
  }
  /* L'écran à ouvrir quand on touche une notification de la cloche (null = on l'ouvre en entier sur place). */
  function cibleNotif(x) {
    var tag = String(x.tag || '');
    if (tag === 'monde') return { mot: 'Voir la page Monde', aller: function () { ui.mdOnglet = 'une'; ouvrir('monde'); } };
    if (x.liens && x.liens.length) return null;
    if (tag.indexOf('news:') === 0 && tag.length > 5) return { mot: 'Voir les news', aller: function () { ACT.news(tag.slice(5).replace(/:\d+$/, '')); } };
    if (tag === 'pluie') return { mot: 'Voir la pluie', aller: function () { ouvrir('pluie'); } };
    if (tag === 'meteo') return { mot: 'Voir la météo', aller: function () { ui.panel = 'meteo'; render(); } };
    if ((tag === 'masi' || tag === 'semaine' || tag === 'fao' || tag.indexOf('cours') === 0 || tag === 'marches') && marchesOn()) return { mot: 'Voir Finances', aller: function () { ouvrir('marches'); } };
    if (tag === 'cal' && marchesOn()) return { mot: 'Voir le calendrier', aller: function () { ouvrir('calendrier'); } };
    if (/^ayah(:|$)/.test(tag)) return { mot: 'Lire', aller: function () { ouvrir('matin'); var i = Number(tag.slice(5)); if (tag.length > 5 && D.ayahs[i]) { ui.ayah = i; render(); } } };
    if (/^duaa(:|$)/.test(tag)) return { mot: 'Voir toutes les duaas', aller: function () { ouvrirDuaas(tag.length > 5 ? Number(tag.slice(5)) : null); } };
    if (tag === 'mot') return { mot: 'Lire', aller: function () { ouvrir('soir'); } };
    if (tag.indexOf('medoc:') === 0) return { mot: 'Noter la prise', aller: function () { ouvrir('main'); } };
    if (tag === 'stock' || tag === 'medoc') return { mot: 'Voir Médocs', aller: function () { ouvrir('dose'); } };
    if (tag.indexOf('prise') === 0) return { mot: 'Voir l’historique', aller: function () { ouvrir('historique'); } };
    return null;
  }
  function quandNotif(at) {
    var k = L.dayKey(new Date(at)), t = today();
    return (k === t ? 'Aujourd’hui' : k === L.addDays(t, -1) ? 'Hier' : dateCourte(k)) + ' · ' + hhmm(at).replace(':', ' h ');
  }
  var EMO_NOTIF = { 'Flash news': '⚡', 'News PF': '📈', 'Pluie': '🌧️', 'Médocs': '💊', 'Ayah': '📖', 'Duaa': '🤲', 'Mot du soir': '🌙', 'Marchés': '📊', 'Marchés publics': '🏛️', 'Calendrier': '📅', 'Monde': '🌍' };
  function teteNotif(x) {
    var g = genreNotif(x.tag);
    return '<span class="notif-tete"><span class="notif-ico" aria-hidden="true">' + (EMO_NOTIF[g] || '🔔') + '</span><small><b>' + g + '</b> · ' + quandNotif(x.at) + '</small></span>';
  }
  function corpsJournal() {
    var vu = ui.journalVuAvant || 0;
    if (!JOURNAL.length && !RETIREES.length) return '<p class="vide-notif">Aucune notification gardée pour l’instant. Les prochaines (news, pluie, marchés…) s’afficheront ici. Les salats n’y sont pas.</p>';
    var une = function (x, retiree) {
      return '<div class="notif-w' + (retiree ? ' retiree' : '') + '" data-nid="' + x.id + '"><span class="notif-retirer" aria-hidden="true">Retirer</span>' +
        '<button class="notif' + (x.at > vu && !retiree ? ' neuve' : '') + '" data-act="notifvoir" data-arg="' + x.id + '">' + teteNotif(x) + '<strong>' + esc(x.titre) + '</strong>' + (x.texte ? '<span class="notif-txt">' + esc(x.texte) + '</span>' : '') + '</button>' +
        (retiree ? '' : '<button class="notif-x" data-act="notifmasquer" data-arg="' + x.id + '" aria-label="Retirer cette notification">✕</button>') + '</div>';
    };
    return '<div class="notifs">' + JOURNAL.slice(0, 120).map(function (x) { return une(x); }).join('') +
      (RETIREES.length ? '<small class="notif-sep">Déjà retirées</small>' + RETIREES.map(function (x) { return une(x, true); }).join('') : '') + '</div>';
  }
  /* mc-71 : une notification en entier, par-dessus l'app. Toucher le texte ouvre l'article ; Fermer rend l'app. */
  function fermerNotif() { var f = document.getElementById('notif-plein'); if (f) f.remove(); }
  function voirNotif(x) {
    fermerNotif();
    var lien = x.lien && lienSur(x.lien) !== '#' ? lienSur(x.lien) : null, liens = (x.liens || []).filter(function (l) { return lienSur(l.lien) !== '#'; }), c = cibleNotif(x);
    var sacre = /^(ayah|duaa):(\d+)$/.exec(x.tag || ''), sa = sacre && (sacre[1] === 'ayah' ? D.ayahs : D.duaas || [])[sacre[2]];
    var texte = '<h2 dir="auto">' + esc(x.titre) + '</h2>' + (sa ? '<p class="arabe" lang="ar" dir="rtl">' + esc(sa.ar) + '</p><p>' + esc(sa.sens) + '</p><p><small>' + esc(sacre[1] === 'duaa' ? finDuaa(sa) : sa.ref) + ' · sens simple, pas une traduction officielle</small></p>' : x.texte ? '<p dir="auto">' + esc(x.texte) + '</p>' : ''), ext = ' target="_blank" rel="noopener"';
    var f = document.createElement('div');
    f.id = 'notif-plein';
    f.innerHTML = '<div class="np" role="dialog" aria-modal="true" aria-label="Notification"><div class="np-haut">' + teteNotif(x) + '<button class="np-x" data-np="fermer" aria-label="Fermer">✕</button></div>' +
      '<div class="np-corps">' + (lien || liens[0] ? '<a href="' + esc(lien || lienSur(liens[0].lien)) + '"' + ext + '>' + texte + '</a>' : texte) +
      (liens.length ? '<div class="np-liens">' + liens.map(function (l) { return '<a href="' + esc(lienSur(l.lien)) + '"' + ext + '>' + esc(l.titre || l.lien) + ' ›</a>'; }).join('') + '</div>' : '') + '</div>' +
      '<div class="np-bas">' + (lien ? '<a class="principalb" href="' + esc(lien) + '"' + ext + '>Lire l’article</a>' : c ? '<button class="principalb" data-np="aller">' + c.mot + '</button>' : '') + '<button class="secondaire" data-np="fermer">Fermer</button></div></div>';
    f.addEventListener('click', function (ev) {
      var b = ev.target.closest('[data-np]');
      if (ev.target === f || (b && b.dataset.np === 'fermer')) return fermerNotif();
      if (b) { fermerNotif(); ui.panel = null; c.aller(); }
    });
    document.body.appendChild(f);
    f.querySelector('.np-x').focus({ preventScroll: true });
  }
  /* Notification touchée sur l'iPhone : son heure exacte (at) la désigne. n = son contenu, au cas où elle n'est pas dans la base. */
  function voirNotifTouchee(at, n) {
    chargerJournal().then(function () {
      if (document.getElementById('notif-plein')) return;
      var x = notifPar('at', at) || (n && n.titre ? n : null);
      if (x) voirNotif(x); else { ui.view = 'main'; ui.panel = 'avis'; render(); }
    });
  }
  var avisAt = 0;
  function chargerAvis() {
    if (!marchesOn() || !FACTEUR || Date.now() - avisAt < 30 * 60000) return;
    avisAt = Date.now();
    Promise.all([fetch(FACTEUR + 'avis').then(function (r) { return r.json(); }), fetch(FACTEUR + 'fao').then(function (r) { return r.json(); })]).then(function (x) {
      try { localStorage.setItem('bless-avis', JSON.stringify(x[0])); if (x[1] && x[1].mois) localStorage.setItem('bless-fao', JSON.stringify(x[1])); } catch (e) { /* plein */ }
      redessiner();
    }).catch(function () { avisAt = 0; });
  }
  /* L'indice FAO : le dernier relevé du facteur, sinon celui gardé dans l'app. */
  function ficheFao() {
    var f = D.releves.fao, fx = lireCache('bless-fao');
    /* Relevé venu du facteur : on n'accepte que des nombres et un mois AAAA-MM. */
    if (fx && typeof fx.mois === 'string' && /^\d{4}-\d{2}$/.test(fx.mois) && isFinite(fx.v) && isFinite(fx.varm)) {
      fx.v = Number(fx.v); fx.varm = Number(fx.varm);
      var MC = ['janv.', 'févr.', 'mars', 'avr.', 'mai', 'juin', 'juil.', 'août', 'sept.', 'oct.', 'nov.', 'déc.'];
      f = { titre: 'FAO aliments · ' + MC[Number(fx.mois.slice(5)) - 1], valeur: fx.v.toLocaleString('fr-FR', { minimumFractionDigits: 1, maximumFractionDigits: 1 }),
        variation: (fx.varm < 0 ? '▼ −' : '▲ +') + Math.abs(fx.varm).toLocaleString('fr-FR', { minimumFractionDigits: 1 }) + ' %' };
    }
    return f;
  }
  /* Jours fériés confirmés : une petite page de calendrier à côté de la date, dans les 30 prochains jours. */
  function dansJours(n) { return n === 0 ? 'aujourd’hui' : n === 1 ? 'demain' : 'dans ' + n + ' j'; }
  function pastilleFerie() {
    if (ui.chosen) return '';
    var l = L.feries(today(), 30, D.releves.feries || []);
    if (!l.length) return '';
    var d = fromKey(l[0].day);
    return '<button class="ferie" data-act="panneau" data-arg="ferie" aria-expanded="' + (ui.panel === 'ferie') + '" aria-label="' +
      (l.length > 1 ? l.length + ' jours fériés à venir' : 'Jour férié') + ' : ' + esc(l[0].nom) + ', ' + dansJours(l[0].dans) + '">' +
      '<span class="cal"><i>' + d.toLocaleDateString('fr-FR', { month: 'short' }).replace('.', '') + '</i><b>' + d.getDate() + '</b></span>' +
      '<span class="fx">Férié ' + dansJours(l[0].dans) + '</span>' + (l.length > 1 ? '<span class="plus">+' + (l.length - 1) + '</span>' : '') + '</button>';
  }
  /* mc-34 : icônes en couleur, en relief (dégradés + reflet), comme MASI / Or / Brent. */
  var ICO3D = {
    medocs: '<svg class="ico3d" viewBox="0 0 40 40" aria-hidden="true"><defs><linearGradient id="ic-ma" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#8fc3ff"/><stop offset="1" stop-color="#1747b8"/></linearGradient><linearGradient id="ic-mb" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#ffffff"/><stop offset="1" stop-color="#c9d3e6"/></linearGradient></defs><g transform="rotate(-40 20 20)"><rect x="5" y="13" width="15" height="14" rx="7" fill="url(#ic-ma)"/><rect x="13" y="13" width="7" height="14" fill="url(#ic-ma)"/><rect x="20" y="13" width="15" height="14" rx="7" fill="url(#ic-mb)"/><rect x="20" y="13" width="7" height="14" fill="url(#ic-mb)"/><rect x="8" y="15.5" width="22" height="3" rx="1.5" fill="#fff" opacity=".6"/></g></svg>',
    taches: '<svg class="ico3d" viewBox="0 0 40 40" aria-hidden="true"><defs><linearGradient id="ic-ta" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#d89a5b"/><stop offset="1" stop-color="#7a4518"/></linearGradient><linearGradient id="ic-tb" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#ffffff"/><stop offset="1" stop-color="#e3e8f0"/></linearGradient><linearGradient id="ic-tc" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#e9edf3"/><stop offset="1" stop-color="#8d96a5"/></linearGradient></defs><rect x="7" y="6" width="26" height="31" rx="4" fill="url(#ic-ta)"/><rect x="10" y="10" width="20" height="24" rx="2" fill="url(#ic-tb)"/><rect x="14" y="3.5" width="12" height="6" rx="2.5" fill="url(#ic-tc)"/><path d="M13 16.5l2 2 3.5-4M13 24.5l2 2 3.5-4" fill="none" stroke="#1f9b3b" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"/><path d="M21 17h6M21 25h6" stroke="#9aa6b8" stroke-width="2" stroke-linecap="round"/></svg>',
    qibla: '<svg class="ico3d" viewBox="0 0 40 40" aria-hidden="true"><defs><linearGradient id="ic-qa" x1="0" y1="0" x2="1" y2="0"><stop offset="0" stop-color="#3a3a3a"/><stop offset="1" stop-color="#0b0b0b"/></linearGradient><linearGradient id="ic-qb" x1="0" y1="0" x2="1" y2="0"><stop offset="0" stop-color="#1a1a1a"/><stop offset="1" stop-color="#000"/></linearGradient><linearGradient id="ic-qg" x1="0" y1="0" x2="1" y2="0"><stop offset="0" stop-color="#fff1b0"/><stop offset=".5" stop-color="#e6b43a"/><stop offset="1" stop-color="#9c6a08"/></linearGradient></defs><path d="M20 5 34 11 20 17 6 11Z" fill="#4a4a4a"/><path d="M6 11 20 17V36L6 30Z" fill="url(#ic-qa)"/><path d="M34 11 20 17V36L34 30Z" fill="url(#ic-qb)"/><path d="M6 15.5 20 21.5V24.5L6 18.5Z" fill="url(#ic-qg)"/><path d="M34 15.5 20 21.5V24.5L34 18.5Z" fill="url(#ic-qg)" opacity=".8"/><path d="M25 26.2 29 24.4V31.6L25 33.4Z" fill="#c8962a" opacity=".9"/><path d="M20 5 34 11 20 17 6 11Z" fill="#fff" opacity=".12"/></svg>',
    coran: '<svg class="ico3d" viewBox="0 0 40 40" aria-hidden="true"><defs><linearGradient id="ic-ca" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#3fbf7f"/><stop offset="1" stop-color="#0b5a32"/></linearGradient><linearGradient id="ic-cg" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#fff3b8"/><stop offset="1" stop-color="#c8962a"/></linearGradient></defs><path d="M9 6h21a3 3 0 0 1 3 3v24a3 3 0 0 1-3 3H9z" fill="#f4ead2"/><path d="M7 5h21a3 3 0 0 1 3 3v24a3 3 0 0 1-3 3H7a2 2 0 0 1-2-2V7a2 2 0 0 1 2-2z" fill="url(#ic-ca)"/><rect x="9" y="9" width="18" height="22" rx="2" fill="none" stroke="url(#ic-cg)" stroke-width="1.6"/><path d="M18 13.5l1.6 3.2 3.5.5-2.5 2.5.6 3.5-3.2-1.7-3.2 1.7.6-3.5-2.5-2.5 3.5-.5z" fill="url(#ic-cg)"/><rect x="5" y="5" width="4" height="30" rx="2" fill="#0a4627" opacity=".55"/><path d="M8 7h18" stroke="#fff" stroke-width="1.5" opacity=".35" stroke-linecap="round"/></svg>',
    livres: '<svg class="ico3d" viewBox="0 0 40 40" aria-hidden="true"><defs><linearGradient id="ic-lv1" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#ff9a7a"/><stop offset="1" stop-color="#b3261e"/></linearGradient><linearGradient id="ic-lv2" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#7fd0ff"/><stop offset="1" stop-color="#1f5fa8"/></linearGradient><linearGradient id="ic-lv3" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#ffe27a"/><stop offset="1" stop-color="#c98a12"/></linearGradient></defs><rect x="5" y="9" width="8" height="26" rx="1.5" fill="url(#ic-lv1)"/><rect x="14" y="6" width="8" height="29" rx="1.5" fill="url(#ic-lv2)"/><rect x="24" y="10" width="8" height="25" rx="1.5" fill="url(#ic-lv3)" transform="rotate(-12 28 35)"/><rect x="6.5" y="13" width="5" height="1.6" fill="#fff" opacity=".7"/><rect x="15.5" y="10" width="5" height="1.6" fill="#fff" opacity=".7"/><rect x="3" y="34.5" width="34" height="2.5" rx="1.2" fill="#7a5a2a"/></svg>',
    musique: '<svg class="ico3d" viewBox="0 0 40 40" aria-hidden="true"><defs><linearGradient id="ic-na" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#ff8ad8"/><stop offset=".5" stop-color="#b03ce0"/><stop offset="1" stop-color="#4a1a9e"/></linearGradient></defs><path d="M15 9 33 5V26" fill="none" stroke="url(#ic-na)" stroke-width="4" stroke-linejoin="round"/><path d="M15 9V30" stroke="url(#ic-na)" stroke-width="4"/><path d="M15 9 33 5V11L15 15Z" fill="url(#ic-na)"/><ellipse cx="10.5" cy="30.5" rx="6" ry="4.6" fill="url(#ic-na)" transform="rotate(-18 10.5 30.5)"/><ellipse cx="28.5" cy="26.5" rx="6" ry="4.6" fill="url(#ic-na)" transform="rotate(-18 28.5 26.5)"/><ellipse cx="8.5" cy="28.6" rx="2.4" ry="1.2" fill="#fff" opacity=".6" transform="rotate(-18 8.5 28.6)"/><ellipse cx="26.5" cy="24.6" rx="2.4" ry="1.2" fill="#fff" opacity=".6" transform="rotate(-18 26.5 24.6)"/></svg>',
    radio: '<svg class="ico3d" viewBox="0 0 40 40" aria-hidden="true"><defs><linearGradient id="ic-ra" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#ff9a6b"/><stop offset=".55" stop-color="#e2452b"/><stop offset="1" stop-color="#8f1d12"/></linearGradient><linearGradient id="ic-rb" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#3b3f47"/><stop offset="1" stop-color="#121418"/></linearGradient><radialGradient id="ic-rc" cx=".35" cy=".3" r=".8"><stop offset="0" stop-color="#e8edf5"/><stop offset="1" stop-color="#7d8796"/></radialGradient></defs><path d="M11 12 29 5" stroke="#9aa3b1" stroke-width="2" stroke-linecap="round"/><circle cx="29" cy="5" r="2" fill="#e2452b"/><rect x="4" y="12" width="32" height="23" rx="5" fill="url(#ic-ra)"/><rect x="7" y="15" width="15" height="17" rx="3" fill="url(#ic-rb)"/><g fill="#5b6270"><circle cx="11" cy="19" r="1.2"/><circle cx="15" cy="19" r="1.2"/><circle cx="19" cy="19" r="1.2"/><circle cx="11" cy="23.5" r="1.2"/><circle cx="15" cy="23.5" r="1.2"/><circle cx="19" cy="23.5" r="1.2"/><circle cx="11" cy="28" r="1.2"/><circle cx="15" cy="28" r="1.2"/><circle cx="19" cy="28" r="1.2"/></g><rect x="25" y="16" width="8" height="4" rx="1.2" fill="#ffd36b"/><circle cx="29" cy="27" r="4.2" fill="url(#ic-rc)"/><path d="M6 14.5h28" stroke="#fff" stroke-width="1.4" opacity=".35" stroke-linecap="round"/></svg>',
    videos: '<svg class="ico3d" viewBox="0 0 40 40" aria-hidden="true"><defs><linearGradient id="ic-va" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#7ff0e0"/><stop offset=".5" stop-color="#12a59a"/><stop offset="1" stop-color="#065a63"/></linearGradient><linearGradient id="ic-vb" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#fff"/><stop offset="1" stop-color="#cfe3ea"/></linearGradient></defs><rect x="4" y="8" width="32" height="24" rx="6" fill="url(#ic-va)"/><path d="M7.5 11.5h25" stroke="#fff" stroke-width="1.8" opacity=".5" stroke-linecap="round"/><path d="M16.5 14.2v11.6a1 1 0 0 0 1.5.9l9.6-5.8a1 1 0 0 0 0-1.7L18 13.3a1 1 0 0 0-1.5.9z" fill="url(#ic-vb)"/></svg>',
    cloche: '<svg class="ico3d" viewBox="0 0 40 40" aria-hidden="true"><defs><radialGradient id="ic-ba" cx=".35" cy=".3" r=".9"><stop offset="0" stop-color="#fff4c2"/><stop offset=".45" stop-color="#f0bf3c"/><stop offset="1" stop-color="#946008"/></radialGradient></defs><circle cx="20" cy="34" r="3.6" fill="#a8740f"/><path d="M20 5a2.5 2.5 0 0 1 2.5 2.5v.8C28 9.7 31 14.5 31 20v6l3.5 4h-29L9 26v-6c0-5.5 3-10.3 8.5-11.7v-.8A2.5 2.5 0 0 1 20 5z" fill="url(#ic-ba)"/><path d="M13.5 13.5c1.4-2.3 3.2-3.4 5-3.8" fill="none" stroke="#fff" stroke-width="2" stroke-linecap="round" opacity=".7"/><rect x="5.5" y="29" width="29" height="2.6" rx="1.3" fill="#b9840f"/></svg>'
  };
  function raccourcis() {
    var restant = state.tasks.filter(function (t) { return !t.done; }).length, e = Sons.etat();
    var t = function (arg, ico, nom, extra, aria) {
      return '<button class="tuile' + (e.joue && e.genre === arg ? ' joue' : '') + '" data-act="voir" data-arg="' + arg + '" aria-label="' + (aria || nom) + '">' + ICO3D[ico] + '<span>' + nom + '</span>' + (extra || '') + '</button>';
    };
    return '<nav class="raccourcis" aria-label="Raccourcis">' +
      t('dose', 'medocs', 'Médocs') +
      t('taches', 'taches', 'Tâches', restant ? '<span class="pastille bleue">' + restant + '</span>' : '', 'Mes tâches : ' + restant + ' à faire') +
      t('qibla', 'qibla', 'Qibla', '', 'Direction de la Qibla') +
      t('radio', 'radio', 'Radio', e.joue && e.genre === 'radio' ? '<span class="lect-onde on" aria-label="en cours"><i></i><i></i><i></i></span>' : '', 'Global Economic Radio') +
      t('coran', 'coran', 'Coran') +
      t('musique', 'musique', 'Musique', e.joue && e.genre === 'musique' ? '<span class="lect-onde on" aria-label="en cours"><i></i><i></i><i></i></span>' : '') +
      t('livres', 'livres', 'Livres') +
      t('videos', 'videos', 'Vidéos') +
    '</nav>';
  }
  function entete(p) {
    var n = actifs().length, restant = state.tasks.filter(function (t) { return !t.done; }).length;
    var neufs = (marchesOn() ? avisOuverts().filter(function (a) { return state.seen.avis.indexOf(a.id) < 0; }).length : 0) + journalNeufs();
    var f = ficheFao();
    return '<header>' +
      '<div class="col">' +
        '<div class="ligne-date"><div class="titre voilee">' + fondMeteo() + '<h1 class="date">' + dateDeuxLignes(fromKey(L.dayKey(ui.chosen || new Date()))) + '</h1><div class="hijri">' +
          fromKey(L.dayKey(ui.chosen || new Date())).getFullYear() + ' · ' + (ui.chosen ? 'Heure choisie' : dateHijri(fromKey(today()))) + '</div>' + pastilleFerie() + '</div></div>' + widgetTV() +
      '</div>' +
      '<div class="col droite">' +
        '<div class="rang">' +
          boutonMeteo() +
          '<button class="rond" data-act="panneau" data-arg="avis" aria-expanded="' + (ui.panel === 'avis') + '" aria-label="Notifications et marchés : ' + neufs + ' nouveau">' + ICO3D.cloche + (neufs ? '<span class="pastille rouge">' + (neufs > 99 ? '99+' : neufs) + '</span>' : '') + '</button>' +
        '</div>' +
        caseCours() +
        (marchesOn() && state.show.fao ? '<div class="boite fao"><small>' + esc(f.titre) + '</small><b>' + esc(f.valeur) + ' <span class="' + (/▲/.test(f.variation) ? 'haut' : 'bas') + '">' + esc(f.variation) + '</span></b></div>' : '') +
        casePF() + boutonsMarche() + miniSon() +
      '</div>' +
    '</header>' + raccourcis();
  }
  function lienBC() {
    var q = { reference: 'INDH', acheteur: 'GOUVERNEUR PROVINCIAL DE SEFROU', service: '105-g3h', dateLimiteStart: localValue(new Date()).slice(0, 10), pageSize: '50' };
    return 'https://www.marchespublics.gov.ma/bdc/entreprise/consultation/?' + Object.keys(q).map(function (k) {
      return encodeURIComponent('search_consultation_entreprise[' + k + ']') + '=' + encodeURIComponent(q[k]);
    }).join('&');
  }
  /* Les avis ouverts, avec les liens vers le portail (cloche de l'écran principal et onglet Marchés). */
  function corpsAvis() {
    var o = avisOuverts();
    return (o.length ? o.map(function (a) { return '<div class="avis"><small><b>' + esc(a.type) + '</b> · ' + esc(a.id) + '</small><div>' + esc(a.nom) + '</div><strong>' + esc(a.date) + '</strong></div>'; }).join('') : '<p>Aucun BC ouvert dans ce relevé.</p>') +
      (function () {
        var r = lireCache('bless-avis');
        return r && r.at ? '<small>Marchés vérifiés automatiquement 4 fois par jour · dernière fois ' + dateCourte(L.dayKey(new Date(r.at))) + ' à ' + hhmm(r.at) + '.' + (o.some(function (a) { return a.type === 'Marché'; }) ? '' : ' Aucun marché INDH de Sefrou ouvert.') + '</small>'
          : '<small>Marchés : la première vérification automatique arrive bientôt.</small>';
      })() +
      '<small>Les bons de commande ne peuvent pas être suivis automatiquement : le portail les refuse aux robots. BC relevés le ' + D.releves.avis.vu + '.</small>' +
      '<a class="secondaire" href="' + esc(lienBC()) + '" target="_blank" rel="noopener">Chercher les BC sur le portail</a>' +
      '<a class="secondaire" href="https://www.marchespublics.gov.ma/index.php?page=entreprise.EntrepriseAdvancedSearch&amp;searchAnnCons" target="_blank" rel="noopener">Chercher les marchés</a>' +
      '<small>Le portail est fermé de minuit à 7 h 30.</small>';
  }
  function panneau() {
    if (ui.panel === 'meteo') {
      var l = lieu(), m = Live.meteo.lire(l.cle);
      return '<div class="panneau droit" role="dialog" aria-label="Météo et position"><h2>' + esc(l.nom) + '</h2>' +
        (m ? '<div><b>' + m.t + '°</b> · ' + m.temps + '<br>min ' + m.min + '° · max ' + m.max + '°</div>' : '<div>Météo indisponible pour le moment.</div>') + '<div>' + nomLune(new Date()) + '</div>' +
        '<button class="bleu" data-act="maposition">' + (state.geo ? 'Actualiser ma position' : 'Utiliser ma position') + '</button>' +
        '<form class="rang" data-act="ville"><input id="ville" aria-label="Choisir une ville" placeholder="Ou choisir une ville" maxlength="60" autocomplete="off"><button class="bleu" type="submit">OK</button></form>' +
        (ui.msg ? '<div class="note">' + esc(ui.msg.text) + '</div>' : '') +
        '<small>' + (state.geo ? 'La ville suit ta position, pour la météo et les salats.' : 'Ville choisie à la main.') + '</small>' +
        '<small>Ta position, à 1 km près, sert à Open-Meteo (météo) et BigDataCloud (nom de la ville).</small></div>';
    }
    if (ui.panel === 'ferie') {
      var fl = L.feries(today(), 120, D.releves.feries || []).slice(0, 6);
      return '<div class="panneau droit" role="dialog" aria-label="Jours fériés"><h2>Jours fériés à venir</h2>' +
        fl.map(function (f) {
          var dd = fromKey(f.day);
          return '<div class="ferie-ligne"><b>' + cap(dd.toLocaleDateString('fr-FR', { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' })) + '</b><span>' + esc(f.nom) + ' · ' + dansJours(f.dans) + '</span></div>';
        }).join('') +
        '<small>Les fêtes religieuses (Aïds, Mawlid, nouvel an hégirien) s’ajoutent ici dès que les Habous confirment leur date.</small></div>';
    }
    if (ui.panel === 'avis') return '<div class="panneau droit cloche" role="dialog" aria-label="Notifications et marchés"><div class="cloche-tete">' + ICO3D.cloche + '<h2>Notifications</h2>' + (JOURNAL.length + RETIREES.length ? '<small>' + (JOURNAL.length + RETIREES.length) + '</small>' : '') + '<button class="notif-tout" data-act="panneau" data-arg="avis" aria-label="Fermer la cloche">✕</button>' + '</div>' + corpsJournal() +
      (marchesOn() ? '<h2 class="sep">Sefrou · INDH</h2>' + corpsAvis() : '') + '</div>';
    return '';
  }
  function message(x) {
    var m = ui.msg;
    if (!m || ui.panel === 'meteo') return '';
    var autres = '';
    if (m.autres) {
      autres = L.SLOTS.filter(function (s) {
        return s !== x.slot && L.expected(state.meds, x.day, s).some(function (md) { return !ui.off[md.id] && !L.entryFor(state.entries, md.id, x.day, s); });
      }).map(function (s) { return '<button class="pilule" data-act="forcer" data-arg="' + s + '">Compter pour ' + LE[s] + '</button>'; }).join('');
    }
    return '<div class="note">' + esc(m.text) + '</div>' + (autres ? '<div class="rang centre">' + autres + '</div>' : '');
  }
  /* Les tâches pas encore faites, sous les salats (3 au plus). */
  function tachesMini() {
    var l = state.tasks.filter(function (t) { return !t.done; });
    if (!l.length) return '';
    return '<div class="taches-mini">' + (l.length > 3 ? '<button class="plus" data-act="voir" data-arg="taches">+ ' + (l.length - 3) + ' autre' + (l.length > 4 ? 's' : '') + '</button>' : '') + l.slice(0, 3).map(function (t) {
      return '<div class="tm"><button class="coche" data-act="faite" data-arg="' + t.id + '" aria-label="Marquer comme faite"></button><span>' + esc(t.text) + '</span></div>';
    }).join('') + '</div>';
  }
  /* Une case « Hier soir » tant que le soir d'hier n'est pas noté. */
  function hierSoirVisible() {
    var hier = L.addDays(today(), -1);
    return !ui.chosen && state.firstDay && hier >= state.firstDay && L.hierSoir(state, today()).length ? hier : null;
  }
  function stockBas() {
    var l = actifs().map(function (m) { return [m, L.stock(state, m, new Date())]; }).filter(function (x) { return x[1] && x[1].jours !== null && x[1].jours <= 7; });
    return l.map(function (x) {
      return '<button class="note alerte stock" data-act="voir" data-arg="dose">' + esc(x[0].name) + ' : ' + (x[1].reste ? 'plus que ' + plural(x[1].jours, 'jour') + ' (' + comprimes(x[1].reste) + ')' : 'boîte vide') + '. Pense à racheter.</button>';
    }).join('');
  }
  function bandeAdhan() {
    if (ui.joue) return '<div class="note adhan"><span>Adhan de ' + esc(ui.joue) + '</span><button class="pilule" data-act="stopadhan">■ Arrêter</button></div>';
    if (ui.adhanProp) return '<div class="note adhan"><span>C’est l’heure de ' + esc(ui.adhanProp) + '</span><button class="pilule" data-act="jouer" data-arg="' + esc(ui.adhanProp) + '">▶ Adhan</button></div>';
    return '';
  }
  /* ---------- barre du bas, bandeaux de mise à jour et de sauvegarde ---------- */
  function alerteSante() {
    var n = state.notif;
    return !!((n && n.on && (n.erreur || Date.now() - n.at > 24 * 3600000)) || L.rappelCopie(state, new Date()) !== null || ui.maj);
  }
  function ongletsListe() {
    var T = [['main', 'Aujourd’hui', 'maison'], ['recap', 'Récap', 'barres'], ['infos', 'News', 'journal'], ['marches', 'Finances', 'marches'], ['pluie', 'Pluie', 'pluie'], ['plus', 'Plus', 'points']];
    return marchesOn() ? T : T.filter(function (t) { return t[0] !== 'marches'; });
  }
  function onglets() {
    var T = ongletsListe();
    return '<nav class="onglets' + (T.length > 5 ? ' six' : '') + '" style="grid-template-columns:repeat(' + T.length + ',minmax(0,1fr))" aria-label="Navigation">' + T.map(function (t) {
      return '<button class="onglet' + (ui.view === t[0] ? ' on' : '') + '" data-act="voir" data-arg="' + t[0] + '"' + (ui.view === t[0] ? ' aria-current="page"' : '') + '>' +
        '<span class="ico">' + svg(t[2]) + (t[0] === 'plus' && alerteSante() ? '<span class="point-rouge" aria-label="À regarder"></span>' : '') + '</span><span>' + t[1] + '</span></button>';
    }).join('') + '</nav>';
  }
  function bandeMaj() {
    return ui.maj ? '<button class="note maj" data-act="majapp">Nouvelle version prête · <b>Actualiser</b></button>' : '';
  }
  /* Données disparues : on propose la dernière copie. */
  function bandeRestauration() {
    var c = L.aRestaurer(lireCopies(), state);
    return c ? '<div class="note alerte avec-bouton"><span>Tes données ont disparu. Copie du ' + dateCourte(c.day) + ' : ' + plural(c.meds, 'médicament') + ', ' + plural(c.prises, 'prise') + '.</span><button class="pilule" data-act="restaurerauto">Restaurer cette copie</button></div>' : '';
  }
  function bandeCopie() {
    var j = L.rappelCopie(state, new Date());
    return j === null ? '' : '<div class="note rappel avec-bouton"><span>Pas de copie dans Fichiers depuis ' + plural(j, 'jour') + '.</span><span class="rang centre"><button class="pilule" data-act="voir" data-arg="copie">Envoyer une copie</button><button class="lien" data-act="pluscopie">Plus tard</button></span></div>';
  }
  function vMain() {
    var x = contexte();
    var label, act = 'noter';
    if (!actifs().length) { label = 'Ajoute tes<br>médicaments'; act = 'voir'; }
    else if (!x.prevus.length) label = 'Rien à<br>prendre ici';
    else if (!x.restants.length) label = 'Tout est<br>noté ✓';
    else if (!x.coches.length) label = 'J’ai pris';
    else if (x.coches.length === 1) label = 'J’ai pris<br><span class="nom">' + esc(x.coches[0].name) + '</span>';
    else if (x.coches.length === x.prevus.length) label = 'J’ai pris<br>les ' + x.coches.length;
    else label = 'J’ai pris<br>' + x.coches.length + ' sur ' + x.prevus.length;
    if (x.day < L.dayKey(x.when) && act === 'noter' && x.restants.length) label += '<span class="nom">hier soir</span>';
    var puces = x.prevus.map(function (m) {
      if (L.entryFor(state.entries, m.id, x.day, x.slot)) return '<div class="puce fait">' + esc(m.name) + ' : noté</div>';
      var on = !ui.off[m.id];
      return '<button class="puce' + (on ? ' on' : '') + '" data-act="cocher" data-arg="' + m.id + '" aria-pressed="' + on + '">' + (on ? '✓ ' : '') + esc(m.name) + '</button>';
    }).join('');
    var hier = hierSoirVisible();
    return '<div class="ecran principal avec-onglets">' + fond() + bandeMaj() + entete() + panneau() + bandeCle() + bandeOubli() + bandeSalat() + tachesMini() + bandeAdhan() + bandeRestauration() + stockBas() +
      notePasGarde() + (avertissement ? '<div class="note alerte">' + avertissement + '</div>' : '') +
      '<div class="cases' + (hier ? ' quatre-cases' : '') + '">' + (hier ? carte(hier, 'soir', x.day === hier && x.slot === 'soir', 'Hier soir') : '') +
        L.SLOTS.map(function (s) { var j = ui.chosen ? L.dayKey(ui.chosen) : today(); return carte(j, s, x.day === j && s === x.slot); }).join('') + '</div>' +
      '<div class="zone-message" role="status">' + message(x) + (L.annulable(state, new Date()) ? '<button class="lien annuler-rapide" data-act="annuler">Annuler la dernière prise (' + hhmm(Math.max.apply(null, state.entries.filter(function (e) { return state.lastPress.indexOf(e.id) >= 0; }).map(function (e) { return e.at; }))) + ')</button>' : '') + '</div>' +
      '<div class="rang centre' + (ui.chosen ? ' choisie' : '') + '"><div class="heure" id="horloge">' + hhmm(x.when) + '</div>' +
        '<button class="pilule bord petite" data-act="voir" data-arg="heure">Modifier</button>' +
        (ui.chosen ? '<button class="pilule" data-act="maintenant">Maintenant</button>' : '') + '</div>' +
      '<div class="rang centre">' + puces + '</div>' +
      '<button class="gros" data-act="' + act + '"' + (act === 'voir' ? ' data-arg="dose"' : '') + '>' + label + '</button>' +
    '</div>' + onglets();
  }

  /* ---------- noter ---------- */
  function noter(when, slot, jour) {
    var p = jour ? { day: jour, slot: slot } : (slot ? { day: L.dayKey(when), slot: slot } : (ui.cible || L.placer(state, when, idsCoches())));
    var day = p.day, s = p.slot;
    var prevus = L.expected(state.meds, day, s);
    var ids = prevus.filter(function (m) { return !ui.off[m.id]; }).map(function (m) { return m.id; });
    var r = L.record(state, when, ids, s, day);
    if (!r.added.length) {
      ui.view = 'main'; ui.reessai = null;
      if (!prevus.length) ui.msg = { text: 'Rien n’est prévu ' + LE[s] + '.', autres: true };
      else if (r.duplicates.length) {
        var e = L.entryFor(state.entries, r.duplicates[0], day, s);
        ui.msg = { text: 'Déjà noté à ' + hhmm(e.at) + '. Rien n’a été ajouté.', autres: true };
      } else ui.msg = { text: 'Touche d’abord un médicament.' };
      return render();
    }
    var avant = { entries: state.entries, lastPress: state.lastPress, lastPressAt: state.lastPressAt, firstDay: state.firstDay };
    state.entries = state.entries.concat(r.added);
    state.lastPress = r.added.map(function (e) { return e.id; });
    state.lastPressAt = Date.now();
    if (!state.firstDay || day < state.firstDay) state.firstDay = day;
    /* Jamais de « C'est noté » si l'iPhone n'a pas pu l'écrire. */
    if (!save()) {
      Object.assign(state, avant);
      ui.reessai = { at: when.getTime(), slot: s, jour: day };
      ui.view = 'main'; ui.msg = null;
      return render();
    }
    ui.reessai = null;
    vibrer();
    ui.apres = { n: r.added.length, slot: s, at: when.getTime(), hier: day < L.dayKey(when) };
    ui.chosen = null; ui.cible = null; ui.off = {}; ui.msg = null; ui.view = 'apres';
    render();
  }
  function annuler() {
    var ids = state.lastPress;
    var vises = state.entries.filter(function (e) { return ids.indexOf(e.id) >= 0 && e.day >= L.addDays(today(), -1); });
    ui.view = 'main';
    if (!vises.length) { ui.msg = { text: 'Rien à annuler. Pour corriger, ouvre Historique.' }; return render(); }
    state.entries = state.entries.filter(function (e) { return vises.indexOf(e) < 0; });
    state.lastPress = [];
    save();
    ui.msg = { text: 'Annulé : la prise de ' + hhmm(vises[0].at) + ' est retirée.' };
    render();
  }
  function vApres() {
    var a = ui.apres;
    return '<div class="ecran apres">' + fond('grand') +
      '<div class="ok">✓</div><h1>C’est noté !</h1>' + (a.tape ? '<div class="voilee">avec 3 tapotements au dos</div>' : '') + '<div class="gros-pris voilee">Pris à ' + hhmm(a.at) + '</div><div class="voilee">' + plural(a.n, 'médicament') + ', ' + (a.hier ? 'hier soir' : LE[a.slot]) + '</div><div class="voilee"><em>Un pas de plus.</em></div>' + bandeMaj() + bandeCopie() +
      '<div class="pied"><button class="principalb" data-act="voir" data-arg="main">OK</button><button class="secondaire" data-act="annuler">Annuler (je me suis trompé)</button></div></div>';
  }

  /* ---------- heure ---------- */
  function apercu() {
    var d = new Date(ui.h);
    if (isNaN(d)) return { texte: 'Choisis le jour et l’heure.', bouton: 'Enregistrer', ok: false };
    if (d.getTime() > Date.now() + 60000) return { texte: 'Cette heure n’est pas encore passée.', bouton: 'Enregistrer', ok: false };
    var p = L.placer(state, d, idsCoches());
    return { texte: 'Comptera pour : ' + dateLongue(fromKey(p.day)).toLowerCase() + ', ' + NOM[p.slot].toLowerCase(), bouton: 'Enregistrer à ' + hhmm(d), ok: true, date: d };
  }
  function roue(id, n, val) {
    var crans = '';
    for (var i = 0; i < n; i++) crans += '<button type="button" class="cran' + (i === val ? ' mi' : '') + '" data-act="cran" data-arg="' + id + ':' + i + '">' + pad(i) + '</button>';
    return '<div class="roue" id="roue-' + id + '" role="group" aria-label="' + (id === 'h' ? 'Heures' : 'Minutes') + '">' + crans + '</div>';
  }
  /* Amène l'heure choisie au milieu des deux roues. */
  function calerRoues() {
    [['roue-h', 11], ['roue-m', 14]].forEach(function (x) {
      var r = document.getElementById(x[0]);
      if (r) r.scrollTop = Number(ui.h.slice(x[1], x[1] + 2)) * r.firstElementChild.offsetHeight;
    });
  }
  function majApercu() {
    var a = apercu(), v = document.getElementById('valider');
    document.getElementById('apercu').textContent = a.texte;
    v.textContent = a.bouton;
    v.classList.toggle('grise', !a.ok);
  }
  function roueTourne(r) {
    var n = r.children.length, i = Math.max(0, Math.min(n - 1, Math.round(r.scrollTop / r.firstElementChild.offsetHeight)));
    if (r.children[i].classList.contains('mi')) return;
    var avant = r.querySelector('.mi');
    if (avant) avant.classList.remove('mi');
    r.children[i].classList.add('mi');
    var pos = r.id === 'roue-h' ? 11 : 14;
    ui.h = ui.h.slice(0, pos) + pad(i) + ui.h.slice(pos + 2);
    ui.lastAct = Date.now();
    majApercu();
  }
  function vHeure() {
    var a = apercu(), d = ui.h.slice(0, 10), auj = localValue(new Date()).slice(0, 10), hier = L.addDays(auj, -1);
    function bascule(k, nom) { return '<button class="bascule' + (d === k ? ' on' : '') + '" aria-pressed="' + (d === k) + '" data-act="jourh" data-arg="' + k + '">' + nom + '</button>'; }
    return page('Changer l’heure', 'Exemple : tu l’as pris cette nuit et tu le notes le matin.',
      '<div class="deux">' + bascule(auj, 'Aujourd’hui') + bascule(hier, 'Hier') + '</div>' +
      '<div class="roues">' + roue('h', 24, Number(ui.h.slice(11, 13))) + '<div class="deuxpoints">:</div>' + roue('m', 60, Number(ui.h.slice(14, 16))) + '</div>' +
      (ui.autreJour || (d !== auj && d !== hier)
        ? '<label class="champ">Jour de la prise<input id="quand-jour" type="date" value="' + d + '" max="' + auj + '"></label>'
        : '<button class="lien" data-act="autrejour">Un autre jour</button>') +
      '<div class="encadre">Avant 5 h, ça compte pour hier soir s’il n’est pas noté.<br><b id="apercu">' + a.texte + '</b></div>' +
      '<div class="pied"><button class="principalb' + (a.ok ? '' : ' grise') + '" id="valider" data-act="valider">' + a.bouton + '</button><button class="lien" data-act="voir" data-arg="main">Retour sans changer</button></div>');
  }
  /* Un écran : les écrans de la barre du bas la montrent, les autres ont un bouton Retour. */
  function page(titre, sous, corps) {
    var haut = !!TOP[ui.view];
    return '<div class="ecran' + (haut ? ' avec-onglets' : '') + '">' + fond('bandeau') + '<div><h1>' + titre + '</h1><div class="sous">' + sous + '</div></div>' + (haut ? bandeMaj() : '') + corps + '</div>' + (haut ? onglets() : '');
  }
  function retour() { return TOP[ui.view] ? '' : '<div class="pied"><button class="secondaire" data-act="retour">Retour</button></div>'; }

  /* ---------- récap ---------- */
  function versHistorique() { return '<button class="ligne menu cote-btn" data-act="voir" data-arg="historique"><span class="mi">' + svg('histo') + '</span><span class="mt">Historique<small>Toutes les prises, jour par jour, à corriger si besoin</small></span><b>›</b></button>'; }
  function vRecap() {
    var liste = actifs();
    if (!liste.length) return page('Mon récap', 'Ajoute d’abord un médicament dans « Médocs ».', versHistorique() + retour());
    if (!liste.some(function (m) { return m.id === ui.recapMed; })) ui.recapMed = liste[0].id;
    var r = L.recap(state, ui.recapMed, ui.recapDays, new Date());
    var choix = '<div class="deux">' + [7, 30].map(function (n) { return '<button class="bascule' + (ui.recapDays === n ? ' on' : '') + '" aria-pressed="' + (ui.recapDays === n) + '" data-act="periode" data-arg="' + n + '">' + n + ' jours</button>'; }).join('') + '</div>' +
      (liste.length > 1 ? '<h2>Quel médicament ?</h2>' : '') + '<div class="rang">' + liste.map(function (m) { return '<button class="choix' + (ui.recapMed === m.id ? ' on' : '') + '" aria-pressed="' + (ui.recapMed === m.id) + '" data-act="recapmed" data-arg="' + m.id + '">' + esc(m.name) + '</button>'; }).join('') + '</div>';
    var corps;
    if (!r.days.length) corps = '<div class="boite large">Le récap commence demain : il compte les journées terminées.</div>';
    else {
      var semaine = r.days.slice(-7);
      corps = '<div class="total bilan vie"><b>' + r.taken + ' sur ' + r.expected + '</b><span>prises notées, du ' + dateCourte(r.days[0].day) + ' au ' + dateCourte(r.days[r.days.length - 1].day) + '</span></div>' +
        '<h2>À quelle heure je le prends</h2><table class="t vie"><tr><th></th><th>En moyenne</th><th>Entre</th></tr>' +
        L.SLOTS.map(function (s) { var t = r.slots[s]; return '<tr><th>' + NOM[s] + '</th><td class="moy">' + (t ? t.avg : '—') + '</td><td class="entre">' + (t ? t.min + ' et ' + t.max : '—') + '</td></tr>'; }).join('') + '</table>' +
        '<h2>Jour par jour</h2><table class="t semaine vie"><tr><th></th>' + semaine.map(function (d) { return '<th>' + fromKey(d.day).toLocaleDateString('fr-FR', { weekday: 'narrow' }).toUpperCase() + '</th>'; }).join('') + '</tr>' +
        L.SLOTS.map(function (s) { return '<tr><th>' + NOM[s] + '</th>' + semaine.map(function (d) { return d[s] === false ? '<td class="rate">✗</td>' : '<td>' + (d[s] === true ? '✓' : '·') + '</td>'; }).join('') + '</tr>'; }).join('') + '</table>' +
        '<small>✗ = rien n’a été noté</small>';
    }
    return page('Mon récap', 'Les journées terminées.', versHistorique() + choix + corps +
      (r.days.length ? '<button class="secondaire" data-act="recappdf" data-arg="' + ui.recapMed + '">Récap pour le médecin (PDF)' + (liste.length > 1 ? ' : ' + esc(med(ui.recapMed).name) : '') + '</button>' : '') + retour());
  }

  /* ---------- historique ---------- */
  var MKEY_MASI = 'bless-masi';
  function chargerMasi() {
    if (!FACTEUR || !marchesOn()) return;
    fetch(FACTEUR + 'masi').then(function (r) { return r.json(); }).then(function (r) {
      try { localStorage.setItem(MKEY_MASI, JSON.stringify(r.masi || [])); } catch (e) { /* plein */ }
      if (ui.view === 'historique') render();
    }).catch(function () {});
  }
  function grapheMasi() {
    var d = [];
    try { d = JSON.parse(localStorage.getItem(MKEY_MASI) || '[]'); } catch (e) { d = []; }
    if (d.length < 2) return '<div class="boite large">' + (d.length ? 'Une seule clôture notée (' + d[0].v.toLocaleString('fr-FR') + ' points, le ' + dateCourte(d[0].d) + ').' : 'Pas encore de clôture notée.') + ' Le facteur note la clôture du MASI chaque jour de bourse à 16 h : le graphe se remplit jour après jour.</div>';
    d = d.slice(-90);
    var W = 340, H = 170, g = 34, vs = d.map(function (x) { return x.v; }), mn = Math.min.apply(null, vs), mx = Math.max.apply(null, vs);
    if (mx === mn) { mx += 1; mn -= 1; }
    function X(i) { return g + i * (W - g - 6) / (d.length - 1); }
    function Y(v) { return 10 + (mx - v) * (H - 34) / (mx - mn); }
    var pts = d.map(function (x, i) { return X(i).toFixed(1) + ',' + Y(x.v).toFixed(1); }).join(' ');
    var der = d[d.length - 1], prem = d[0], ev = (der.v - prem.v) / prem.v * 100;
    return '<div class="graphe vie"><svg viewBox="0 0 ' + W + ' ' + H + '" role="img" aria-label="MASI, clôtures du ' + dateCourte(prem.d) + ' au ' + dateCourte(der.d) + '">' +
      [mx, (mx + mn) / 2, mn].map(function (v) { return '<line x1="' + g + '" x2="' + (W - 6) + '" y1="' + Y(v) + '" y2="' + Y(v) + '" class="grille-l"/><text x="' + (g - 4) + '" y="' + (Y(v) + 4) + '" class="axe" text-anchor="end">' + Math.round(v / 100) / 10 + 'k</text>'; }).join('') +
      '<polyline points="' + g + ',' + (H - 24) + ' ' + pts + ' ' + (W - 6) + ',' + (H - 24) + '" class="aire"/>' +
      '<polyline points="' + pts + '" class="courbe"/>' +
      '<circle cx="' + X(d.length - 1) + '" cy="' + Y(der.v) + '" r="4" class="point"/>' +
      '<text x="' + g + '" y="' + (H - 6) + '" class="axe">' + dateCourte(prem.d) + '</text><text x="' + (W - 6) + '" y="' + (H - 6) + '" class="axe" text-anchor="end">' + dateCourte(der.d) + '</text></svg>' +
      '<div class="legende"><b>' + der.v.toLocaleString('fr-FR', { minimumFractionDigits: 2 }) + '</b> pts le ' + dateCourte(der.d) + ' (' + (der.var > 0 ? '+' : '') + String(der.var).replace('.', ',') + ' % ce jour-là) · ' + (ev >= 0 ? '+' : '') + ev.toFixed(1).replace('.', ',') + ' % depuis le ' + dateCourte(prem.d) + '</div></div>';
  }
  function vHistorique() {
    var jours = [], t = today();
    for (var i = 0; i < 30; i++) {
      var k = L.addDays(t, -i);
      if (state.firstDay && k >= state.firstDay) jours.push(k);
    }
    var corps = jours.map(function (k) {
      var lignes = L.SLOTS.map(function (s) {
        var pris = state.entries.filter(function (e) { return e.day === k && e.slot === s; });
        var manque = L.expected(state.meds, k, s).filter(function (m) { return k >= L.since(m) && !L.entryFor(state.entries, m.id, k, s); });
        if (!pris.length && !manque.length) return '';
        return '<div class="moment"><b>' + NOM[s] + '</b><div>' +
          pris.map(function (e) {
            var nom = esc((med(e.medId) || { name: '?' }).name);
            if (ui.edit !== e.id) return '<button class="ligne" data-act="corriger" data-arg="' + esc(e.id) + '"><span>' + nom + '</span><b>' + hhmm(e.at) + '</b></button>';
            return '<div class="edition"><div>' + nom + '</div><div class="rang"><input id="e-h" type="time" value="' + hhmm(e.at) + '" aria-label="Heure"><select id="e-s" aria-label="Case">' +
              L.SLOTS.map(function (x) { return '<option value="' + x + '"' + (x === e.slot ? ' selected' : '') + '>' + NOM[x] + '</option>'; }).join('') + '</select></div>' +
              '<div class="rang"><button class="puce on" data-act="garder" data-arg="' + esc(e.id) + '">Enregistrer</button>' +
              '<button class="puce danger" data-act="supprimer" data-arg="' + esc(e.id) + '">' + (ui.sure === e.id ? 'Oui, supprimer' : 'Supprimer') + '</button></div></div>';
          }).join('') +
          manque.map(function (m) { return '<div class="ligne rien"><span>' + esc(m.name) + '</span><span>rien de noté</span></div>'; }).join('') +
          '</div></div>';
      }).join('');
      return lignes ? '<section><h2>' + dateLongue(fromKey(k)) + '</h2>' + lignes + '</section>' : '';
    }).join('');
    return page('Historique', 'Touche une heure pour la corriger.', (ui.msg ? '<div class="note">' + esc(ui.msg.text) + '</div>' : '') +
      (marchesOn() ? '<button class="secondaire bouton-graphe" data-act="graphemasi" aria-expanded="' + !!ui.masi + '">' + svg('graphe') + ' MASI : ce mois-ci, année par année</button>' + (ui.masi ? grapheMasiAnnee() : '') : '') +
      (corps || '<div class="boite large">Rien pour le moment.</div>') + periodesHistorique() +
      '<div class="essai">Revoir : <button data-act="voir" data-arg="matin">l’ayah du matin</button> · <button data-act="voirduaas">les duaas</button> · <button data-act="voir" data-arg="soir">le mot du soir</button></div>' +
      retour());
  }

  /* ---------- mc-76 : envoyer une copie, avec les documents ----------
     Le fichier est du texte, une ligne par morceau : 1) l'en-tête { bless:'complet', v, chiffre, sel, lignes:[longueurs], docs, photos } ;
     2) les données ; 3) un document ou une photo par ligne. On ne garde donc jamais tout en mémoire d'un coup.
     Avec mot de passe, chaque morceau est chiffré à part (AES-GCM), lié à sa place dans le fichier. */
  function clesDocs() {
    var vus = {}, l = [];
    state.docs.forEach(function (d) { (d.pages || []).forEach(function (p) { if (p.cle && !vus[p.cle]) { vus[p.cle] = 1; l.push(p.cle); } }); });
    return l;
  }
  function enSuite(l, f) { return l.reduce(function (p, x, i) { return p.then(function () { return f(x, i); }); }, Promise.resolve()); }
  function mesurerCopie() {
    var r = { docs: 0, perdus: 0, photos: 0, nPhotos: 0 };
    return enSuite(clesDocs(), function (k) { return Live.docs.lire(k).catch(function () { return null; }).then(function (b) { if (b) r.docs += b.size; else r.perdus++; }); })
      .then(function () { return Live.photos.brutes().catch(function () { return []; }); })
      .then(function (l) { r.nPhotos = l.length; l.forEach(function (x) { r.photos += x.blob.size; }); ui.copieInfos = r; if (ui.view === 'copie') render(); });
  }
  /* Taille du fichier : le texte prend un tiers de plus que les images. */
  function copieTaille() {
    var i = ui.copieInfos; if (!i) return null;
    return JSON.stringify(state).length * (ui.copieMdp ? 1.34 : 1) + ((ui.copieDocs ? i.docs : 0) + (ui.copiePhotos ? i.photos : 0)) * 1.34;
  }
  function copieBouton() {
    if (ui.copiePrep) return 'Préparation…';
    if (ui.fichierPret) return 'Envoyer la copie (' + taillePlace(ui.fichierPret.size) + ')';
    var t = copieTaille();
    return 'Préparer la copie' + (t ? ' (' + taillePlace(t) + ')' : '');
  }
  function vCopie() {
    var i = ui.copieInfos, nd = state.docs.length;
    return page('Envoyer une copie', 'Dans Fichiers, puis iCloud Drive.',
      '<div class="ligne interr"><span>Prises, analyses, réglages<small>toujours inclus</small></span><b class="bien">✓</b></div>' +
      (nd ? interr('copieopt', 'copieDocs', ui.copieDocs, 'Documents médicaux', plural(nd, 'document') + (i ? ' · ' + taillePlace(i.docs) : '')) : '<div class="ligne interr"><span>Documents médicaux<small>aucun pour le moment</small></span></div>') +
      (i && i.nPhotos ? interr('copieopt', 'copiePhotos', ui.copiePhotos, 'Mes photos', plural(i.nPhotos, 'photo') + ' · ' + taillePlace(i.photos)) : '') +
      (i && i.perdus && ui.copieDocs ? '<div class="note alerte">' + plural(i.perdus, 'page') + ' de document introuvable' + (i.perdus > 1 ? 's' : '') + ' sur cet iPhone : pas dans la copie.</div>' : '') +
      '<label class="champ">Mot de passe (conseillé)<input id="cp-mdp" type="password" autocomplete="new-password" placeholder="6 caractères au moins" value="' + esc(ui.copieMdp || '') + '"></label>' +
      '<small>Il n’est gardé nulle part. Si tu le perds, la copie est illisible. Sans mot de passe, celui qui a le fichier peut tout lire.</small>' +
      (ui.msg ? '<div class="note" role="status">' + esc(ui.msg.text) + '</div>' : '') +
      '<button class="principalb" id="cp-ok" data-act="copieenvoi"' + (ui.copiePrep ? ' disabled' : '') + '>' + copieBouton() + '</button>' +
      '<small>Quand le menu de l’iPhone s’ouvre, choisis « Enregistrer dans Fichiers » puis iCloud Drive. Musique, livres et vidéos ne sont pas inclus : trop lourds.</small>' + retour());
  }
  function scelle(k, u8, place) {
    if (!k) return Promise.resolve({ d: b64(u8) });
    var iv = crypto.getRandomValues(new Uint8Array(12));
    return crypto.subtle.encrypt({ name: 'AES-GCM', iv: iv, additionalData: new TextEncoder().encode(place) }, k, u8).then(function (c) { return { iv: b64(iv), d: b64(new Uint8Array(c)) }; });
  }
  function descelle(k, x, place) {
    if (!k) return Promise.resolve(deb64(x.d));
    return crypto.subtle.decrypt({ name: 'AES-GCM', iv: deb64(x.iv), additionalData: new TextEncoder().encode(place) }, k, deb64(x.d)).then(function (b) { return new Uint8Array(b); });
  }
  function octetsDe(blob) { return new Response(blob).arrayBuffer().then(function (b) { return new Uint8Array(b); }); }
  function fabriquerCopie(mdp, avecDocs, avecPhotos) {
    var sel = mdp ? crypto.getRandomValues(new Uint8Array(16)) : null, k = null, morceaux = [], tailles = [], nd = 0, np = 0;
    function ligne(o) { var b = new Blob([JSON.stringify(o) + '\n']); morceaux.push(b); tailles.push(b.size); }
    function piece(genre, cle, blob) {
      return octetsDe(blob).then(function (u) { return scelle(k, u, genre + ':' + cle); }).then(function (s) { s.k = genre; s.c = cle; s.t = blob.type || ''; ligne(s); });
    }
    return (mdp ? cleMdp(mdp, sel) : Promise.resolve(null)).then(function (c) {
      k = c; return scelle(k, new TextEncoder().encode(JSON.stringify(state)), 'etat');
    }).then(function (s) { s.k = 'etat'; ligne(s); return avecDocs ? clesDocs() : []; }).then(function (l) {
      return enSuite(l, function (cle) { return Live.docs.lire(cle).then(function (b) { if (b) { nd++; return piece('doc', cle, b); } }); });
    }).then(function () { return avecPhotos ? Live.photos.brutes() : []; }).then(function (l) {
      return enSuite(l, function (x) { np++; return piece('photo', x.cle, x.blob); });
    }).then(function () {
      var tete = { bless: 'complet', v: 1, le: today(), chiffre: !!mdp, lignes: tailles, docs: nd, photos: np };
      if (sel) tete.sel = b64(sel);
      return new File([JSON.stringify(tete) + '\n'].concat(morceaux), 'bless-' + today() + (mdp ? '-chiffre' : '') + '.json', { type: 'application/json' });
    });
  }
  /* Un toucher prépare et ouvre le partage. Si l'iPhone a trouvé la préparation trop longue, un deuxième toucher l'ouvre. */
  function envoyerCopie() {
    if (ui.copiePrep) return;
    if (ui.fichierPret) return partagerCopie(ui.fichierPret);
    var mdp = ui.copieMdp || '';
    if (mdp && mdp.length < 6) { ui.msg = { text: 'Mot de passe : 6 caractères au moins.' }; return render(); }
    ui.copiePrep = true; ui.msg = null; render();
    fabriquerCopie(mdp, ui.copieDocs, ui.copiePhotos).then(function (f) {
      ui.copiePrep = false;
      if (ui.view !== 'copie') return;
      ui.fichierPret = f; ui.msg = { text: 'Copie prête. Touche « Envoyer la copie ».' }; render();
      if (navigator.canShare && navigator.canShare({ files: [f] })) partagerCopie(f);
    }).catch(function () { ui.copiePrep = false; ui.msg = { text: 'La copie n’a pas pu être préparée. Essaie sans les photos ou sans les documents.' }; if (ui.view === 'copie') render(); });
  }
  function partagerCopie(f) {
    /* Noté « fait » seulement si le partage va au bout. */
    function fait() { state.sauve = { at: Date.now() }; ui.fichierPret = null; ui.copieMdp = ''; save(); ui.msg = { text: 'Copie envoyée.' }; if (ui.view === 'copie' || ui.view === 'main' || ui.view === 'sante') render(); }
    if (navigator.canShare && navigator.canShare({ files: [f] })) { navigator.share({ files: [f] }).then(fait, function () { /* annulé, ou deuxième toucher nécessaire */ }); return; }
    var a = document.createElement('a'); a.href = URL.createObjectURL(f); a.download = f.name; document.body.appendChild(a); a.click(); a.remove(); fait();
  }
  /* ---- relire une copie complète ---- */
  function lireTete(file) {
    return file.slice(0, 1048576).text().then(function (t) {
      var i = t.indexOf('\n'), x = JSON.parse(t.slice(0, i)), pos = new Blob([t.slice(0, i + 1)]).size;
      if (x.v !== 1 || !Array.isArray(x.lignes)) throw new Error('format');
      x.pos = x.lignes.map(function (n) { var p = pos; pos += n; return p; });
      if (pos !== file.size) throw new Error('incomplet');
      x.file = file;
      return x;
    });
  }
  function ligneCopie(x, i) { return x.file.slice(x.pos[i], x.pos[i] + x.lignes[i]).text().then(JSON.parse); }
  function ouvrirComplet(x, mdp) {
    return (x.chiffre ? cleMdp(mdp, deb64(x.sel)) : Promise.resolve(null)).then(function (k) {
      x.k = k;
      return ligneCopie(x, 0).then(function (l) { return descelle(k, l, 'etat'); });
    }).then(function (u) {
      ui.restaurer = verifierSauvegarde(JSON.parse(new TextDecoder().decode(u))); ui.restaurerFichier = x; ui.aDechiffrer = null; ui.msg = null; render();
    }).catch(function () { ui.msg = { text: x.chiffre ? 'Mot de passe faux, ou fichier abîmé.' : 'Ce fichier est abîmé.' }; render(); });
  }
  /* Les documents d'abord ; les données ne changent que si tout est rangé. */
  function restaurerComplet() {
    var x = ui.restaurerFichier, data = ui.restaurer, noms = {}, neufs = [], photosNeuves = [], pris = {};
    ui.restaurer = null; ui.restaurerFichier = null; ui.msg = { text: 'Restauration… ne ferme pas BLESS.' }; render();
    return copieAvant('Avant de restaurer un fichier').then(function () { return x.photos ? Live.photos.brutes() : []; }).then(function (l) {
      l.forEach(function (p) { pris[p.cle] = p.blob.size; });
      return enSuite(x.lignes.slice(1), function (n, i) {
        return ligneCopie(x, i + 1).then(function (o) {
          return descelle(x.k, o, o.k + ':' + o.c).then(function (u) {
            var b = new Blob([u], { type: o.t });
            if (o.k === 'doc') return Live.docs.lire(o.c).then(function (la) {
              if (la && la.size === b.size) return;
              return Live.docs.remettre(o.c, b).then(function () { if (!la) neufs.push(o.c); });
            });
            if (o.k === 'photo' && pris[o.c] !== b.size) return Live.photos.ajouter(b).then(function (p) { noms[o.c] = p.cle; photosNeuves.push(p.cle); });
          });
        });
      });
    }).then(function () {
      var avant = state;
      state = depuis(data);
      ['ordre', 'cachees'].forEach(function (c) { if (Array.isArray(state.photo[c])) state.photo[c] = state.photo[c].map(function (k) { return noms[k] || k; }); });
      if (!save()) { state = avant; throw new Error('place'); }
      return Live.photos.toutes().then(function (p) { mesPhotos = p; }).catch(function () {});
    }).then(function () { ui.msg = { text: 'Sauvegarde restaurée' + (x.docs ? ', avec ' + plural(x.docs, 'page') + ' de documents' : '') + '.' }; render(); }).catch(function () {
      neufs.forEach(function (c) { Live.docs.supprimer(c).catch(function () {}); });
      photosNeuves.forEach(function (c) { Live.photos.supprimer(c).catch(function () {}); });
      pasGarde = false;
      ui.msg = { text: 'Restauration impossible (fichier abîmé ou place insuffisante). Rien n’a été changé.' }; render();
    });
  }
  /* ---------- v2 étape A : copies avant changement (IndexedDB, les 5 dernières) + sauvegarde chiffrée ---------- */
  var APPV = 'v2', COPIESAV = [];
  function copieAvant(raison) {
    var at = Date.now(), k = 'copie:' + at;
    return Sons.garder(k, new Blob([JSON.stringify({ raison: raison, at: at, data: state })], { type: 'application/json' })).then(function () {
      return Sons.cles();
    }).then(function (cl) {
      var l = cl.filter(function (x) { return /^copie:\d+$/.test(x); }).sort();
      return Promise.all(l.slice(0, Math.max(0, l.length - 5)).map(function (x) { return Sons.effacer(x); }));
    }).then(lireCopiesAvant).catch(function () {});
  }
  function lireCopiesAvant() {
    return Sons.cles().then(function (cl) {
      var l = cl.filter(function (x) { return /^copie:\d+$/.test(x); }).sort().reverse();
      return Promise.all(l.map(function (k) { return Sons.lire(k).then(function (b) { return b.text(); }).then(function (t) { var x = JSON.parse(t); return { k: k, at: x.at, raison: x.raison, meds: (x.data.meds || []).length, prises: (x.data.entries || []).length }; }).catch(function () { return null; }); }));
    }).then(function (l) { COPIESAV = l.filter(Boolean); if (ui.view === 'sante') render(); return COPIESAV; }).catch(function () { return []; });
  }
  function b64(u8) { var t = ''; for (var i = 0; i < u8.length; i += 32768) t += String.fromCharCode.apply(null, u8.subarray(i, i + 32768)); return btoa(t); }
  function deb64(t) { var x = atob(t), u = new Uint8Array(x.length); for (var i = 0; i < x.length; i++) u[i] = x.charCodeAt(i); return u; }
  function cleMdp(mdp, sel) {
    return crypto.subtle.importKey('raw', new TextEncoder().encode(mdp), 'PBKDF2', false, ['deriveKey']).then(function (k) {
      return crypto.subtle.deriveKey({ name: 'PBKDF2', salt: sel, iterations: 250000, hash: 'SHA-256' }, k, { name: 'AES-GCM', length: 256 }, false, ['encrypt', 'decrypt']);
    });
  }
  /* Anciennes copies chiffrées (avant mc-76) : toujours lisibles. */
  function dechiffrer(x, mdp) {
    return cleMdp(mdp, deb64(x.sel)).then(function (k) { return crypto.subtle.decrypt({ name: 'AES-GCM', iv: deb64(x.iv) }, k, deb64(x.d)); })
      .then(function (b) { return new TextDecoder().decode(b); });
  }
  function verifierSauvegarde(x) {
    var idOk = /^[\w-]+$/;
    if (!x || !Array.isArray(x.meds) || !Array.isArray(x.entries) || !Array.isArray(x.tasks) ||
        !x.meds.every(function (m) { return idOk.test(m.id) && Array.isArray(m.doses) && m.doses.length; })) throw new Error('format');
    return x;
  }
  function lireSauvegarde(file) {
    ui.restaurerFichier = null; ui.restaurer = null; ui.aDechiffrer = null;
    file.slice(0, 40).text().then(function (d) {
      if (d.indexOf('{"bless":"complet"') === 0) return lireTete(file).then(function (x) {
        if (x.chiffre) { ui.aDechiffrer = x; ui.msg = null; return render(); }
        return ouvrirComplet(x);
      });
      return file.text().then(function (t) {
        var x = JSON.parse(t);
        if (x && x.bless === 'chiffre') { ui.aDechiffrer = x; ui.msg = null; return render(); }
        ui.restaurer = verifierSauvegarde(x); ui.msg = null; render();
      });
    }).catch(function (e) { ui.restaurer = null; ui.msg = { text: e.message === 'incomplet' ? 'Ce fichier est incomplet : la copie n’a pas été envoyée en entier.' : 'Ce fichier n’est pas une sauvegarde de l’app.' }; render(); });
  }

  /* ---------- ma dose ---------- */
  function version(m) {
    var v = m.doses[m.doses.length - 1];
    return { matin: v.matin, midi: v.midi, soir: v.soir };
  }
  function vDose() {
    var liste = actifs();
    if (!liste.some(function (m) { return m.id === ui.doseMed; })) ui.doseMed = liste.length ? liste[0].id : null;
    var m = med(ui.doseMed);
    var corps = '<div class="rang">' + liste.map(function (x) { return '<button class="puce' + (x.id === ui.doseMed ? ' on' : '') + '" data-act="dosemed" data-arg="' + x.id + '">' + esc(x.name) + '</button>'; }).join('') + '</div>' +
      '<form class="rang" data-act="ajoutmed"><input id="nouveau-med" aria-label="Nom du médicament" placeholder="Nom du médicament" maxlength="60" autocomplete="off"><button class="bleu" type="submit">Ajouter</button></form>';
    if (m) {
      var v = version(m), total = v.matin + v.midi + v.soir;
      corps += '<div class="boite large">' + L.SLOTS.map(function (s) {
        return '<div class="moment"><b>' + NOM[s] + '</b><div class="quatre">' + [[0, '0'], [0.5, '½'], [1, '1'], [2, '2']].map(function (c) {
          return '<button class="dose' + (v[s] === c[0] ? ' on' : '') + '" aria-pressed="' + (v[s] === c[0]) + '" data-act="dose" data-arg="' + s + ':' + c[0] + '">' + c[1] + '</button>';
        }).join('') + '</div></div>';
      }).join('') + '</div>' +
      '<div class="total"><span>' + esc(m.name) + ', par jour</span><b>' + (total ? comprimes(total) : 'à choisir') + '</b></div>' +
      (function () {
        var st = L.stock(state, m, new Date());
        return '<h2>Ma boîte</h2><div class="boite large stockbox">' +
          (st ? '<div><b>' + comprimes(st.reste) + '</b> restant' + (st.reste > 1 ? 's' : '') + (st.jours !== null ? ' · environ ' + plural(st.jours, 'jour') : '') + '</div>' : '<div>Combien de comprimés as-tu ? BLESS compte et te prévient 7 jours avant la fin.</div>') +
          '<form class="rang" data-act="stock"><input id="stock-n" type="number" inputmode="decimal" min="0" max="2000" step="0.5" aria-label="Comprimés dans la boîte" placeholder="' + (st ? 'Nouveau total' : 'Nombre de comprimés') + '"><button class="bleu" type="submit">' + (st ? 'Mettre à jour' : 'OK') + '</button></form>' +
          (st ? '<button class="lien" data-act="stockoff">Ne plus compter</button>' : '') + '</div>';
      })() +
      '<button class="lien" data-act="retirer">' + (ui.sure === 'med' ? 'Oui, retirer ' : 'Retirer ') + esc(m.name) + '</button>';
    }
    corps += '<div class="pied"><small>Compte à partir d’aujourd’hui. Les jours passés ne changent pas.</small><button class="principalb" data-act="retour">Enregistrer</button></div>';
    return page('Médocs', 'Mets ce que ton médecin t’a dit.', corps);
  }

  /* ---------- récap pour le médecin : une page à imprimer ou garder en PDF ---------- */
  function demi(x) { return x === 0.5 ? '½' : String(x).replace('.5', '½'); }
  /* PDF : 1) « Préparer le PDF » fabrique le fichier sur l'iPhone ; 2) « Partager le PDF » ouvre la feuille de partage
     (Imprimer, Enregistrer dans Fichiers, Mail…). Deux touchers, car l'iPhone n'ouvre le partage que juste après un toucher. */
  function piedPDF() {
    var p = ui.pdf && ui.pdf.vue === ui.view ? ui.pdf : null, b;
    if (p && p.etat === 'prep') b = '<button class="principalb" disabled>Préparation du PDF…</button><small>Quelques secondes.</small>';
    else if (p && p.etat === 'pret') b = '<button class="principalb" data-act="pdfpartager">' + svg('page') + ' Partager le PDF</button><small>Le PDF est prêt (' + plural(p.pages || 1, 'page') + '). Dans la feuille qui s’ouvre : « Imprimer », ou « Enregistrer dans Fichiers », ou Mail, WhatsApp…</small>' +
      '<button class="lien" data-act="imprimer">Refaire le PDF</button>';
    else b = '<button class="principalb" data-act="imprimer">' + svg('page') + ' Préparer le PDF</button><small>' + (p && p.etat === 'erreur' ? '⚠ Le PDF n’a pas pu être fait. Réessaie ; sinon, fais une capture d’écran.' : 'Ensuite : imprimer, ou l’enregistrer dans Fichiers, ou l’envoyer.') + '</small>';
    return '<div class="pied ecran-seul">' + b + '<button class="secondaire" data-act="retour">Retour</button></div>';
  }
  function preparerPDF() {
    var el = document.querySelector('.medecin'), vue = ui.view;
    if (!el || typeof BlessPDF === 'undefined') { ui.pdf = { vue: vue, etat: 'erreur' }; return render(); }
    var bio = vue === 'bioimprimer', nom = (bio ? 'BLESS-suivi-thyroide-' : 'BLESS-suivi-prises-' + (pdfMeds().length === 1 && actifs().length > 1 ? pdfMeds()[0].name.replace(/[^\p{L}\p{N}]+/gu, '-').replace(/^-|-$/g, '') + '-' : '')) + today() + '.pdf';
    ui.pdf = { vue: vue, etat: 'prep' }; render();
    el = document.querySelector('.medecin');
    BlessPDF.depuis(el, nom, bio ? 'Suivi biologique thyroidien' : 'Suivi des prises', bio ? null : { filigrane: 'BLESS', pied: 'BLESS · Suivi des prises' }).then(function (f) {
      ui.pdf = { vue: vue, etat: 'pret', fichier: f, pages: f.pages };
      if (ui.view === vue) render();
    }).catch(function () { ui.pdf = { vue: vue, etat: 'erreur' }; if (ui.view === vue) render(); });
  }
  /* mc-33 : le récap pour le médecin, mis en page comme un vrai document (feuille blanche, en-tête, anneau de suivi,
     tableau jour par jour en pastilles). Le filigrane « BLESS » et les numéros de page sont ajoutés par pdf.js. */
  function anneau(pc) {
    var r = 30, c = 2 * Math.PI * r, coul = pc >= 90 ? '#0E8A4A' : pc >= 70 ? '#D98A00' : '#C2321F';
    return '<svg class="anneau" viewBox="0 0 76 76" width="76" height="76" role="img" aria-label="' + pc + ' % des prises notées">' +
      '<circle cx="38" cy="38" r="' + r + '" fill="none" stroke="#E6ECF7" stroke-width="9"/>' +
      '<circle cx="38" cy="38" r="' + r + '" fill="none" stroke="' + coul + '" stroke-width="9" stroke-linecap="round" stroke-dasharray="' + (c * pc / 100).toFixed(1) + ' ' + c.toFixed(1) + '" transform="rotate(-90 38 38)"/>' +
      '<text x="38" y="43" text-anchor="middle" font-size="17" font-weight="800" fill="#0B2559">' + pc + '%</text></svg>';
  }
  /* mc-90 : médicaments mis dans le PDF. ui.pdfMeds = null (tous) ou la liste des id choisis. */
  function pdfMeds() {
    var l = actifs(), c = ui.pdfMeds ? l.filter(function (m) { return ui.pdfMeds.indexOf(m.id) >= 0; }) : l;
    return c.length ? c : l;
  }
  function choixPdf() {
    var l = actifs(), c = pdfMeds(), tous = c.length === l.length, gele = ui.pdf && ui.pdf.etat === 'prep' ? ' disabled' : '';
    if (l.length < 2) return '';
    function b(id, nom, on) { return '<button class="choix' + (on ? ' on' : '') + '" aria-pressed="' + on + '" data-act="pdfmed" data-arg="' + id + '"' + gele + '>' + (on ? '✓ ' : '') + esc(nom) + '</button>'; }
    return '<div class="ecran-seul choix-pdf"><b>Médicaments dans ce récap</b><div class="rang">' + b('', 'Tous', tous) + l.map(function (m) { return b(m.id, m.name, !tous && c.indexOf(m) >= 0); }).join('') + '</div><small>Touche un nom pour l’ajouter ou l’enlever.</small></div>';
  }
  function vMedecin() {
    var maintenant = new Date(), liste = pdfMeds(), debut = null, fin = null;
    var blocs = liste.map(function (m) {
      var r = L.recap(state, m.id, 30, maintenant), v = version(m);
      if (!r.days.length) return '';
      if (!debut || r.days[0].day < debut) debut = r.days[0].day;
      if (!fin || r.days[r.days.length - 1].day > fin) fin = r.days[r.days.length - 1].day;
      var pc = Math.round(100 * r.taken / Math.max(1, r.expected)), oublis = r.expected - r.taken;
      var prevus = L.SLOTS.filter(function (s) { return v[s] > 0; });
      return '<section class="r-med">' +
        '<div class="r-med-haut">' + anneau(pc) + '<div class="r-med-titre"><h2>' + esc(m.name) + '</h2>' +
          '<div class="r-doses">' + L.SLOTS.map(function (s) { return '<span class="r-dose' + (v[s] > 0 ? '' : ' zero') + '">' + NOM[s] + ' <b>' + demi(v[s]) + '</b></span>'; }).join('') + '</div>' +
          '<p class="r-chiffres"><b>' + r.taken + '</b> prises notées sur <b>' + r.expected + '</b> prévues · <b>' + oublis + '</b> non notée' + (oublis > 1 ? 's' : '') + ' · du ' + dateCourte(r.days[0].day) + ' au ' + dateCourte(r.days[r.days.length - 1].day) + '</p></div></div>' +
        '<div class="r-heures">' + (prevus.length ? prevus : L.SLOTS).map(function (s) {
          var t = r.slots[s];
          return '<div class="r-heure"><small>' + NOM[s] + '</small><b>' + (t ? t.avg : '—') + '</b><span>' + (t ? 'entre ' + t.min + ' et ' + t.max : 'aucune prise notée') + '</span></div>';
        }).join('') + '</div>' +
        '<table class="r-jours"><tr><th>Jour</th>' + L.SLOTS.map(function (s) { return '<th>' + NOM[s] + '</th>'; }).join('') + '</tr>' + r.days.map(function (d) {
          var jd = fromKey(d.day);
          return '<tr' + (jd.getDay() === 0 || jd.getDay() === 6 ? ' class="we"' : '') + '><th>' + jd.toLocaleDateString('fr-FR', { weekday: 'short' }).replace('.', '') + ' ' + dateCourte(d.day) + '</th>' + L.SLOTS.map(function (s) {
            var e = L.entryFor(state.entries, m.id, d.day, s);
            return '<td>' + (e ? '<span class="r-p r-ok">' + hhmm(e.at) + '</span>' : d[s] === false ? '<span class="r-p r-non">✗</span>' : '<span class="r-p r-vide">·</span>') + '</td>';
          }).join('') + '</tr>';
        }).join('') + '</table></section>';
    }).join('');
    var patient = state.bio && state.bio.nom ? state.bio.nom : '';
    return '<div class="ecran page medecin rapport">' + choixPdf() + '<div class="feuille">' +
      '<div class="r-entete"><img src="img/icone-192.png" alt="" class="r-logo"><div class="r-titres"><small>BLESS · Suivi des médicaments</small><h1>Suivi des prises</h1>' +
        '<p>' + (patient ? 'Patient : <b>' + esc(patient) + '</b> · ' : '') + '30 derniers jours' + (debut ? ' · du ' + dateCourte(debut) + ' au ' + dateCourte(fin) : '') + '</p></div>' +
        '<div class="r-date"><small>Édité le</small><b>' + dateCourte(L.dayKey(maintenant)) + '</b><span>' + maintenant.getFullYear() + '</span></div></div>' +
      (blocs || '<div class="boite large">Pas encore de journée terminée.</div>') +
      '<div class="r-legende"><span><span class="r-p r-ok">08:15</span> prise notée, à cette heure</span><span><span class="r-p r-non">✗</span> rien de noté (pas forcément oublié)</span><span><span class="r-p r-vide">·</span> pas prévu</span></div>' +
      '<p class="r-pied">Heures notées par le patient dans l’app BLESS, sur son iPhone. Ce document n’est pas un avis médical.</p></div>' +
      piedPDF() + '</div>';
  }

  /* ---------- noter avec 3 tapotements au dos de l'iPhone ---------- */
  function vTapotements() {
    if (!state.notif || !state.notif.on) return page('3 tapotements', 'Active d’abord les notifications (bouton œil).', retour());
    return page('3 tapotements', 'Noter une prise sans ouvrir BLESS, même la nuit.',
      '<ol class="etapes">' +
      '<li>Copie ton lien personnel :<div class="lienperso">' + esc(lienPrise()) + '</div><button class="principalb" data-act="copier">Copier le lien</button></li>' +
      '<li>Ouvre l’app <b>Raccourcis</b> → <b>+</b> → <b>Ajouter une action</b> → cherche <b>« Obtenir le contenu de l’URL »</b>.</li>' +
      '<li>Touche <b>URL</b> et colle le lien.</li>' +
      '<li>Pour sentir que c’est enregistré : ajoute <b>« Si »</b> → <b>Contenu de l’URL</b> <b>contient</b> <b>noté</b>. Dedans : <b>« Répéter »</b> 3 fois, avec <b>« Faire vibrer l’appareil »</b> puis <b>« Attendre »</b> 1 seconde. 3 vibrations = enregistré. Aucune vibration = rien n’est noté.</li>' +
      '<li>Nomme le raccourci <b>J’ai pris</b>, puis touche <b>OK</b>.</li>' +
      '<li>Ouvre <b>Réglages</b> → <b>Accessibilité</b> → <b>Toucher</b> → <b>Toucher le dos</b> → <b>Toucher 3 fois</b> → choisis <b>J’ai pris</b>.</li>' +
      '</ol>' +
      (ui.msg ? '<div class="note">' + esc(ui.msg.text) + '</div>' : '') +
      '<small>La prise est notée à l’heure des tapotements, pour tous tes médicaments prévus à ce moment. BLESS t’envoie aussitôt une notification « Prise notée ». Touche-la pour voir la prise et l’annuler si c’était une erreur. Ce lien est à toi seul : ne le partage pas.</small>' + retour());
  }

  /* ---------- Coran et Musique (mc-33) ----------
     Coran : des passages choisis dans le Coran (texte arabe + traduction française de Hamidullah), ou collés à la main,
     et des récitations importées (fichiers son). Musique : des morceaux importés. Tout reste sur l'iPhone.
     Le texte du Coran (coran/coran.json, 114 sourates, 6 236 versets) n'est lu qu'à l'ouverture de l'écran Coran. */
  var CORAN = null, coranEnCours = false;
  function coranCharger() {
    if (CORAN || coranEnCours) return;
    coranEnCours = true;
    fetch('coran/coran.json').then(function (r) { if (!r.ok) throw new Error(r.status); return r.json(); }).then(function (d) {
      CORAN = d; coranEnCours = false;
      if (/^(coran|passage|tartil\w*)$/.test(ui.view)) render();
    }).catch(function () { coranEnCours = false; ui.coranErreur = true; if (/^(coran|passage|tartil\w*)$/.test(ui.view)) render(); });
  }
  function nomSourate(s) { var c = CORAN && CORAN[s - 1]; return c ? s + '. ' + c[1] + ' · ' + c[0] : 'Sourate ' + s; }
  function titrePassage(p) {
    if (p.texte != null) return p.titre || 'Mon passage';
    var c = CORAN && CORAN[p.s - 1], n = c ? c[3].length : 0;
    return (c ? c[1] + ' (' + c[2] + ')' : 'Sourate ' + p.s) + ' · ' + (p.a === 1 && p.b === n ? 'sourate entière' : p.a === p.b ? 'verset ' + p.a : 'versets ' + p.a + ' à ' + p.b);
  }
  function chiffresArabes(n) { return String(n).replace(/\d/g, function (d) { return '٠١٢٣٤٥٦٧٨٩'[d]; }); }
  function mesSons(g) { return (state.sons || []).filter(function (x) { return x.genre === g; }); }
  function minSec(t) { t = Math.max(0, Math.round(t || 0)); return Math.floor(t / 60) + ':' + ('0' + t % 60).slice(-2); }
  function taillePlace(o) { return o >= 1073741824 ? (o / 1073741824).toFixed(1).replace('.', ',') + ' Go' : o >= 1048576 ? (o / 1048576).toFixed(o >= 10485760 ? 0 : 1).replace('.', ',') + ' Mo' : Math.max(1, Math.round(o / 1024)) + ' Ko'; }
  Sons.nommer(function (id) {
    var x = (state.sons || []).filter(function (y) { return y.id === id; })[0];
    return x ? { nom: x.nom, artiste: x.artiste || '', image: pochetteSon(x.id) } : null;
  });
  /* mc-36 : pochettes (morceaux et albums), gardées dans la mémoire de BLESS sous « pochette:<id> ». */
  var POCH = {}, pochAttente = null;
  function pochetteSon(id) {
    if (POCH[id] !== undefined) return POCH[id];
    POCH[id] = '';
    Sons.lire('pochette:' + id).then(function (b) {
      var s = b ? null : sonId(id);
      if (!b && !(s && s.imgUrl)) return;
      POCH[id] = b ? URL.createObjectURL(b) : s.imgUrl;
      if (!pochAttente) pochAttente = setTimeout(function () { pochAttente = null; var a = document.activeElement; if (/^(main|musique|album|coran)$/.test(ui.view) && !(a && /INPUT|TEXTAREA|SELECT/.test(a.tagName))) render(); }, 60);
    }).catch(function () {});
    return '';
  }
  function poserPochette(id, img) {
    return Sons.reduire(img).then(function (b) {
      if (!b) throw new Error('image');
      return Sons.garder('pochette:' + id, b).then(function () { if (POCH[id]) URL.revokeObjectURL(POCH[id]); POCH[id] = URL.createObjectURL(b); });
    });
  }
  /* mc-57 : l’image du morceau ouvert, cherchée toute seule s'il n'en a pas. Seuls le titre et l'artiste partent. x.img = 'morceau' | 'artiste' | 'rien'. */
  var IMG = { id: null, echec: {} };
  function imageChercher(x) {
    if (IMG.id || x.img || x.genre !== 'musique' || navigator.onLine === false || Date.now() - (IMG.echec[x.id] || 0) < 600000) return;
    IMG.id = x.id;
    Sons.lire('pochette:' + x.id).then(function (b) {
      if (b) { x.img = 'perso'; save(); return; }   /* il a déjà une image : on n'y touche jamais */
      return Paroles.image(x).then(function (r) {
        var y = sonId(x.id); if (!y) return;
        if (!r) { y.img = 'rien'; save(); return; }
        return fetch(r.url).then(function (rep) { if (!rep.ok) throw new Error('image'); return rep.blob(); }).then(function (b) {
          return Sons.lire('pochette:' + y.id).then(function (deja) { if (!deja && sonId(y.id)) return poserPochette(y.id, b); });
        }).catch(function () {   /* l'image ne se laisse pas enregistrer : on la montre depuis chez Apple, si elle s'affiche bien */
          return new Promise(function (oui, non) { var im = new Image(); im.onload = oui; im.onerror = non; im.src = r.url; }).then(function () {
            var z = sonId(x.id); if (z && !POCH[z.id]) { z.imgUrl = r.url; POCH[z.id] = r.url; }
          });
        }).then(function () {
          y = sonId(x.id); if (!y) return;
          y.img = r.sorte;
          if (r.sorte === 'morceau' && !y.titre) { y.nom = y.titre = r.titre.slice(0, 80); y.artiste = r.artiste.slice(0, 60); }
          save();
        });
      });
    }).catch(function () { IMG.echec[x.id] = Date.now(); }).then(function () {
      IMG.id = null;
      var a = document.activeElement; if (/^(main|musique|album)$/.test(ui.view) && !(a && /INPUT|TEXTAREA|SELECT/.test(a.tagName) && a.type !== 'range')) render();
    });
  }
  /* Reconnaître la sourate d'une récitation d'après son nom ou son titre (ex. « 001.mp3 », « Sourate Al-Baqara », « سورة الكهف »). */
  function simple(t) { return String(t || '').normalize('NFD').replace(/[\u0300-\u036f\u064b-\u065f\u0670\u06d6-\u06ed\u08f0-\u08f2]/g, '').toLowerCase().replace(/\b(al|an|ar|as|at|ad|adh|az|ash|ath)[- ]/g, '').replace(/[^a-z0-9\u0621-\u064a]+/g, ''); }
  function devinerSourate(x) {
    if (!CORAN) return undefined;
    var txt = [x.titre, x.nomFichier, x.nom].filter(Boolean).join(' '), best = 0, bl = 0;
    var sans = simple(txt.replace(/سورة|sourate|surah|surat|sura/gi, ''));
    CORAN.forEach(function (c, i) {
      [simple(c[1]), simple(c[0]).replace(/^ال/, '')].forEach(function (n) { if (n.length >= 3 && sans.indexOf(n) >= 0 && n.length > bl) { best = i + 1; bl = n.length; } });
    });
    if (best) return best;
    /* orthographes voisines (Fatiha / Fatihah, Yaseen / Yasin) : on compare les consonnes, mot par mot */
    var sq = function (w) { return simple(w).replace(/[aeiouyh]/g, '').replace(/(.)\1+/g, '$1'); };
    var mots = txt.replace(/سورة|sourate|surah|surat|sura/gi, ' ').replace(/\b(al|an|ar|as|at|ad|adh|az|ash|ath)[- ]/gi, '').split(/[^A-Za-z']+/).filter(Boolean).map(sq);
    var dit = /سورة|sourate|surah|surat|sura/i.test(txt);   /* noms très courts (Ya-Sin, Ta-Ha) : seulement si le mot « sourate » est là */
    CORAN.forEach(function (c, i) { var k = sq(c[1].replace(/^[A-Za-z]{1,3}-/, '')); if (!best && (k.length >= 3 || (dit && k.length === 2)) && mots.indexOf(k) >= 0) best = i + 1; });
    if (best) return best;
    var m = /(?:^|[^\d])(\d{1,3})(?:[^\d]|$)/.exec(x.nomFichier || x.nom || '');
    return m && +m[1] >= 1 && +m[1] <= 114 ? +m[1] : 0;
  }
  /* ---------- mc-49 : reconnaître tout seul les versets d'une récitation (versets.js + facteur). x.versets = [[seconde, sourate, verset], …] ---------- */
  var VER = { file: [], id: null, txt: '', montre: '' };
  /* mc-72 : petites icônes au trait (album, paroles, plein écran). */
  var TRAITS = { chrono: '<circle cx="12" cy="13" r="8"/><path d="M12 9v4l2.5 2M9.5 2h5"/>',
    expand: '<path d="M8 3H3v5M16 3h5v5M8 21H3v-5M16 21h5v-5"/>', liste: '<path d="M4 6h16M4 12h16M4 18h10"/>', change: '<path d="M4 7h13l-3-3M20 17H7l3 3"/>',
    image: '<rect x="3" y="4" width="18" height="16" rx="3"/><circle cx="9" cy="10" r="2"/><path d="m21 16-5-5-8 9"/>', crayon: '<path d="M4 20h4L19 9l-4-4L4 16z"/>',
    corbeille: '<path d="M4 7h16M9 7V4h6v3M6 7l1 13h10l1-13"/>', croix: '<path d="M6 6l12 12M18 6 6 18"/>', points: '<path stroke-width="3.4" d="M5 12h.01M12 12h.01M19 12h.01"/>' };
  function trait(k) { return '<svg viewBox="0 0 24 24" width="18" height="18" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">' + TRAITS[k] + '</svg>'; }
  function boutonPlein(quoi, id) { return '<button class="ico-b" data-act="pleinson" data-arg="' + quoi + ':' + esc(id) + '" aria-label="Plein écran">' + trait('expand') + '</button>'; }
  function sonId(id) { return (state.sons || []).filter(function (s) { return s.id === id; })[0]; }
  function versetsRendre() {
    var a = document.activeElement;
    if (ui.view === 'coran' && !(a && /INPUT|TEXTAREA|SELECT/.test(a.tagName))) render();
  }
  function versetsLancer(id) {
    if (!FACTEUR || !accesPF() || VER.id === id || VER.file.indexOf(id) >= 0) return;
    var x = sonId(id); if (x) delete x.versetsErr;
    VER.file.push(id); versetsSuivant();
  }
  function versetsSuivant() {
    if (VER.id || !VER.file.length) return;
    var x = sonId(VER.file.shift()), cleTxt, verrou = null;
    if (!x) return versetsSuivant();
    VER.id = x.id; VER.txt = 'Préparation du son…'; cleTxt = 'versets:' + x.id; versetsRendre();
    try { if (navigator.wakeLock) navigator.wakeLock.request('screen').then(function (v) { if (VER.id === x.id) verrou = v; else v.release(); }).catch(function () {}); } catch (e) { /* ancien iPhone */ }
    coranCharger();
    var coran = CORAN ? Promise.resolve(CORAN) : fetch('coran/coran.json').then(function (r) { return r.json(); });
    Promise.all([coran, Sons.lire(x.id), Sons.lire(cleTxt).catch(function () { return null; })]).then(function (l) {
      if (!l[1]) { var e = new Error('absent'); e.code = 'absent'; throw e; }
      return Versets.reconnaitre({ blob: l[1], duree: x.duree || 0, coran: l[0], cache: l[2] || {},
        envoyer: versetsEnvoyer, garder: function (c) { Sons.garder(cleTxt, c).catch(function () {}); },
        progres: function (n, tot) { VER.txt = 'Reconnaissance des versets… ' + Math.round(100 * n / tot) + ' %'; var p = document.getElementById('vp-' + x.id); if (p) p.textContent = VER.txt; } });
    }).then(function (v) {
      var y = sonId(x.id);
      if (y) { y.versets = v; delete y.versetsErr; save(); }
      Sons.effacer(cleTxt).catch(function () {});
    }).catch(function (e) {
      var y = sonId(x.id), c = e && e.code; if (!y) return;
      y.versetsErr = c === 'quota' ? 'Quota gratuit du jour atteint. Reprends demain : ce qui est fait est gardé.' : c === 403 ? 'Relie d’abord cet appareil (Réglages).' :
        c === 'long' ? 'Récitation trop longue dans ce format : importe-la en MP3 ou M4A.' : c === 'reseau' ? 'Pas de réponse d’internet. Ce qui est fait est gardé.' : c === 503 || c === 404 ? 'La reconnaissance n’est pas disponible pour le moment.' : 'Ce son n’a pas pu être analysé.';
      save();
    }).then(function () { if (verrou) verrou.release().catch(function () {}); VER.id = null; VER.montre = ''; versetsRendre(); versetsSuivant(); });
  }
  function versetsEnvoyer(b64, musique) {
    var a = accesPF();
    return fetch(FACTEUR + 'versets?id=' + encodeURIComponent(a.id) + '&cle=' + encodeURIComponent(a.cle) + (musique ? '&langue=auto' : ''), { method: 'POST', body: b64 }).then(function (r) {
      if (r.ok) return r.json().then(function (d) { if (!d || !Array.isArray(d.m) || (musique && !d.auto)) { var e = new Error('réponse'); e.code = 404; e.definitif = true; throw e; } return d.m; });
      return r.json().catch(function () { return {}; }).then(function (d) {
        var e = new Error(d.erreur || r.status); e.code = d.erreur === 'quota' ? 'quota' : r.status >= 500 && r.status !== 503 ? 'reseau' : r.status; e.definitif = [403, 404, 413, 429, 503].indexOf(r.status) >= 0; throw e;
      });
    }, function () { var e = new Error('réseau'); e.code = 'reseau'; throw e; });
  }
  function versetsLigne(x) {
    if (VER.id === x.id) return '<span class="versets-etat" id="vp-' + esc(x.id) + '" role="status">' + esc(VER.txt) + '</span><small class="versets-aide">Garde BLESS ouverte jusqu’à la fin.</small>';
    if (VER.file.indexOf(x.id) >= 0) return '<span class="versets-etat">Versets : en attente…</span>';
    if (x.versets) {
      var l = Versets.passages(x.versets);
      if (!l.length) return '<span class="versets-etat">Aucun verset reconnu.</span><button class="puce" data-act="versets" data-arg="' + esc(x.id) + '">↻ Réessayer</button>';
      return l.map(function (p) { var c = CORAN && CORAN[p.s - 1]; return '<button class="puce verte" data-act="sourateVoir" data-arg="' + p.s + '">📖 ' + (c ? esc(c[1]) : 'Sourate') + ' ' + p.s + ':' + p.a + (p.b > p.a ? '-' + p.b : '') + '</button>'; }).join('') + boutonPlein('coran', x.id);
    }
    if (!FACTEUR || !accesPF()) return '';
    return (x.versetsErr ? '<span class="versets-etat">' + esc(x.versetsErr) + '</span>' : '') + '<button class="puce" data-act="versets" data-arg="' + esc(x.id) + '">' + (x.versetsErr ? '↻ Reprendre' : '🔎 Reconnaître les versets') + '</button>';
  }
  /* ---------- mc-53 : les paroles des morceaux (paroles.js). x.par = 'ok' | 'titre' | 'choisi' | 'doute' | 'inconnu' | 'instru' ; les textes sont dans IndexedDB « paroles:<id> ». ---------- */
  var PAR = { file: [], id: null, txt: '', lu: {}, montre: '', recal: {}, note: {} };
  function parolesRendre() {
    var a = document.activeElement;
    if (/^(musique|album)$/.test(ui.view) && !(a && /INPUT|TEXTAREA|SELECT/.test(a.tagName))) render();
  }
  function parolesLancer(ids) {
    ids.forEach(function (id) { if (PAR.id !== id && PAR.file.indexOf(id) < 0) PAR.file.push(id); });
    parolesSuivant();
  }
  function parolesSuivant() {
    if (PAR.id || !PAR.file.length) return;
    if (VER.id) { setTimeout(parolesSuivant, 4000); return; }   /* un seul gros travail à la fois */
    var x = sonId(PAR.file.shift()), verrou = null;
    if (!x) return parolesSuivant();
    PAR.id = x.id; PAR.txt = 'Recherche…'; delete x.parErr; parolesRendre();
    try { if (navigator.wakeLock) navigator.wakeLock.request('screen').then(function (v) { if (PAR.id === x.id) verrou = v; else v.release(); }).catch(function () {}); } catch (e) { /* ancien iPhone */ }
    var recal = PAR.recal[x.id]; delete PAR.recal[x.id]; delete PAR.note[x.id];
    Sons.lire(x.id).catch(function () { return null; }).then(function (blob) {
      var o = { son: x, blob: blob, envoyer: FACTEUR && accesPF() ? function (b) { return versetsEnvoyer(b, true); } : null,
        progres: function (t) { PAR.txt = t; [].forEach.call(document.querySelectorAll('.par-prog'), function (e) { e.textContent = t; }); } };
      return recal ? parolesRecaler(x, o) : Paroles.trouver(o);
    }).then(function (r) {
      var y = sonId(x.id); if (!y || recal) return;
      return Sons.garder('paroles:' + y.id, r).then(function () { PAR.lu[y.id] = r; y.par = r.etat; if (r.sansEcoute === 'quota') y.parErr = 'Quota gratuit du jour atteint : non vérifié à l’écoute.'; save(); });
    }).catch(function (e) {
      var y = sonId(x.id); if (!y) return;
      y.parErr = e && e.code === 'reseau' ? 'Pas de réponse d’internet.' : 'La base de paroles ne répond pas. Réessaie plus tard.'; save();
      if (e && e.code === 'reseau') PAR.file = [];
    }).then(function () { if (verrou) verrou.release().catch(function () {}); PAR.id = null; PAR.montre = ''; parolesRendre(); parolesSuivant(); });
  }
  /* mc-82 : le texte est déjà là, on ne refait que son calage. Un échec ne touche à rien. */
  function parolesRecaler(x, o) {
    var r = PAR.lu[x.id], f = r && r.choix[r.i];
    if (!f || !f.lignes || !o.envoyer || !o.blob) { PAR.note[x.id] = 'Pas possible à l’écoute. Touche la ligne que tu entends.'; return; }
    return Paroles.recaler(o, f).then(function (c) {
      if (PAR.lu[x.id] !== r || r.choix[r.i] !== f) return;
      if (!c) { PAR.note[x.id] = 'Pas réussi à l’écoute. Touche la ligne que tu entends.'; return; }
      f.cal = r.cal = c; r.decal = r.main = 0; PAR.note[x.id] = 'Recalé à l’écoute. Vérifie sur la musique.';
      return Sons.garder('paroles:' + x.id, r);
    }).catch(function (e) {
      PAR.note[x.id] = e && e.code === 'quota' ? 'Quota gratuit du jour atteint. Touche la ligne que tu entends.' : e && e.code === 'reseau' ? 'Pas de réponse d’internet. Touche la ligne que tu entends.' : 'Pas réussi à l’écoute. Touche la ligne que tu entends.';
    });
  }
  function parolesNonCalees(r, f) { return !!f.lignes && !r.cal && !r.decal && !r.main; }
  function parolesCalage(x, r, f, t) {
    var n = Paroles.actuelle(f.lignes, t, r), id = esc(x.id); PAR.montre = String(n);
    return '<b>Touche la ligne que tu entends maintenant</b><div class="par-lignes">' + f.lignes.map(function (l, i) {
        return l[1] ? '<button data-act="parolescaler" data-arg="' + id + ':' + i + '" data-l="' + i + '" dir="auto"' + (i === n ? ' class="on"' : '') + '>' + esc(l[1]) + '</button>' : '';
      }).join('') + '</div><div class="par-deux"><button class="puce" data-act="parolesdecaler" data-arg="' + id + ':-0.5" aria-label="Paroles une demi-seconde plus tôt">− Plus tôt</button><button class="puce" data-act="parolesdecaler" data-arg="' + id + ':0.5" aria-label="Paroles une demi-seconde plus tard">+ Plus tard</button></div>' +
      (FACTEUR && accesPF() ? '<button class="puce" data-act="parolesrecaler" data-arg="' + id + '">↻ Recaler tout seul, à l’écoute</button>' : '') +
      '<small id="par-note" role="status">' + esc(PAR.note[x.id] || '') + '</small>';
  }
  /* Montre la ligne en cours dans la liste, sans faire bouger la page. */
  function parolesVoir() {
    var z = document.querySelector('.par-lignes'), on = z && z.querySelector('.on'); if (!z) return;
    z.setAttribute('data-vu', '1'); if (on) z.scrollTop = on.offsetTop - z.offsetTop - (z.clientHeight - on.offsetHeight) / 2;
  }
  function parolesRegler(id, note) {
    var r = PAR.lu[id]; PAR.note[id] = note;
    parolesMaj(Sons.etat()); parolesVoir(); var n = document.getElementById('par-note'); if (n) n.textContent = note;
    Sons.garder('paroles:' + id, r).catch(function () { var n = document.getElementById('par-note'); if (n) n.textContent = 'Le réglage n’a pas pu être gardé.'; });
  }
  function parolesALire(x) { return !!x && /^(ok|titre|choisi)$/.test(x.par || ''); }
  /* Le texte gardé d'un morceau, lu une fois puis gardé en mémoire vive. */
  function parolesLues(x) {
    if (PAR.lu[x.id]) return PAR.lu[x.id];
    if (PAR.lu[x.id] === undefined) {
      PAR.lu[x.id] = null;
      Sons.lire('paroles:' + x.id).then(function (r) { if (r) { PAR.lu[x.id] = r; } else if (x.par) { delete x.par; save(); } parolesRendre(); }).catch(function () { delete PAR.lu[x.id]; });
    }
    return null;
  }
  /* mc-55 : la recherche ne concerne que le morceau ouvert dans le lecteur. */
  function parolesBouton(x) {
    return '<div class="par-un"><button class="puce compacte par-bouton" data-act="paroles" data-arg="' + esc(x.id) + '">' + (x.parErr ? '↻ Réessayer' : '🔎 Trouver les paroles') + '</button>' +
      (x.parErr ? '<small>' + esc(x.parErr) + '</small>' : '') + '</div>';
  }
  /* L'état, sous chaque morceau de la liste. */
  function parolesLigne(x, cadre) {
    if (!cadre && Sons.etat().id === x.id && !parolesALire(x)) return '';   /* morceau ouvert : la case sous le lecteur le dit déjà */
    var id = esc(x.id), etat = function (t) { return '<span class="versets-etat">' + t + '</span>'; }, puce = function (act, t, c) { return '<button class="puce' + (c || '') + '" data-act="' + act + '" data-arg="' + id + '">' + t + '</button>'; }, h = '',
      lien = function (t, b) { return '<button class="par-lien" data-act="paroleschoix" data-arg="' + id + '"><i></i>' + t + ' · <b>' + b + ' ›</b></button>'; };
    if (PAR.id === x.id) h = '<span class="versets-etat par-prog" role="status">' + esc(PAR.txt) + '</span>';
    else if (PAR.file.indexOf(x.id) >= 0) h = etat('Paroles : en attente…');
    else if (ui.parChoix === x.id && (cadre || Sons.etat().id !== x.id)) h = parolesChoix(x);
    else if (x.par === 'ok' || x.par === 'choisi') h = puce('paroleslire', '✓ Paroles', ' verte');
    else if (x.par === 'titre') h = puce('paroleslire', 'Paroles') + etat(x.parErr ? esc(x.parErr) : 'Trouvées par le titre, non vérifiées à l’écoute.');
    else if (x.par === 'doute') h = lien('Paroles à vérifier', 'Choisir');
    else if (x.par === 'instru') h = etat('Morceau sans paroles.');
    else if (x.par === 'inconnu') h = lien('Paroles introuvables', 'Écrire le titre');
    else if (x.parErr) h = etat(esc(x.parErr)) + puce('paroles', '↻ Réessayer');
    return h ? '<div class="sourate-liens par-ligne">' + h + '</div>' : '';
  }
  /* Choisir une autre version, ou corriger le titre et l'artiste. */
  function parolesChoix(x) {
    var r = parolesLues(x), id = esc(x.id), l = (r && r.choix) || [], p0 = Paroles._.pistes(x)[0] || {};
    return '<div class="par-choix">' + (l.length ? '<b>Quelle chanson est-ce ?</b>' + l.map(function (f, i) {
        var debut = String(f.texte || '').split('\n').filter(Boolean)[0] || '';
        return '<button class="par-version" data-act="parolesprendre" data-arg="' + id + ':' + i + '"><b dir="auto">' + esc(f.titre) + '</b><small><span dir="auto">' + esc(f.artiste) + '</span> · ' + minSec(f.duree) + (f.lignes ? ' · suit la musique' : '') + '</small><small dir="auto">' + esc(debut.slice(0, 60)) + '</small></button>';
      }).join('') : '') +
      '<form class="par-form" data-act="parolescorriger"><b>' + (l.length ? 'Aucune ? Écris le titre et l’artiste' : 'Écris le titre et l’artiste') + '</b><input id="par-titre" maxlength="80" autocomplete="off" aria-label="Titre" placeholder="Titre" value="' + esc(p0.titre || x.titre || x.nom || '') + '"><input id="par-artiste" maxlength="60" autocomplete="off" aria-label="Artiste" placeholder="Artiste" value="' + esc(x.artiste || p0.artiste || '') + '"><button class="bleu" type="submit">Chercher</button></form>' +
      '<div class="par-outils">' + (parolesALire(x) ? '<button class="puce danger" data-act="parolesoublier" data-arg="' + id + '">Retirer ces paroles</button>' : '') + '<button class="puce" data-act="paroleschoix" data-arg="">Fermer</button></div></div>';
  }
  /* La case « Paroles », sous le lecteur. */
  function parolesCadre() {
    var e = Sons.etat(), x = e.genre === 'musique' && sonId(e.id), id = x && esc(x.id);
    if (!x || PAR.id === x.id || PAR.file.indexOf(x.id) >= 0) return x ? '<div class="boite large paroles"><b>Paroles</b><span class="versets-etat' + (PAR.id === x.id ? ' par-prog' : '') + '">' + esc(PAR.id === x.id ? PAR.txt : 'En attente…') + '</span><small>Garde BLESS ouverte jusqu’à la fin.</small></div>' : '';
    if (!parolesALire(x)) return !x.par ? parolesBouton(x) : ui.parChoix === x.id ? '<div class="boite large paroles">' + parolesLigne(x, true) + '</div>' : '<div class="paroles mince">' + parolesLigne(x, true) + '</div>';
    var r = parolesLues(x), f = r && r.choix[r.i];
    if (!f) return '';
    var cale = !!f.lignes && ui.parCaler === x.id;
    return '<div class="boite large paroles"><div class="par-tete"><b>Paroles</b><span class="par-etat' + (x.par === 'titre' ? '' : ' sure') + '">' + (x.par === 'ok' ? '✓ Vérifiées' : x.par === 'choisi' ? '✓ Choisies' : 'Non vérifiées') + '</span><span class="par-icos">' +
      (f.lignes ? '<button class="ico-b' + (cale ? ' on' : '') + '" data-act="paroleschrono" data-arg="' + id + '" aria-expanded="' + cale + '" aria-label="Caler les paroles sur la musique">' + trait('chrono') + '</button>' : '') +
      (f.lignes ? '<button class="ico-b' + (ui.parTout ? ' on' : '') + '" data-act="parolesvue" aria-pressed="' + !!ui.parTout + '" aria-label="Tout le texte">' + trait('liste') + '</button>' : '') +
      '<button class="ico-b' + (ui.parChoix === x.id ? ' on' : '') + '" data-act="paroleschoix" data-arg="' + id + '" aria-expanded="' + (ui.parChoix === x.id) + '" aria-label="Pas la bonne chanson ?">' + trait('change') + '</button>' + boutonPlein('musique', x.id) + '</span></div>' +
      (ui.parChoix === x.id ? parolesChoix(x) : '') +
      (parolesNonCalees(r, f) && !cale ? '<button class="par-lien" data-act="paroleschrono" data-arg="' + id + '"><i></i>Pas encore calées sur la musique · <b>Caler ›</b></button>' : '') +
      '<div id="par-texte"' + (cale ? ' class="caler"' : ui.parTout ? ' class="tout"' : '') + '>' + (cale ? parolesCalage(x, r, f, e.t) : parolesTexte(r, f, e.t)) + '</div>' + '</div>';
  }
  function parolesTexte(r, f, t) {
    PAR.montre = f.lignes && !ui.parTout ? String(Paroles.actuelle(f.lignes, t, r)) : 'tout';
    if (PAR.montre === 'tout') return String(f.texte || '').split('\n').map(function (l) { return l.trim() ? '<p dir="auto">' + esc(l) + '</p>' : '<br>'; }).join('');
    var n = +PAR.montre, h = '';
    for (var i = n - 1; i <= n + 2; i++) { var l = f.lignes[i]; h += '<p dir="auto"' + (i === n ? ' class="on"' : '') + '>' + (l ? esc(l[1]) || '♪' : i === n ? '♪' : '&nbsp;') + '</p>'; }
    return h;
  }
  function parolesMaj(e) {
    var d = document.getElementById('par-texte'), cale = ui.parCaler === e.id; if (!d || (ui.parTout && !cale) || e.genre !== 'musique') return;
    var r = PAR.lu[e.id], f = r && r.choix[r.i]; if (!f || !f.lignes) return;
    var n = String(Paroles.actuelle(f.lignes, e.t, r));
    if (cale) {
      if (n !== PAR.montre) { PAR.montre = n; [].forEach.call(d.querySelectorAll('[data-l]'), function (b) { b.classList.toggle('on', b.getAttribute('data-l') === n); }); }
      if (d.querySelector('.par-lignes:not([data-vu])')) parolesVoir();
      return;
    }
    if (n !== PAR.montre) d.innerHTML = parolesTexte(r, f, e.t);
  }
  /* Le verset en cours, sous le lecteur. */
  function versetCadre() {
    var e = Sons.etat(), x = e.genre === 'coran' && sonId(e.id);
    if (!x || !x.versets || !Versets.passages(x.versets).length) return '';
    return '<div class="boite large verset-direct" id="verset-direct">' + versetTexte(Versets.actuel(x.versets, e.t)) + '</div>';
  }
  function versetTexte(v) {
    VER.montre = v ? v[1] + ':' + v[2] : '-';
    var c = v && CORAN && CORAN[v[1] - 1], w = c && c[3][v[2] - 1];
    if (!w) return '<small>Le verset récité s’affichera ici.</small>';
    return '<small><b>' + esc(c[1]) + ' · ' + c[0] + '</b> · verset ' + v[2] + boutonPlein('coran', Sons.etat().id) + '</small><p class="ar" dir="rtl" lang="ar" style="font-size:' + (state.coranTaille || 26) + 'px">' + esc(w[0]) + ' <span class="num">﴿' + chiffresArabes(v[2]) + '﴾</span></p>' +
      (state.coranFr !== false ? '<p class="fr">' + esc(w[1]) + '</p>' : '') + '<small class="versets-aide">Reconnu automatiquement : une erreur est possible.</small>';
  }
  function versetMaj(e) {
    var d = document.getElementById('verset-direct'); if (!d || e.genre !== 'coran') return;
    var x = sonId(e.id), v = x && Versets.actuel(x.versets, e.t), k = v ? v[1] + ':' + v[2] : '-';
    if (k !== VER.montre) d.innerHTML = versetTexte(v);
  }
  Sons.regler(state.lecture || {});
  Sons.ecouter(function (quoi) {
    if (quoi === 'temps') return majLecteur();
    pleinMaj();
    /* Un seul son à la fois : un morceau ou une radio démarre, le livre lu s'arrête (sa place est gardée). */
    if (Sons.etat().joue) { if (Livres.cache()) Livres.fermer(); else if ((Voix.etat() || {}).joue) Voix.pause(); }
    if (quoi === 'absent') { ui.msg = { text: 'Ce morceau n’est plus sur l’iPhone : retire-le de la liste.' }; }
    if (quoi === 'coupe') { ui.msg = { text: 'L’iPhone n’a pas encore rendu le son (appel, autre app). Touche Lecture encore une fois.' }; }
    if (quoi === 'erreur') {
      var ef = Sons.etat().flux, es = ef && RADIO.source(ef.src);
      ui.msg = { text: ef ? (ef.direct ? 'Le direct de ' + (es ? es.nom : 'cette radio') + ' ne répond pas pour le moment. Réessaie, ou ouvre son site officiel (fiche de la radio).' : 'Cet épisode ne se lit pas pour le moment (pas d’internet ?).') : 'Ce fichier ne peut pas être lu par l’iPhone (format non pris en charge ?).' };
    }
    var a = document.activeElement;
    if (a && /INPUT|TEXTAREA|SELECT/.test(a.tagName) && a.type !== 'range') return majLecteur();
    if (/^(main|coran|musique|album|radio|radiosrc)$/.test(ui.view)) render();
  });
  /* ---------- mc-72 : plein écran, le verset récité ou les paroles ---------- */
  var PLEIN = null;
  function pleinOuvrir(genre, id) {
    var x = sonId(id); if (!x) return;
    pleinFermer();
    if (genre === 'coran') coranCharger();
    if (Sons.etat().id !== id) ACT.sonlancer(id);
    var el = document.createElement('div');
    el.id = 'plein-son'; el.className = genre; el.setAttribute('role', 'dialog'); el.setAttribute('aria-modal', 'true'); el.setAttribute('aria-label', genre === 'coran' ? 'Coran en plein écran' : 'Paroles en plein écran');
    el.innerHTML = '<span class="pls-fond" aria-hidden="true"></span><div class="pls-haut"></div><div class="pls-corps"></div>' +
      '<div class="pls-bas"><input type="range" min="0" max="1000" value="0" aria-label="Position dans le morceau"><div class="pls-cmd"></div><small class="pls-eveil" hidden>L’iPhone refuse de garder l’écran allumé.</small></div>';
    PLEIN = { el: el, genre: genre, id: id, haut: '', corps: '', cmd: '', ligne: -2 };
    var ra = el.querySelector('input');
    ra.addEventListener('change', function () { Sons.avancer(+ra.value / 1000); ra.blur(); });
    el.addEventListener('click', function () { EVEIL.pause = 0; eveilMaj(); });
    document.body.appendChild(el); document.documentElement.classList.add('plein-ouvert');
    eveilMaj(); pleinMaj(); var c = el.querySelector('[data-act="pleinfermer"]'); if (c) c.focus({ preventScroll: true });
  }
  function pleinFermer() { if (!PLEIN) return; PLEIN.el.remove(); PLEIN = null; document.documentElement.classList.remove('plein-ouvert'); eveilMaj(); }
  /* mc-75 : écran gardé allumé tant que le plein écran est ouvert. En pause depuis 10 min : l'iPhone peut se mettre en veille.
     L'iPhone retire ce droit quand on quitte l'app : il est redemandé au retour et à chaque toucher. */
  var EVEIL = { v: null, attente: false, pause: 0, minut: 0 }, EVEIL_PAUSE = 6e5;
  function eveilVoulu() { return !!PLEIN && !document.hidden && (!EVEIL.pause || Date.now() - EVEIL.pause < EVEIL_PAUSE); }
  function eveilNote(refus) { var b = PLEIN && PLEIN.el.querySelector('.pls-eveil'); if (b) b.hidden = !refus; }
  function eveilMaj() {
    if (!PLEIN || Sons.etat().joue) { EVEIL.pause = 0; clearTimeout(EVEIL.minut); EVEIL.minut = 0; }
    else if (!EVEIL.pause) { EVEIL.pause = Date.now(); EVEIL.minut = setTimeout(eveilMaj, EVEIL_PAUSE + 50); }
    if (!eveilVoulu()) { var v = EVEIL.v; EVEIL.v = null; if (v) v.release().catch(function () {}); return; }
    if (EVEIL.v || EVEIL.attente) return;
    if (!navigator.wakeLock) return eveilNote(true);
    EVEIL.attente = true;
    navigator.wakeLock.request('screen').then(function (v) {
      EVEIL.attente = false;
      if (!eveilVoulu()) return v.release();
      EVEIL.v = v; eveilNote(false);
      v.addEventListener('release', function () { if (EVEIL.v === v) EVEIL.v = null; });
    }).catch(function () { EVEIL.attente = false; if (!document.hidden) eveilNote(true); });
  }
  document.addEventListener('visibilitychange', eveilMaj);
  function pleinMaj() {
    if (!PLEIN) return;
    var P = PLEIN, e = Sons.etat();
    if (e.id && e.genre !== P.genre || !e.id && P.vu) return pleinFermer();
    if (e.id) { P.vu = true; P.id = e.id; }
    var x = sonId(P.id); if (!x) return pleinFermer();
    var q = function (c) { return P.el.querySelector(c); }, poser = function (cle, sel, h) { if (P[cle] === h) return false; P[cle] = h; q(sel).innerHTML = h; return true; };
    var fermer = '<button class="ico-b" data-act="pleinfermer" aria-label="Fermer le plein écran">' + trait('croix') + '</button>', titre, sous, outils = '', corps, suivi = -1;
    if (P.genre === 'coran') {
      var v = Versets.actuel(x.versets, e.t), reconnu = x.versets && Versets.passages(x.versets).length, c = CORAN && (v ? CORAN[v[1] - 1] : !reconnu && x.sourate ? CORAN[x.sourate - 1] : null), t = Math.round((state.coranTaille || 26) * (v ? 1.6 : 1.15)), fr = state.coranFr !== false;
      titre = c ? c[1] + ' · ' + c[0] : x.nom; sous = v ? 'Verset ' + v[2] : c ? 'Fais défiler le texte' : x.artiste || 'Récitation';
      outils = '<button class="ico-b" data-act="corantaille" data-arg="-2" aria-label="Texte plus petit">A−</button><button class="ico-b" data-act="corantaille" data-arg="2" aria-label="Texte plus grand">A+</button>';
      var un = function (w, n) { return '<div class="pls-v"><p class="ar" dir="rtl" lang="ar" style="font-size:' + t + 'px">' + esc(w[0]) + ' <span class="num">﴿' + chiffresArabes(n) + '﴾</span></p>' + (fr ? '<p class="fr">' + esc(w[1]) + '</p>' : '') + '</div>'; };
      if (v && c && c[3][v[2] - 1]) corps = un(c[3][v[2] - 1], v[2]) + '<small class="pls-note">Reconnu automatiquement : une erreur est possible.</small>';
      else if (c) corps = c[3].map(function (w, i) { return un(w, i + 1); }).join('');
      else corps = '<p class="pls-rien">' + (reconnu ? 'Le verset récité s’affichera ici.' : ui.coranErreur ? 'Le texte du Coran n’a pas pu être lu.' : 'Lecture du Coran…') + '</p>';
    } else {
      var r = parolesALire(x) && parolesLues(x), f = r && r.choix[r.i], img = pochetteSon(x.id);
      titre = x.nom; sous = x.artiste || 'Musique';
      if (P.img !== img) { P.img = img; q('.pls-fond').style.backgroundImage = img ? 'url("' + img + '")' : ''; }
      if (f && f.lignes) { suivi = Paroles.actuelle(f.lignes, e.t, r); corps = f.lignes.map(function (l) { return '<p dir="auto">' + (esc(l[1]) || '♪') + '</p>'; }).join(''); }
      else corps = f ? '<div class="pls-libre">' + String(f.texte || '').split('\n').map(function (l) { return l.trim() ? '<p dir="auto">' + esc(l) + '</p>' : '<br>'; }).join('') + '</div>' : '<p class="pls-rien">Pas de paroles pour ce morceau.</p>';
    }
    poser('haut', '.pls-haut', (P.genre === 'musique' && P.img ? '<img src="' + P.img + '" alt="">' : '') + '<div><b dir="auto">' + esc(titre) + '</b><small dir="auto">' + esc(sous) + '</small></div>' + outils + fermer);
    var z = q('.pls-corps');
    if (poser('corps', '.pls-corps', corps)) { z.scrollTop = 0; P.ligne = -2; }
    if (suivi !== P.ligne && P.genre === 'musique') {
      P.ligne = suivi;
      Array.prototype.forEach.call(z.children, function (p, i) { p.classList.toggle('on', i === suivi); });
      var on = z.children[Math.max(0, suivi)];
      if (on && suivi > -1) z.scrollTo({ top: on.offsetTop - (z.clientHeight - on.offsetHeight) / 2, behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth' });
    }
    poser('cmd', '.pls-cmd', '<button data-act="sonprec" aria-label="Précédent">' + LB.prec + '</button><button class="grand" data-act="' + (e.joue ? 'sonpause' : 'sonjouer') + '" aria-label="' + (e.joue ? 'Pause' : 'Lecture') + '">' + (e.joue ? LB.pause : LB.jouer) + '</button><button data-act="sonsuiv" aria-label="Suivant">' + LB.suiv + '</button>');
    var ra = q('input'); if (document.activeElement !== ra) ra.value = e.d ? Math.round(1000 * e.t / e.d) : 0;
    if (P.joue !== e.joue) { P.joue = e.joue; eveilMaj(); }
  }
  document.addEventListener('keydown', function (ev) { if (PLEIN && ev.key === 'Escape') pleinFermer(); });
  /* Le temps qui avance : on touche seulement la barre du lecteur (pas tout l'écran). */
  function majLecteur() {
    var e = Sons.etat(), t = document.getElementById('lect-t'), r = document.getElementById('lect-r');
    if (t) t.textContent = minSec(e.t) + ' / ' + minSec(e.d);
    if (r && document.activeElement !== r) r.value = e.d ? Math.round(1000 * e.t / e.d) : 0;
    versetMaj(e); parolesMaj(e); miniTemps(e); pleinMaj();
  }
  /* ---------- mc-58 : petit lecteur dans le vide d'Aujourd'hui ---------- */
  /* Ce qui joue (ou est en pause) : un livre lu à voix haute et rangé, ou un son (musique, récitation, radio, podcast). */
  function miniEtat() {
    var v = window.Livres && Livres.cache() && Voix.etat(), e = Sons.etat(), l, x, s, f = e.flux;
    if (v && (l = (state.livres || []).filter(function (y) { return y.id === v.id; })[0])) {
      return { g: 'livre', joue: v.joue, nom: l.titre, sous: !v.joue && v.info ? v.info : 'Livre', img: couvLivre(l.id), signe: '📚', fond: 'linear-gradient(135deg,#6b4423,#c08a4a)',
        pct: l.pct || 0, a: l.type === 'pdf' && l.pos ? 'page ' + l.pos : (l.pct || 0) + ' %', b: l.type === 'pdf' && l.total ? 'sur ' + l.total : 'lu' };
    }
    if (!e.id) return null;
    if (f) {
      s = RADIO.source(f.src) || { sigle: '·', c1: '#333', c2: '#555' };
      return { g: 'radio', joue: e.joue, nom: f.nom, sous: f.direct ? 'Radio' : 'Podcast', img: f.image || '', signe: s.sigle, fond: 'linear-gradient(135deg,' + s.c1 + ',' + s.c2 + ')',
        direct: !!f.direct, attente: e.attente, pct: e.d ? 100 * e.t / e.d : 0, a: minSec(e.t), b: minSec(e.d) };
    }
    x = sonId(e.id) || { nom: '…' };
    var c = e.genre === 'coran';
    if (!c && x.id && !x.img && !pochetteSon(x.id)) imageChercher(x);
    return { g: c ? 'coran' : 'musique', joue: e.joue, nom: x.nom, sous: c ? 'Récitation' : x.artiste || 'Musique', img: x.id ? pochetteSon(x.id) : '', signe: c ? '📖' : '♫',
      fond: c ? 'linear-gradient(135deg,#0b6b45,#0e9f6e)' : 'linear-gradient(135deg,#ff8a3d,#b5179e 55%,#3a0ca3)', pct: e.d ? 100 * e.t / e.d : 0, a: minSec(e.t), b: minSec(e.d) };
  }
  function miniCorps() {
    var m = miniEtat(); if (!m) return '';
    var fond = m.img ? 'background-image:url(&quot;' + esc(m.img) + '&quot;)' : 'background:' + m.fond;
    return '<span class="mini-fond" style="' + fond + '" aria-hidden="true"></span>' +
      '<button class="mini-haut" data-act="miniouvrir" data-arg="' + m.g + '" aria-label="Ouvrir : ' + esc(m.nom) + '"><span class="mini-img' + (m.signe.length > 3 ? ' long' : '') + '" style="' + fond + '" aria-hidden="true">' + (m.img ? '' : esc(m.signe)) + '</span>' +
        '<span class="mini-txt"><b dir="auto">' + esc(m.nom) + '</b><small dir="auto">' + esc(m.sous) + '</small></span></button>' +
      '<button class="mini-x" data-act="ministop" aria-label="Arrêter">✕</button>' +
      (m.direct ? '<div class="mini-direct"><i' + (m.joue ? '' : ' class="off"') + '></i>' + (!m.joue ? 'En pause' : m.attente ? 'Connexion…' : 'EN DIRECT') + '</div>'
        : '<div class="mini-temps"><div><i id="mini-p" style="width:' + m.pct.toFixed(1) + '%"></i></div><small><span id="mini-a">' + esc(m.a) + '</span><span id="mini-b">' + esc(m.b) + '</span></small></div>') +
      '<div class="mini-b"><button data-act="miniprec" aria-label="' + (m.g === 'livre' ? 'Phrase précédente' : 'Précédent') + '">' + LB.prec + '</button><button class="grand" data-act="minijouer" aria-label="' + (m.joue ? 'Pause' : 'Lecture') + '">' + (m.joue ? LB.pause : LB.jouer) + '</button>' +
        '<button data-act="minisuiv" aria-label="' + (m.g === 'livre' ? 'Phrase suivante' : 'Suivant') + '">' + LB.suiv + '</button></div>';
  }
  function miniSon() { var h = miniCorps(); return h ? '<div class="mini-son" id="mini-son" role="region" aria-label="Petit lecteur">' + h + '</div>' : ''; }
  function miniTemps(e) {
    var p = document.getElementById('mini-p'); if (!p || (window.Livres && Livres.cache())) return;
    p.style.width = (e.d ? 100 * e.t / e.d : 0).toFixed(1) + '%';
    document.getElementById('mini-a').textContent = minSec(e.t); document.getElementById('mini-b').textContent = minSec(e.d);
  }
  /* Livre rangé : la case suit la voix sans redessiner tout l'écran. */
  function miniMaj() {
    var d = document.getElementById('mini-son'); if (!d || !Livres.cache()) return;
    var h = miniCorps(); if (h && d._h !== h) { d._h = h; d.innerHTML = h; }
  }
  Voix.ecouter(miniMaj);
  /* ---------- mc-61 : corriger le nom (musique et Coran) et choisir la photo ---------- */
  var NOMFICHE = { id: null, t: '', a: '', etat: '', l: [], i: -1, n: 0 };
  function nomCadre(x) {
    if (!x.id || NOMFICHE.id !== x.id) return '';
    var c = x.genre === 'coran', ph = '';
    if (NOMFICHE.etat === 'cherche') ph = '<span class="versets-etat">Recherche de la photo…</span>';
    else if (NOMFICHE.etat === 'reseau') ph = '<span class="versets-etat">Nom enregistré. La recherche de photo n’a pas répondu : réessaie dans une minute.</span>';
    else if (NOMFICHE.etat === 'vide') ph = '<span class="versets-etat">Nom enregistré. Aucune photo trouvée' + (NOMFICHE.a ? '' : ' : ajoute ' + (c ? 'le récitateur' : 'l’artiste')) + '. Tu peux mettre la tienne avec le bouton image du lecteur.</span>';
    else if (NOMFICHE.etat === 'photo') ph = '<span class="versets-etat">Cette photo n’a pas pu être chargée. Essaie une autre.</span>';
    if (NOMFICHE.l.length) ph += '<b>Touche la bonne photo</b><div class="nm-p">' + NOMFICHE.l.map(function (p, i) { return '<button type="button" class="' + (NOMFICHE.i === i ? 'on' : '') + '" data-act="nomphoto" data-arg="' + i + '" aria-label="Photo ' + (i + 1) + ' : ' + esc(p.titre + ', ' + p.artiste) + '"><img src="' + esc(p.url.replace('/600x600bb.', '/200x200bb.')) + '" alt=""></button>'; }).join('') + '</div>';
    return '<form class="boite large nm" data-act="nomenreg"><b>Modifier le nom</b>' +
      '<label>' + (c ? 'Titre ou sourate' : 'Titre') + '<input id="nm-t" maxlength="80" autocomplete="off" dir="auto" value="' + esc(NOMFICHE.t) + '"></label>' +
      '<label>' + (c ? 'Récitateur' : 'Artiste') + '<input id="nm-a" maxlength="60" autocomplete="off" dir="auto" value="' + esc(NOMFICHE.a) + '"></label>' +
      '<button class="bleu" type="submit">Enregistrer et chercher la photo</button>' + ph +
      '<div class="nm-b">' + (pochetteSon(x.id) ? '<button type="button" class="puce" data-act="nomsans">Aucune photo</button>' : '') + '<button type="button" class="puce" data-act="nomson" data-arg="">Fermer</button></div>' +
      '<small class="versets-aide">Le titre et ' + (c ? 'le récitateur' : 'l’artiste') + ' sont envoyés à Apple pour trouver la photo. Jamais le fichier.</small></form>';
  }
  /* Met la photo i. L'ancienne n'est remplacée qu'une fois la nouvelle chargée. */
  function nomPoser(i) {
    var x = sonId(NOMFICHE.id), p = NOMFICHE.l[i], n = NOMFICHE.n; if (!x || !p) return Promise.resolve();
    var id = x.id;
    function encore() { return n === NOMFICHE.n && NOMFICHE.id === id && sonId(id); }
    return fetch(p.url).then(function (r) { if (!r.ok) throw new Error('image'); return r.blob(); }).then(function (b) {
      if (!encore()) return;
      return poserPochette(id, b).then(function () { var y = sonId(id); if (y) delete y.imgUrl; return true; });
    }).catch(function () {   /* pas enregistrable : montrée depuis chez Apple */
      return new Promise(function (oui, non) { var im = new Image(); im.onload = oui; im.onerror = non; im.src = p.url; }).then(function () {
        if (!encore()) return;
        return Sons.effacer('pochette:' + id).then(function () { var y = sonId(id); if (y) { y.imgUrl = p.url; POCH[id] = p.url; } return true; });
      });
    }).then(function (ok) {
      var y = sonId(id); if (!ok || !y) return;
      y.img = 'choisi'; save();
      if (NOMFICHE.id === id) { NOMFICHE.i = i; NOMFICHE.etat = ''; }
    }).catch(function () { if (n === NOMFICHE.n) NOMFICHE.etat = 'photo'; }).then(function () { if (/^(coran|musique|album)$/.test(ui.view) && !/^nm-/.test((document.activeElement || {}).id)) render(); });
  }
  /* ---------- mc-62 : minuteur de sommeil, pour tous les sons (musique, Coran, radio, voix des livres) ----------
     Écran verrouillé, l'iPhone endort les horloges des pages web : on vérifie donc aussi à chaque avancée du son lui-même. */
  var MIN = { fin: 0, min: 0, vu: '', amis: [] };
  function minTexte() { if (Sons.etat().finPiste) return 'À la fin'; if (!MIN.fin) return ''; var m = Math.max(1, Math.ceil((MIN.fin - Date.now()) / 60000)); return m < 60 ? m + ' min' : Math.floor(m / 60) + ' h ' + ('0' + m % 60).slice(-2); }
  function minDire() { MIN.vu = minTexte(); MIN.amis.forEach(function (f) { try { f(MIN.vu); } catch (e) { /* écran fermé */ } }); }
  function minRegler(m) { m = Math.max(0, +m || 0); Sons.finPiste(false); MIN.min = m; MIN.fin = m ? Date.now() + m * 60000 : 0; minDire(); }
  function minVerif() {
    if (MIN.fin && Date.now() >= MIN.fin) {
      MIN.fin = MIN.min = 0; ui.minOuvert = false;
      if (Sons.etat().joue) Sons.pause();
      if ((Voix.etat() || {}).joue) Voix.pause();
      minDire(); if (/^(main|coran|musique|album|radio)$/.test(ui.view) && !/^(INPUT|TEXTAREA|SELECT)$/.test((document.activeElement || {}).tagName)) render();
      return;
    }
    var t = minTexte(); if (t === MIN.vu) return;
    minDire(); var b = document.getElementById('min-t'); if (b) { b.textContent = t || 'Minuteur'; b.parentNode.classList.toggle('on', !!t); }
  }
  setInterval(minVerif, 5000);
  document.addEventListener('timeupdate', minVerif, true);
  document.addEventListener('visibilitychange', minVerif);
  window.Minuteur = { texte: minTexte, regler: function (m) { minRegler(m); }, ecouter: function (f) { MIN.amis.push(f); } };
  function minBouton() {
    var t = minTexte();
    return '<button data-act="minouvrir" class="' + (t ? 'on' : '') + '" aria-label="Minuteur de sommeil' + (t ? ', ' + t : '') + '" aria-expanded="' + !!ui.minOuvert + '"><svg viewBox="0 0 24 24" width="17" height="17" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><path d="M20.5 14.5A8.5 8.5 0 1 1 9.5 3.5a7 7 0 0 0 11 11z"/></svg><span id="min-t">' + (t || 'Minuteur') + '</span></button>';
  }
  function minCadre(g) {
    if (!ui.minOuvert) return '';
    var fp = Sons.etat().finPiste;
    return '<div class="boite large mn"><b>Arrêter le son dans…</b><div class="mn-g">' + [[15, '15 min'], [30, '30 min'], [45, '45 min'], [60, '1 h'], [90, '1 h 30'], [120, '2 h']].map(function (o) { return '<button data-act="minregler" data-arg="' + o[0] + '" class="' + (MIN.fin && MIN.min === o[0] ? 'on' : '') + '">' + o[1] + '</button>'; }).join('') +
      (g === 'radio' ? '' : '<button class="l' + (fp ? ' on' : '') + '" data-act="minregler" data-arg="fin">À la fin ' + (g === 'coran' ? 'de la récitation' : 'du morceau') + '</button>') +
      (minTexte() ? '<button class="l" data-act="minregler" data-arg="0">Annuler le minuteur</button>' : '') + '</div></div>';
  }
  function lectModes() {
    var m = state.lecture || {}, r = m.rep || 'tout', sv = function (d) { return '<svg viewBox="0 0 24 24" width="18" height="18" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round">' + d + '</svg>'; };
    return '<div class="rp"><button data-act="lectalea" class="' + (m.alea ? 'on' : '') + '" aria-pressed="' + !!m.alea + '">' + sv('<path d="M16 3h5v5M4 20 21 3M21 16v5h-5M15 15l6 6M4 4l5 5"/>') + 'Aléatoire</button>' +
      '<button data-act="lectrep" class="' + (r === 'non' ? '' : 'on') + '" aria-label="' + (r === 'tout' ? 'La liste recommence' : r === 'un' ? 'Le même morceau se répète' : 'Arrêt à la fin de la liste') + '. Toucher pour changer">' + sv('<path d="m17 2 4 4-4 4M3 11V9a3 3 0 0 1 3-3h15M7 22l-4-4 4-4M21 13v2a3 3 0 0 1-3 3H3"/>') + (r === 'tout' ? 'En boucle' : r === 'un' ? 'Répéter : 1' : 'Une fois') + '</button>' + minBouton() + '</div>';
  }
  function lecteurBarre(g) {
    var e = Sons.etat();
    if (!e.id || e.genre !== g) return '';
    var x = (state.sons || []).filter(function (s) { return s.id === e.id; })[0] || { nom: '…' };
    /* mc-37 : lecteur compact, collé en haut pendant qu'on fait défiler la liste ; la pochette du morceau en fond (floutée, assombrie). */
    var img = x.id ? pochetteSon(x.id) : '';
    if (g === 'musique' && x.id && !img && !x.img) imageChercher(x);
    return '<div class="lecteur compact' + (img ? ' avec-image' : '') + '" role="region" aria-label="Lecteur">' + (img ? '<span class="lect-fond" style="background-image:url(' + img + ')" aria-hidden="true"></span>' : '') +
      '<div class="lect-ligne">' + (img ? '<img class="lect-poch" src="' + img + '" alt="">' : '<span class="lect-poch vide" aria-hidden="true"><span class="lect-onde' + (e.joue ? ' on' : '') + '"><i></i><i></i><i></i></span></span>') +
        '<div class="lect-titre"><button class="nm-c" data-act="nomson" data-arg="' + esc(x.id || '') + '" aria-label="Modifier le nom : ' + esc(x.nom) + '"><span><b dir="auto">' + esc(x.nom) + '</b><small dir="auto">' + (x.artiste ? esc(x.artiste) : (g === 'coran' ? 'Coran' : 'Musique')) + '</small></span><i><svg viewBox="0 0 24 24" width="16" height="16" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><path d="M4 20h4L19 9l-4-4L4 16z"/></svg></i></button></div>' +
        '<small id="lect-t" class="lect-t">' + minSec(e.t) + ' / ' + minSec(e.d) + '</small></div>' +
      '<input id="lect-r" type="range" min="0" max="1000" value="' + (e.d ? Math.round(1000 * e.t / e.d) : 0) + '" aria-label="Position dans le morceau">' +
      '<div class="lect-boutons"><button class="lect-b petit" data-act="sonstop" aria-label="Arrêter">' + LB.stop + '</button><button class="lect-b" data-act="sonprec" aria-label="Précédent">' + LB.prec + '</button>' +
      '<button class="lect-b grand" data-act="' + (e.joue ? 'sonpause' : 'sonjouer') + '" aria-label="' + (e.joue ? 'Pause' : 'Lecture') + '">' + (e.joue ? LB.pause : LB.jouer) + '</button>' +
      '<button class="lect-b" data-act="sonsuiv" aria-label="Suivant">' + LB.suiv + '</button>' +
      ('<label class="lect-b petit" aria-label="Changer l’image de ce morceau" title="Image du morceau"><svg viewBox="0 0 24 24" width="18" height="18" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><rect x="3" y="4" width="18" height="16" rx="3"/><circle cx="9" cy="10" r="2"/><path d="m21 16-5-5-8 9"/></svg><input id="son-image" type="file" accept="image/*" hidden></label>') +
      '</div>' + lectModes() + '</div>' + minCadre(g) + nomCadre(x);
  }
  var LB = {
    jouer: '<svg viewBox="0 0 24 24" width="26" height="26" aria-hidden="true"><path d="M8 5.5v13l11-6.5z" fill="currentColor"/></svg>',
    pause: '<svg viewBox="0 0 24 24" width="26" height="26" aria-hidden="true"><rect x="6.5" y="5" width="4" height="14" rx="1.2" fill="currentColor"/><rect x="13.5" y="5" width="4" height="14" rx="1.2" fill="currentColor"/></svg>',
    prec: '<svg viewBox="0 0 24 24" width="22" height="22" aria-hidden="true"><rect x="5" y="6" width="2.4" height="12" rx="1" fill="currentColor"/><path d="M19 6v12l-10-6z" fill="currentColor"/></svg>',
    suiv: '<svg viewBox="0 0 24 24" width="22" height="22" aria-hidden="true"><rect x="16.6" y="6" width="2.4" height="12" rx="1" fill="currentColor"/><path d="M5 6v12l10-6z" fill="currentColor"/></svg>',
    stop: '<svg viewBox="0 0 24 24" width="18" height="18" aria-hidden="true"><rect x="6" y="6" width="12" height="12" rx="2" fill="currentColor"/></svg>'
  };
  function listeSons(g) {
    var l = mesSons(g);
    if (!l.length) return '<div class="boite large vide-sons">' + (g === 'coran' ? 'Aucune récitation pour le moment. Touche ＋ pour importer un fichier son (MP3, M4A…) depuis Fichiers : par exemple une sourate récitée.' : 'Aucun morceau pour le moment. Touche ＋ pour importer tes fichiers son (MP3, M4A…) ou tes vidéos (MP4, MOV : seul le son est joué) depuis l’app Fichiers ou Photos.') + '</div>';
    return '<div class="pistes fine">' + l.map(function (x) {
      if (g === 'coran' && x.sourate === undefined && CORAN) { x.sourate = devinerSourate(x); save(); }
      var ouvert = ui.sonMenu === x.id, id = esc(x.id), sour = '', plus = '', replis = 0, vus = ui.versetsVus === x.id;
      if (g === 'coran') {
        var reconnus = x.versets && Versets.passages(x.versets).length, enTravail = VER.id === x.id || VER.file.indexOf(x.id) >= 0;   /* les passages reconnus remplacent la sourate devinée d'après le nom */
        if (ui.choixSourate === x.id && CORAN) sour = '<div class="sourate-choix"><select id="rs-' + id + '" aria-label="Sourate de cette récitation"><option value="0">Sourate ?</option>' + CORAN.map(function (c, i) { return '<option value="' + (i + 1) + '"' + (x.sourate === i + 1 ? ' selected' : '') + '>' + (i + 1) + '. ' + esc(c[1]) + ' · ' + c[0] + '</option>'; }).join('') + '</select></div>';
        else if (!reconnus && x.sourate && CORAN) { replis = 1; if (vus) sour = '<div class="sourate-liens"><button class="puce verte" data-act="sourateVoir" data-arg="' + x.sourate + '">📖 ' + x.sourate + '. ' + esc(CORAN[x.sourate - 1][1]) + ' · ' + CORAN[x.sourate - 1][0] + '</button>' + boutonPlein('coran', x.id) + '</div>'; }
        /* Les passages d'une récitation restent repliés derrière 📖 ; le travail en cours et les erreurs restent visibles. */
        if (reconnus && !enTravail) replis = reconnus;
        if ((reconnus && vus) || enTravail || x.versetsErr) sour += '<div class="sourate-liens">' + versetsLigne(x) + '</div>';
        else plus = versetsLigne(x);
        if (!reconnus) plus = '<button class="puce" data-act="sourateChoisir" data-arg="' + id + '">📖 ' + (x.sourate ? 'Changer la sourate' : 'Quelle sourate ?') + '</button>' + plus;
      } else if (ouvert || PAR.id === x.id || PAR.file.indexOf(x.id) >= 0 || ui.parChoix === x.id) sour = parolesLigne(x);
      return '<div class="piste' + (Sons.etat().id === x.id ? ' en-cours' : '') + (ouvert ? ' ouverte' : '') + (sour || ouvert ? ' avec-sourate' : '') + '">' + pisteTete(x, 'sonlancer') +
        (replis ? '<button class="piste-x piste-versets' + (vus ? ' on' : '') + '" data-act="versetsvoir" data-arg="' + id + '" aria-expanded="' + vus + '" aria-label="' + (vus ? 'Cacher' : 'Afficher') + ' les versets de ' + esc(x.nom) + '"><span>📖' + (replis > 1 ? ' ' + replis : '') + '</span></button>' : '') +
        '<button class="piste-x piste-plus" data-act="sonmenu" data-arg="' + id + '" aria-expanded="' + ouvert + '" aria-label="Options de ' + esc(x.nom) + '">⋯</button>' + sour +
        (ouvert ? '<div class="sourate-liens piste-menu">' + plus +
          (accesPF() && FACTEUR ? '<button class="puce" data-act="sonenvoyer" data-arg="' + id + '"' + (x.envoi ? ' disabled' : '') + '>' + (x.envoi === 2 ? '✓ Envoyé à mes appareils' : x.envoi ? 'Envoi prévu' : '⇪ Envoyer à mes appareils') + '</button>' : '') +
          '<button class="puce danger" data-act="sonretirer" data-arg="' + id + '" aria-label="Retirer ' + esc(x.nom) + '">' + (ui.sure === 'son:' + x.id ? 'Oui, retirer' : 'Retirer') + '</button><small>' + taillePlace(x.taille || 0) + '</small></div>' : '') + '</div>';
    }).join('') + '</div>';
  }
  /* Une ligne de la liste : image, titre, artiste, durée (Musique, Coran, albums). */
  function pisteTete(x, act) {
    var e = Sons.etat(), on = e.id === x.id, img = pochetteSon(x.id);
    return '<button class="piste-jouer" data-act="' + act + '" data-arg="' + esc(x.id) + '" aria-label="' + (on && e.joue ? 'Mettre en pause ' : 'Écouter ') + esc(x.nom) + '">' +
      (img ? '<span class="piste-poch"><img src="' + img + '" alt=""></span>' : '<span class="piste-ico">' + (on && e.joue ? LB.pause : LB.jouer) + '</span>') +
      '<span class="piste-nom"><b dir="auto">' + esc(x.nom) + '</b>' + (x.artiste ? '<small dir="auto">' + esc(x.artiste) + '</small>' : '') + '</span>' +
      (on && e.joue ? '<span class="piste-onde" aria-hidden="true"><i></i><i></i><i></i></span>' : '') + (x.duree ? '<span class="piste-duree">' + minSec(x.duree) + '</span>' : '') + '</button>';
  }
  /* Le titre de la liste, avec la synchro (nuage) et l'import (＋). */
  function outilsSons(g) {
    var e = Synchro.etat(), n = mesSons(g).length, cours = Synchro.enCours(), t = g === 'coran' ? 'une récitation' : 'de la musique';
    return '<div class="sons-tete"><h2>' + (g === 'coran' ? 'Mes récitations' : 'Mes morceaux') + '</h2><small>' + n + '</small>' +
      '<button class="sons-rond' + (cours ? ' tourne' : '') + (e.phase === 'erreur' && accesPF() ? ' souci' : '') + '" data-act="synchrovoir" aria-expanded="' + !!ui.syVoir + '" aria-label="Synchro PC et iPhone"><svg width="19" height="19" viewBox="0 0 24 24" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><path d="M7 18a4.5 4.5 0 0 1 0-9 6 6 0 0 1 11.5 1.5A3.8 3.8 0 0 1 18 18z"/></svg></button>' +
      '<label class="sons-rond plein fichier"><svg width="20" height="20" viewBox="0 0 24 24" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="2.6" stroke-linecap="round"><path d="M12 5v14M5 12h14"/></svg><input id="' + g + '-fichier" type="file" accept="audio/*,video/*,.mp3,.m4a,.aac,.wav,.mp4,.mov,.m4v" multiple aria-label="Importer ' + t + '"></label></div>' + barreSynchro();
  }
  function aideSons(g) {
    return '<details class="aide-verrou"><summary>Aide</summary>' + (g === 'musique' ? aidePC() +
      '<details class="aide-verrou"><summary>Paroles : ce qui est envoyé</summary><small>Seulement pour le morceau ouvert, quand tu touches « Trouver les paroles » (ou « Recaler tout seul », qui renvoie seulement les deux extraits). BLESS envoie son titre et son artiste à LRCLIB, une base de paroles gratuite' + (FACTEUR && accesPF() ? ', puis deux extraits de 28 secondes à ton facteur pour vérifier. Jamais le fichier entier.' : '. Pour vérifier aussi à l’écoute, relie cet appareil dans Réglages > Mes portefeuilles.') + '</small></details>' : '') + noteVerrou() + '</details>';
  }
  function noteVerrou() {
    return '<details class="aide-verrou"><summary>Écran verrouillé : ce qui marche</summary><small>Le son continue quand l’iPhone est verrouillé, et l’écran verrouillé montre le titre avec Pause, Précédent et Suivant. ' +
      'Il faut ouvrir BLESS depuis son icône sur l’écran d’accueil (pas dans Safari). La liste s’enchaîne et repart au début à la fin. ' +
      'Si l’iPhone coupe le son (appel, autre app qui joue, longue pause), relance-le depuis l’écran verrouillé ou depuis BLESS. ' +
      'Les fichiers restent dans BLESS : ils ne sont pas dans « Envoyer une copie », et supprimer l’icône de BLESS les efface.</small></details>';
  }
  function listeDuaas() {
    var une = function (i) {
      var x = D.duaas[i];
      return '<details class="duaa" id="duaa-' + i + '"' + (ui.duaa === i ? ' open' : '') + '><summary>' + esc(x.quand) + '</summary><p class="arabe" lang="ar" dir="rtl">' + esc(x.ar) + '</p><p>' + esc(x.sens) + '</p><small>' + esc(finDuaa(x)) + '</small></details>';
    };
    return '<h2>Duaas de 7 h</h2>' + duaasDe('m').map(une).join('') + '<h2>Duaas de 19 h 30</h2>' + duaasDe('s').map(une).join('') +
      '<small class="source-coran">Une duaa du matin à 7 h, une du soir à 19 h 30. Pour les couper : Plus > Réglages > Notifications > Duaas. Textes : le Coran et les recueils de hadiths (Al-Bukhârî, Muslim, Abû Dâwûd, At-Tirmidhî, Ibn Mâja), avec le numéro. Sens simple en français, pas une traduction officielle.</small>';
  }
  function ouvrirDuaas(i) {
    ui.coranOnglet = 'duaas'; ui.duaa = i; ouvrir('coran');
    var e = i != null && document.getElementById('duaa-' + i);
    if (e) e.scrollIntoView({ block: 'center' });
  }
  function vCoran() {
    coranCharger();
    var onglet = /^(passages|apprendre|duaas)$/.test(ui.coranOnglet || '') ? ui.coranOnglet : 'recit';
    var haut = '<div class="langues coran-onglets"><button class="choix' + (onglet === 'recit' ? ' actif' : '') + '" data-act="coranonglet" data-arg="recit">🎧 Récitations ' + mesSons('coran').length + '</button>' +
      '<button class="choix' + (onglet === 'passages' ? ' actif' : '') + '" data-act="coranonglet" data-arg="passages">📖 Passages ' + (state.passages || []).length + '</button>' +
      '<button class="choix' + (onglet === 'apprendre' ? ' actif' : '') + '" data-act="coranonglet" data-arg="apprendre">🎓 Tajwid</button>' +
      '<button class="choix' + (onglet === 'duaas' ? ' actif' : '') + '" data-act="coranonglet" data-arg="duaas">🤲 Duaas</button></div>';
    if (onglet === 'duaas') return page('Coran', 'Les duaas, avec leur source.', haut + listeDuaas() + retour());
    if (onglet === 'apprendre') return page('Coran', 'Les règles et les signes, avec des exemples du Coran.', haut + Tartil.onglet() + retour());
    var msg = ui.msg ? '<div class="note">' + esc(ui.msg.text) + '</div>' : '';
    if (onglet === 'recit') return page('Coran', 'Tes récitations, gardées sur l’iPhone.', haut + msg + lecteurBarre('coran') + versetCadre() + outilsSons('coran') + listeSons('coran') + aideSons('coran') + retour());
    var liste = (state.passages || []).map(function (p) {
      var apercu = '';
      if (p.texte != null) apercu = p.texte.split('\n')[0];
      else if (CORAN && CORAN[p.s - 1]) apercu = CORAN[p.s - 1][3][p.a - 1][0];
      return '<div class="passage" data-glisse="passage" data-cle="' + esc(p.id) + '"><button class="passage-ouvrir" data-act="passage" data-arg="' + esc(p.id) + '">' +
        '<small>' + esc(titrePassage(p)) + '</small><span class="passage-ar" dir="rtl" lang="ar">' + esc(apercu.length > 90 ? apercu.slice(0, 90) + '…' : apercu) + '</span></button></div>';
    }).join('');
    var form = '';
    if (ui.coranForm === 'coran') {
      var s = ui.coranS || 1, n = CORAN ? CORAN[s - 1][3].length : 7;
      form = '<form class="boite large coran-form" data-act="passageajout"><b>Choisir dans le Coran</b>' +
        (CORAN ? '<label>Sourate<select id="cs-s" data-change="sourate">' + CORAN.map(function (c, i) { return '<option value="' + (i + 1) + '"' + (i + 1 === s ? ' selected' : '') + '>' + (i + 1) + '. ' + esc(c[1]) + ' · ' + c[0] + '</option>'; }).join('') + '</select></label>' +
        '<div class="deux"><label>Du verset<input id="cs-a" type="number" inputmode="numeric" min="1" max="' + n + '" value="1"></label><label>au verset<input id="cs-b" type="number" inputmode="numeric" min="1" max="' + n + '" value="' + n + '"></label></div>' +
        '<small>Cette sourate a ' + plural(n, 'verset') + '. Laisse 1 à ' + n + ' pour la sourate entière.</small>' +
        '<div class="rang"><button class="bleu" type="submit">Ajouter</button><button class="lien" type="button" data-act="coranform" data-arg="">Annuler</button></div>' : '<small>Lecture du Coran…</small>') + '</form>';
    } else if (ui.coranForm === 'texte') {
      form = '<form class="boite large coran-form" data-act="passagetexte"><b>Coller un texte</b><small>Un passage, une invocation (dou’a)… en arabe ou en français.</small>' +
        '<input id="ct-titre" maxlength="60" placeholder="Titre (ex. Ayat al-Kursi)" autocomplete="off">' +
        '<textarea id="ct-texte" rows="6" maxlength="20000" dir="auto" placeholder="Colle le texte ici"></textarea>' +
        '<div class="rang"><button class="bleu" type="submit">Ajouter</button><button class="lien" type="button" data-act="coranform" data-arg="">Annuler</button></div></form>';
    } else {
      form = '<div class="deux"><button class="principalb" data-act="coranform" data-arg="coran">＋ Choisir dans le Coran</button><button class="secondaire" data-act="coranform" data-arg="texte">Coller un texte</button></div>';
    }
    return page('Coran', 'Tes passages, à lire même sans internet.', haut + msg + form +
      (ui.coranErreur && !CORAN ? '<div class="note">Le texte du Coran n’a pas pu être lu. Ouvre BLESS une fois avec internet.</div>' : '') +
      (liste ? '<div class="passages">' + liste + '</div><small>Garde le doigt sur un passage puis glisse pour changer l’ordre.</small>' : '<div class="boite large">Aucun passage pour le moment. Choisis une sourate, ou quelques versets, ou colle un texte.</div>') +
      '<small class="source-coran">Texte arabe : Coran (écriture uthmani, Noble Qur’an Encyclopedia). Traduction : Muhammad Hamidullah (tanzil.net), via quran-json (licence CC BY-SA 4.0). Signes du tanwîn ouvert convertis au standard Unicode pour l’affichage.</small>' + retour());
  }
  function passageCourant() {
    var m = /^sourate:(\d+)$/.exec(ui.passageId || '');
    if (m) { var sn = +m[1]; return { id: ui.passageId, s: sn, a: 1, b: CORAN ? CORAN[sn - 1][3].length : 1, temp: true }; }
    return (state.passages || []).filter(function (p) { return p.id === ui.passageId; })[0];
  }
  function vPassage() {
    coranCharger();
    var p = passageCourant();
    if (!p) return page('Coran', '', '<div class="boite large">Ce passage n’existe plus.</div>' + retour());
    var fr = state.coranFr !== false, taille = state.coranTaille || 26, corps;
    if (p.texte != null) corps = '<div class="lecture-libre" dir="auto" style="font-size:' + Math.round(taille * 0.75) + 'px">' + esc(p.texte).replace(/\n/g, '<br>') + '</div>';
    else if (!CORAN) corps = '<div class="boite large">' + (ui.coranErreur ? 'Le texte du Coran n’a pas pu être lu. Ouvre BLESS une fois avec internet.' : 'Lecture du Coran…') + '</div>';
    else {
      var c = CORAN[p.s - 1], vs = [];
      for (var i = p.a; i <= p.b; i++) vs.push(i);
      corps = (p.a === 1 && p.s !== 1 && p.s !== 9 ? '<div class="basmala" dir="rtl" lang="ar">بِسۡمِ ٱللَّهِ ٱلرَّحۡمَٰنِ ٱلرَّحِيمِ</div>' : '') +
        '<div class="versets">' + vs.map(function (i) {
          var v = c[3][i - 1];
          return '<div class="verset"><p class="ar" dir="rtl" lang="ar" style="font-size:' + taille + 'px">' + esc(v[0]) + ' <span class="num">﴿' + chiffresArabes(i) + '﴾</span></p>' +
            (fr ? '<p class="fr"><b>' + i + '.</b> ' + esc(v[1]) + '</p>' : '') + '</div>';
        }).join('') + '</div>';
    }
    var reglages = '<div class="rang lecture-reglages">' + (p.texte == null ? '<button class="bascule' + (fr ? ' on' : '') + '" aria-pressed="' + fr + '" data-act="coranfr">Traduction</button>' : '') +
      '<button class="puce" data-act="corantaille" data-arg="-2" aria-label="Texte plus petit">A−</button><button class="puce" data-act="corantaille" data-arg="2" aria-label="Texte plus grand">A+</button></div>';
    return '<div class="ecran page coran-lecture">' + fond('bandeau') + '<div><h1 dir="auto">' + esc(p.texte != null ? (p.titre || 'Mon passage') : (CORAN ? CORAN[p.s - 1][1] : 'Coran')) + '</h1><div class="sous">' + esc(p.texte != null ? 'Texte ajouté par toi' : titrePassage(p)) + '</div></div>' +
      reglages + corps +
      '<div class="pied">' + (p.temp ? '' : '<button class="lien danger" data-act="passageretirer">' + (ui.sure === 'passage' ? 'Oui, retirer ce passage' : 'Retirer ce passage') + '</button>') + '<button class="secondaire" data-act="retour">Retour</button></div></div>';
  }
  /* ---------- Albums (mc-36) : state.albums = [{ id, nom, pistes: [ids] }], pochette dans la mémoire (« pochette:<id> »).
     Un album ne contient que des renvois : retirer un morceau d'un album ou supprimer l'album n'efface jamais le fichier. */
  function albumCourant() { return (state.albums || []).filter(function (a) { return a.id === ui.albumId; })[0]; }
  function pochetteAlbum(a) {
    var p = pochetteSon(a.id);
    if (p) return p;
    for (var i = 0; i < a.pistes.length; i++) { var q = pochetteSon(a.pistes[i]); if (q) return q; }
    return '';
  }
  function grandePochette(a, cls) {
    var img = pochetteAlbum(a), h = 0;
    for (var i = 0; i < a.nom.length; i++) h = (h * 31 + a.nom.charCodeAt(i)) % 360;
    return '<span class="' + (cls || 'alb-poch') + '" style="background:linear-gradient(135deg,hsl(' + h + ' 65% 55%),hsl(' + ((h + 50) % 360) + ' 70% 30%))">' +
      (img ? '<img src="' + img + '" alt="">' : '<b>💿</b>') + '</span>';
  }
  function grilleAlbums() {
    var l = state.albums || [];
    var form = ui.albumForm === 'nouveau' ? '<form class="boite large coran-form" data-act="albumcreer"><b>Nouvel album</b><input id="alb-nom" maxlength="40" placeholder="Nom (ex. Voiture, Sport, Oum Kalthoum)" autocomplete="off">' +
      '<div class="rang"><button class="bleu" type="submit">Créer</button><button class="lien" type="button" data-act="albumform" data-arg="">Annuler</button></div></form>'
      : '<div class="alb-barre"><button class="puce compacte" data-act="albumform" data-arg="nouveau" aria-label="Nouvel album">＋ Album</button></div>';
    return form + (l.length ? '<div class="albums">' + l.map(function (a) {
      return '<button class="album" data-act="albumouvrir" data-arg="' + esc(a.id) + '">' + grandePochette(a) + '<b dir="auto">' + esc(a.nom) + '</b><small>' + plural(a.pistes.length, 'morceau').replace('morceaus', 'morceaux') + '</small></button>';
    }).join('') + '</div>' : '<div class="boite large">Aucun album. Crée un album (ou un dossier : c’est pareil), donne-lui un nom et une pochette, puis ajoute tes morceaux.</div>');
  }
  function aidePC() {
    return '<details class="aide-verrou"><summary>Depuis ton PC Windows (sans iTunes)</summary><small>' +
      '<b>Par Wi-Fi, le plus simple : l’app gratuite LocalSend</b> (sur le PC et sur l’iPhone, même Wi-Fi).<ol>' +
      '<li>Installe <b>LocalSend</b> sur le PC (localsend.org) et sur l’iPhone (App Store).</li><li>Ouvre-la sur les deux. Sur le PC : <b>Envoyer</b> → <b>Fichier</b> → choisis tes musiques → touche le nom de ton iPhone.</li>' +
      '<li>Sur l’iPhone : <b>Accepter</b>. Les fichiers vont dans l’app <b>Fichiers</b> (dossier LocalSend).</li><li>Dans BLESS : le bouton <b>＋</b> → Fichiers → choisis-les.</li></ol>' +
      '<b>Autre voie : iCloud Drive.</b> Sur le PC, va sur icloud.com → Drive → glisse tes fichiers. Sur l’iPhone, ils sont dans Fichiers → iCloud Drive, puis Importer dans BLESS.<br>' +
      '<b>Par câble USB :</b> l’app <b>Apple Devices</b> de Windows (qui remplace iTunes) ne copie des fichiers que vers les apps de l’App Store qui l’acceptent. BLESS est une app web : elle n’y apparaît pas. Copie plutôt vers l’app d’App Store « LocalSend » ou vers Fichiers, puis importe.<br>' +
      'Formats : MP3, M4A, AAC, WAV, FLAC, et vidéos MP4/MOV (son seul). Titre, artiste et pochette sont lus dans le fichier quand ils y sont.</small></details>' +
      '<details class="aide-verrou"><summary>Importer le son d’une vidéo par lien</summary><small>BLESS ne télécharge pas depuis YouTube ou des sites de conversion : ils copient des œuvres sans l’accord des auteurs et sont contraires aux règles de YouTube. ' +
      'Pour <b>tes propres vidéos</b> : enregistre-les dans Photos ou Fichiers, puis touche <b>＋</b> dans Musique → choisis la vidéo : BLESS garde le son. Pour la musique d’artistes, achète-la (iTunes Store, Qobuz, Bandcamp…) : les fichiers achetés s’importent ici.</small></details>';
  }
  /* ---------- v2 étapes B et C : synchro des données + envoi de musique avec accord (synchro.js + facteur) ----------
     Jamais synchronisés : médicaments, prises, documents médicaux, analyses, photos, notifications, accès. */
  var SYNC_VU = 'bless-sync-vu', syncMarqueAt = null;
  var REGLAGES = ['show', 'ville', 'villePos', 'hijri', 'marches'];
  function syncCourant() {
    var e = {}, parH = {};
    (state.sons || []).forEach(function (x) { if (x.h) { parH[x.id] = x.h; e['m:' + x.h] = { titre: x.titre || null, artiste: x.artiste || null, nom: x.nom, sourate: x.sourate || null }; } });
    REGLAGES.forEach(function (k) { e['r:' + k] = state[k] === undefined ? null : state[k]; });
    e.radioFav = state.radioFav || [];
    (state.passages || []).forEach(function (p) { e['p:' + p.id] = p; });
    e['ordre:passages'] = (state.passages || []).map(function (p) { return p.id; });
    (state.albums || []).forEach(function (a) { e['a:' + a.id] = { nom: a.nom, ajout: a.ajout || 0, ph: a.pistes.map(function (i) { return parH[i]; }).filter(Boolean).concat(a.ph || []) }; });
    return e;
  }
  function syncLireVu() { try { return JSON.parse(localStorage.getItem(SYNC_VU) || 'null'); } catch (e) { return null; } }
  /* Note l'heure de chaque élément modifié depuis la dernière fois (appelé peu après une sauvegarde, pas à chaque fois). */
  function syncMarquer() {
    var vu = syncLireVu(), cour = syncCourant(), t = state.syncT || (state.syncT = {}), now = Date.now(), premier = !vu, def = blank();
    vu = vu || {};
    Object.keys(cour).forEach(function (k) {
      var j = JSON.stringify(cour[k]);
      if (vu[k] === j) return;
      /* Première fois : une valeur par défaut ne doit pas écraser le vrai réglage d'un autre appareil. */
      t[k] = premier ? (k.slice(0, 2) === 'r:' && JSON.stringify(def[k.slice(2)]) === j ? 1 : 2) : now;
      vu[k] = j;
    });
    Object.keys(vu).forEach(function (k) { if (!(k in cour)) { t[k] = now; delete vu[k]; } });
    try { localStorage.setItem(SYNC_VU, JSON.stringify(vu)); } catch (e) { /* plein */ }
  }
  function syncElements() {
    syncMarquer();
    var cour = syncCourant(), t = state.syncT || {}, e = {};
    Object.keys(t).forEach(function (k) { e[k] = { t: t[k], v: k in cour ? cour[k] : null }; });
    return e;
  }
  function syncAppliquer(srv) {
    var t = state.syncT || (state.syncT = {}), aFaire = Object.keys(srv).filter(function (k) { return srv[k].t > (t[k] || 0); });
    if (!aFaire.length) return;
    copieAvant('Avant une synchro');
    var parH = {};
    (state.sons || []).forEach(function (x) { if (x.h) parH[x.h] = x; });
    aFaire.forEach(function (k) {
      var v = srv[k].v, id = k.slice(2);
      t[k] = srv[k].t;
      if (k.slice(0, 2) === 'r:') { if (v !== null && REGLAGES.indexOf(id) >= 0) state[id] = v; }
      else if (k === 'radioFav') state.radioFav = Array.isArray(v) ? v : [];
      else if (k.slice(0, 2) === 'p:') { state.passages = (state.passages || []).filter(function (p) { return p.id !== id; }); if (v) state.passages.push(v); }
      else if (k === 'ordre:passages' && Array.isArray(v)) state.passages = (state.passages || []).slice().sort(function (a, b) { var i = v.indexOf(a.id), j = v.indexOf(b.id); return (i < 0 ? 1e9 : i) - (j < 0 ? 1e9 : j); });
      else if (k.slice(0, 2) === 'a:') {
        state.albums = (state.albums || []).filter(function (a) { return a.id !== id; });
        if (v) {
          var pistes = [], ph = [];
          (v.ph || []).forEach(function (h) { if (parH[h]) pistes.push(parH[h].id); else ph.push(h); });
          state.albums.push({ id: id, nom: String(v.nom || 'Album').slice(0, 40), ajout: v.ajout || 0, pistes: pistes, ph: ph });
        }
      } else if (k.slice(0, 2) === 'm:' && v && parH[id]) {
        var x = parH[id];
        if (v.titre) x.titre = v.titre; if (v.artiste) x.artiste = v.artiste; if (v.nom) x.nom = v.nom; if (v.sourate) x.sourate = v.sourate;
      }
    });
    /* Un morceau accepté plus tard retrouve sa place dans ses albums. */
    (state.albums || []).forEach(function (a) { if (a.ph && a.ph.length) { a.ph = a.ph.filter(function (h) { if (parH[h]) { a.pistes.push(parH[h].id); return false; } return true; }); } });
    save();
    var vu = {}, cour = syncCourant();
    Object.keys(cour).forEach(function (k) { vu[k] = JSON.stringify(cour[k]); });
    try { localStorage.setItem(SYNC_VU, JSON.stringify(vu)); } catch (e) { /* plein */ }
  }
  function optsSync() {
    if (!state.sons) state.sons = [];
    return { base: FACTEUR, acc: accesPF(), sons: state.sons, lire: Sons.lire, garder: Sons.garder, sauver: save, appareil: typeAppareil(),
      pochette: function (id) { return Sons.lire('pochette:' + id).catch(function () { return null; }); }, poserPochette: poserPochette,
      elements: syncElements, appliquer: syncAppliquer, refuses: state.refuses || {},
      ajouter: function (x) { state.sons.push(x); (state.albums || []).forEach(function (a) { if (a.ph && a.ph.indexOf(x.h) >= 0) { a.ph = a.ph.filter(function (h) { return h !== x.h; }); a.pistes.push(x.id); } }); save(); } };
  }
  function synchroMusique(force) {
    if (!FACTEUR || !accesPF() || Synchro.enCours()) return;
    if (!force && Date.now() - (Synchro.etat().at || 0) < 10 * 60000) return;
    Synchro.lancer(optsSync()).then(function () { if (/^(musique|coran|album|plus|reglages)$/.test(ui.view)) render(); });
  }
  /* Après une sauvegarde : on note les changements 3 s plus tard et on synchronise 60 s plus tard (pas à chaque sauvegarde). */
  var syncMinuteur = null;
  function apresSauvegarde() {
    if (!FACTEUR || !accesPF()) return;
    clearTimeout(syncMarqueAt); syncMarqueAt = setTimeout(syncMarquer, 3000);
    clearTimeout(syncMinuteur); syncMinuteur = setTimeout(function () { synchroMusique(true); }, 60000);
  }
  function barreSynchro() {
    var e = Synchro.etat(), acc = accesPF();
    var txt = !acc ? 'Synchro PC ↔ iPhone : relie cet appareil dans Réglages > Mes portefeuilles (même mot de passe sur le PC).' : (e.texte || 'Synchro prête.') + (e.at && e.phase !== 'envoi' && e.phase !== 'reception' ? ' Dernière : ' + (L.dayKey(new Date(e.at)) === L.dayKey(new Date()) ? '' : dateCourte(L.dayKey(new Date(e.at))) + ' ') + hhmm(new Date(e.at)) + '.' : '');
    var ico = Synchro.enCours() ? '⟳' : e.phase === 'erreur' ? '⚠' : e.phase === 'ok' ? '☁︎✓' : '☁︎';
    var prop = Synchro.proposes().filter(function (d) { return ui.view === 'coran' ? d.g === 'coran' : d.g !== 'coran'; });
    return (ui.syVoir ? '<div class="synchro sy-' + esc(e.phase) + '" role="status"><span class="sy-ico" aria-hidden="true">' + ico + '</span><small id="sy-txt">' + esc(txt) + '</small>' +
      (acc && !Synchro.enCours() ? '<button class="puce compacte" data-act="synchro" aria-label="Synchroniser maintenant">Synchro</button>' : '') + '</div>' : '') +
      (prop.length ? '<div class="sy-recu"><b>' + plural(prop.length, 'fichier') + ' proposé' + (prop.length > 1 ? 's' : '') + ' par ' + (prop[0].src ? 'ton ' + esc(prop[0].src) : 'un autre appareil') + '</b><small>Rien n’est importé sans ton accord.</small>' +
        prop.map(function (d) {
          return '<div class="sy-l"><span><b dir="auto">' + esc(d.t || d.n || 'Sans titre') + '</b>' + (d.a ? ' · <span dir="auto">' + esc(d.a) + '</span>' : '') + '<small>' + esc((d.ty || '').replace(/^audio\//, '').toUpperCase() || 'son') + ' · ' + taillePlace(d.o || 0) + (d.d ? ' · envoyé ' + hhmm(new Date(d.d)) : '') + '</small></span>' +
            '<button class="puce compacte" data-act="syrefus" data-arg="' + esc(d.h) + '">Refuser</button><button class="puce compacte verte" data-act="syaccepte" data-arg="' + esc(d.h) + '">Accepter</button></div>';
        }).join('') + (prop.length > 1 ? '<div class="rang"><button class="puce compacte verte" data-act="syaccepte" data-arg="tout">Tout accepter</button></div>' : '') + '</div>' : '');
  }
  Synchro.ecouter(function (e) {
    var t = document.getElementById('sy-txt');
    if (t) t.textContent = e.texte;
    if (e.phase === 'ok' || e.phase === 'erreur') { if (/^(musique|coran|album)$/.test(ui.view)) setTimeout(render, 0); }
  });
  /* ---------- mc-37 : Utilisateurs (visites anonymes des dernières 24 h) ---------- */
  var vuAt = 0, UTIL = null, utilAt = 0;
  function rid() {
    var r = localStorage.getItem('bless-rid');
    if (!r) { r = Array.prototype.map.call(crypto.getRandomValues(new Uint8Array(12)), function (b) { return (b % 36).toString(36); }).join(''); localStorage.setItem('bless-rid', r); }
    return r;
  }
  function typeAppareil() { var u = navigator.userAgent; return /iPhone/.test(u) ? 'iPhone' : /iPad/.test(u) ? 'iPad' : /Android/.test(u) ? 'Android' : /Macintosh/.test(u) ? (navigator.maxTouchPoints > 1 ? 'iPad' : 'Mac') : /Windows|Linux|CrOS/.test(u) ? 'PC' : 'autre'; }
  /* Une visite = BLESS ouverte ou reprise après 30 min ; au plus un envoi toutes les 30 min. */
  function signalerVisite() {
    var der = Number(localStorage.getItem('bless-vu') || 0);
    if (!FACTEUR || document.hidden || Date.now() - der < 30 * 60000 || Date.now() - vuAt < 60000) return;
    vuAt = Date.now();
    fetch(FACTEUR + 'vu', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ r: rid(), ap: typeAppareil() }) })
      .then(function (r) { if (r.ok) localStorage.setItem('bless-vu', String(Date.now())); }).catch(function () {});
  }
  function chargerUtil(force) {
    var acc = accesPF();
    if (!FACTEUR || !acc || (!force && Date.now() - utilAt < 2 * 60000)) return;
    utilAt = Date.now();
    fetch(FACTEUR + 'utilisateurs?id=' + encodeURIComponent(acc.id) + '&cle=' + encodeURIComponent(acc.cle)).then(function (r) { return r.ok ? r.json() : { erreur: r.status }; })
      .then(function (r) { UTIL = r && r.appareils ? r : { erreur: 404 }; if (ui.view === 'utilisateurs') render(); }).catch(function () { UTIL = { erreur: 'reseau' }; if (ui.view === 'utilisateurs') render(); });
  }
  function vUtilisateurs() {
    chargerUtil();
    var acc = accesPF(), corps;
    if (!acc) corps = '<div class="boite large">Relie d’abord ce téléphone : Réglages > Mes portefeuilles sur ce téléphone.</div>';
    else if (!UTIL) corps = '<div class="boite large">Lecture…</div>';
    else if (UTIL.erreur) corps = '<div class="boite large">' + (UTIL.erreur === 404 ? 'Le compteur n’est pas encore actif sur le facteur.' : 'Lecture impossible pour le moment. Réessaie plus tard.') + '</div>';
    else {
      var l = UTIL.appareils || [];
      corps = '<div class="deux"><div class="boite"><small>Appareils actifs</small><b class="util-n">' + UTIL.actifs + '</b></div><div class="boite"><small>Visites</small><b class="util-n">' + UTIL.visites + '</b></div></div>' +
        (l.length ? '<div class="groupe">' + l.map(function (x, i) {
          return '<div class="ligne"><span>' + esc(x.ap) + ' ' + (i + 1) + '<small class="sous-ligne">' + plural(x.n, 'visite') + '</small></span><b>' + hhmm(new Date(x.l)) + '</b></div>';
        }).join('') + '</div>' : '<div class="boite large">Aucune visite ces dernières 24 h.</div>') +
        '<small>Anonyme : chaque appareil a un numéro tiré au hasard, gardé 48 h. Ni nom, ni adresse IP, ni position. Une visite = BLESS ouverte (ou reprise après 30 min). Les appareils sans internet ne comptent pas.</small>';
    }
    return page('Utilisateurs', 'Qui a utilisé BLESS ces dernières 24 heures.', corps + '<div class="rang"><button class="puce" data-act="utilmaj">↻ Actualiser</button></div>' + retour());
  }
  /* ---------- Livres (PDF, EPUB) : fichiers dans IndexedDB (« livre:<id> », couverture « couv:<id> »), fiches dans state.livres ---------- */
  var COUV = {}, couvAttente = null;
  function couvLivre(id) {
    if (COUV[id] !== undefined) return COUV[id];
    COUV[id] = '';
    Sons.lire('couv:' + id).then(function (b) {
      if (!b) return; COUV[id] = URL.createObjectURL(b);
      if (!couvAttente) couvAttente = setTimeout(function () { couvAttente = null; if (/^(main|livres|livre)$/.test(ui.view) && !(document.activeElement && /INPUT|TEXTAREA|SELECT/.test(document.activeElement.tagName))) render(); }, 60);
    }).catch(function () {});
    return '';
  }
  function poserCouv(id, img) {
    return Sons.reduire(img).then(function (b) { if (!b) throw new Error('image'); return Sons.garder('couv:' + id, b).then(function () { if (COUV[id]) URL.revokeObjectURL(COUV[id]); COUV[id] = URL.createObjectURL(b); }); });
  }
  function teinteTitre(t) { var h = 0; String(t || '').split('').forEach(function (c) { h = (h * 31 + c.charCodeAt(0)) % 360; }); return h; }
  function livreCourant() { return (state.livres || []).find(function (l) { return l.id === ui.livreId; }); }
  function couverture(l, grand) {
    var u = couvLivre(l.id), h = teinteTitre(l.titre);
    return '<span class="lv-couv' + (grand ? ' grand' : '') + '"' + (u ? '' : ' style="background:linear-gradient(160deg,hsl(' + h + ' 45% 38%),hsl(' + h + ' 50% 18%))"') + '>' + (u ? '<img src="' + u + '" alt="">' : '<b dir="auto">' + esc(l.titre) + '</b>') +
      (l.pct ? '<em>' + l.pct + ' %</em>' : '<em>' + l.type.toUpperCase() + '</em>') + '</span>';
  }
  function livresFiltres() {
    var q = simple(ui.livreQ || ''), c = ui.livreColl || '', tri = ui.livreTri || 'lu';
    var l = (state.livres || []).filter(function (x) { return (!c || (x.coll || []).indexOf(c) >= 0) && (!q || simple(x.titre + ' ' + (x.auteur || '')).indexOf(q) >= 0); });
    var cmp = { titre: function (a, b) { return a.titre.localeCompare(b.titre, 'fr'); }, auteur: function (a, b) { return (a.auteur || '~').localeCompare(b.auteur || '~', 'fr'); }, ajout: function (a, b) { return b.ajout - a.ajout; }, lu: function (a, b) { return (b.lu || 0) - (a.lu || 0) || b.ajout - a.ajout; } }[tri];
    return l.sort(cmp);
  }
  function grilleLivres() {
    var l = livresFiltres();
    if (!l.length) return '<div class="boite large">' + ((state.livres || []).length ? 'Aucun livre ne correspond.' : 'Aucun livre pour le moment. Appuie sur « ＋ Livres » et choisis des PDF ou des EPUB (depuis Fichiers sur l’iPhone, ou ton disque sur le PC).') + '</div>';
    return '<div class="lv-grille">' + l.map(function (x) {
      return '<div class="lv-item"><button class="lv-ouvrir" data-act="livreouvrir" data-arg="' + esc(x.id) + '" aria-label="Lire ' + esc(x.titre) + '">' + couverture(x) + '</button>' +
        '<button class="lv-meta" data-act="livrefiche" data-arg="' + esc(x.id) + '" aria-label="Fiche de ' + esc(x.titre) + '"><b dir="auto">' + esc(x.titre) + '</b><small dir="auto">' + (x.auteur ? esc(x.auteur) : '✏️ à compléter') + '</small></button></div>';
    }).join('') + '</div>';
  }
  function chargerMatieres() {
    if (ui.matCharge) return; ui.matCharge = true;
    fetch(FACTEUR + 'matieres').then(function (r) { return r.json(); })
      .then(function (d) { ui.mat = d; if (ui.view === 'matieres') render(); })
      .catch(function () { ui.matCharge = false; });
  }
  function vMatieres() {
    chargerMatieres();
    var M = (ui.mat && ui.mat.m) || {};
    var Y = 'https://finance.yahoo.com/quote/', BM = 'https://www.worldbank.org/en/research/commodity-markets';
    var G = [
      ['🌾 Agriculture', [['Blé', 'ble', '¢/boisseau', 'ZW=F'], ['Maïs', 'mais', '¢/boisseau', 'ZC=F'], ['Sucre', 'sucre', '¢/livre', 'SB=F'], ['Huile de soja', 'soja', '¢/livre', 'ZL=F'], ['Café', 'cafe', '¢/livre', 'KC=F'], ['Orge', '', 'prix mensuel', '']]],
      ['⚡ Énergie', [['Pétrole Brent', 'brent', '$/baril', 'BZ=F'], ['Gaz naturel', 'gaz', '$/MMBtu', 'NG=F']]],
      ['⛏️ Métaux', [['Or', 'or', '$/once', 'GC=F'], ['Argent', 'argent', '$/once', 'SI=F'], ['Cuivre', 'cuivre', '$/livre', 'HG=F'], ['Aluminium', 'alu', '$/tonne', 'ALI=F']]],
      ['🇲🇦 Maroc', [['Phosphate', '', 'prix mensuel', ''], ['Engrais DAP', '', 'prix mensuel', '']]]
    ];
    var html = G.map(function (g) {
      return '<h2>' + g[0] + '</h2><div class="boite large">' + g[1].map(function (p) {
        var d = M[p[1]], v = '<small>' + p[2] + ' ↗</small>';
        if (d && d.prix) {
          var pc = d.veille ? (d.prix / d.veille - 1) * 100 : 0;
          var coul = pc >= 0 ? '#3ecf8e' : '#ff7a6b';
          v = d.prix.toLocaleString('fr-FR') + ' <small>' + p[2] + '</small> <span style="color:' + coul + '">' + (pc >= 0 ? '▲ +' : '▼ ') + pc.toFixed(2) + ' %</span>';
        }
        var lien = p[3] ? Y + encodeURIComponent(p[3]) : BM;
        return '<a class="ligne" href="' + lien + '" target="_blank" rel="noopener" style="text-decoration:none;color:inherit"><span>' + p[0] + '</span> <b>' + v + '</b></a>';
      }).join('') + '</div>';
    }).join('');
    return page('Matières premières', 'Touche un produit pour voir son graphique.', html +
      '<small>Cours à terme, Yahoo Finance, 10 à 15 min de retard possible. Orge, phosphate, DAP : Banque mondiale (mensuel).' + (ui.mat ? '' : ' Chargement…') + '</small>' + retour());
  }
  
  function vLivres() {
    setTimeout(voixResume, 0);
    var dern = (state.livres || []).filter(function (x) { return x.lu && x.pos; }).sort(function (a, b) { return b.lu - a.lu; })[0];
    var colls = state.collections || [], tri = ui.livreTri || 'lu';
    var compte = function (c) { return (state.livres || []).filter(function (x) { return (x.coll || []).indexOf(c) >= 0; }).length; };
    return page('Livres', 'Tes PDF et EPUB, gardés sur cet appareil.', (ui.msg ? '<div class="note">' + esc(ui.msg.text) + '</div>' : '') +
      (dern ? '<div class="lv-reprendre">' + couverture(dern) + '<span><b dir="auto">' + esc(dern.titre) + '</b><small>' + (dern.type === 'pdf' ? 'Page ' + dern.pos + (dern.total ? ' sur ' + dern.total : '') : 'Dernier passage lu') + ' · ' + (L.dayKey(new Date(dern.lu)) === L.dayKey(new Date()) ? 'aujourd’hui ' : dateCourte(L.dayKey(new Date(dern.lu))) + ' ') + hhmm(new Date(dern.lu)) + '</small><span class="lv-barre"><b style="width:' + (dern.pct || 0) + '%"></b></span></span><button class="puce verte compacte" data-act="livreouvrir" data-arg="' + esc(dern.id) + '">Reprendre</button></div>' : '') +
      '<div class="lv-outils"><input id="livre-q" type="search" placeholder="Chercher un titre ou un auteur" value="' + esc(ui.livreQ || '') + '" autocomplete="off" aria-label="Chercher un livre"><label class="puce verte fichier">＋ Livres<input id="livre-fichier" type="file" accept=".pdf,.epub,application/pdf,application/epub+zip" multiple></label></div>' +
      '<button class="lv-cata" data-act="voixcatalogue"><span aria-hidden="true">🎙️</span><span><b>Catalogue des voix</b><small id="lv-cata-s">Écouter et installer des voix plus naturelles</small></span><i aria-hidden="true">›</i></button>' +
      '<div class="langues lv-puces"><button class="choix' + (!ui.livreColl ? ' actif' : '') + '" data-act="livrecoll" data-arg="">Tous ' + (state.livres || []).length + '</button>' +
        colls.map(function (c) { return '<button class="choix' + (ui.livreColl === c ? ' actif' : '') + '" data-act="livrecoll" data-arg="' + esc(c) + '">' + esc(c) + ' ' + compte(c) + '</button>'; }).join('') +
        (ui.livreNouvColl ? '<form class="lv-coll-form" data-act="livrecollcreer"><input id="lv-coll" maxlength="24" placeholder="Nom" autocomplete="off"><button class="puce compacte" type="submit">OK</button></form>' : '<button class="choix" data-act="livrecollform">＋ Collection</button>') +
        '<select id="livre-tri" class="choix" aria-label="Trier les livres">' + [['lu', 'Dernière lecture'], ['titre', 'Titre'], ['auteur', 'Auteur'], ['ajout', 'Date d’ajout']].map(function (t) { return '<option value="' + t[0] + '"' + (tri === t[0] ? ' selected' : '') + '>' + t[1] + '</option>'; }).join('') + '</select></div>' +
      '<div id="lv-liste">' + grilleLivres() + '</div>' +
      ((state.livres || []).length ? '<small>' + plural(state.livres.length, 'livre') + ' · ' + taillePlace(state.livres.reduce(function (a, x) { return a + (x.taille || 0); }, 0)) + ' sur cet appareil.</small>' + (ui.livresPrets ? '<button class="principalb petit-bouton" data-act="livresenvoyer">Envoyer maintenant</button>' : '<button class="lien" data-act="livressauver">Envoyer une copie des livres dans Fichiers</button>') : '') +
      '<details class="aide-verrou"><summary>Bon à savoir</summary><small>Les livres restent sur cet appareil : rien n’est envoyé. Supprimer l’icône de BLESS les efface : garde une copie dans Fichiers. Les livres achetés et protégés (Kindle, Apple Books) ne s’ouvrent pas ailleurs que chez leur vendeur. Lecteurs : PDF.js (Mozilla, Apache 2.0), epub.js (BSD) et JSZip (MIT).</small></details>' + retour());
  }
  function vLivre() {
    var l = livreCourant();
    if (!l) return page('Livre', '', '<div class="boite large">Ce livre n’existe plus.</div>' + retour());
    var colls = state.collections || [];
    return page('Fiche du livre', l.type.toUpperCase() + ' · ' + taillePlace(l.taille || 0) + (l.total ? ' · ' + l.total + ' pages' : ''), (ui.msg ? '<div class="note">' + esc(ui.msg.text) + '</div>' : '') +
      '<div class="lv-fiche">' + couverture(l, true) + '<div class="lv-fiche-d"><button class="puce verte" data-act="livreouvrir" data-arg="' + esc(l.id) + '">' + (l.pos ? 'Reprendre (' + (l.pct || 0) + ' %)' : 'Lire') + '</button>' +
        (l.pos ? '<button class="puce" data-act="livredebut" data-arg="' + esc(l.id) + '">Depuis le début</button>' : '') +
        '<label class="puce fichier">Changer la couverture<input id="livre-couv" type="file" accept="image/*"></label></div></div>' +
      '<form class="boite large lv-form" data-act="livremaj"><label>Titre<input id="lv-titre" maxlength="120" value="' + esc(l.titre) + '" dir="auto"></label><label>Auteur<input id="lv-auteur" maxlength="80" value="' + esc(l.auteur || '') + '" dir="auto"></label><button class="bleu" type="submit">Enregistrer</button></form>' +
      (colls.length ? '<h2>Collections</h2><div class="langues">' + colls.map(function (c) { var on = (l.coll || []).indexOf(c) >= 0; return '<button class="choix' + (on ? ' actif' : '') + '" data-act="livrebascoll" data-arg="' + esc(c) + '" aria-pressed="' + on + '">' + (on ? '✓ ' : '') + esc(c) + '</button>'; }).join('') + '</div>' : '') +
      ((l.marques || []).length ? '<h2>Marque-pages</h2><div class="groupe">' + l.marques.map(function (m, i) { return '<div class="ligne"><span>🔖 ' + esc(m.label) + '</span><button class="lien" data-act="livremarquex" data-arg="' + i + '">Retirer</button></div>'; }).join('') + '</div>' : '') +
      '<div class="rang"><button class="puce danger" data-act="livresuppr" data-arg="' + esc(l.id) + '">' + (ui.sure === 'livre:' + l.id ? 'Oui, supprimer ce livre' : 'Supprimer ce livre') + '</button></div>' + retour());
  }
  function importerLivres(fichiers) {
    var ok = 0, ko = 0, doublons = 0;
    if (!state.livres) state.livres = [];
    ui.msg = { text: 'Import de ' + plural(fichiers.length, 'fichier') + '…' }; render();
    fichiers.reduce(function (ch, f) {
      return ch.then(function () {
        var t = Livres.type(f);
        if (!t) { ko++; return; }
        return Synchro.empreinte(f).then(function (h) {
          if (state.livres.some(function (x) { return x.h === h; })) { doublons++; return; }
          var id = 'lv' + Date.now().toString(36) + Math.random().toString(36).slice(2, 6);
          /* Le livre est vérifié avant d'être gardé : un EPUB abîmé est refusé et ne bloque pas les suivants. */
          return Livres.infos(f, t).catch(function (e) { if (e && e.abime) throw e; return {}; }).then(function (i) {
            return Sons.garder('livre:' + id, f).then(function () { return i; });
          }).then(function (i) {
            var nom = f.name.replace(/\.[^.]+$/, '').replace(/[_]+/g, ' ').trim();
            state.livres.push({ id: id, h: h, type: t, titre: (i.titre || nom || 'Sans titre').slice(0, 120), auteur: (i.auteur || '').slice(0, 80), taille: f.size, total: i.pages || 0, ajout: Date.now(), coll: ui.livreColl ? [ui.livreColl] : [] });
            save(); ok++;
            if (i.couverture) return poserCouv(id, i.couverture).catch(function () {});
          });
        }).catch(function () { ko++; });
      });
    }, Promise.resolve()).then(function () {
      ui.msg = { text: (ok ? plural(ok, 'livre') + ' ajouté' + (ok > 1 ? 's' : '') + '.' : '') + (doublons ? ' ' + plural(doublons, 'livre') + ' déjà là (pas de doublon).' : '') + (ko ? ' ' + plural(ko, 'fichier') + ' refusé' + (ko > 1 ? 's' : '') + ' (ni PDF ni EPUB, fichier abîmé, ou mémoire pleine).' : '') };
      render();
    });
  }
  function ouvrirLivre(id, debut) {
    var l = (state.livres || []).find(function (x) { return x.id === id; });
    if (!l) return;
    if (Livres.cache() && !debut && (Voix.etat() || {}).id === id) return Livres.revenir();
    Livres.fermer();
    if (debut) { l.pos = null; l.pct = 0; }
    if (!state.lvReglages) state.lvReglages = { taille: 100, police: 'serif', interligne: 1.6, theme: 'clair' };
    Sons.lire('livre:' + id).then(function (blob) {
      if (!blob) { ui.msg = { text: 'Le fichier de ce livre n’est plus sur cet appareil.' }; return render(); }
      var vu = 0, tard = null;
      Livres.ouvrir({ livre: l, blob: blob, couv: Sons.lire('couv:' + l.id).catch(function () { return null; }), teinte: teinteTitre(l.titre), reglages: state.lvReglages,
        soleil: function () { return Priere.nuit(lieu(), new Date()); },
        regle: function () { save(); },
        suivi: function (pos, pct, total) { l.pos = pos; l.pct = pct; if (total) l.total = total; l.lu = Date.now(); clearTimeout(tard); if (Date.now() - vu > 4000) { vu = Date.now(); save(); } else tard = setTimeout(function () { vu = Date.now(); save(); }, 900); miniMaj(); },
        marque: function (pos, label) { if (!l.marques) l.marques = []; if (!l.marques.some(function (m) { return m.pos === pos; })) l.marques.push({ pos: pos, label: label, at: Date.now() }); save(); },
        marques: function () { return l.marques || []; },
        reduit: function () { save(); ui.msg = { text: 'La lecture continue. Pour la mettre en pause ou l’arrêter : le petit lecteur dans Aujourd’hui.' }; render(); },
        fermer: function () { clearTimeout(tard); save(); render(); } });
    }).catch(function () { ui.msg = { text: 'Ce livre n’a pas pu être lu.' }; render(); });
  }
  /* Écran verrouillé ou BLESS quittée : la place dans le livre est écrite tout de suite. */
  function livreAbri() { if (window.Livres && Livres.ouvert()) save(); }
  document.addEventListener('visibilitychange', function () { if (document.hidden) livreAbri(); });
  window.addEventListener('pagehide', livreAbri);
  /* La voix qui lira les livres, sous le bouton du catalogue. */
  function voixResume() {
    CataVoix.installees().then(function (l) {
      var z = document.getElementById('lv-cata-s'); if (!z) return;
      var v = l.length ? CataVoix.courante(state.lvReglages || {}, 'en', l) : null;
      z.textContent = v && v.sorte === 'calc' ? 'Voix en anglais : ' + v.nom : l.length ? plural(l.length, 'voix').replace('voixs', 'voix') + ' sur cet appareil' : 'Écouter et installer des voix plus naturelles';
    });
  }
  function sauverLivres() {
    var l = state.livres || [];
    Promise.all(l.map(function (x) { return Sons.lire('livre:' + x.id).then(function (b) { return b ? new File([b], (x.titre.replace(/[\\/:*?"<>|]+/g, ' ').slice(0, 80) || x.id) + '.' + x.type, { type: b.type || (x.type === 'pdf' ? 'application/pdf' : 'application/epub+zip') }) : null; }); })).then(function (fs) {
      ui.livresPrets = fs.filter(Boolean);
      ui.msg = { text: plural(ui.livresPrets.length, 'livre') + ' prêt' + (ui.livresPrets.length > 1 ? 's' : '') + '. Appuie sur « Envoyer maintenant ».' }; render();
    });
  }
  /* ---------- mc-65 : Vidéos (formations) : fichiers dans la base « bless-videos » (videos.js), fiches dans state.formations ---------- */
  var VIMG = {}, vimgAttente = null;
  function vdRedessiner() { if (/^(videos|formation)$/.test(ui.view) && !(document.activeElement && /INPUT|TEXTAREA|SELECT/.test(document.activeElement.tagName))) render(); }
  function imageVideo(id) {
    if (VIMG[id] !== undefined) return VIMG[id];
    VIMG[id] = '';
    Videos.lire('i:' + id).then(function (b) {
      if (!b) return; VIMG[id] = URL.createObjectURL(b);
      if (!vimgAttente) vimgAttente = setTimeout(function () { vimgAttente = null; vdRedessiner(); }, 60);
    }).catch(function () {});
    return '';
  }
  function formationCourante() { return state.formations.find(function (f) { return f.id === ui.formId; }); }
  function vdVues(f) { return f.videos.filter(function (x) { return x.vu; }).length; }
  function vdSomme(f, k) { return f.videos.reduce(function (a, x) { return a + (x[k] || 0); }, 0); }
  function vdHeures(s) { var m = Math.max(1, Math.round(s / 60)); return m < 60 ? m + ' min' : Math.floor(m / 60) + ' h' + (m % 60 ? ' ' + pad(m % 60) : ''); }
  /* La vidéo à reprendre : la dernière ouverte si elle n'est pas finie, sinon la première pas encore vue après elle, sinon la première pas vue. */
  function vdProchaine(f) {
    var i = f.videos.findIndex(function (x) { return x.id === f.der; }), l = f.videos;
    if (i >= 0 && !l[i].vu) return l[i];
    return l.slice(i + 1).concat(l).filter(function (x) { return !x.vu; })[0] || l[0];
  }
  function vdImage(x, coin, pct) {
    var u = x && imageVideo(x.id), h = x ? (x.id.charCodeAt(x.id.length - 1) * 37 + x.id.charCodeAt(x.id.length - 2) * 11) % 360 : 210;
    return '<span class="vd-img"' + (u ? '' : ' style="background:linear-gradient(135deg,hsl(' + h + ' 45% 26%),hsl(' + h + ' 50% 48%))"') + '>' + (u ? '<img src="' + u + '" alt="">' : '') + (coin ? '<em>' + coin + '</em>' : '') + (pct ? '<i style="width:' + pct + '%"></i>' : '') + '</span>';
  }
  function vdPct(x) { return !x.vu && x.pos > 1 && x.duree ? Math.min(100, Math.round(100 * x.pos / x.duree)) : 0; }
  function vdEtat(x) { var p = vdPct(x); return x.vu ? 'Vue' : p ? 'Reste ' + vdHeures(x.duree - x.pos) : 'Pas encore vue'; }
  function vdLigne(x, attr) {
    return '<button class="vd-ligne" ' + attr + '>' + vdImage(x, x.duree ? Videos.mn(x.duree) : '', vdPct(x)) + '<span class="vd-txt"><b dir="auto">' + esc(x.nom) + '</b><small>' + vdEtat(x) + '</small></span>' +
      '<span class="vd-rond' + (x.vu ? ' oui' : '') + '" aria-hidden="true">' + (x.vu ? '✓' : '') + '</span></button>';
  }
  function vdNote() {
    var e = Videos.enCours();
    if (e) return '<div class="note vd-import" role="status"><span id="vd-av">' + vdAvance(e) + '</span><button class="puce compacte" data-act="videostop">Arrêter</button></div>';
    return ui.msg ? '<div class="note" role="status">' + esc(ui.msg.text) + '</div>' : '';
  }
  function vdAvance(e) { return e.i ? 'Vidéo ' + e.i + ' sur ' + e.n + ' : ' + esc(e.nom) + '<small>Garde BLESS ouverte jusqu’à la fin.</small>' : 'Import…'; }
  function vdChoix(id, texte, classe) { return '<label class="' + classe + ' fichier">' + texte + '<input id="' + id + '" type="file" accept="video/mp4,video/quicktime,video/x-m4v,.mp4,.mov,.m4v" multiple></label>'; }
  var DOSSIER = 'webkitdirectory' in document.createElement('input');
  function vVideos() {
    var l = state.formations.slice().sort(function (a, b) { return (b.lu || b.ajout) - (a.lu || a.ajout); });
    var der = l.filter(function (f) { return f.lu && f.videos.length && vdVues(f) < f.videos.length; })[0], x = der && vdProchaine(der);
    var nb = l.reduce(function (a, f) { return a + f.videos.length; }, 0), poids = l.reduce(function (a, f) { return a + vdSomme(f, 'taille'); }, 0), occupe = !!Videos.enCours();
    if (!occupe) vdPerdues();
    return page('Vidéos', 'Tes formations, gardées sur cet appareil.', vdNote() +
      (x ? '<div class="lv-reprendre vd-rep">' + vdImage(x, '', vdPct(x)) + '<span><b dir="auto">' + esc(x.nom) + '</b><small dir="auto">' + esc(der.nom) + '</small><small>' + (vdPct(x) ? Videos.mn(x.pos) + ' sur ' + Videos.mn(x.duree) : 'À commencer') + '</small></span><button class="puce verte compacte" data-act="videojouer" data-arg="' + esc(der.id + '|' + x.id) + '">Reprendre</button></div>' : '') +
      (occupe ? '' : vdChoix('videos-neuves', '＋ Importer une formation', 'principalb') +
        (DOSSIER ? '<label class="lien fichier vd-dossier">Choisir un dossier entier<input id="videos-dossier" type="file" webkitdirectory multiple></label>' : '')) +
      (ui.vdPerdues && !occupe ? '<div class="boite large vd-perdues">' + plural(ui.vdPerdues.length, 'vidéo') + ' sur cet appareil sans formation. <button class="puce compacte" data-act="videoretrouver">Les ranger</button></div>' : '') +
      (l.length ? '<div class="vd-grille">' + l.map(function (f) {
        var n = f.videos.length, v = vdVues(f);
        return '<button class="vd-carte" data-act="formation" data-arg="' + esc(f.id) + '">' + vdImage(f.videos[0], plural(n, 'vidéo')) + '<b dir="auto">' + esc(f.nom) + '</b><small>' + (n && v === n ? 'Terminée' : v ? plural(v, 'vue') + ' sur ' + n : f.lu ? 'Commencée' : 'Pas commencée') + '</small><span class="lv-barre"><b style="width:' + (n ? Math.round(100 * v / n) : 0) + '%"></b></span></button>';
      }).join('') + '</div><small>' + plural(l.length, 'formation') + ' · ' + plural(nb, 'vidéo') + ' · ' + taillePlace(poids) + ' sur cet appareil.</small>'
        : occupe ? '' : '<div class="boite large">Aucune formation pour le moment. Choisis toutes les vidéos d’une formation d’un coup : BLESS les range dans l’ordre de leurs numéros.</div>') +
      '<details class="aide-verrou"><summary>Bon à savoir</summary><small>Chaque vidéo est copiée dans BLESS : elle prend de la place en plus de l’original. Rien n’est envoyé. Supprimer l’icône de BLESS efface les vidéos : garde les originaux ailleurs. Formats : MP4, M4V et MOV. Les MKV, AVI et WMV ne se lisent pas. Les vidéos protégées par leur vendeur non plus.</small></details>' + retour());
  }
  /* Des fichiers restés sans fiche (ancienne copie remise en place) : on propose de les ranger, on n'efface jamais tout seul. */
  var perduesLu = 0;
  function vdPerdues() {
    if (Date.now() - perduesLu < 5000) return; perduesLu = Date.now();
    Videos.cles().then(function (l) {
      var su = {}; state.formations.forEach(function (f) { f.videos.forEach(function (x) { su[x.id] = 1; }); });
      l = l.filter(function (id) { return !su[id]; });
      if (Videos.enCours() || l.length === (ui.vdPerdues || []).length) return;
      ui.vdPerdues = l.length ? l : null; if (ui.view === 'videos') vdRedessiner();
    }).catch(function () {});
  }
  function vFormation() {
    var f = formationCourante();
    if (!f) return page('Formation', '', '<div class="boite large">Cette formation n’existe plus.</div>' + retour());
    var n = f.videos.length, v = vdVues(f), x = n && vdProchaine(f), sect = null, occupe = !!Videos.enCours(), mode = occupe ? '' : ui.vdMode || '';
    return page('<span dir="auto">' + esc(f.nom) + '</span>', plural(n, 'vidéo') + (vdSomme(f, 'duree') ? ' · ' + vdHeures(vdSomme(f, 'duree')) : '') + ' · ' + taillePlace(vdSomme(f, 'taille')), vdNote() +
      (mode === 'modif' ? '<form class="boite large lv-form" data-act="formationnom"><label>Nom de la formation<input id="vd-nom" maxlength="80" value="' + esc(f.nom) + '" dir="auto"></label><button class="bleu" type="submit">Enregistrer</button></form>' : '') +
      (n && !mode ? '<div class="vd-prog"><span class="lv-barre"><b style="width:' + Math.round(100 * v / n) + '%"></b></span><small>' + (v === n ? 'Terminée' : plural(v, 'vue') + ' sur ' + n) + '</small></div>' +
        '<button class="principalb vd-grand" data-act="videojouer" data-arg="' + esc(f.id + '|' + x.id) + '">' + (v === n ? 'Revoir depuis le début' : f.lu ? 'Reprendre la vidéo ' + (f.videos.indexOf(x) + 1) : 'Commencer') + '</button>' : '') +
      (occupe ? '' : '<div class="rang">' + (mode ? '<button class="puce verte" data-act="videomode" data-arg="">Terminé</button>' : vdChoix('videos-plus', '＋ Vidéos', 'puce') + (n > 1 ? '<button class="puce" data-act="videomode" data-arg="ordre">Changer l’ordre</button>' : '') + '<button class="puce" data-act="videomode" data-arg="modif">Modifier</button>') + '</div>') +
      '<div class="vd-liste">' + f.videos.map(function (y, i) {
        var t = y.sect && y.sect !== sect ? '<h2>' + esc(y.sect) + '</h2>' : ''; sect = y.sect;
        if (mode === 'ordre') return '<div class="vd-ligne"><span class="vd-txt"><b dir="auto">' + esc(y.nom) + '</b></span><button class="rond" data-act="videobouge" data-arg="' + i + '|-1" aria-label="Monter ' + esc(y.nom) + '"' + (i ? '' : ' disabled') + '>↑</button><button class="rond" data-act="videobouge" data-arg="' + i + '|1" aria-label="Descendre ' + esc(y.nom) + '"' + (i < n - 1 ? '' : ' disabled') + '>↓</button></div>';
        if (mode === 'modif') return '<div class="vd-ligne"><input class="vd-renom" id="vr-' + esc(y.id) + '" maxlength="120" value="' + esc(y.nom) + '" dir="auto" aria-label="Nom de la vidéo ' + (i + 1) + '"><button class="puce danger compacte" data-act="videosuppr" data-arg="' + esc(y.id) + '">' + (ui.sure === 'video:' + y.id ? 'Oui, retirer' : 'Retirer') + '</button></div>';
        return t + vdLigne(y, 'data-act="videojouer" data-arg="' + esc(f.id + '|' + y.id) + '"');
      }).join('') + '</div>' +
      (n ? '' : '<div class="boite large">Aucune vidéo ici. Touche « ＋ Vidéos ».</div>') +
      (mode === 'modif' ? '<div class="rang"><button class="puce danger" data-act="formationsuppr">' + (ui.sure === 'form:' + f.id ? 'Oui, supprimer la formation et ses vidéos' : 'Supprimer la formation') + '</button></div>' : '') + retour());
  }
  function importerVideos(liste, vers) {
    if (Videos.enCours() || !liste.length) return;
    var autres = liste.filter(function (f) { return Videos.sorte(f) === 'autre'; }), l = Videos.ordonner(liste.filter(function (f) { return Videos.sorte(f) === 'ok'; }));
    var F = vers || { id: 'fo' + Date.now().toString(36), nom: Videos.nomDossier(l) || 'Ma formation', ajout: Date.now(), lu: 0, videos: [] };
    var total = l.length; l = l.filter(function (f) { return !F.videos.some(function (x) { return x.f === f.name && x.taille === f.size && x.sect === (f.webkitRelativePath || '').split('/').slice(1, -1).join(' · ').replace(/_+/g, ' ').slice(0, 80); }); });
    var deja = total - l.length, somme = l.reduce(function (a, f) { return a + f.size; }, 0);
    function refus(t) { ui.msg = { text: t }; render(); }
    var motAutres = autres.length ? ' ' + plural(autres.length, 'fichier') + ' dans un format que l’appareil ne lit pas (' + autres.slice(0, 3).map(function (f) { return f.name; }).join(', ') + (autres.length > 3 ? '…' : '') + ').' : '';
    if (!l.length) return refus(deja ? 'Ces vidéos sont déjà dans la formation.' + motAutres : 'Aucune vidéo MP4 ou MOV trouvée.' + motAutres);
    (navigator.storage && navigator.storage.estimate ? navigator.storage.estimate().catch(function () { return {}; }) : Promise.resolve({})).then(function (e) {
      if (Videos.enCours()) return;
      if (e.quota && somme > e.quota - (e.usage || 0)) return refus('Pas assez de place : ces vidéos font ' + taillePlace(somme) + ', BLESS peut encore garder ' + taillePlace(Math.max(0, e.quota - (e.usage || 0))) + '.');
      ui.msg = null; ui.vdMode = '';
      var p = Videos.importer({ fichiers: l,
        avance: function (x) { var z = document.getElementById('vd-av'); if (z) z.innerHTML = vdAvance(x); },
        ajoute: function (x) {
          if (state.formations.indexOf(F) < 0) { var m = state.formations.filter(function (y) { return y.id === F.id; })[0]; if (m) F = m; else state.formations.push(F); }
          F.videos.push(x); save(); vdRedessiner();
        } });
      render();
      p.then(function (r) {
        var t = r.ok ? plural(r.ok, 'vidéo') + ' ajoutée' + (r.ok > 1 ? 's' : '') + '.' : 'Aucune vidéo ajoutée.';
        if (deja) t += ' ' + plural(deja, 'vidéo') + ' déjà là.';
        if (r.arret) t += ' Import arrêté.';
        if (r.plein) t += ' La mémoire est pleine : libère de la place, puis réimporte la suite.';
        if (r.illisibles.length) t += ' ' + plural(r.illisibles.length, 'vidéo') + ' que l’appareil n’arrive pas à lire (' + r.illisibles.slice(0, 3).join(', ') + (r.illisibles.length > 3 ? '…' : '') + ').';
        if (r.erreurs) t += ' ' + plural(r.erreurs, 'vidéo') + ' en échec : réessaie.';
        if (r.ok && !vers && ui.view === 'videos') { ui.formId = F.id; ui.vdMode = Videos.nomDossier(l) ? '' : 'modif'; ouvrir('formation'); }
        if (/^(videos|formation)$/.test(ui.view)) { ui.msg = { text: t + motAutres }; vdRedessiner(); }
      });
    });
  }
  function ouvrirVideo(arg) {
    var k = String(arg).split('|'), f = state.formations.find(function (y) { return y.id === k[0]; }); if (!f || !f.videos.length) return;
    if (vdVues(f) === f.videos.length && ui.view === 'formation' && k[1] === vdProchaine(f).id) f.videos[0].pos = 0;
    ui.msg = null;
    Videos.ouvrir({ nom: f.nom, videos: f.videos, depart: k[1], ligne: vdLigne,
      vitesse: function (x) { if (x) { state.videoVit = x; save(); } return state.videoVit || 1; },
      choisie: function (x) { f.der = x.id; f.lu = Date.now(); save(); },
      note: function (ecrire) { f.lu = Date.now(); if (ecrire) save(); },
      silence: function () { if (Sons.etat().joue) Sons.pause(); if (Livres.cache()) Voix.pause(); },
      ferme: function () { save(); render(); } });
  }
  function vMusique() {
    synchroMusique(false);
    var onglet = ui.musOnglet === 'albums' ? 'albums' : 'morceaux';
    var haut = '<div class="langues coran-onglets"><button class="choix' + (onglet === 'morceaux' ? ' actif' : '') + '" data-act="musonglet" data-arg="morceaux">🎵 Morceaux ' + mesSons('musique').length + '</button>' +
      '<button class="choix' + (onglet === 'albums' ? ' actif' : '') + '" data-act="musonglet" data-arg="albums">💿 Albums ' + (state.albums || []).length + '</button></div>';
    if (onglet === 'albums') return page('Musique', 'Tes albums et dossiers.', haut + (ui.msg ? '<div class="note">' + esc(ui.msg.text) + '</div>' : '') + lecteurBarre('musique') + grilleAlbums() + retour());
    return page('Musique', 'Tes morceaux, gardés sur l’iPhone.', haut + (ui.msg ? '<div class="note">' + esc(ui.msg.text) + '</div>' : '') +
      lecteurBarre('musique') + parolesCadre() + outilsSons('musique') + listeSons('musique') +
      (mesSons('musique').length ? '<small>' + plural(mesSons('musique').length, 'morceau').replace('morceaus', 'morceaux') + ' · ' + taillePlace(mesSons('musique').reduce(function (a, x) { return a + (x.taille || 0); }, 0)) + ' sur l’iPhone.</small>' : '') +
      aideSons('musique') + retour());
  }
  function vAlbum() {
    var a = albumCourant();
    if (!a) return page('Album', '', '<div class="boite large">Cet album n’existe plus.</div>' + retour());
    var tous = mesSons('musique'), e = Sons.etat();
    var morceaux = a.pistes.map(function (id) { return tous.filter(function (x) { return x.id === id; })[0]; }).filter(Boolean);
    var menu = ui.albumMenu ? '<div class="alb-menu" role="group" aria-label="Options de l’album"><label>' + trait('image') + 'Changer la pochette<input id="alb-image" type="file" accept="image/*"></label>' +
        '<button data-act="albumform" data-arg="renommer">' + trait('crayon') + 'Renommer</button>' +
        '<button class="danger" data-act="albumsupprimer">' + trait('corbeille') + (ui.sure === 'album' ? 'Oui, supprimer l’album' : 'Supprimer l’album') + '</button>' +
        (ui.sure === 'album' ? '<small>Tes morceaux restent dans Musique : seul l’album disparaît.</small>' : '') + '</div>' : '';
    var tete = '<div class="alb-tete' + (ui.albumMenu ? ' ouverte' : '') + '">' + grandePochette(a, 'alb-poch grand') + '<div class="alb-infos">' +
      (ui.albumForm === 'renommer' ? '<form class="alb-renommer" data-act="albumrenommer"><input id="alb-nom" maxlength="40" value="' + esc(a.nom) + '" autocomplete="off"><button class="bleu" type="submit">OK</button></form>' : '<div class="alb-nom-l"><h2 dir="auto">' + esc(a.nom) + '</h2><button class="ico-b" data-act="albummenu" aria-expanded="' + !!ui.albumMenu + '" aria-label="Options de l’album">' + trait('points') + '</button>' + menu + '</div>') +
      '<small>' + plural(morceaux.length, 'morceau').replace('morceaus', 'morceaux') + '</small>' +
      (morceaux.length ? '<button class="principalb" data-act="albumlire">▶ Lire l’album</button>' : '') + '</div>' +
      '</div>';
    var liste = morceaux.length ? '<div class="pistes fine">' + morceaux.map(function (x) {
      return '<div class="piste' + (e.id === x.id ? ' en-cours' : '') + '">' + pisteTete(x, 'albumpiste') +
        '<button class="piste-x" data-act="albumretirer" data-arg="' + esc(x.id) + '" aria-label="Retirer ' + esc(x.nom) + ' de l’album">−</button></div>';
    }).join('') + '</div>' : '<div class="boite large">Album vide. Ajoute des morceaux ci-dessous.</div>';
    var choix = ui.albumAjout ? '<div class="boite large alb-choix"><b>Ajouter des morceaux</b><small>Touche un morceau pour l’ajouter ou le retirer. Un morceau peut être dans plusieurs albums.</small>' +
      (tous.length ? tous.map(function (x) {
        var dedans = a.pistes.indexOf(x.id) >= 0;
        return '<button class="alb-coche' + (dedans ? ' on' : '') + '" data-act="albumbasculer" data-arg="' + esc(x.id) + '" aria-pressed="' + dedans + '"><span>' + (dedans ? '✓' : '＋') + '</span><b dir="auto">' + esc(x.nom) + '</b></button>';
      }).join('') : '<small>Importe d’abord de la musique (onglet Morceaux).</small>') + '<button class="secondaire" data-act="albumajout" data-arg="">Terminé</button></div>'
      : '<button class="principalb" data-act="albumajout" data-arg="1">＋ Ajouter des morceaux</button>';
    return page('Album', 'Tes morceaux restent aussi dans Musique.', (ui.msg ? '<div class="note">' + esc(ui.msg.text) + '</div>' : '') + lecteurBarre('musique') + parolesCadre() + tete + choix + liste + retour());
  }
  /* Import : chaque fichier est gardé dans la mémoire de BLESS (pas de copie ailleurs). */
  function importer(g, fichiers) {
    var ok = 0, ko = 0, gros = 0, video = 0, pochettes = 0;
    if (g === 'coran') coranCharger();
    ui.msg = { text: 'Import de ' + plural(fichiers.length, 'fichier') + '…' }; render();
    fichiers.reduce(function (ch, f) {
      return ch.then(function () {
        if (!/^(audio|video)\//.test(f.type) && !/\.(mp3|m4a|aac|wav|ogg|opus|flac|mp4|m4v|mov|3gp|webm)$/i.test(f.name)) { ko++; return; }
        if (f.size > 900 * 1048576) { gros++; return; }
        var id = 'son' + Date.now().toString(36) + Math.random().toString(36).slice(2, 7);
        var d = 0;
        return Sons.garder(id, f).then(function () { return Sons.duree(f); }).then(function (x) { d = x; return Sons.etiquettes(f, f.name); }).then(function (t) {
          if (/^video\//.test(f.type) || /\.(mp4|m4v|mov|3gp|webm)$/i.test(f.name)) video++;
          if (!state.sons) state.sons = [];
          var fichier = f.name.replace(/\.[^.]+$/, '').replace(/[_]+/g, ' ').trim().slice(0, 80);
          var x = { id: id, genre: g, nom: (t.titre || fichier || 'Sans titre').slice(0, 80), nomFichier: fichier, taille: f.size, duree: d, ajout: Date.now() };
          if (t.titre) x.titre = t.titre.slice(0, 80);
          if (t.artiste) x.artiste = t.artiste.slice(0, 60);
          if (t.album) x.albumTag = t.album.slice(0, 60);
          if (g === 'coran') { var sv = devinerSourate(x); if (sv !== undefined) x.sourate = sv; }
          state.sons.push(x); save(); ok++;
          if (g === 'coran') versetsLancer(x.id);
          if (t.image) return poserPochette(id, t.image).then(function () { if (t.image) pochettes++; }).catch(function () {});
        }).catch(function () { ko++; });
      });
    }, Promise.resolve()).then(function () {
      ui.msg = { text: (ok ? plural(ok, 'fichier') + ' ajouté' + (ok > 1 ? 's' : '') + '.' : '') + (video ? ' Vidéo : seul le son est joué.' : '') + (pochettes ? ' ' + plural(pochettes, 'pochette') + ' trouvée' + (pochettes > 1 ? 's' : '') + '.' : '') + (ko ? ' ' + plural(ko, 'fichier') + ' refusé' + (ko > 1 ? 's' : '') + ' (ni son ni vidéo, ou mémoire pleine).' : '') + (gros ? ' ' + plural(gros, 'fichier') + ' trop gros (plus de 900 Mo).' : '') };
      render();
    });
  }

  /* ---------- Global Economic Radio (mc-35) ----------
     Radios en direct (flux officiels vérifiés) et podcasts (émissions enregistrées), dans radio.js.
     Les épisodes viennent de la recherche d'Apple (itunes.apple.com/lookup), le flux RSS officiel sert de secours.
     Pas d'articles ici : seulement du son. Favoris : state.radioFav (ids des médias). */
  var RAD = { ep: {}, art: null, chargeArt: false };
  function radLire(k) { try { return JSON.parse(localStorage.getItem(k) || 'null'); } catch (e) { return null; } }
  function radGarder(k, v) { try { localStorage.setItem(k, JSON.stringify(v)); } catch (e) { /* plein */ } }
  function radRendre() { if (/^radio/.test(ui.view)) { var a = document.activeElement; if (a && a.id === 'radio-q') return radioResultatsMaj(); render(); } }
  /* Les pochettes des podcasts (une seule demande pour toutes, gardée 7 jours). */
  function radioPochettes() {
    if (RAD.art || RAD.chargeArt) return;
    var c = radLire('bless-radio-art');
    if (c && Date.now() - c.t < 7 * 864e5) { RAD.art = c.art; return; }
    var ids = [];
    RADIO.SOURCES.forEach(function (s) { (s.podcasts || []).forEach(function (p) { ids.push(p.apple); }); });
    RAD.chargeArt = true;
    fetch('https://itunes.apple.com/lookup?id=' + ids.join(',')).then(function (r) { return r.json(); }).then(function (d) {
      var art = {};
      (d.results || []).forEach(function (x) { if (x.collectionId && x.artworkUrl600) art[x.collectionId] = x.artworkUrl600.replace('600x600bb', '300x300bb'); });
      RAD.art = art; RAD.chargeArt = false; radGarder('bless-radio-art', { t: Date.now(), art: art }); radRendre();
    }).catch(function () { RAD.art = {}; RAD.chargeArt = false; });
  }
  function pochette(apple) { return RAD.art && RAD.art[apple] || ''; }
  /* Les derniers épisodes d'un podcast (gardés 3 heures). */
  function radioEpisodes(apple) {
    var e = RAD.ep[apple];
    if (!e) { var c = radLire('bless-radio-ep-' + apple); if (c) e = RAD.ep[apple] = c; }
    if (e && (e.charge || Date.now() - e.t < 3 * 36e5)) return e;
    var x = RADIO.podcast(apple), vieux = e;
    e = RAD.ep[apple] = { t: 0, charge: true, eps: vieux ? vieux.eps : [] };
    var fini = function (eps, via) {
      RAD.ep[apple] = { t: Date.now(), eps: eps, via: via };
      if (eps.length) radGarder('bless-radio-ep-' + apple, RAD.ep[apple]);
      radRendre();
    };
    fetch('https://itunes.apple.com/lookup?id=' + apple + '&media=podcast&entity=podcastEpisode&limit=12').then(function (r) { if (!r.ok) throw new Error(r.status); return r.json(); }).then(function (d) {
      var eps = (d.results || []).filter(function (r) { return r.wrapperType === 'podcastEpisode' && r.episodeUrl; }).map(function (r) {
        return { id: 'ep' + r.trackId, titre: r.trackName, url: r.episodeUrl, date: r.releaseDate, duree: Math.round((r.trackTimeMillis || 0) / 1000) };
      });
      if (!eps.length) throw new Error('vide');
      fini(eps, 'apple');
    }).catch(function () {
      if (!x || !x.pod.rss) return fini(vieux ? vieux.eps : [], 'aucun');
      fetch(x.pod.rss).then(function (r) { return r.text(); }).then(function (t) {
        var doc = new DOMParser().parseFromString(t, 'text/xml'), eps = [];
        Array.prototype.slice.call(doc.querySelectorAll('item'), 0, 12).forEach(function (it, i) {
          var enc = it.querySelector('enclosure'); if (!enc || !enc.getAttribute('url')) return;
          eps.push({ id: 'rss' + apple + '-' + i, titre: (it.querySelector('title') || {}).textContent || 'Épisode', url: enc.getAttribute('url'), date: (it.querySelector('pubDate') || {}).textContent || '', duree: 0 });
        });
        fini(eps, 'rss');
      }).catch(function () { fini(vieux ? vieux.eps : [], 'aucun'); });
    });
    return RAD.ep[apple];
  }
  function logoMedia(s, petit) {
    var p = (s.podcasts || [])[0], img = s.podcastSeul && p ? pochette(p.apple) : '';
    return '<span class="r-logo' + (petit ? ' petit' : '') + '" style="background:linear-gradient(135deg,' + s.c1 + ',' + s.c2 + ');color:' + (s.texte || '#fff') + '" aria-hidden="true">' +
      (img ? '<img src="' + esc(img) + '" alt="" loading="lazy" onerror="this.remove()">' : '') + '<b' + (s.sigle.length > 3 ? ' class="long"' : '') + '>' + esc(s.sigle) + '</b></span>';
  }
  function badgeDirect() { return '<span class="r-badge direct"><i></i>EN DIRECT</span>'; }
  function badgePodcast() { return '<span class="r-badge pod">🎧 PODCAST</span>'; }
  function directs() { return RADIO.SOURCES.filter(function (s) { return s.direct; }); }
  /* La file du lecteur pour les directs : on passe d'une radio à l'autre avec Précédent / Suivant (aussi écran verrouillé). */
  function itemDirect(s) { return { id: 'live:' + s.id, url: s.direct.url, nom: s.nom + (s.direct.titre && s.direct.titre !== s.nom ? ' · ' + s.direct.titre : ''), artiste: 'BLESS · Radio en direct', direct: true, src: s.id }; }
  function lancerDirect(id) {
    var l = directs(), maroc = l.filter(function (s) { return s.cat === 'maroc'; }), autres = l.filter(function (s) { return s.cat !== 'maroc'; });
    var fav = (state.radioFav || []);
    var ordre = maroc.concat(autres).sort(function (a, b) { return (fav.indexOf(b.id) >= 0) - (fav.indexOf(a.id) >= 0); });
    Sons.lancerFlux('radio', ordre.map(itemDirect), 'live:' + id);
  }
  function radioFav(id) { return (state.radioFav || []).indexOf(id) >= 0; }
  function lecteurRadio() {
    var e = Sons.etat(), f = e.flux;
    if (e.genre !== 'radio' || !f) return '';
    var s = RADIO.source(f.src) || { nom: '', sigle: '·', c1: '#333', c2: '#555' };
    var etatTxt = e.joue ? (e.attente ? 'Connexion…' : f.direct ? '' : 'Lecture') : 'En pause';
    return '<div class="lecteur radio-lecteur" role="region" aria-label="Lecteur radio">' +
      '<div class="rl-tete">' + logoMedia(s, true) + '<div class="rl-nom"><b dir="auto">' + esc(f.nom) + '</b><small>' + (f.direct ? badgeDirect() : badgePodcast()) + ' ' + etatTxt + '</small></div></div>' +
      (f.direct ? '' : '<input id="lect-r" type="range" min="0" max="1000" value="' + (e.d ? Math.round(1000 * e.t / e.d) : 0) + '" aria-label="Position dans l’épisode"><small id="lect-t" class="lect-t">' + minSec(e.t) + ' / ' + minSec(e.d) + '</small>') +
      '<div class="lect-boutons"><button class="lect-b" data-act="sonstop" aria-label="Arrêter">' + LB.stop + '</button><button class="lect-b" data-act="sonprec" aria-label="' + (f.direct ? 'Radio précédente' : 'Épisode précédent') + '">' + LB.prec + '</button>' +
      '<button class="lect-b grand" data-act="' + (e.joue ? 'sonpause' : 'sonjouer') + '" aria-label="' + (e.joue ? 'Pause' : 'Lecture') + '">' + (e.joue ? LB.pause : LB.jouer) + '</button>' +
      '<button class="lect-b" data-act="sonsuiv" aria-label="' + (f.direct ? 'Radio suivante' : 'Épisode suivant') + '">' + LB.suiv + '</button><span class="lect-b vide" aria-hidden="true"></span></div>' +
      (Sons.volumeReglable() ? '<label class="rl-vol"><span aria-hidden="true">🔈</span><input id="radio-vol" type="range" min="0" max="100" value="' + Math.round(Sons.volume() * 100) + '" aria-label="Volume"><span aria-hidden="true">🔊</span></label>'
        : '<small class="rl-vol-note">🔊 Volume : avec les boutons sur le côté de l’iPhone (Apple ne laisse pas une app web le régler).</small>') +
      '<div class="rp seul">' + minBouton() + '</div></div>' + minCadre('radio');
  }
  /* Passer vite d'une radio marocaine à une radio internationale. */
  function rangDirects() {
    var e = Sons.etat(), cur = e.genre === 'radio' && e.flux && e.flux.direct ? e.flux.src : null;
    var bouton = function (s) {
      return '<button class="r-rapide' + (cur === s.id ? ' actif' : '') + '" data-act="radiodirect" data-arg="' + s.id + '" aria-label="Écouter ' + esc(s.nom) + ' en direct">' + logoMedia(s, true) + '<span>' + esc(s.nom.replace(' Radio', '').replace('Radio ', '')) + '</span></button>';
    };
    var l = directs();
    return '<div class="r-rapides"><small class="r-titre-rang">🔴 En direct · touche pour passer d’une radio à l’autre</small><div class="r-defile">' +
      '<span class="r-sep">🇲🇦 Maroc</span>' + l.filter(function (s) { return s.cat === 'maroc'; }).map(bouton).join('') +
      '<span class="r-sep">🌍 Monde</span>' + l.filter(function (s) { return s.cat !== 'maroc'; }).map(bouton).join('') + '</div></div>';
  }
  function carteMedia(s) {
    var langues = s.langues.map(function (l) { return RADIO.LANGUES[l]; }).join(', ');
    return '<div class="r-carte">' +
      '<button class="r-ouvrir" data-act="radiosrc" data-arg="' + s.id + '">' + logoMedia(s) +
        '<span class="r-txt"><b>' + esc(s.nom) + '</b><small>' + esc(s.pays) + ' · ' + langues + '</small><span class="r-badges">' + (s.direct ? badgeDirect() : '') + (s.podcasts ? badgePodcast() : '') + '</span></span></button>' +
      '<div class="r-actions">' +
        (s.direct ? '<button class="r-jouer" data-act="radiodirect" data-arg="' + s.id + '" aria-label="Écouter ' + esc(s.nom) + ' en direct">' + LB.jouer + '</button>' : '') +
        '<button class="r-etoile' + (radioFav(s.id) ? ' on' : '') + '" data-act="radiofav" data-arg="' + s.id + '" aria-label="' + (radioFav(s.id) ? 'Retirer des favoris' : 'Ajouter aux favoris') + '">' + (radioFav(s.id) ? '★' : '☆') + '</button>' +
      '</div></div>';
  }
  function sansAccents(t) { return String(t).normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase(); }
  function radioFiltre() {
    var q = sansAccents(ui.radioQ || ''), f = ui.radioF || 'tout', lg = ui.radioL || '';
    return RADIO.SOURCES.filter(function (s) {
      if (f === 'fav' && !radioFav(s.id)) return false;
      if (f === 'direct' && !s.direct) return false;
      if (f === 'podcast' && !s.podcasts) return false;
      if (lg && s.langues.indexOf(lg) < 0) return false;
      if (!q) return true;
      var cat = RADIO.CATS.filter(function (c) { return c.id === s.cat; })[0];
      var tout = [s.nom, s.pays, s.langues.map(function (l) { return RADIO.LANGUES[l] + ' ' + l; }).join(' '), cat.nom, cat.en, s.direct ? 'direct live radio' : '', s.podcasts ? 'podcast ' + s.podcasts.map(function (p) { return p.nom; }).join(' ') : ''].join(' ');
      return sansAccents(tout).indexOf(q) >= 0;
    });
  }
  function radioResultats() {
    var l = radioFiltre(), filtre = ui.radioQ || (ui.radioF && ui.radioF !== 'tout') || ui.radioL;
    if (!l.length) return '<div class="boite large">' + (ui.radioF === 'fav' && !ui.radioQ ? 'Aucun favori pour le moment. Touche ☆ à côté d’une radio pour l’ajouter.' : 'Rien trouvé. Essaie un nom, un pays (Maroc, France…), une langue ou « bourse ».') + '</div>';
    if (filtre) return '<div class="r-liste">' + l.map(carteMedia).join('') + '</div>';
    return RADIO.CATS.map(function (c) {
      var d = l.filter(function (s) { return s.cat === c.id; });
      return d.length ? '<h2 class="r-cat">' + c.ico + ' ' + c.nom + ' <small>' + c.en + '</small></h2><div class="r-liste">' + d.map(carteMedia).join('') + '</div>' : '';
    }).join('');
  }
  function radioResultatsMaj() { var b = document.getElementById('radio-resultats'); if (b) b.innerHTML = radioResultats() + (ui.radioQ ? '' : ''); var c = document.getElementById('radio-conseils'); if (c) c.style.display = ui.radioQ ? 'none' : ''; }
  function conseils() {
    return '<div id="radio-conseils"' + (ui.radioQ || (ui.radioF && ui.radioF !== 'tout') || ui.radioL ? ' style="display:none"' : '') + '><h2 class="r-cat">⭐ Recommended for Investors <small>Pour suivre la Bourse de Casablanca et les marchés</small></h2><div class="r-conseils">' +
      RADIO.CONSEILS.map(function (k) {
        var s = RADIO.source(k.src), p = k.apple ? RADIO.podcast(k.apple) : null;
        if (k.type === 'direct') return '<button class="r-conseil" data-act="radiodirect" data-arg="' + s.id + '">' + logoMedia(s, true) + '<span><b>' + esc(s.nom) + '</b>' + badgeDirect() + '<small>' + esc(k.pourquoi) + '</small></span></button>';
        var img = pochette(k.apple);
        return '<button class="r-conseil" data-act="radiosrc" data-arg="' + s.id + '">' + (img ? '<span class="r-logo petit"><img src="' + esc(img) + '" alt=""></span>' : logoMedia(s, true)) + '<span><b>' + esc(p.pod.nom) + '</b>' + badgePodcast() + '<small>' + esc(k.pourquoi) + '</small></span></button>';
      }).join('') + '</div></div>';
  }
  function vRadio() {
    radioPochettes();
    var f = ui.radioF || 'tout', lg = ui.radioL || '';
    var puce = function (v, t) { return '<button class="choix' + (f === v ? ' actif' : '') + '" data-act="radiofiltre" data-arg="' + v + '">' + t + '</button>'; };
    var langue = function (v, t) { return '<button class="choix petit' + (lg === v ? ' actif' : '') + '" data-act="radiolangue" data-arg="' + v + '">' + t + '</button>'; };
    return page('Global Economic Radio', 'Radios en direct et podcasts économiques, sans quitter BLESS.',
      (ui.msg ? '<div class="note">' + esc(ui.msg.text) + '</div>' : '') +
      lecteurRadio() + rangDirects() +
      '<input id="radio-q" class="r-cherche" type="search" placeholder="Chercher : nom, pays, langue, catégorie…" value="' + esc(ui.radioQ || '') + '" autocomplete="off" enterkeyhint="search" aria-label="Chercher une radio ou un podcast">' +
      '<div class="langues r-filtres">' + puce('tout', 'Tout') + puce('fav', '★ Favoris ' + (state.radioFav || []).length) + puce('direct', '🔴 Direct') + puce('podcast', '🎧 Podcasts') + '</div>' +
      '<div class="langues r-filtres">' + langue('', 'Toutes langues') + langue('fr', 'Français') + langue('en', 'Anglais') + langue('ar', 'Arabe') + '</div>' +
      conseils() +
      '<div id="radio-resultats">' + radioResultats() + '</div>' +
      '<details class="aide-verrou"><summary>Direct, podcast : la différence</summary><small>' + badgeDirect() + ' = la radio telle qu’elle passe en ce moment (flux officiel de la radio). ' + badgePodcast() + ' = une émission enregistrée, que tu écoutes quand tu veux. Pas d’articles ici : seulement du son. ' +
        'Le son continue écran verrouillé (BLESS ouvert depuis son icône) ; Précédent / Suivant changent de radio. Flux vérifiés le ' + RADIO.verifie + '.</small></details>' + retour());
  }
  function etatDirect(d) {
    return { ok: 'Flux officiel testé le ' + RADIO.verifie + ' : le son arrive.', redir: 'Adresse officielle testée le ' + RADIO.verifie + ' : elle renvoie bien vers le son.', annuaire: d.note || '', iphone: d.note || '' }[d.etat] || '';
  }
  function vRadioSrc() {
    var s = RADIO.source(ui.radioSrc);
    if (!s) return page('Radio', '', retour());
    radioPochettes();
    var e = Sons.etat(), cur = e.genre === 'radio' && e.flux ? e.flux.id : null;
    var corps = '<div class="r-fiche">' + logoMedia(s) + '<div><b>' + esc(s.nom) + '</b><small>' + esc(s.pays) + ' · ' + s.langues.map(function (l) { return RADIO.LANGUES[l]; }).join(', ') + '</small>' +
      '<button class="r-etoile' + (radioFav(s.id) ? ' on' : '') + '" data-act="radiofav" data-arg="' + s.id + '">' + (radioFav(s.id) ? '★ Favori' : '☆ Ajouter aux favoris') + '</button></div></div>';
    if (s.direct) corps += '<div class="boite large r-bloc"><div class="r-bloc-tete">' + badgeDirect() + '<b>' + esc(s.direct.titre || s.nom) + '</b><small>' + s.direct.format + '</small></div>' +
      '<button class="principalb" data-act="radiodirect" data-arg="' + s.id + '">' + (cur === 'live:' + s.id && e.joue ? '⏸ En cours d’écoute' : '▶ Écouter en direct') + '</button>' +
      '<small class="r-verif' + (s.direct.etat === 'ok' ? ' ok' : '') + '">' + (s.direct.etat === 'ok' ? '✓ ' : '⚠︎ ') + esc(etatDirect(s.direct)) + '</small></div>';
    else if (s.sansDirect) corps += '<div class="note">' + esc(s.sansDirect) + '</div>';
    (s.podcasts || []).forEach(function (p) {
      var ep = radioEpisodes(p.apple), img = pochette(p.apple);
      corps += '<div class="boite large r-bloc"><div class="r-bloc-tete">' + (img ? '<img class="r-poch" src="' + esc(img) + '" alt="">' : '') + '<div><b>' + esc(p.nom) + '</b>' + badgePodcast() + '</div></div>' +
        (ep.eps && ep.eps.length ? '<div class="r-eps">' + ep.eps.map(function (x) {
          var on = cur === x.id;
          return '<button class="r-ep' + (on ? ' en-cours' : '') + '" data-act="radioep" data-arg="' + p.apple + '|' + esc(x.id) + '"><span class="piste-ico">' + (on && e.joue ? LB.pause : LB.jouer) + '</span><span><b dir="auto">' + esc(x.titre) + '</b><small>' +
            (x.date ? new Date(x.date).toLocaleDateString('fr-FR', { day: 'numeric', month: 'short' }) : '') + (x.duree ? ' · ' + Math.max(1, Math.round(x.duree / 60)) + ' min' : '') + '</small></span></button>';
        }).join('') + '</div>' : '<small>' + (ep.charge ? 'Chargement des épisodes…' : 'Épisodes introuvables pour le moment (pas d’internet ?).') + '</small>') +
        '<small class="r-rss">Flux RSS officiel : <a href="' + esc(p.rss) + '" target="_blank" rel="noopener">' + esc(p.rss.replace(/^https:\/\//, '').slice(0, 48)) + '…</a></small></div>';
    });
    if (s.lien) corps += '<div class="boite large r-bloc"><div class="r-bloc-tete">' + badgePodcast() + '<b>' + esc(s.lien.nom) + '</b></div><small>' + esc(s.lien.note) + '</small><a class="secondaire r-lien" href="' + esc(s.lien.url) + '" target="_blank" rel="noopener">Ouvrir ↗</a></div>';
    corps += '<a class="secondaire r-lien" href="' + esc(s.site) + '" target="_blank" rel="noopener">Site officiel de ' + esc(s.nom) + ' ↗</a>';
    return page(esc(s.nom), s.direct && s.podcasts ? 'Direct et podcasts' : s.direct ? 'Radio en direct' : 'Podcasts', (ui.msg ? '<div class="note">' + esc(ui.msg.text) + '</div>' : '') + lecteurRadio() + corps + retour());
  }

  /* ---------- Qibla ---------- */
  var KAABA = [21.4225, 39.8262];
  function capQibla(lat, lon) {
    var r = Math.PI / 180, f1 = lat * r, f2 = KAABA[0] * r, dl = (KAABA[1] - lon) * r;
    var y = Math.sin(dl) * Math.cos(f2), x = Math.cos(f1) * Math.sin(f2) - Math.sin(f1) * Math.cos(f2) * Math.cos(dl);
    return (Math.atan2(y, x) / r + 360) % 360;
  }
  function distance(lat, lon) {
    var r = Math.PI / 180, a = Math.sin((KAABA[0] - lat) * r / 2), b = Math.sin((KAABA[1] - lon) * r / 2);
    return Math.round(12742 * Math.asin(Math.sqrt(a * a + Math.cos(lat * r) * Math.cos(KAABA[0] * r) * b * b)));
  }
  function ecouterBoussole(ev) {
    var h = ev.webkitCompassHeading != null ? ev.webkitCompassHeading : (ev.absolute && ev.alpha != null ? 360 - ev.alpha : null);
    if (h == null || isNaN(h)) return;
    ui.cap = h; ui.capPrec = ev.webkitCompassAccuracy != null ? ev.webkitCompassAccuracy : null; ui.capBeta = ev.beta;
    if (!ui.capVu) { ui.capVu = true; ui.capOk = true; if (ui.view === 'qibla') render(); return; }
    if (ui.capRaf) return;
    ui.capRaf = requestAnimationFrame(function () { ui.capRaf = null; majBoussole(); });
  }
  var CARD8 = ['Nord', 'Nord-Est', 'Est', 'Sud-Est', 'Sud', 'Sud-Ouest', 'Ouest', 'Nord-Ouest'];
  function cardinal(a) { return CARD8[Math.round(((a % 360) + 360) % 360 / 45) % 8]; }
  /* Position du soleil (azimut depuis le nord, hauteur), formule simplifiée : précise à 1° près, assez pour s'orienter. */
  function soleil(date, lat, lon) {
    var r = Math.PI / 180, d = (date.getTime() - Date.UTC(2000, 0, 1, 12)) / 864e5;
    var g = (357.529 + 0.98560028 * d) * r, q = 280.459 + 0.98564736 * d;
    var L = (q + 1.915 * Math.sin(g) + 0.020 * Math.sin(2 * g)) * r, e = (23.439 - 0.00000036 * d) * r;
    var ra = Math.atan2(Math.cos(e) * Math.sin(L), Math.cos(L)), dec = Math.asin(Math.sin(e) * Math.sin(L));
    var gmst = (18.697374558 + 24.06570982441908 * d) % 24, H = (gmst * 15 + lon) * r - ra, f = lat * r;
    var alt = Math.asin(Math.sin(f) * Math.sin(dec) + Math.cos(f) * Math.cos(dec) * Math.cos(H));
    var az = Math.atan2(Math.sin(H), Math.cos(H) * Math.sin(f) - Math.tan(dec) * Math.cos(f)) / r + 180;
    return { az: (az + 360) % 360, alt: alt / r };
  }
  /* Met à jour la boussole sans tout redessiner (jusqu'à 60 fois par seconde). */
  function majBoussole() {
    var l = lieu(), c = document.getElementById('cadran');
    if (!c || l.lat == null || ui.cap == null) return;
    var q = capQibla(l.lat, l.lon), h = ui.cap;
    /* rotation sans saut entre 359° et 0° */
    var cible = -h, prev = ui.capRot == null ? cible : ui.capRot, dlt = ((cible - prev) % 360 + 540) % 360 - 180;
    ui.capRot = prev + dlt;
    c.style.transform = 'rotate(' + ui.capRot.toFixed(1) + 'deg)';
    var d = ((q - h) % 360 + 540) % 360 - 180, ad = Math.abs(d), bon = ad <= 3, proche = ad <= 15;
    var b = document.querySelector('.boussole2');
    if (b) { b.classList.toggle('bon', bon); b.classList.toggle('proche', proche && !bon); }
    var et = document.getElementById('qibla-etat');
    if (et) et.innerHTML = bon ? '<b>✓ Tu es face à la Qibla</b><small>Garde cette direction.</small>' :
      '<b>' + (d > 0 ? 'Tourne à droite ↻' : 'Tourne à gauche ↺') + ' ' + Math.round(ad) + '°</b><small>' + (proche ? 'Presque… encore un peu.' : 'La Kaaba 🕋 doit venir en haut, sous le repère.') + '</small>';
    if (bon && !ui.capBon) { ui.capBon = true; if (navigator.vibrate) navigator.vibrate(60); bip(); }
    if (!bon && ad > 6) ui.capBon = false;
    var pr = document.getElementById('qibla-prec'), p = ui.capPrec, plat = ui.capBeta == null || Math.abs(ui.capBeta) < 35;
    if (pr) pr.innerHTML = !plat ? '📱 Pose l’iPhone à plat, écran vers le ciel.' :
      p == null ? 'Cap : ' + Math.round(h) + '° (' + cardinal(h) + ')' :
      p < 0 || p > 25 ? '⚠ Boussole imprécise (±' + (p < 0 ? '?' : Math.round(p)) + '°) : fais un grand 8 avec l’iPhone, loin du métal.' :
      'Cap : ' + Math.round(h) + '° · précision ±' + Math.round(p) + '°';
    if (pr) pr.classList.toggle('alerte', !plat || (p != null && (p < 0 || p > 25)));
  }
  var bipCtx = null;
  function bip() {
    try {
      if (!bipCtx) return;
      var o = bipCtx.createOscillator(), g = bipCtx.createGain();
      o.frequency.value = 880; g.gain.setValueAtTime(0.0001, bipCtx.currentTime);
      g.gain.exponentialRampToValueAtTime(0.15, bipCtx.currentTime + 0.02); g.gain.exponentialRampToValueAtTime(0.0001, bipCtx.currentTime + 0.25);
      o.connect(g); g.connect(bipCtx.destination); o.start(); o.stop(bipCtx.currentTime + 0.3);
    } catch (e) { /* pas de son */ }
  }
  function brancherBoussole() {
    window.removeEventListener('deviceorientation', ecouterBoussole); window.removeEventListener('deviceorientationabsolute', ecouterBoussole);
    window.addEventListener('deviceorientation', ecouterBoussole); window.addEventListener('deviceorientationabsolute', ecouterBoussole);
  }
  /* À l'ouverture : on écoute tout de suite. Si l'iPhone a déjà donné son accord, la boussole part seule ; sinon un bouton apparaît. */
  function qiblaAuto() {
    ui.capVu = false; ui.capRot = null; ui.capBon = false; ui.cap = null;
    brancherBoussole();
    clearTimeout(ui.capAttente);
    ui.capAttente = setTimeout(function () { if (ui.view === 'qibla' && !ui.capVu) { ui.capDemande = true; render(); } }, 1500);
  }
  function prochaineSalat() {
    var l = lieu(), now = new Date(), j = Priere.jour(l, now);
    if (!j) return null;
    for (var i = 0; i < 5; i++) if (j.h[i] > now) return { nom: Priere.NOMS[i], h: j.h[i] };
    var dm = Priere.jour(l, new Date(now.getFullYear(), now.getMonth(), now.getDate() + 1, 12));
    return dm ? { nom: Priere.NOMS[0], h: dm.h[0] } : null;
  }
  function dans(t) { var m = Math.max(0, Math.round((t - Date.now()) / 60000)); return m < 60 ? m + ' min' : Math.floor(m / 60) + ' h ' + pad(m % 60); }
  function cadranSVG(q) {
    var t = '', R = 140;
    for (var a = 0; a < 360; a += 5) {
      var grand = a % 30 === 0, r1 = grand ? R - 16 : R - 9, x = Math.sin(a * Math.PI / 180), y = -Math.cos(a * Math.PI / 180);
      t += '<line x1="' + (R + x * (R - 3)).toFixed(1) + '" y1="' + (R + y * (R - 3)).toFixed(1) + '" x2="' + (R + x * r1).toFixed(1) + '" y2="' + (R + y * r1).toFixed(1) + '" class="' + (grand ? 'tg' : 'tp') + '"/>';
      if (grand && a % 90) t += '<text x="' + (R + x * (R - 30)).toFixed(1) + '" y="' + (R + y * (R - 30) + 4).toFixed(1) + '" class="deg" transform="rotate(' + a + ' ' + (R + x * (R - 30)).toFixed(1) + ' ' + (R + y * (R - 30)).toFixed(1) + ')">' + a + '</text>';
    }
    [['N', 0], ['E', 90], ['S', 180], ['O', 270]].forEach(function (c) {
      var x = Math.sin(c[1] * Math.PI / 180), y = -Math.cos(c[1] * Math.PI / 180);
      t += '<text x="' + (R + x * (R - 32)).toFixed(1) + '" y="' + (R + y * (R - 32) + 7).toFixed(1) + '" class="card' + (c[0] === 'N' ? ' nord' : '') + '" transform="rotate(' + c[1] + ' ' + (R + x * (R - 32)).toFixed(1) + ' ' + (R + y * (R - 32)).toFixed(1) + ')">' + c[0] + '</text>';
    });
    var qx = Math.sin(q * Math.PI / 180), qy = -Math.cos(q * Math.PI / 180);
    t += '<line x1="' + R + '" y1="' + R + '" x2="' + (R + qx * (R - 78)).toFixed(1) + '" y2="' + (R + qy * (R - 78)).toFixed(1) + '" class="rayon"/>';
    t += '<g transform="translate(' + (R + qx * (R - 78)).toFixed(1) + ' ' + (R + qy * (R - 78)).toFixed(1) + ') rotate(' + q.toFixed(1) + ')"><circle r="19" class="kaaba-fond"/><text y="8" class="kaaba">🕋</text></g>';
    return '<svg viewBox="0 0 ' + 2 * R + ' ' + 2 * R + '" aria-hidden="true">' + t + '</svg>';
  }
  function vQibla() {
    var l = lieu();
    if (l.lat == null) return page('Qibla', 'Il faut ta position ou une ville.', '<div class="boite large">Allume « Ma position » ou choisis une ville dans Réglages : la direction se calcule ensuite toute seule, même sans internet.</div>' + retour());
    var q = capQibla(l.lat, l.lon), qr = Math.round(q), km = distance(l.lat, l.lon), s = soleil(new Date(), l.lat, l.lon), ps = prochaineSalat();
    var etat = ui.capVu ? '<b>Lecture de la boussole…</b>' :
      ui.capDemande ? '<b>Qibla : ' + qr + '° (' + cardinal(q) + ')</b><small>' + (ui.capRefus ? 'L’iPhone a refusé la boussole. Ferme BLESS (glisse-la vers le haut), rouvre-la, puis touche « Activer » et choisis « Autoriser ».' : 'Touche « Activer la boussole » : le cadran suivra l’iPhone.') + '</small>' : '<b>Recherche de la boussole…</b>';
    var sol = '';
    if (s.alt > 3) {
      var ds = ((q - s.az) % 360 + 540) % 360 - 180;
      sol = '<div class="qcase"><span>☀️ Sans boussole</span><b>' + (Math.abs(ds) < 5 ? 'Face au soleil' : Math.round(Math.abs(ds)) + '° à ' + (ds > 0 ? 'droite' : 'gauche') + ' du soleil') + '</b><small>Le soleil est au ' + cardinal(s.az).toLowerCase() + ' (' + Math.round(s.az) + '°).</small></div>';
    }
    return page('Qibla', esc(l.nom),
      '<div class="boussole2' + (ui.capVu ? ' vivante' : '') + '"><div class="repere" aria-hidden="true"></div>' +
        '<div id="cadran" class="cadran2" style="transform: rotate(' + (ui.capRot != null ? ui.capRot : 0) + 'deg)">' + cadranSVG(q) + '</div>' +
        '<div class="centre-b" aria-hidden="true"></div></div>' +
      '<div id="qibla-etat" class="qibla-etat" role="status" aria-live="polite">' + etat + '</div>' +
      (!ui.capVu && ui.capDemande ? '<button class="principalb" data-act="boussole">' + svg('boussole') + ' Activer la boussole</button>' : '') +
      '<div id="qibla-prec" class="qibla-prec">' + (ui.capVu ? '' : 'Pose l’iPhone à plat, loin du métal et des aimants.') + '</div>' +
      '<div class="qcases">' +
        '<div class="qcase"><span>🧭 Direction</span><b>' + qr + '° · ' + cardinal(q) + '</b><small>depuis le nord</small></div>' +
        '<div class="qcase"><span>🕋 La Mecque</span><b>' + km.toLocaleString('fr-FR') + ' km</b><small>à vol d’oiseau</small></div>' +
        (ps ? '<div class="qcase"><span>🕌 Prochaine prière</span><b>' + ps.nom + ' ' + hhmm(ps.h) + '</b><small>dans ' + dans(ps.h) + '</small></div>' : '') +
        sol +
      '</div>' + retour());
  }

  /* ---------- tâches ---------- */
  function vTaches() {
    var n = state.tasks.filter(function (t) { return !t.done; }).length;
    return page('Mes tâches', dateLongue(fromKey(today())) + ' · ' + (n ? n + ' à faire' : 'rien à faire'),
      '<form class="rang" data-act="ajouttache"><input id="nouvelle-tache" aria-label="Nouvelle tâche" placeholder="Nouvelle tâche" maxlength="200" autocomplete="off"><button class="bleu" type="submit">Ajouter</button></form>' +
      (state.tasks.length ? state.tasks.map(function (t) {
        return '<div class="tache' + (t.done ? ' faite' : '') + '" data-glisse="taches" data-cle="' + t.id + '"><button class="coche" data-act="faite" data-arg="' + t.id + '" aria-pressed="' + !!t.done + '" aria-label="Marquer comme faite">' + (t.done ? '✓' : '') + '</button>' + (ui.editTache === t.id
          ? '<form class="rang edition" data-act="savetache"><input id="edit-tache" value="' + esc(t.text) + '" maxlength="200" aria-label="Modifier la tâche" autocomplete="off"><button class="bleu" type="submit">OK</button></form>'
          : '<button class="texte" data-act="edittache" data-arg="' + t.id + '" aria-label="Modifier : ' + esc(t.text) + '">' + esc(t.text) + '</button>') + '<button class="rond" data-act="jeter" data-arg="' + t.id + '" aria-label="Supprimer">' + svg('poubelle') + '</button></div>';
      }).join('') : '<div class="boite large">Aucune tâche pour aujourd’hui.</div>') +
      '<div class="pied"><small>Touche une tâche pour la modifier. Garde le doigt dessus pour la déplacer. Ce qui n’est pas fait reste pour demain.</small><button class="secondaire" data-act="retour">Retour</button></div>');
  }

  /* ---------- photos ---------- */

  /* ---------- documents médicaux : photo ou fichier, date, nature, médecin ---------- */
  var NATURES = ['Analyse', 'Ordonnance', 'Certificat', 'Radio / imagerie', 'Compte rendu', 'Autre'];
  function dateComplete(k) { return fromKey(k).toLocaleDateString('fr-FR', { day: 'numeric', month: 'long', year: 'numeric' }); }
  function dateMoyenne(k) { return fromKey(k).toLocaleDateString('fr-FR', { day: 'numeric', month: 'short', year: 'numeric' }); }
  function nomFichierDoc(d, i) {
    var base = [d.date, d.nature, d.medecin].filter(Boolean).join(' ').replace(/[\\/:*?"<>|]/g, '-');
    return base + (d.pages.length > 1 ? ' p' + (i + 1) : '') + (d.pages[i].type === 'application/pdf' ? '.pdf' : '.jpg');
  }
  /* Charge les pages dont on a besoin (miniatures ou pages entières), puis redessine une seule fois. */
  function chargerPagesDocs(pages) {
    var manque = pages.filter(function (p) { return p && ui.docUrls[p.cle] === undefined; });
    if (!manque.length) return;
    manque.forEach(function (p) { ui.docUrls[p.cle] = ''; });
    Promise.all(manque.map(function (p) {
      return Live.docs.lire(p.cle).then(function (b) { if (b) ui.docUrls[p.cle] = URL.createObjectURL(b); }).catch(function () { /* page absente */ });
    })).then(function () { if (/^doc/.test(ui.view)) render(); });
  }
  function ligneDoc(d) {
    var p = d.pages[0], u = p && ui.docUrls[p.cle];
    var vig = p && p.type === 'application/pdf' ? '<span class="vig pdf">PDF</span>' : (u ? '<img class="vig" src="' + esc(u) + '" alt="" loading="lazy">' : '<span class="vig vide">' + svg('page') + '</span>');
    return '<div class="doc"><button class="doc-ouvrir" data-act="docvoir" data-arg="' + esc(d.id) + '" aria-label="Ouvrir : ' + esc(d.nature) + ', ' + dateComplete(d.date) + '">' + vig + '</button>' +
      '<div class="doc-infos"><div class="chips">' +
        '<button class="puce nature" data-act="docfiltre" data-arg="nature|' + esc(L.normNom(d.nature)) + '">' + esc(d.nature) + '</button>' +
        '<button class="puce" data-act="docfiltre" data-arg="medecin|' + esc(L.normNom(d.medecin)) + '">' + (d.medecin ? esc(d.medecin) : 'Sans médecin') + '</button>' +
        '<button class="puce" data-act="docfiltre" data-arg="date|' + d.date + '">' + dateMoyenne(d.date) + '</button></div>' +
        (d.note ? '<small>' + esc(d.note) + '</small>' : '') +
        '<button class="lien" data-act="docvoir" data-arg="' + esc(d.id) + '">Ouvrir' + (d.pages.length > 1 ? ' · ' + d.pages.length + ' pages' : '') + ' ›</button></div></div>';
  }
  function listeDocs(l) {
    chargerPagesDocs(l.map(function (d) { return d.pages[0]; }));
    var mois = '', h = '';
    l.forEach(function (d) {
      var m = cap(fromKey(d.date).toLocaleDateString('fr-FR', { month: 'long', year: 'numeric' }));
      if (ui.docVue === 'date' && !ui.docFiltre && m !== mois) { mois = m; h += '<h2>' + m + '</h2>'; }
      h += ligneDoc(d);
    });
    return h;
  }
  function vDocs() {
    var tous = state.docs, f = ui.docFiltre, mode = ui.docVue;
    var corps = '<button class="principalb" data-act="docnouveau">+ Ajouter un document</button>';
    if (!tous.length) {
      return page('Documents médicaux', 'Analyses, ordonnances, certificats… gardés sur cet iPhone.',
        corps + '<div class="encadre centre">Rien pour l’instant. Prends en photo une ordonnance, une analyse ou un certificat : tu choisis sa date, sa nature et le médecin, et tu le retrouves ensuite.</div>' + retour());
    }
    corps += '<div class="trois">' + [['date', 'Date'], ['nature', 'Nature'], ['medecin', 'Médecin']].map(function (x) {
      return '<button class="bascule' + (!f && mode === x[0] ? ' on' : '') + '" aria-pressed="' + (!f && mode === x[0]) + '" data-act="docvue" data-arg="' + x[0] + '">' + x[1] + '</button>';
    }).join('') + '</div>';
    if (f) {
      corps += '<div class="filtre"><span>' + esc(f.nom) + '</span><button class="puce" data-act="docfiltre" data-arg="">Tout voir ✕</button></div>' + listeDocs(L.docsFiltrer(tous, f.champ, f.cle));
    } else if (mode === 'date') {
      corps += listeDocs(L.docsTries(tous));
    } else {
      corps += '<div class="groupe">' + L.docsGroupes(tous, mode).map(function (g) {
        return '<button class="ligne menu" data-act="docfiltre" data-arg="' + mode + '|' + esc(g.cle) + '"><span class="mi">' + svg('dossier') + '</span><span class="mt">' + (g.nom ? esc(g.nom) : 'Sans médecin') + '</span><b>' + g.n + ' ›</b></button>';
      }).join('') + '</div>';
    }
    corps += '<button class="secondaire" data-act="docpartagertout">Enregistrer tous les documents dans Fichiers</button>' +
      '<small class="centre">Les documents restent sur cet iPhone : ils ne sont envoyés nulle part. Si tu supprimes l’icône de BLESS, ils sont perdus : garde une copie dans Fichiers.</small>' +
      (ui.msg ? '<div class="note">' + esc(ui.msg.text) + '</div>' : '');
    return page('Documents médicaux', plural(tous.length, 'document') + ' · touche une date, une nature ou un médecin pour les retrouver.', corps + retour());
  }
  function vDocVoir() {
    var d = state.docs.filter(function (x) { return x.id === ui.docId; })[0];
    if (!d) return page('Document', 'Ce document n’existe plus.', retour());
    chargerPagesDocs(d.pages);
    var pages = d.pages.map(function (p, i) {
      var u = ui.docUrls[p.cle];
      if (p.type === 'application/pdf') return u ? '<a class="secondaire" href="' + esc(u) + '" target="_blank" rel="noopener">Ouvrir le PDF' + (d.pages.length > 1 ? ' (page ' + (i + 1) + ')' : '') + '</a>' : '<div class="encadre centre">Chargement…</div>';
      return u ? '<a href="' + esc(u) + '" target="_blank" rel="noopener"><img class="page-doc" src="' + esc(u) + '" alt="Page ' + (i + 1) + ' sur ' + d.pages.length + ' : touche pour agrandir"></a>' : '<div class="encadre centre">Chargement…</div>';
    }).join('');
    return page(esc(d.nature), dateComplete(d.date) + (d.medecin ? ' · ' + esc(d.medecin) : ''),
      '<div class="chips"><button class="puce nature" data-act="docfiltre" data-arg="nature|' + esc(L.normNom(d.nature)) + '">Tous : ' + esc(d.nature) + '</button>' +
        '<button class="puce" data-act="docfiltre" data-arg="medecin|' + esc(L.normNom(d.medecin)) + '">' + (d.medecin ? 'Tous : ' + esc(d.medecin) : 'Sans médecin') + '</button>' +
        '<button class="puce" data-act="docfiltre" data-arg="date|' + d.date + '">Ce jour-là</button></div>' +
      (d.note ? '<div class="encadre">' + esc(d.note) + '</div>' : '') + pages +
      (d.pages.some(function (p) { return p.type !== 'application/pdf'; }) ? '<small class="centre">Touche la page pour l’agrandir.</small>' : '') +
      (ui.msg ? '<div class="note">' + esc(ui.msg.text) + '</div>' : '') +
      '<button class="secondaire" data-act="docpartager" data-arg="' + esc(d.id) + '">Enregistrer dans Fichiers ou partager</button>' +
      '<button class="secondaire" data-act="docmodifier" data-arg="' + esc(d.id) + '">Modifier (date, nature, médecin, pages)</button>' +
      (ui.docSupprimer === d.id
        ? '<button class="puce danger" data-act="docsupprimer2" data-arg="' + esc(d.id) + '">Oui, supprimer ce document pour toujours</button><button class="secondaire" data-act="docannulersup">Non, le garder</button>'
        : '<button class="puce danger" data-act="docsupprimer" data-arg="' + esc(d.id) + '">Supprimer</button>') + retour());
  }
  /* Le formulaire : ce qui est tapé reste dans la page ; on le reprend avant de redessiner. */
  function capterDoc() {
    var f = ui.docForm; if (!f) return;
    ['date', 'autre', 'medecin', 'note'].forEach(function (k) { var e = document.getElementById('doc-' + k); if (e) f[k] = e.value; });
  }
  function vDocForm() {
    var f = ui.docForm;
    if (!f) return vDocs();
    var meds = L.docsGroupes(state.docs, 'medecin').filter(function (g) { return g.nom; });
    var natureLibre = f.nature && NATURES.indexOf(f.nature) < 0 ? true : f.nature === 'Autre';
    var pages = f.pages.map(function (p, i) {
      var u = ui.docUrls[p.cle];
      return '<div class="page-form">' + (p.type === 'application/pdf' ? '<span class="vig pdf">PDF</span>' : '<img class="vig" src="' + esc(u || '') + '" alt="Page ' + (i + 1) + '">') +
        '<button class="rond" data-act="docretirerpage" data-arg="' + i + '" aria-label="Retirer la page ' + (i + 1) + '">✕</button></div>';
    }).join('');
    return page(f.id ? 'Modifier le document' : 'Nouveau document', 'Photo ou fichier, date, nature et médecin.',
      '<h2>1 · Photo ou fichier</h2>' + (pages ? '<div class="pages-form">' + pages + '</div>' : '') +
      '<div class="rang"><label class="secondaire fichier">Prendre une photo<input id="doc-camera" type="file" accept="image/*" capture="environment"></label>' +
      '<label class="secondaire fichier">' + (f.pages.length ? 'Ajouter une page' : 'Choisir une photo ou un PDF') + '<input id="doc-fichier" type="file" accept="image/*,application/pdf" multiple></label></div>' +
      '<h2>2 · Date du document</h2><input id="doc-date" type="date" value="' + esc(f.date) + '" aria-label="Date du document">' +
      '<h2>3 · Nature</h2><div class="chips">' + NATURES.map(function (n) {
        var on = n === 'Autre' ? natureLibre : f.nature === n;
        return '<button class="puce' + (on ? ' on' : '') + '" aria-pressed="' + on + '" data-act="docnature" data-arg="' + esc(n) + '">' + n + '</button>';
      }).join('') + '</div>' +
      (natureLibre ? '<input id="doc-autre" placeholder="Écris la nature (ex : facture, vaccin)" maxlength="40" autocomplete="off" value="' + esc(NATURES.indexOf(f.nature) < 0 ? f.nature : f.autre || '') + '">' : '') +
      '<h2>4 · Médecin</h2><input id="doc-medecin" list="doc-medecins" placeholder="Nom du médecin (facultatif)" maxlength="60" autocomplete="off" value="' + esc(f.medecin) + '">' +
      '<datalist id="doc-medecins">' + meds.map(function (g) { return '<option value="' + esc(g.nom) + '">'; }).join('') + '</datalist>' +
      (meds.length ? '<div class="chips">' + meds.slice(0, 4).map(function (g) { return '<button class="puce" data-act="docmedecin" data-arg="' + esc(g.nom) + '">' + esc(g.nom) + '</button>'; }).join('') + '</div>' : '') +
      '<h2>Note (facultatif)</h2><input id="doc-note" placeholder="Ex : bilan sanguin de contrôle" maxlength="80" autocomplete="off" value="' + esc(f.note) + '">' +
      (ui.msg ? '<div class="note">' + esc(ui.msg.text) + '</div>' : '') +
      '<button class="principalb" data-act="docenregistrer">Enregistrer</button>' +
      '<div class="pied"><button class="secondaire" data-act="docannuler">Annuler</button></div>');
  }
  /* Une page ajoutée est gardée tout de suite sur l'iPhone ; si on annule, on la retire. */
  function ajouterPagesDoc(files) {
    var f = ui.docForm; if (!f) return;
    capterDoc();
    ui.msg = { text: 'Je garde le document…' }; render();
    files.reduce(function (suite, file) {
      return suite.then(function () {
        return Live.docs.reduire(file).then(function (blob) {
          return Live.docs.ajouter(blob).then(function (cle) { ui.docUrls[cle] = URL.createObjectURL(blob); f.pages.push({ cle: cle, type: blob.type || file.type, neuf: true }); });
        });
      });
    }, Promise.resolve()).then(function () { ui.msg = null; render(); })
      .catch(function () { ui.msg = { text: 'Ce fichier n’a pas pu être gardé (image illisible, PDF de plus de 15 Mo ou mémoire pleine).' }; render(); });
  }
  function nettoyerFormDoc() {
    var f = ui.docForm;
    if (f) f.pages.forEach(function (p) { if (p.neuf) Live.docs.supprimer(p.cle).catch(function () {}); });
    ui.docForm = null;
  }
  /* Partager = ouvrir la feuille de partage de l'iPhone (Enregistrer dans Fichiers, Messages, Mail…). */
  function partagerDocs(docs) {
    var jobs = [];
    docs.forEach(function (d) { d.pages.forEach(function (p, i) { jobs.push(Live.docs.lire(p.cle).then(function (b) { return b ? new File([b], nomFichierDoc(d, i), { type: p.type }) : null; })); }); });
    return Promise.all(jobs).then(function (fichiers) {
      fichiers = fichiers.filter(Boolean);
      if (!fichiers.length) throw new Error('vide');
      if (navigator.canShare && navigator.canShare({ files: fichiers })) return navigator.share({ files: fichiers });
      fichiers.forEach(function (f) { var a = document.createElement('a'); a.href = URL.createObjectURL(f); a.download = f.name; document.body.appendChild(a); a.click(); a.remove(); });
    }).catch(function (e) { if (e && e.name === 'AbortError') return; ui.msg = { text: 'Le partage n’a pas marché sur cet appareil.' }; render(); });
  }
  function vPhotos() {
    var cur = photoDuJour();
    var h2 = state.photo.aleatoire, prochain = (Math.floor(new Date().getHours() / 2) * 2 + 2) % 24;
    return page('Mes photos', (h2 ? 'Une nouvelle photo toutes les 2 heures.' : 'Une nouvelle photo chaque jour.') + ' Garde le doigt sur une photo pour la déplacer.',
      '<img class="apercu" src="' + esc(cur.src) + '" alt="Photo choisie">' +
      (photos().length > 1 ? '<div class="photo-retirer"><button class="puce danger" data-act="photoretirer">' + (ui.sure === 'photo' ? 'Oui, retirer cette photo' : '✕ Retirer cette photo') + '</button>' +
        (ui.sure === 'photo' ? ' <button class="puce" data-act="photogarder">Non, la garder</button><small>' + (String(cur.cle).indexOf('b:') === 0 ? 'Elle sera effacée de BLESS (pas de ton iPhone : elle reste dans Photos).' : 'Photo fournie avec BLESS : elle sera seulement cachée, tu pourras la remettre.') + '</small>' : '') + '</div>' : '') +
      '<button class="ligne interr" role="switch" aria-checked="' + !!h2 + '" data-act="photos2h"><span>Nouvelle photo toutes les 2 heures<small>' +
        (h2 ? 'Au hasard, sans répéter avant d’avoir tout vu. Prochain changement vers ' + pad(prochain) + ':00.' : 'Éteint : une seule photo par jour.') +
        '</small></span><i class="inter' + (h2 ? ' on' : '') + '" aria-hidden="true"><b></b></i></button>' +
      '<div class="grille">' + photos().map(function (p, i) { return '<button class="vignette' + (i === state.photo.index ? ' on' : '') + '" data-glisse="photos" data-cle="' + esc(p.cle) + '" data-act="photo" data-arg="' + i + '" aria-label="Photo ' + (i + 1) + '"><img src="' + esc(p.src) + '" alt="" loading="lazy" draggable="false"></button>'; }).join('') +
      '<label class="vignette ajout">+ Ajouter<input id="fichier" type="file" accept="image/*" multiple></label></div>' +
      ((state.photo.cachees || []).length ? '<button class="lien" data-act="photoremettre">Remettre les ' + plural(state.photo.cachees.length, 'photo') + ' de BLESS que j’ai retirée' + (state.photo.cachees.length > 1 ? 's' : '') + '</button>' : '') +
      (ui.msg ? '<div class="note">' + esc(ui.msg.text) + '</div>' : '') + retour());
  }
  function ajouterPhotos(files) {
    var rate = 0;
    files.reduce(function (suite, file) {
      return suite.then(function () {
        return Live.photos.reduire(file).then(Live.photos.ajouter).then(function (url) {
          mesPhotos.push(url);
          if (state.photo.ordre) state.photo.ordre.push(url.cle);
          state.photo.index = photos().length - 1;
        }).catch(function () { rate++; });
      });
    }, Promise.resolve()).then(function () {
      save();
      ui.msg = rate ? { text: plural(rate, 'photo') + ' n’a pas pu être ajoutée.' } : null;
      render();
    });
  }

  /* ---------- ayah et mot ---------- */
  function tirer(total, vus) {
    var libres = [];
    for (var i = 0; i < total; i++) if (vus.indexOf(i) < 0) libres.push(i);
    if (!libres.length) { vus.length = 0; for (var j = 0; j < total; j++) libres.push(j); }
    var n = libres[Math.floor(Math.random() * libres.length)];
    vus.push(n);
    save();
    return n;
  }
  function meteoMatin() {
    var m = Live.meteo.lire(lieu().cle);
    return '<div class="boite meteo-matin">' + svg('soleil') + (m ? '<span><b>' + m.t + '°</b> ' + m.temps + ' · ' + m.min + '° / ' + m.max + '° à ' + esc(m.nom) + '</span>' : '<span>Météo indisponible</span>') + '</div>';
  }
  function vMatin() {
    var a = D.ayahs[ui.ayah];
    return '<div class="ecran matin">' + fond() +
      '<div class="haut-matin"><div class="titre voilee"><h1>Bonjour</h1><div>' + dateLongue(new Date()) + '</div></div>' + caseCours() + '</div>' +
      meteoMatin() + bandeSalat() +
      '<article><small>' + a.theme + '</small><p class="arabe" lang="ar" dir="rtl">' + a.ar + '</p><p>' + a.sens + '</p><b>' + a.ref + '</b><small>Sens simple, pas une traduction officielle</small></article>' + bandeMaj() + bandeRestauration() + bandeCopie() +
      '<div class="pied"><button class="secondaire" data-act="autreayah">Une autre ayah</button><button class="principalb" data-act="commencer">Commencer ma journée</button></div></div>';
  }
  function vSoir() {
    var m = D.mots[ui.mot];
    return '<div class="ecran soir">' + fond('grand') +
      '<div><h1>Le mot du soir</h1></div>' +
      '<article><small>Français</small><h2>' + m.fr + '</h2><p>' + m.frEx + '</p><small>Anglais</small><h2 lang="en">' + m.en + '</h2><p lang="en">' + m.enEx + '</p>' +
      '<div lang="ar" dir="rtl"><small>العربية</small><h2 class="arabe">' + m.ar + '</h2><p class="arabe">' + m.arEx + '</p></div></article>' +
      '<div class="boite large"><small>Ça veut dire</small><div>' + m.sens + '</div></div>' +
      '<div class="pied"><button class="secondaire" data-act="autremot">Un autre mot</button><button class="principalb" data-act="continuer">Continuer</button></div></div>';
  }

  /* ---------- Marchés, Plus, Réglages, Santé ---------- */
  /* ---------- Pluie : la carte Windy, couche pluie seule (widget gratuit embed.windy.com), et les 7 jours. ---------- */
  /* Prévision jour par jour (Open-Meteo, gratuit) : mêmes points que l'alerte du facteur. */
  var PLUIE_ZONES = [
    { id: 'fes', nom: 'Fès', pts: [[34.062, -4.979], [34.033, -5.000], [33.990, -5.030], [34.040, -4.930], [34.010, -5.060]] },
    { id: 'hajeb', nom: 'El Hajeb', pts: [[33.686, -5.371], [33.934, -5.212], [33.637, -5.585], [33.900, -5.370], [33.780, -5.250], [33.560, -5.300]] },
    { id: 'sefrou', nom: 'Sefrou', pts: [[33.831, -4.828], [33.939, -4.828], [33.723, -4.828], [33.831, -4.698], [33.831, -4.958], [33.907, -4.736], [33.907, -4.920], [33.755, -4.736], [33.755, -4.920]] }];
  var CLE_PLUIE7 = 'bless-pluie7', pluie7EnCours = false;
  function lirePluie7() { try { return JSON.parse(localStorage.getItem(CLE_PLUIE7)); } catch (e) { return null; } }
  function chargerPluie7() {
    var g = lirePluie7();
    if (pluie7EnCours || (g && Date.now() - g.at < 30 * 60000)) return;
    pluie7EnCours = true;
    var pts = []; PLUIE_ZONES.forEach(function (z) { pts = pts.concat(z.pts); });
    fetch('https://api.open-meteo.com/v1/forecast?latitude=' + pts.map(function (p) { return p[0]; }).join(',') + '&longitude=' + pts.map(function (p) { return p[1]; }).join(',') +
      '&daily=precipitation_sum,precipitation_probability_max,weather_code&forecast_days=7&timezone=Africa%2FCasablanca').then(function (r) {
      if (!r.ok) throw new Error('http ' + r.status); return r.json();
    }).then(function (j) {
      var liste = Array.isArray(j) ? j : [j], k = 0;
      var zones = PLUIE_ZONES.map(function (z) {
        var jours = {};
        z.pts.forEach(function () {
          var d = liste[k++].daily;
          d.time.forEach(function (t, i) {
            var x = jours[t] || (jours[t] = { date: t, mm: 0, proba: 0, orage: false });
            x.mm = Math.max(x.mm, d.precipitation_sum[i] || 0); x.proba = Math.max(x.proba, d.precipitation_probability_max[i] || 0);
            if (d.weather_code[i] >= 95) x.orage = true;
          });
        });
        return { id: z.id, nom: z.nom, jours: Object.keys(jours).sort().map(function (t) { return jours[t]; }) };
      });
      try { localStorage.setItem(CLE_PLUIE7, JSON.stringify({ at: Date.now(), zones: zones })); } catch (e) {}
      ui.pluie7Erreur = false;
    }).catch(function () { ui.pluie7Erreur = true; }).then(function () { pluie7EnCours = false; var place = ui.view === 'pluie' && document.getElementById('pluie7-place'); if (place) { place.innerHTML = grillePluie7(); placerWindy(); } });
  }
  function grillePluie7() {
    var g = lirePluie7();
    if (!g || !g.zones || !g.zones.length) return '<div class="boite large"><small>' + (ui.pluie7Erreur ? 'Prévision indisponible pour le moment.' : 'Je cherche la prévision…') + '</small></div>';
    var auj = today(), J = ['dim.', 'lun.', 'mar.', 'mer.', 'jeu.', 'ven.', 'sam.'];
    var dates = g.zones[0].jours.map(function (j) { return j.date; }).filter(function (d) { return d >= auj; });
    var cell = function (j) {
      if (!j) return '<td>–</td>';
      var pl = j.orage || (j.mm >= 1 && j.proba >= 40), niv = !pl ? 0 : j.mm >= 10 ? 3 : j.mm >= 4 ? 2 : 1;
      return '<td class="p7 n' + niv + '"><span class="p7i">' + (pl ? '🌧️' : j.mm >= 0.2 ? '🌦️' : '☀️') + '</span>' +
        '<b>' + Math.round(j.proba) + ' %</b><small>' + (j.mm >= 0.1 ? String(Math.round(j.mm * 10) / 10).replace('.', ',') + ' mm' : '0 mm') + '</small></td>';
    };
    return '<div class="pluie7"><table><thead><tr><th></th>' + g.zones.map(function (z) { return '<th>' + esc(z.nom) + '</th>'; }).join('') + '</tr></thead><tbody>' +
      dates.map(function (d, i) {
        var nom = i === 0 && d === auj ? 'Auj.' : (i === 1 ? 'Dem.' : J[new Date(d + 'T12:00:00Z').getUTCDay()] + ' ' + Number(d.slice(8)));
        return '<tr><th>' + nom + '</th>' + g.zones.map(function (z) { return cell(z.jours.filter(function (j) { return j.date === d; })[0]); }).join('') + '</tr>';
      }).join('') + '</tbody></table></div>' +
      '<small class="pluie-aide">% = chance de pluie, mm = quantité sur la journée (le point le plus arrosé de la zone ; Sefrou = 15 km autour). Mis à jour ' + hhmm(new Date(g.at)) + ' · Open-Meteo.</small>';
  }
  function vPluie() {
    chargerPluie7();
    return page('Pluie', 'Les 7 jours, puis la carte Windy.',
      '<h2>Les 7 prochains jours</h2><div id="pluie7-place">' + grillePluie7() + '</div><h2>Carte Windy</h2>' +
      (navigator.onLine === false && !carteWindy ? '<div class="note alerte">Pas de connexion : la carte Windy s’affichera dès le retour d’internet.</div>' : '<div class="pluie-carte" id="windy-place"></div>') +
      '<small class="pluie-aide">Touche un endroit pour voir la pluie en mm. ▶ en bas fait avancer les heures.</small>' +
      '<a class="secondaire pluie-lien" href="https://www.windy.com/?rain,33.000,-6.300,6" target="_blank" rel="noopener">Ouvrir Windy en grand</a>');
  }
  /* Le cadre Windy vit hors de l'écran redessiné (comme TradingView) : il ne se recharge pas à chaque visite. */
  var carteWindy = null;
  function placerWindy() {
    var place = ui.view === 'pluie' && document.getElementById('windy-place');
    if (!place) { if (carteWindy) carteWindy.style.visibility = 'hidden'; return; }
    if (!carteWindy) {
      carteWindy = document.createElement('div'); carteWindy.id = 'windy';
      carteWindy.innerHTML = '<iframe title="Carte Windy : pluie au Maroc" referrerpolicy="no-referrer-when-downgrade" allowfullscreen src="https://embed.windy.com/embed.html?type=map&amp;location=coordinates&amp;metricRain=mm&amp;metricTemp=%C2%B0C&amp;metricWind=km%2Fh&amp;zoom=5&amp;overlay=rain&amp;product=ecmwf&amp;level=surface&amp;lat=32.3&amp;lon=-6.6"></iframe>';
      app.parentNode.appendChild(carteWindy);
    }
    /* offsetLeft / offsetTop : justes même pendant l'animation d'entrée de l'écran. */
    var x = 0, y = 0, e = place, s = carteWindy.style;
    while (e && e !== carteWindy.offsetParent) { x += e.offsetLeft; y += e.offsetTop; e = e.offsetParent; }
    s.left = x + 'px'; s.top = y + 'px'; s.width = place.offsetWidth + 'px'; s.height = place.offsetHeight + 'px'; s.visibility = 'visible';
  }
  function vMarches() {
    var f = ficheFao();
    var cc = caseCours(true), pf = casePF();
    var pf0 = pfTous()[0];
    return page('Finances', 'Cours, portefeuilles, cote, indices et marchés publics.', etatBourse(pf0 && pf0.at) +
      '<button class="ligne menu cote-btn" data-act="voir" data-arg="cote"><span class="mi">' + svg('marches') + '</span><span class="mt">Toutes les valeurs cotées<small>Cours, variation, volume · ● = dans ton portefeuille</small></span><b>›</b></button>' +
      (pf ? '<h2>Portefeuilles</h2><div class="pf-marches">' + pf + '</div>' : '') +
      '<div class="cal-bouton"><button class="puce" data-act="voir" data-arg="calendrier">📅 Calendrier économique <span class="etoiles">★★★</span></button></div>' +
            '<div class="cal-bouton"><button class="puce" data-act="voir" data-arg="matieres">🌾 Matières premières</button></div>' +
      '<div class="cal-bouton"><button class="puce" data-act="voir" data-arg="mnews">📰 News de la bourse</button></div>' +
      (cc ? '<h2>Cours</h2>' + cc + '<small>Touche un cours pour ses news. La source et le type de prix sont écrits sous chaque cours. Un contrat à terme n’a pas le même prix que le comptant.</small>' : '') +
      '<h2>MASI, jour par jour</h2>' + grapheMasi() +
      '<h2>Indice FAO</h2><div class="boite large fao-grand"><small>' + f.titre + '</small><b>' + f.valeur + ' <span class="' + (/▲/.test(f.variation) ? 'haut' : 'bas') + '">' + f.variation + '</span></b><small>Mis à jour automatiquement chaque mois.</small></div>' +
      '<h2>Sefrou · INDH</h2><div class="avis-liste">' + corpsAvis() + '</div>');
  }
  /* ---------- News du marché (News > Bourse) : Maroc d'abord, puis monde. Choisies par le facteur toutes les 20 min (/marche-news). ---------- */
  var mnAt = 0, calAt = 0;
  function chargerMarcheNews(force) {
    if (!FACTEUR || (!force && Date.now() - mnAt < 5 * 60000)) return;
    mnAt = Date.now();
    fetch(FACTEUR + 'marche-news').then(function (r) { return r.ok ? r.json() : null; }).then(function (r) {
      if (!r || (!(r.maroc || []).length && !(r.monde || []).length)) return;
      r.recu = Date.now();
      try { localStorage.setItem('bless-mnews', JSON.stringify(r)); } catch (e) { /* plein */ }
      if (ui.view === 'infos') render();
    }).catch(function () { mnAt = 0; });
  }
  function ligneNewsMarche(x) {
    var badge = x.type === 'officiel' ? '<span class="tag off">Officiel</span>' : x.type === 'doute' ? '<span class="tag dou">À confirmer</span>' : '';
    return '<a class="nouv" href="' + esc(lienSur(x.lien)) + '" target="_blank" rel="noopener"><b dir="auto">' + esc(x.titre) + '</b><small>' + badge + esc(x.source || '') + (x.d ? ' · ' + ilya(x.d) : '') + '</small></a>';
  }
  function vMNews() {
    chargerMarcheNews();
    var r = lireCache('bless-mnews'), cle = ui.mnCote === 'monde' ? 'monde' : 'maroc';
    if (!r) return page('News', 'Lecture des news…', nwHaut() + '<div class="boite large"><small>Il faut internet.</small></div>' + retour());
    var bouton = function (k, t) { return '<button class="choix' + (cle === k ? ' actif' : '') + '" data-act="mnews" data-arg="' + k + '">' + t + ' ' + (r[k] || []).length + '</button>'; };
    var l = r[cle] || [];
    return page('News', 'Bourse, 3 derniers jours · choisies ' + age(r['at_' + cle] || r.at) + '.', nwHaut() +
      '<div class="langues">' + bouton('maroc', '🇲🇦 Maroc') + bouton('monde', '🌍 International') + '</div>' +
      '<div class="boite large news">' + (l.length ? l.map(ligneNewsMarche).join('') : '<small>Pas de news pour le moment.</small>') + '</div>' +
      '<small>« Officiel » = communiqué ou source AMMC / Bourse. « À confirmer » = le titre parle de sources ou de rumeur. Le reste est de la presse : à vérifier avant d’agir. Ce ne sont pas des conseils.</small>' + retour());
  }
  /* ---------- Calendrier économique : forte importance (3 étoiles), États-Unis, zone euro, Maroc (/calendrier) ---------- */
  function chargerCal(force) {
    if (!FACTEUR || (!force && Date.now() - calAt < 30 * 60000)) return;
    calAt = Date.now();
    fetch(FACTEUR + 'calendrier').then(function (r) { return r.ok ? r.json() : null; }).then(function (r) {
      if (!r || !r.liste) return;
      try { localStorage.setItem('bless-cal', JSON.stringify(r)); } catch (e) { /* plein */ }
      if (ui.view === 'calendrier') render();
    }).catch(function () { calAt = 0; });
  }
  var DRAPEAU = { US: '🇺🇸', UE: '🇪🇺', MA: '🇲🇦' };
  function heureMaroc(t) { return new Date(t).toLocaleTimeString('fr-FR', { hour: '2-digit', minute: '2-digit', timeZone: 'Africa/Casablanca' }).replace(':', ' h '); }
  function jourMaroc(t) { return new Date(t).toLocaleDateString('fr-FR', { weekday: 'long', day: 'numeric', month: 'long', timeZone: 'Africa/Casablanca' }); }
  /* mc-69 : trois cases réel / prévu / précédent. Le réel arrive du facteur dès sa publication officielle. */
  function chiffreCal(v) {
    return String(v || '').replace(/^<|\|.*$/g, '').replace(/^([+-]?)([\d.]+)K$/, function (m, g, x) { return g + String(Math.round(+x * 1000)).replace(/\B(?=(\d{3})+$)/g, ' '); })
      .replace(/\.(?=\d)/g, ',').replace(/\s*%/, ' %').replace(/^-/, '−').replace(/M$/, ' M').replace(/B$/, ' Md');
  }
  function casesCal(e) {
    if (!e.reel && !e.prev && !e.avant) return '';
    var une = function (nom, v, cls) { return '<span class="' + (cls || '') + '"><small>' + nom + '</small><b>' + (v ? esc(chiffreCal(v)) : '…') + '</b></span>'; };
    return '<span class="cal-cases">' + une('Réel', e.reel, e.reel ? 'reel' : '') + (e.prev ? une('Prévu', e.prev) : '') + (e.avant ? une('Précédent', e.avant) : '') + '</span>';
  }
  function vCalendrier() {
    chargerCal();
    var r = lireCache('bless-cal');
    if (!r) return page('Calendrier économique', 'Lecture…', '<div class="boite large"><small>Il faut internet.</small></div>' + retour());
    var maintenant = Date.now(), jours = [], par = {};
    r.liste.forEach(function (e) { var j = jourMaroc(e.t); if (!par[j]) { par[j] = []; jours.push(j); } par[j].push(e); });
    var aMaroc = r.liste.some(function (e) { return e.z === 'MA'; });
    return page('Calendrier économique', '★★★ forte importance · États-Unis, zone euro, Maroc · heure du Maroc.',
      (jours.length ? jours.map(function (j) {
        return '<h3 class="mn-titre">' + j.charAt(0).toUpperCase() + j.slice(1) + '</h3><div class="boite large cal">' + par[j].map(function (e) {
          var passe = Date.parse(e.t) < maintenant - 3600000;
          return '<div class="cal-ligne' + (passe && !e.reel ? ' passe' : '') + '"><span class="cal-h">' + heureMaroc(e.t) + '</span><span class="cal-d">' + (DRAPEAU[e.z] || '') + '</span>' +
            '<span class="cal-n"><b>' + esc(e.n) + '</b>' + '</span><span class="etoiles">★★★</span>' + casesCal(e) + '</div>';
        }).join('') + '</div>';
      }).join('') : '<div class="boite large"><small>Aucun événement 3 étoiles pour le moment.</small></div>') +
      (aMaroc ? '' : '<div class="note">🇲🇦 Maroc : Bank Al-Maghrib n’a pas encore publié les dates 2027 de son Conseil (taux directeur). Elles seront ajoutées dès leur publication. Les grandes news marocaines restent dans Finances.</div>') +
      '<small>Chiffres américains et européens (inflation, emploi, PIB…) : ForexFactory, publiés chaque dimanche pour la semaine qui commence ; « prévu » = prévision des économistes. Le chiffre réel vient de l’organisme officiel quand il est lisible (BEA, BLS, Fed, BCE) ; au Maroc, de deux journaux d’accord entre eux. Réunions de la Fed et de la BCE : calendriers officiels 2027 (federalreserve.gov, ecb.europa.eu), heure de l’annonce. Ce ne sont pas des conseils.</small>' + retour());
  }
  /* ---------- Monde : actualité mondiale choisie par le facteur toutes les 20 min (/monde). Chaque bloc sans donnée est caché. ---------- */
  var mondeAt = 0;
  function chargerMonde(force) {
    if (!FACTEUR || (!force && Date.now() - mondeAt < 5 * 60000)) return;
    mondeAt = Date.now();
    fetch(FACTEUR + 'monde').then(function (r) { return r.ok ? r.json() : null; }).then(function (r) {
      if (!r || !r.at || !r.reg) return;
      try { localStorage.setItem('bless-monde', JSON.stringify(r)); } catch (e) { /* plein */ }
      if (ui.view === 'infos') render();
    }).catch(function () { mondeAt = 0; });
  }
  var MD_ONGLETS = [['une', 'Essentiel'], ['reg', 'Régions'], ['energie', 'Énergie'], ['marches', 'Marchés']];
  var MD_REGIONS = [['mo', 'Moyen-Orient'], ['us', 'États-Unis'], ['eu', 'Europe'], ['as', 'Asie'], ['monde', 'Monde']];
  var MD_COURS = { brent: 'Brent', wti: 'Pétrole US', gaz: 'Gaz US', or: 'Or', argent: 'Argent', dxy: 'Dollar', us10: 'Taux US 10 ans', btc: 'Bitcoin', sp: 'S&P 500', nas: 'Nasdaq', dax: 'DAX', nik: 'Nikkei' };
  function nombreFr(v, d) { return Number(v).toLocaleString('fr-FR', { minimumFractionDigits: d, maximumFractionDigits: d }); }
  function pctMonde(p) { return typeof p === 'number' ? '<span class="' + (p >= 0 ? 'haut' : 'bas') + '">' + (p > 0 ? '▲ ' : p < 0 ? '▼ ' : '') + nombreFr(Math.abs(p), 1) + ' %</span>' : ''; }
  function ligneMonde(x, c) {
    var k = x.k && c && c[x.k];
    return '<a class="nouv" href="' + esc(lienSur(x.l)) + '" target="_blank" rel="noopener"><b dir="auto">' + esc(x.t) + '</b><small>' + esc(x.s) +
      (x.n > 1 ? ' et ' + (x.n - 1) + (x.n > 2 ? ' autres journaux' : ' autre journal') : '') + ' · ' + ilya(x.d) + (x.tr ? ' · titre traduit' : x.en ? ' · en anglais' : '') +
      (k && x.k !== 'us10' ? ' · ' + esc(MD_COURS[x.k]) + ' ' + pctMonde(k.p) : '') + '</small></a>';
  }
  function listeMonde(titre, l, c) { return l && l.length ? (titre ? '<h2>' + titre + '</h2>' : '') + '<div class="boite large news">' + l.map(function (x) { return ligneMonde(x, c); }).join('') + '</div>' : ''; }
  function barreMonde(nom, part, texte, cls) { return '<div class="md-p"><span>' + nom + '</span><span class="md-j"><i class="' + (cls || '') + '" style="width:' + Math.max(3, Math.min(100, Math.round(part))) + '%"></i></span><b>' + texte + '</b></div>'; }
  function caseMonde(titre, v, sous) { return '<div class="boite"><small>' + titre + '</small><b class="md-v">' + v + '</b><small>' + sous + '</small></div>'; }
  function dateMonde(t) { return new Date(t).toLocaleDateString('fr-FR', { day: 'numeric', month: 'long', timeZone: 'UTC' }); }
  function mdUne(r) {
    var max = ((r.chauds || [])[0] || {}).n || 1;
    return (r.bref && r.bref.p && Date.now() - r.bref.at < 24 * 3600000 ? '<h2>En bref</h2><div class="boite large md-bref">' + r.bref.p.map(function (x) { return '<p>' + esc(x.t) + ' <small>(' + esc(x.s.join(', ')) + ')</small></p>'; }).join('') +
        '<small>Résumé écrit par une IA à partir des titres, ' + ilya(r.bref.at) + '. Il peut se tromper : touche les titres pour vérifier.</small></div>' : '') +
      (listeMonde('À la une', r.une) || '<h2>À la une</h2><div class="boite large"><small>Aucun sujet repris par plusieurs journaux pour le moment.</small></div>') +
      (r.chauds && r.chauds.length ? '<h2>Pays chauds</h2><div class="boite large">' + r.chauds.map(function (x) { return barreMonde(esc(x.p), x.n / max * 100, x.n, 'chaud'); }).join('') +
        '<small>Nombre d’articles de crise des dernières 24 h qui citent ce pays, compté par BLESS. Ce n’est pas une mesure officielle, ni la note de World Monitor.</small></div>' : '');
  }
  function mdRegions(r) {
    var k = ui.mdRegion || 'mo', l = (r.reg && r.reg[k]) || [];
    return '<div class="langues md-reg">' + MD_REGIONS.map(function (x) { return '<button class="choix petit' + (x[0] === k ? ' actif' : '') + '" data-act="mdregion" data-arg="' + x[0] + '" aria-pressed="' + (x[0] === k) + '">' + x[1] + '</button>'; }).join('') + '</div>' +
      (listeMonde('', l) || '<div class="boite large"><small>Pas de news pour le moment.</small></div>');
  }
  var MD_ETAT = ['Normal', 'Perturbé', 'Très perturbé'];
  function mdEnergie(r) {
    var c = r.chiffres || {}, d = r.detroits, cases = '';
    ['brent', 'gaz', 'or'].forEach(function (k) { if (c[k]) cases += caseMonde(MD_COURS[k], nombreFr(c[k].v, k === 'or' ? 0 : 2) + ' $', pctMonde(c[k].p) + ' sur la séance'); });
    if (c.stock) cases += caseMonde('Stocks de brut, États-Unis', (c.stock.v > 0 ? '+' : c.stock.v < 0 ? '−' : '') + nombreFr(Math.abs(c.stock.v) / 1e6, 1) + ' M', 'barils, semaine du ' + dateMonde(c.stock.t));
    return (cases ? '<h2>Chiffres</h2><div class="md-g">' + cases + '</div>' : '') +
      (d && d.l ? '<h2>Passages maritimes</h2><div class="boite large">' + d.l.map(function (x) { return barreMonde(esc(x.n), x.s, MD_ETAT[x.e] || '', ['', 'moyen', 'chaud'][x.e]); }).join('') +
        '<small>Niveau de perturbation, relevé du ' + esc(dateMonde(Date.parse(d.jour + 'T12:00:00Z'))) + '. Source : <a href="https://www.worldmonitor.app/docs/methodology/chokepoints" target="_blank" rel="noopener">World Monitor</a>, données ouvertes <a href="https://creativecommons.org/licenses/by/4.0/deed.fr" target="_blank" rel="noopener">CC BY 4.0</a>, noms traduits.</small></div>' : '') +
      listeMonde('Pétrole, gaz, énergie', r.energie) + listeMonde('Or et métaux', r.or) + listeMonde('Transport et approvisionnement', r.mer);
  }
  function humeurVix(v) { return v < 15 ? 'calme' : v < 20 ? 'normal' : v < 30 ? 'nerveux' : 'peur'; }
  function mdMarches(r) {
    chargerCal();
    var c = r.chiffres || {}, cal = lireCache('bless-cal'), cases = '';
    var p = cal && (cal.liste || []).filter(function (e) { return Date.parse(e.t) > Date.now(); }).sort(function (a, b) { return Date.parse(a.t) - Date.parse(b.t); })[0];
    if (c.vix) cases += caseMonde('Nervosité des marchés', nombreFr(c.vix.v, 1), humeurVix(c.vix.v) + ' · indice VIX');
    if (p) cases += '<button class="boite" data-act="voir" data-arg="calendrier"><small>Prochain chiffre ' + (DRAPEAU[p.z] || '') + '</small><b class="md-n">' + esc(p.n) + '</b><small>' + jourMaroc(p.t) + ', ' + heureMaroc(p.t) + (p.prev ? ' · prévu ' + esc(chiffreCal(p.prev)) : '') + ' ›</small></button>';
    var bourses = ['sp', 'nas', 'dax', 'nik', 'dxy', 'us10'].filter(function (k) { return c[k]; }).map(function (k) { return '<div class="md-c"><span>' + esc(MD_COURS[k]) + '</span><span>' + nombreFr(c[k].v, k === 'us10' || k === 'dxy' ? 2 : 0) + (k === 'us10' ? ' %' : '') + '</span>' + (k === 'us10' ? '<span></span>' : pctMonde(c[k].p)) + '</div>'; }).join('');
    return (cases ? '<div class="md-g">' + cases + '</div>' : '') +
      (bourses ? '<h2>Bourses et taux</h2><div class="boite large">' + bourses + '<small>Dernier cours connu (TradingView), lu ' + ilya(c.at) + '. Le week-end et les jours fériés, c’est celui de la dernière séance.</small></div>' : '') +
      (r.positions && r.positions.l.length ? '<h2>Marchés ouverts 24 h/24</h2><div class="boite large">' + r.positions.l.map(function (x) {
        return '<div class="md-c"><span>' + esc(x.n) + '<small>' + (Math.abs(x.f) < 1 ? 'paris équilibrés' : x.f > 0 ? 'plus de paris à la hausse' : 'plus de paris à la baisse') + '</small></span><span>' + nombreFr(x.v, 0) + ' $</span>' + pctMonde(x.p) + '</div>'; }).join('') +
        '<small>Hyperliquid, variation sur 24 h, lu ' + ilya(r.positions.at) + '. Le côté des paris est déduit des frais payés entre acheteurs et vendeurs.</small></div>' : '') +
      (r.paris && r.paris.l.length ? '<h2>Prédictions</h2><div class="boite large">' + r.paris.l.map(function (x) {
        return '<a class="md-pari" href="' + esc(lienSur(x.l)) + '" target="_blank" rel="noopener"><span>' + esc(x.t || x.o) + '</span><b>' + x.p + ' %</b><span class="md-j"><i style="width:' + x.p + '%"></i></span></a>'; }).join('') +
        '<small>Probabilités tirées des paris sur Polymarket, lues ' + ilya(r.paris.at) + ', questions traduites. C’est l’avis des parieurs, pas une prévision sûre.</small></div>' : '') +
      listeMonde('News et marchés', r.marches, c) + '<small>À côté du titre : la variation du cours lié, sur la dernière séance. Cela ne prouve pas que la news en est la cause. Ce ne sont pas des conseils.</small>';
  }
  function vMonde() {
    chargerMonde();
    var r = lireCache('bless-monde'), k = ui.mdOnglet === 'marches' && !marchesOn() ? 'une' : ui.mdOnglet || 'une';
    if (!r || !r.reg) return page('News', 'Lecture des news…', nwHaut() + '<div class="boite large"><small>Il faut internet.</small></div>' + retour());
    return page('News', 'Monde · mis à jour ' + age(r.at) + '.', nwHaut() + '<div class="langues md-on">' + MD_ONGLETS.filter(function (x) { return marchesOn() || x[0] !== 'marches'; }).map(function (x) { return '<button class="choix' + (x[0] === k ? ' actif' : '') + '" data-act="mdonglet" data-arg="' + x[0] + '" aria-pressed="' + (x[0] === k) + '">' + x[1] + '</button>'; }).join('') + '</div>' +
      (k === 'reg' ? mdRegions(r) : k === 'energie' ? mdEnergie(r) : k === 'marches' ? mdMarches(r) : mdUne(r)) +
      '<small class="md-pied">Presse relue toutes les 20 min, de 6 h à minuit : BBC, Al Jazeera, OilPrice, gCaptain et la presse en français trouvée par Bing. L’article complet peut être payant.</small>' + retour());
  }
  /* ---------- onglet News (mc-93) : Monde, Bourse, Mes valeurs. Marchés éteints = Monde seulement. ---------- */
  var NW = [['monde', 'Monde'], ['bourse', 'Bourse'], ['valeurs', 'Mes valeurs']];
  function nwOnglet() { return marchesOn() && ui.nwOnglet || 'monde'; }
  function nwHaut() {
    if (!marchesOn()) return '';
    return '<div class="langues md-on nw-on">' + NW.map(function (x) { var on = x[0] === nwOnglet(); return '<button class="choix' + (on ? ' actif' : '') + '" data-act="nwonglet" data-arg="' + x[0] + '" aria-pressed="' + on + '">' + x[1] + '</button>'; }).join('') + '</div>';
  }
  function vInfos() { var k = nwOnglet(); return k === 'bourse' ? vMNews() : k === 'valeurs' ? vMesNews() : vMonde(); }
  function newsGardees() { if (!Object.keys(NEWS).length) { try { NEWS = JSON.parse(localStorage.getItem('bless-news') || '{}') || {}; } catch (e) { NEWS = {}; } } }
  function vMesNews() {
    newsGardees();
    var l = Object.keys(nomsPF()).sort(function (a, b) { return a.localeCompare(b, 'fr'); });
    if (!l.length) return page('News', 'Les valeurs de tes portefeuilles.', nwHaut() + '<div class="boite large"><small>Tes portefeuilles ne sont pas encore reçus sur ce téléphone.</small></div><button class="secondaire" data-act="voir" data-arg="pfacces">Afficher mes portefeuilles ici</button>');
    return page('News', 'Touche une valeur pour lire ses news.', nwHaut() + '<div class="boite large news">' + l.map(function (n) {
      var r = NEWS[n], der = r && r.liste ? r.liste.reduce(function (m, x) { return Math.max(m, x.d || 0); }, 0) : 0;
      return '<button class="nouv nw-v" data-act="news" data-arg="' + esc(n) + '"><b>' + esc(n) + ' ›</b><small>' + (der ? 'Dernière news ' + ilya(der) + ', vue ' + age(r.recu || r.at) : 'Touche pour chercher') + '</small></button>';
    }).join('') + '</div><small>Les valeurs de tous tes portefeuilles, sans aucun montant.</small>');
  }
  /* ---------- Cote complète (Finances > Toutes les valeurs) : lue chez le facteur (/cote), relue chaque minute écran ouvert. ---------- */
  var coteAt = 0;
  function chargerCote(force) {
    if (!FACTEUR || (!force && Date.now() - coteAt < delaiBourse())) return;
    coteAt = Date.now();
    fetch(FACTEUR + 'cote').then(function (r) { return r.ok ? r.json() : null; }).then(function (r) {
      if (!r || !r.valeurs || !r.valeurs.length) return;
      r.recu = Date.now();
      try { localStorage.setItem('bless-cote', JSON.stringify(r)); } catch (e) { /* plein */ }
      if (ui.view === 'cote' || ui.view === 'marches') render();
    }).catch(function () { coteAt = Date.now() - delaiBourse() / 2; });
  }
  function nomsPF() {
    var o = {};
    pfTous().forEach(function (p) { (p.titres || []).forEach(function (t) { o[t.n] = 1; }); });
    return o;
  }
  function vCote() {
    chargerCote();
    var r = lireCache('bless-cote');
    if (!r) return page('Toutes les valeurs', 'Lecture de la cote…', '<div class="boite large"><small>Il faut internet.</small></div>' + retour());
    var avecStatut = r.valeurs.some(function (x) { return x.st; }), avecVol = r.valeurs.some(function (x) { return x.vol != null; });
    var l = avecStatut ? r.valeurs.filter(function (x) { return x.st === 'T'; }) : r.valeurs.slice();
    var tri = ui.coteTri || (avecVol ? 'vol' : 'nom'), mien = nomsPF();
    l.sort(function (a, b) {
      if (tri === 'vol') return (b.vol || 0) - (a.vol || 0);
      if (tri === 'var') return (b.v || 0) - (a.v || 0);
      if (tri === 'varb') return (a.v || 0) - (b.v || 0);
      return a.n.localeCompare(b.n, 'fr');
    });
    var nb = function (x, d) { return x == null ? '—' : x.toLocaleString('fr-FR', { minimumFractionDigits: d, maximumFractionDigits: d }); };
    var vol = function (x) { return x == null ? '—' : x >= 1e6 ? nb(x / 1e6, 1) + ' M DH' : x >= 1e3 ? nb(x / 1e3, 0) + ' k DH' : nb(x, 0) + ' DH'; };
    var bouton = function (k, t) { return '<button class="choix' + (tri === k ? ' actif' : '') + '" data-act="cotetri" data-arg="' + k + '">' + t + '</button>'; };
    var boutonVar = '<button class="choix' + (tri === 'var' || tri === 'varb' ? ' actif' : '') + '" data-act="cotetri" data-arg="' + (tri === 'var' ? 'varb' : 'var') + '" aria-label="Trier par variation">' +
      (tri === 'varb' ? 'Variation ▼ baisses en haut' : tri === 'var' ? 'Variation ▲ hausses en haut' : 'Variation') + '</button>';
    return page('Toutes les valeurs', l.length + ' valeurs' + (avecStatut ? ' au statut T' : '') + ' · ' + age(r.at) + '.',
      etatBourse(r.at) +
      '<div class="langues">' + (avecVol ? bouton('vol', 'Volume') : '') + boutonVar + bouton('nom', 'Nom') + '</div>' +
      (tri === 'var' || tri === 'varb' ? '<small class="astuce">Touche encore « Variation » pour inverser l’ordre.</small>' : '') +
      '<div class="boite large titres cote">' + l.map(function (x) {
        var cls = x.v > 0 ? 'haut' : x.v < 0 ? 'bas' : '';
        var aMoi = !!mien[x.n], ouvert = aMoi && ui.coteChoix === x.n;
        return '<button class="titre' + (ouvert ? ' ouvert' : '') + '" data-act="' + (aMoi ? 'cotechoix' : 'news') + '" data-arg="' + esc(x.n) + '" aria-label="' + (aMoi ? 'News ou portefeuille : ' : 'News de ') + esc(x.n) + '"><div class="titre-g"><b>' + (aMoi ? '<span class="pastille-pf" title="Dans un portefeuille">●</span> ' : '') + sigle(x.n) + esc(x.n) + ' <span class="fl">›</span></b>' +
          (x.q != null ? '<small>' + nb(x.q, 0) + ' titres échangés</small>' : '') + '</div>' +
          '<div class="titre-d"><b>' + nb(x.c, 2) + ' DH</b><small class="' + cls + '">' + (x.v == null ? '—' : pc(x.v)) + '</small>' +
          '<small class="vol">vol. ' + (x.vol != null ? vol(x.vol) : '—') + '</small></div></button>' +
          (ouvert ? '<div class="cote-choix"><button class="puce" data-act="news" data-arg="' + esc(x.n) + '">📰 News</button><button class="puce" data-act="cotepf" data-arg="' + esc(x.n) + '">💼 Portefeuille</button></div>' : '');
      }).join('') + '</div>' +
      '<small>Source : ' + esc(r.source || 'Bourse de Casablanca') + '. ' + (avecStatut ? 'Seules les valeurs au statut T sont montrées. ' : (avecVol ? 'Statut indisponible pour le moment : toutes les valeurs sont montrées. ' : 'Statut et volume indisponibles pour le moment (la Bourse bloque la lecture automatique) : toutes les valeurs sont montrées, « vol. — » = volume inconnu. ')) + '● = dans un de tes portefeuilles. Ce ne sont pas des conseils.</small>' + retour());
  }
  /* ---------- MASI année par année (Historique) : 10 dernières années, lues chez le facteur (/masi-annee, source FT) ---------- */
  var masiAnnees = {}, masiAt = {};
  function chargerMasiAnnee(a) {
    if (!FACTEUR || masiAnnees[a] || Date.now() - (masiAt[a] || 0) < 30000) return;
    masiAt[a] = Date.now();
    fetch(FACTEUR + 'masi-annee?a=' + a).then(function (r) { return r.ok ? r.json() : null; }).then(function (r) {
      if (!r || !r.points || !r.points.length) { if (r && r.erreur) { masiAnnees[a] = { erreur: r.erreur }; if (ui.view === 'historique') render(); } return; }
      masiAnnees[a] = r;
      if (a < new Date().getFullYear()) { try { localStorage.setItem('bless-masi-' + a, JSON.stringify(r)); } catch (e) { /* plein */ } }
      if (ui.view === 'historique') render();
    }).catch(function () { masiAt[a] = 0; });
  }
  var MOIS_NOMS = ['janvier', 'février', 'mars', 'avril', 'mai', 'juin', 'juillet', 'août', 'septembre', 'octobre', 'novembre', 'décembre'];
  function grapheMasiAnnee() {
    var auj = new Date(), an = auj.getFullYear(), mo = auj.getMonth(), a = ui.masiA || an, ans = [], parMois = ui.masiP !== 'an';
    for (var i = 10; i >= 0; i--) ans.push(an - i); // 10 ans en arrière + l'année en cours (2016 à 2026)
    if (!masiAnnees[a]) { try { var g0 = JSON.parse(localStorage.getItem('bless-masi-' + a) || 'null'); if (g0 && g0.points) masiAnnees[a] = g0; } catch (e) { /* rien */ } }
    chargerMasiAnnee(a);
    var nomMois = MOIS_NOMS[mo];
    var choix = '<div class="langues periode">' +
      '<button class="choix' + (parMois ? ' actif' : '') + '" data-act="masip" data-arg="mois">Mois de ' + nomMois + '</button>' +
      '<button class="choix' + (!parMois ? ' actif' : '') + '" data-act="masip" data-arg="an">Année entière</button></div>' +
      '<div class="langues annees">' + ans.map(function (y) { return '<button class="choix' + (y === a ? ' actif' : '') + '" data-act="masian" data-arg="' + y + '">' + y + '</button>'; }).join('') + '</div>';
    var r = masiAnnees[a];
    if (!r) return choix + '<div class="boite large"><small>Lecture du MASI ' + a + '… (il faut internet)</small></div>';
    if (r.erreur) return choix + '<div class="boite large"><small>MASI ' + a + ' indisponible pour le moment.</small></div>';
    var tout = r.points, d = tout, ref = null, t0, t1, etiq, W = 340, H = 180, g = 34;
    if (parMois) {
      var pre = a + '-' + String(mo + 1).padStart(2, '0');
      d = tout.filter(function (x) { return x[0].slice(0, 7) === pre; });
      var avant = tout.filter(function (x) { return x[0] < pre + '-01'; });
      if (avant.length) ref = avant[avant.length - 1];
      if (!d.length) return choix + '<div class="boite large"><small>' + (a === an ? 'Pas encore de séance en ' + nomMois + ' ' + a + '.' : 'Pas de données pour ' + nomMois + ' ' + a + '.') + '</small></div>';
      t0 = new Date(a, mo, 1).getTime(); t1 = new Date(a, mo + 1, 1).getTime();
      etiq = [1, 8, 15, 22, 29].map(function (j) { return [pre + '-' + String(j).padStart(2, '0'), j === 1 ? '1er' : String(j)]; });
    } else {
      t0 = new Date(a, 0, 1).getTime(); t1 = new Date(a + 1, 0, 1).getTime();
      etiq = [[a + '-01-01', 'janv.'], [a + '-04-01', 'avr.'], [a + '-07-01', 'juil.'], [a + '-10-01', 'oct.']];
    }
    var dv = d.map(function (x) { return x[1]; }), vs = ref ? dv.concat([ref[1]]) : dv;
    var mn = Math.min.apply(null, vs), mx = Math.max.apply(null, vs);
    if (mx === mn) { mx += 1; mn -= 1; }
    function X(k) { var t = new Date(k + 'T12:00:00').getTime(); return g + (t - t0) / (t1 - t0) * (W - g - 6); }
    function Y(v) { return 10 + (mx - v) * (H - 36) / (mx - mn); }
    var pts = d.map(function (x) { return X(x[0]).toFixed(1) + ',' + Y(x[1]).toFixed(1); }).join(' ');
    var prem = d[0], der = d[d.length - 1], base = ref && parMois ? ref[1] : prem[1], ev = (der[1] - base) / base * 100;
    var iMax = dv.indexOf(Math.max.apply(null, dv)), iMin = dv.indexOf(Math.min.apply(null, dv));
    function f0(v) { return v.toLocaleString('fr-FR', { maximumFractionDigits: 0 }); }
    var quand = parMois ? 'en ' + nomMois + ' ' + a + (a === an ? ' (jusqu’au ' + dateCourte(der[0]) + ')' : '') : 'en ' + a + (a === an ? ' (depuis le 1er janvier)' : '');
    var depuis = parMois && ref ? ' · depuis la clôture de fin ' + MOIS_NOMS[(mo + 11) % 12] + ' (' + f0(ref[1]) + ') jusqu’à ' + f0(der[1]) + ' pts' : ' · de ' + f0(prem[1]) + ' à ' + f0(der[1]) + ' pts';
    var points = parMois ? d.map(function (x) { return '<circle cx="' + X(x[0]).toFixed(1) + '" cy="' + Y(x[1]).toFixed(1) + '" r="2" class="point-s"/>'; }).join('') : '';
    return choix + '<div class="graphe vie"><svg viewBox="0 0 ' + W + ' ' + H + '" role="img" aria-label="MASI ' + quand + '">' +
      [mx, (mx + mn) / 2, mn].map(function (v) { return '<line x1="' + g + '" x2="' + (W - 6) + '" y1="' + Y(v) + '" y2="' + Y(v) + '" class="grille-l"/><text x="' + (g - 4) + '" y="' + (Y(v) + 4) + '" class="axe" text-anchor="end">' + (Math.round(v / 100) / 10).toLocaleString('fr-FR') + 'k</text>'; }).join('') +
      etiq.map(function (e) { return '<text x="' + X(e[0]) + '" y="' + (H - 6) + '" class="axe">' + e[1] + '</text>'; }).join('') +
      (parMois && ref ? '<line x1="' + g + '" x2="' + (W - 6) + '" y1="' + Y(ref[1]) + '" y2="' + Y(ref[1]) + '" class="ref-l"/>' : '') +
      '<polyline points="' + X(prem[0]).toFixed(1) + ',' + (H - 26) + ' ' + pts + ' ' + X(der[0]).toFixed(1) + ',' + (H - 26) + '" class="aire"/>' +
      '<polyline points="' + pts + '" class="courbe"/>' + points +
      '<circle cx="' + X(der[0]) + '" cy="' + Y(der[1]) + '" r="4" class="point"/></svg>' +
      '<div class="legende"><b class="' + (ev >= 0 ? 'haut' : 'bas') + '">' + (ev >= 0 ? '+' : '−') + Math.abs(ev).toLocaleString('fr-FR', { minimumFractionDigits: 1, maximumFractionDigits: 1 }) + ' %</b> ' + quand + depuis +
      ' · plus haut ' + f0(d[iMax][1]) + ' (' + dateCourte(d[iMax][0]) + '), plus bas ' + f0(d[iMin][1]) + ' (' + dateCourte(d[iMin][0]) + ').</div></div>' +
      '<small>Clôtures du MASI : ' + esc(r.source || 'Financial Times') + ', ' + d.length + ' séances' + (parMois && ref ? '. Ligne pointillée = clôture de fin ' + MOIS_NOMS[(mo + 11) % 12] : '') + '.</small>';
  }
  function ligneMenu(act, arg, icone, titre, droite) {
    return '<button class="ligne menu" data-act="' + act + '" data-arg="' + arg + '"><span class="mi">' + svg(icone) + '</span><span class="mt">' + titre + '</span><b>' + (droite ? droite + ' ' : '') + '›</b></button>';
  }
  function vPlus() {
    var restant = state.tasks.filter(function (t) { return !t.done; }).length, n = actifs().length;
    return page('Plus', 'Tout le reste de BLESS.',
      '<div class="groupe">' +
        ligneMenu('voir', 'dose', 'pilule', 'Mes médicaments', n ? String(n) : '') +
        ligneMenu('voir', 'docs', 'dossier', 'Documents médicaux', state.docs.length ? String(state.docs.length) : '') +
        ligneMenu('voir', 'bio', 'goutte', 'Analyses thyroïde', state.bio.analyses.length ? String(state.bio.analyses.length) : '') +
        ligneMenu('voir', 'taches', 'liste', 'Mes tâches', restant ? restant + ' à faire' : '') +
        ligneMenu('voir', 'photos', 'photo', 'Mes photos', '') +
        ligneMenu('voir', 'qibla', 'boussole', 'Direction de la Qibla', '') +
      '</div><div class="groupe">' +
        '<button class="ligne interr" role="switch" aria-checked="' + marchesOn() + '" data-act="basculermarches"><span>Marchés<small>' +
          (marchesOn() ? 'Bourse (MASI, or, Brent, FAO) et marchés publics de Sefrou : affichés.' : 'Éteint : ni bourse ni marchés publics, nulle part dans BLESS.') +
          '</small></span><i class="inter' + (marchesOn() ? ' on' : '') + '" aria-hidden="true"><b></b></i></button>' +
      '</div><div class="groupe">' +
        ligneMenu('voir', 'medecin', 'page', 'Récap pour le médecin (PDF)', '') +
        ligneMenu('voir', 'reglages', 'reglages', 'Réglages', (marchesOn() ? 'indices, ' : '') + 'notifications, adhan') +
        ligneMenu('voir', 'utilisateurs', 'gens', 'Utilisateurs', '24 h') +
        ligneMenu('voir', 'sante', 'coeur', 'Santé et sauvegarde', alerteSante() ? '⚠ à voir' : 'OK') +
      '</div><small class="centre">BLESS' + (ui.version ? ' · version ' + ui.version : '') + '</small>');
  }
  function vPfAcces() {
    var a = state.pfAcces, viaNotif = !a && accesPF();
    var corps = a ? '<div class="encadre bon">✓ Ce téléphone est relié à tes portefeuilles (Z, M, T…). Ils s’affichent dans Finances et sur Aujourd’hui.</div>' +
        '<button class="principalb" data-act="voir" data-arg="pf">Voir mes portefeuilles</button>' +
        '<button class="lien" data-act="pfdelier">' + (ui.sure === 'pfdelier' ? 'Oui, retirer les portefeuilles de ce téléphone' : 'Retirer les portefeuilles de ce téléphone') + '</button>'
      : (viaNotif ? '<div class="boite large"><small>Ce téléphone voit déjà tes portefeuilles grâce aux notifications. Le mot de passe sert seulement pour un autre téléphone.</small></div>' : '') +
        '<form class="rang" data-act="pflier"><input id="pf-mdp" type="password" aria-label="Mot de passe des portefeuilles" placeholder="Mot de passe" maxlength="100" autocomplete="off" autocapitalize="off" spellcheck="false"><button class="bleu" type="submit">Ajouter</button></form>' +
        '<small>Le mot de passe est vérifié par le facteur (ton serveur privé). Il n’est jamais gardé dans l’app ni sur GitHub.</small>';
    return page('Portefeuilles', 'Afficher tes portefeuilles sur ce téléphone.', (ui.msg ? '<div class="note">' + esc(ui.msg.text) + '</div>' : '') + corps + retour());
  }
  function vReglages() {
    var l = [['masi', 'MASI'], ['or', 'Or'], ['brent', 'Pétrole Brent'], ['fao', 'Indice FAO']];
    return page('Réglages', 'Ce que BLESS affiche et t’envoie.',
      (marchesOn() ? '<h2>Affichés en haut de l’écran</h2>' : '') + (marchesOn() ? l : []).map(function (x) {
        return '<button class="ligne" data-act="montrer" data-arg="' + x[0] + '" aria-pressed="' + !!state.show[x[0]] + '"><span>' + x[1] + '</span><b>' + (state.show[x[0]] ? 'Affiché' : 'Masqué') + '</b></button>';
      }).join('') + '<h2>Portefeuilles</h2>' + ligneMenu('voir', 'pfacces', 'marches', 'Mes portefeuilles sur ce téléphone', state.pfAcces ? '✓ reliés' : (accesPF() ? '✓' : 'à ajouter')) + blocNotif() + blocAdhan() +
      '<h2>Date hégirienne</h2><div class="rang hijri-reg"><button class="rond" data-act="hijri" data-arg="-1" aria-label="Un jour plus tôt">−</button><span>' + dateHijri(fromKey(today())) + '</span><button class="rond" data-act="hijri" data-arg="1" aria-label="Un jour plus tard">+</button></div>' +
      '<small>Calendrier Umm al-Qura. Au Maroc, le mois peut commencer un jour plus tard : ajuste ici.</small>' + retour());
  }
  function ilYa(ms) {
    var m = Math.floor((Date.now() - ms) / 60000);
    if (m < 1) return 'à l’instant';
    if (m < 60) return 'il y a ' + plural(m, 'minute');
    if (m < 2880) return 'il y a ' + plural(Math.floor(m / 60), 'heure');
    return 'il y a ' + plural(Math.floor(m / 1440), 'jour');
  }
  function etat(titre, valeur, bon) {
    return '<div class="ligne etat"><span>' + titre + '</span><b class="' + (bon === true ? 'bien' : bon === false ? 'mal' : '') + '">' + valeur + '</b></div>';
  }
  function vSante() {
    var n = state.notif, copies = lireCopies(), err = lireCache(ERREURS) || [], der = copies[copies.length - 1], rappel = L.rappelCopie(state, new Date());
    var notif = !n || !n.on ? etat('Notifications', 'Désactivées', null)
      : etat('Notifications', n.erreur ? 'Problème' : 'Actives · facteur à jour ' + ilYa(n.at), !n.erreur && Date.now() - n.at < 24 * 3600000);
    return page('Santé de l’app', 'Ce qui sert à ne rien perdre.',
      etat('Version', ui.version ? 'Version ' + ui.version + (ui.maj ? ' · une plus récente est prête' : ' · à jour') : '…', !ui.maj) +
      etat('Données', plural(state.entries.length, 'prise') + ' · ' + plural(actifs().length, 'médicament') + (state.bio.analyses.length ? ' · ' + plural(state.bio.analyses.length, 'analyse') : ''), true) +
      etat('Stockage protégé', ui.stockage === true ? 'Oui' : ui.stockage === false ? 'Non garanti' : '…', ui.stockage === false ? false : (ui.stockage === true ? true : null)) +
      (function () {
        var p = placePrises(), g = dernierePriseGardee();
        return (p === null ? '' : '<div class="boite large place"><div class="rang"><b>Place pour tes prises</b><span class="' + (p < 80 ? 'bien' : 'mal') + '">' + (p < 80 ? '✓ tout va bien' : 'bientôt plein') + '</span></div><div class="jauge" role="img" aria-label="Environ ' + p + ' % utilisés"><i style="width:' + p + '%"></i></div><small>Environ ' + p + ' % utilisés.</small></div>') +
          (g === null ? '' : etat('Dernière prise', g ? (g.day === today() ? '' : dateCourte(g.day) + ' · ') + hhmm(g.at) + ' · ✓ gardée' : 'PAS gardée', !!g)) + notePasGarde();
      })() +
      etat('Copies dans l’app', copies.length ? plural(copies.length, 'copie') + ' · dernière : ' + dateCourte(der.day) : 'pas encore', copies.length > 0) +
      etat('Copie dans Fichiers', state.sauve && state.sauve.at ? ilYa(state.sauve.at) : 'jamais', rappel === null) +
      notif +
      etat('Internet', navigator.onLine ? 'Connecté' : 'Hors ligne (BLESS marche quand même)', navigator.onLine ? true : null) +
      etat('Erreurs', err.length ? plural(err.length, 'erreur') + ' notée' + (err.length > 1 ? 's' : '') : 'Aucune', err.length === 0) +
      (err.length ? '<small>' + err.slice(-3).map(function (e) { return hhmm(e.at) + ' · ' + esc(e.m); }).join('<br>') + '</small><button class="lien" data-act="effacererreurs">Effacer la liste</button>' : '') +
      (ui.msg ? '<div class="note">' + esc(ui.msg.text) + '</div>' : '') +
      '<h2>Sauvegarde</h2>' +
      '<button class="principalb petit-bouton" data-act="voir" data-arg="copie">Envoyer une copie dans Fichiers</button>' +
      '<small>C’est cette copie qui te protège si l’icône est supprimée. Elle contient aussi tes documents médicaux.</small>' +
      '<div class="rang"><label class="puce fichier">Restaurer depuis un fichier<input id="restaurer" type="file" accept=".json,application/json"></label></div>' +
      (ui.aDechiffrer ? '<form class="rang" data-act="dechiffrer"><input id="dc-mdp" type="password" autocomplete="current-password" placeholder="Mot de passe de la copie"><button class="puce" type="submit">Ouvrir</button></form>' : '') +
      (ui.restaurer ? '<div class="note">Remplacer tout ce qui est noté par cette sauvegarde (' + plural(ui.restaurer.entries.length, 'prise') + (ui.restaurerFichier && ui.restaurerFichier.docs ? ', ' + plural(ui.restaurerFichier.docs, 'page') + ' de documents' : '') + ') ?</div><button class="puce danger" data-act="remplacer">Oui, remplacer</button>' : '') +
      '<h2>Copies gardées dans l’app</h2>' +
      (copies.length ? copies.slice().reverse().slice(0, 7).map(function (c) {
        return '<button class="ligne" data-act="copiechoix" data-arg="' + c.day + '" aria-pressed="' + (ui.restaurerCopie === c.day) + '"><span>' + dateLongue(fromKey(c.day)) + '<small>' + plural(c.prises, 'prise') + ' · ' + plural(c.meds, 'médicament') + (c.analyses ? ' · ' + plural(c.analyses, 'analyse') : '') + '</small></span><b>' + (ui.restaurerCopie === c.day ? '✓' : 'Restaurer') + '</b></button>';
      }).join('') : '<div class="boite large">La première copie se fait toute seule dès que tu notes une prise.</div>') +
      (ui.restaurerCopie ? '<div class="note">Remplacer tout ce qui est noté par la copie du ' + dateCourte(ui.restaurerCopie) + ' ?</div><button class="puce danger" data-act="remplacercopie">Oui, remplacer</button>' : '') +
      '<small>Une copie par jour, les 14 dernières. Elles protègent d’une erreur ou d’un fichier abîmé.</small>' +
      '<h2>Copies avant changement</h2>' + (COPIESAV.length ? COPIESAV.map(function (c) {
        return '<button class="ligne" data-act="copieav" data-arg="' + esc(c.k) + '" aria-pressed="' + (ui.restaurerAv === c.k) + '"><span>' + esc(c.raison) + '<small>' + dateCourte(L.dayKey(new Date(c.at))) + ' ' + hhmm(new Date(c.at)) + ' · ' + plural(c.prises, 'prise') + ' · ' + plural(c.meds, 'médicament') + '</small></span><b>' + (ui.restaurerAv === c.k ? '✓' : 'Restaurer') + '</b></button>';
      }).join('') : '<div class="boite large">Aucune pour le moment.</div>') +
      (ui.restaurerAv ? '<div class="note">Revenir à cette copie ? Ce qui est noté maintenant sera d’abord gardé en copie.</div><button class="puce danger" data-act="remplacerav">Oui, revenir</button>' : '') +
      '<small>Faites toutes seules avant une mise à jour de BLESS, une restauration ou une synchro (les 5 dernières).</small>' +
      '<h2>Outils</h2><div class="rang">' +
        (n && n.on ? '<button class="puce" data-act="essainotif">Notification d’essai</button>' : '') +
        '<button class="puce" data-act="majcheck">Chercher une mise à jour</button></div>' +
      retour());
  }
  function vOups() {
    return '<div class="ecran oups"><h1>Oups</h1><div class="sous">Un souci d’affichage. Tes données sont intactes.</div>' +
      '<div class="pied"><button class="principalb" data-act="rechargement">Recharger BLESS</button><button class="secondaire" data-act="voir" data-arg="main">Revenir à l’accueil</button></div></div>';
  }

  /* ---------- analyses de la thyroïde (Plus > Analyses thyroïde) ----------
     Rangées avec « Mes médicaments » et « Documents médicaux » : c'est là que vit déjà tout ce qui touche à la santé.
     Seules les valeurs saisies sont gardées et dessinées ; BLESS n'interprète rien. */
  function nombre(v) { return Number(v).toLocaleString('fr-FR', { maximumFractionDigits: 3 }); }
  function valeurTexte(x) { return (x.signe ? x.signe + ' ' : '') + nombre(x.v); }
  function refTexte(x) {
    var a = x.min !== null && x.min !== undefined, b = x.max !== null && x.max !== undefined;
    if (a && b) return nombre(x.min) + ' – ' + nombre(x.max);
    if (a) return '≥ ' + nombre(x.min);
    if (b) return '≤ ' + nombre(x.max);
    return '';
  }
  function versTexte(v) { return v === null || v === undefined ? '' : String(v).replace('.', ','); }
  function cp(n) { return n === null || n === undefined ? '?' : (n * 2 === Math.round(n * 2) ? demi(n) : nombre(n)) + ' cp/j'; }
  function bioMedId() { var m = state.bio.medId; return m === 'aucun' ? null : (m && med(m) ? m : L.bioMedDefaut(state.meds)); }
  function bioChangements() { return L.bioDoses(state.meds, bioMedId(), state.bio.traitement); }
  function bioMedNom() { var m = med(bioMedId()); return m ? m.name : 'Dimazole'; }
  function dateCourteAn(k) { return fromKey(k).toLocaleDateString('fr-FR', { day: 'numeric', month: 'short', year: '2-digit' }); }
  function ecartTexte(e) { return e === null || e === undefined ? '' : (e > 0 ? '+' : e < 0 ? '−' : '') + nombre(Math.abs(e)); }

  /* Le graphe d'un paramètre : les valeurs saisies (même unité), la zone de référence du labo si elle est connue,
     et dessous la dose du traitement (pointillés = changement de dose). */
  function grapheBio(id) {
    var c = L.bioCourbe(state.bio.analyses, id), p = L.bioParam(id), pts = c.points;
    if (!pts.length) return '<div class="boite large">Pas encore de ' + esc(p.nom) + ' notée.</div>';
    var ch = bioChangements(), avecDose = ch.length > 0;
    var W = 340, g = 40, dr = 10, haut = 14, bas = 150, H = avecDose ? 244 : 178;
    var jour = 86400000, t0 = fromKey(pts[0].date).getTime(), t1 = fromKey(pts[pts.length - 1].date).getTime();
    if (t1 - t0 < 20 * jour) { var m = (20 * jour - (t1 - t0)) / 2; t0 -= m; t1 += m; }
    var auj = fromKey(today()).getTime(); if (t1 > auj && fromKey(pts[pts.length - 1].date).getTime() <= auj) { t0 -= t1 - auj; t1 = auj; }   /* pas de futur sur le graphe */
    function X(t) { return g + (t - t0) * (W - g - dr) / (t1 - t0); }
    var vs = pts.map(function (x) { return x.v; });
    if (c.ref) { if (c.ref.min !== null) vs.push(c.ref.min); if (c.ref.max !== null) vs.push(c.ref.max); }
    var mn = Math.min.apply(null, vs), mx = Math.max.apply(null, vs);
    if (mx === mn) { mx += Math.abs(mx) * 0.2 || 1; mn = Math.max(0, mn - (Math.abs(mn) * 0.2 || 1)); }
    var marge = (mx - mn) * 0.1; mx += marge; mn = Math.max(0, mn - marge);
    function Y(v) { return haut + (mx - v) * (bas - haut) / (mx - mn); }
    var s = '';
    if (c.ref) {
      var ya = Y(c.ref.max !== null ? Math.min(c.ref.max, mx) : mx), yb = Y(c.ref.min !== null ? Math.max(c.ref.min, mn) : mn);
      if (yb > ya) s += '<rect x="' + g + '" y="' + ya.toFixed(1) + '" width="' + (W - g - dr) + '" height="' + (yb - ya).toFixed(1) + '" class="zone-ref"/>';
    }
    [mx, (mx + mn) / 2, mn].forEach(function (v) {
      s += '<line x1="' + g + '" x2="' + (W - dr) + '" y1="' + Y(v).toFixed(1) + '" y2="' + Y(v).toFixed(1) + '" class="grille-l"/><text x="' + (g - 4) + '" y="' + (Y(v) + 3.5).toFixed(1) + '" class="axe" text-anchor="end">' + nombre(Math.round(v * 100) / 100) + '</text>';
    });
    var basTrait = avecDose ? 230 : bas;
    ch.forEach(function (x, i) {
      if (i && ch[i - 1].parJour === x.parJour) return;   /* une période puis la même dose : pas un changement */
      var t = fromKey(x.date).getTime();
      if (t > t0 && t <= t1) s += '<line x1="' + X(t).toFixed(1) + '" x2="' + X(t).toFixed(1) + '" y1="' + haut + '" y2="' + basTrait + '" class="chg"/>';
    });
    var ligne = pts.map(function (x) { return X(fromKey(x.date).getTime()).toFixed(1) + ',' + Y(x.v).toFixed(1); }).join(' ');
    if (pts.length > 1) s += '<polyline points="' + ligne + '" class="courbe"/>';
    pts.forEach(function (x, i) {
      var cx = X(fromKey(x.date).getTime()), cy = Y(x.v);
      s += '<circle cx="' + cx.toFixed(1) + '" cy="' + cy.toFixed(1) + '" r="4" class="point"/>';
      if (pts.length <= 8 || i === pts.length - 1) s += '<text x="' + cx.toFixed(1) + '" y="' + (cy - 8).toFixed(1) + '" class="etiq" text-anchor="' + (cx > W - 30 ? 'end' : cx < g + 20 ? 'start' : 'middle') + '">' + esc(valeurTexte(x)) + '</text>';
    });
    s += '<text x="' + g + '" y="' + (bas + 14) + '" class="axe">' + dateCourteAn(L.dayKey(new Date(t0))) + '</text><text x="' + (W - dr) + '" y="' + (bas + 14) + '" class="axe" text-anchor="end">' + dateCourteAn(L.dayKey(new Date(t1))) + '</text>';
    if (avecDose) {
      /* bande du traitement : une marche par changement de dose */
      var dh = 196, db = 230, k0 = L.dayKey(new Date(t0)), seg = [{ t: t0, d: L.doseLe(ch, k0) }];
      ch.forEach(function (x) { var t = fromKey(x.date).getTime(); if (t > t0 && t <= t1) seg.push({ t: t, d: x.parJour }); });
      var dmax = Math.max.apply(null, seg.map(function (x) { return x.d || 0; }).concat([1]));
      function YD(d) { return db - d * (db - dh) / dmax; }
      var derX = -99;
      s += '<line x1="' + g + '" x2="' + (W - dr) + '" y1="' + db + '" y2="' + db + '" class="grille-l"/><text x="' + (g - 4) + '" y="' + (db + 3) + '" class="axe" text-anchor="end">0</text>' +
        '<text x="' + (g - 4) + '" y="' + (dh + 3) + '" class="axe" text-anchor="end">' + esc(demi(dmax)) + '</text>';
      seg.forEach(function (x, i) {
        var fin = i + 1 < seg.length ? seg[i + 1].t : t1;
        if (x.d === null) return;
        s += '<polyline points="' + X(x.t).toFixed(1) + ',' + YD(x.d).toFixed(1) + ' ' + X(fin).toFixed(1) + ',' + YD(x.d).toFixed(1) + (i + 1 < seg.length && seg[i + 1].d !== null ? ' ' + X(fin).toFixed(1) + ',' + YD(seg[i + 1].d).toFixed(1) : '') + '" class="dose"/>';
        if (X(x.t) - derX >= 44) { s += '<text x="' + (X(x.t) + 2).toFixed(1) + '" y="' + (YD(x.d) - 4).toFixed(1) + '" class="etiq dose-t">' + esc(cp(x.d).replace(' cp/j', '')) + '</text>'; derX = X(x.t); }
      });
      s += '<text x="' + (W - dr) + '" y="' + (bas + 28) + '" class="axe" text-anchor="end">' + esc(bioMedNom()) + ' (comprimés par jour)</text>';
    }
    var der = pts[pts.length - 1];
    return '<div class="graphe vie"><svg viewBox="0 0 ' + W + ' ' + H + '" role="img" aria-label="' + esc(p.nom) + ' : ' + pts.length + ' valeur' + (pts.length > 1 ? 's' : '') + ' saisie' + (pts.length > 1 ? 's' : '') + ', en ' + esc(c.unite || 'unité non précisée') + '">' + s + '</svg>' +
      '<div class="legende"><b>' + esc(valeurTexte(der)) + '</b> ' + esc(c.unite) + ' le ' + dateComplete(der.date) +
      (c.ref ? ' · <span class="zone-txt">zone verte</span> : valeurs de référence du labo (' + esc(refTexte(c.ref)) + ', analyse du ' + dateCourte(c.ref.date) + ')' : ' · pas de valeurs de référence saisies') +
      (avecDose ? ' · pointillés : changement de dose' : '') + '</div>' +
      (pts.length === 1 ? '<small>Une seule valeur pour l’instant : la courbe se dessine dès la deuxième analyse.</small>' : '') +
      (c.autres.length ? '<small>' + plural(c.autres.length, 'valeur') + ' dans une autre unité ne ' + (c.autres.length > 1 ? 'sont' : 'est') + ' pas sur le graphe (voir le tableau).</small>' : '') + '</div>';
  }
  var AVIS_BIO = '<small class="centre">BLESS affiche seulement ce que tu as saisi : il n’interprète pas les résultats. Pour toute question sur tes valeurs ou ta dose, parles-en à ton médecin.</small>';
  function vBio() {
    var b = state.bio, l = L.bioTriees(b.analyses), recent = l.slice().reverse();
    var corps = '<button class="principalb" data-act="bionouveau">+ Nouvelle analyse</button>' + (ui.msg ? '<div class="note">' + esc(ui.msg.text) + '</div>' : '');
    if (!l.length) corps += '<div class="encadre centre">Aucune analyse pour l’instant. Ajoute ton dernier bilan : tu peux ne mettre que la TSH, ou seulement la T3 et la T4, ou seulement les neutrophiles. Ce qui n’a pas été mesuré reste vide.</div>';
    corps += '<h2>Dernières valeurs</h2><div class="groupe">' + L.BIO.map(function (p) {
      var c = L.bioCourbe(b.analyses, p.id), d = c.points[c.points.length - 1];
      return ligneMenu('bioparam', p.id, 'graphe', esc(p.nom), d ? '<span class="' + (L.bioHors(d) ? 'hors' : '') + '">' + esc(valeurTexte(d)) + ' ' + L.bioHors(d) + '</span> ' + esc(c.unite) + ' · ' + dateCourteAn(d.date) : '—');
    }).join('') + '</div><small>Touche un paramètre pour voir son graphe et tout son historique.</small>';
    if (l.length >= 2) {
      if (!b.analyses.some(function (a) { return a.id === ui.bioB; })) ui.bioB = recent[0].id;
      if (!b.analyses.some(function (a) { return a.id === ui.bioA; }) || ui.bioA === ui.bioB) ui.bioA = (recent[1] && recent[1].id !== ui.bioB ? recent[1] : recent[0]).id;
      var A = b.analyses.filter(function (a) { return a.id === ui.bioA; })[0], B = b.analyses.filter(function (a) { return a.id === ui.bioB; })[0];
      var opts = function (sel) { return recent.map(function (a) { return '<option value="' + esc(a.id) + '"' + (a.id === sel ? ' selected' : '') + '>' + dateCourteAn(a.date) + (a.labo ? ' · ' + esc(a.labo) : '') + '</option>'; }).join(''); };
      corps += '<h2>Comparer deux dates</h2><div class="deux"><select id="bio-a" aria-label="Première date">' + opts(ui.bioA) + '</select><select id="bio-b" aria-label="Deuxième date">' + opts(ui.bioB) + '</select></div>' +
        '<table class="tbio"><tr><th></th><th class="n">' + dateCourteAn(A.date) + '</th><th class="n">' + dateCourteAn(B.date) + '</th><th class="n">Écart</th></tr>' +
        L.bioComparer(A, B).map(function (r) {
          var cell = function (x) { return x ? '<td class="n"><b class="' + (L.bioHors(x) ? 'hors' : '') + '">' + esc(valeurTexte(x)) + L.bioHors(x) + '</b><br><small>' + esc(x.u) + '</small></td>' : '<td class="n vide">—</td>'; };
          return '<tr><th>' + esc(r.nom) + '</th>' + cell(r.a) + cell(r.b) + '<td class="n">' + (r.ecart !== null ? ecartTexte(r.ecart) : '<small>—</small>') + '</td></tr>';
        }).join('') + '</table><small>— = pas mesuré ce jour-là. L’écart n’est calculé que dans la même unité.</small>';
    }
    if (l.length) {
      corps += '<h2>Toutes les analyses</h2><div class="groupe">' + recent.map(function (a) {
        var noms = L.BIO.filter(function (p) { return a.valeurs[p.id]; }).map(function (p) { return p.nom; }).join(', ');
        return '<button class="ligne menu" data-act="biomodifier" data-arg="' + esc(a.id) + '"><span class="mi">' + svg('goutte') + '</span><span class="mt">' + dateComplete(a.date) + (a.labo ? ' · ' + esc(a.labo) : '') + '<small class="sous-ligne">' + esc(noms) + '</small></span><b>Modifier ›</b></button>';
      }).join('') + '</div>';
    }
    /* traitement */
    var mid = bioMedId(), ch = bioChangements();
    /* tout ce qui a été saisi à la main reste visible (donc retirable), même si une autre dose prend le dessus à la même date */
    var lignes = ch.filter(function (x) { return x.parJour !== null; });
    state.bio.traitement.forEach(function (d) {
      if ((!d.fin || !d.medId || d.medId === mid) && !lignes.some(function (x) { return x.id && x.id === d.id; })) lignes.push(Object.assign({ source: 'manuel' }, d));
    });
    lignes.sort(function (x, y) { return x.date < y.date ? 1 : x.date > y.date ? -1 : 0; });
    corps += '<h2>Traitement</h2><div class="boite large bio-trait">' +
      '<label class="bio-lab" for="bio-med">Médicament de BLESS suivi sur les graphes</label><select id="bio-med">' +
        state.meds.map(function (m) { return '<option value="' + esc(m.id) + '"' + (m.id === mid ? ' selected' : '') + '>' + esc(m.name) + (m.removed ? ' (retiré)' : '') + '</option>'; }).join('') +
        '<option value="aucun"' + (!mid ? ' selected' : '') + '>Aucun</option></select>' +
      (!mid ? '<small>Ajoute Dimazole dans « Mes médicaments » pour que chaque changement de dose s’inscrive ici tout seul, ou note les doses ci-dessous.</small>' : '<small>Chaque changement de dose fait dans « Mes médicaments » s’inscrit ici tout seul, à sa date.</small>') +
      (lignes.length ? '<div class="bio-doses">' + lignes.map(function (x) {
        return '<div class="ligne etat"><span>' + (x.fin ? periodeTexte(x) : dateComplete(x.date)) + '<small>' + (x.source === 'bless' ? 'noté dans BLESS' : 'saisi à la main') + (x.note ? ' · ' + esc(x.note) : '') + '</small>' +
          (x.fin && x.parJour ? '<small>' + periodeHeures(x) + '</small>' : '') + '</span><b>' + esc(cp(x.parJour)) +
          (x.source === 'manuel' ? ' <button class="lien bio-x" data-act="biodosesup" data-arg="' + esc(x.id) + '">' + (ui.sure === 'd' + x.id ? 'Oui, retirer' : 'Retirer') + '</button>' : '') + '</b></div>';
      }).join('') + '</div>' : '') +
      (ui.doseMsg ? '<div class="note" id="bio-dmsg">' + esc(ui.doseMsg) + '</div>' : '') + formDose(mid) + '</div>';
    corps += '<button class="secondaire" data-act="voir" data-arg="bioimprimer">' + svg('page') + ' PDF pour l’endocrinologue</button>';
    if (state.docs.some(function (d) { return L.normNom(d.nature) === 'analyse'; })) corps += '<button class="lien" data-act="docfiltre" data-arg="nature|analyse">Voir mes comptes rendus (Documents médicaux) ›</button>';
    corps += AVIS_BIO;
    return page('Analyses thyroïde', l.length ? plural(l.length, 'analyse') + ' · gardées sur cet iPhone.' : 'TSH, T3, T4, TRAb, NFS · gardées sur cet iPhone.', corps + retour());
  }
  /* ---------- mc-73 : une dose passée sur une période ----------
     Les heures affichées sont la moyenne des prises notées : toujours marquées « estimé », jamais ajoutées aux prises
     (ni au récap du médecin, ni au stock). */
  function jourMois(k, an) { return dateComplete(k).replace(/^1 /, '1er ').replace(an ? '' : / \d{4}$/, ''); }
  function periodeTexte(x) { return x.date === x.fin ? 'Le ' + jourMois(x.date, true) : 'Du ' + jourMois(x.date, x.date.slice(0, 4) !== x.fin.slice(0, 4)) + ' au ' + jourMois(x.fin, true); }
  function heureDe(x, s) { return L.heureMoyenne(state.entries, x.medId || bioMedId(), s); }
  function periodeHeures(x) {
    var une = false, t = L.SLOTS.filter(function (s) { return x[s] > 0; }).map(function (s) {
      var h = heureDe(x, s); if (h) une = true;
      return NOM[s] + ' ' + esc(demi(x[s])) + (h ? ' vers ' + h.heure : '');
    }).join(' · ');
    return t + (une ? ' (estimé)' : '');
  }
  function capterDose() {
    var f = ui.doseForm || (ui.doseForm = {});
    ['du', 'au', 'matin', 'midi', 'soir', 'note'].forEach(function (k) { var e = document.getElementById('bio-d' + k); if (e) f[k] = e.value; });
    return f;
  }
  function doseBouton(f) {
    var n = f.du && f.au && f.du <= f.au ? L.ecart(f.du, f.au) + 1 : 0;
    return n > 1 ? 'Ajouter ces ' + n + ' jours' : 'Ajouter';
  }
  function formDose(mid) {
    var m = med(mid), f = ui.doseForm;
    /* la première période s'arrête d'habitude la veille du début dans BLESS */
    if (!f) f = { du: '', au: m && !state.bio.traitement.some(function (x) { return x.fin; }) ? L.addDays(L.since(m), -1) : '', matin: '', midi: '', soir: '', note: '' };
    var vues = [], hs = {};
    L.SLOTS.forEach(function (s) { hs[s] = L.heureMoyenne(state.entries, mid, s); if (hs[s]) vues.push(hs[s].n + ' ' + (s === 'midi' ? 'à midi' : 'le ' + s)); });
    return '<h3>Ajouter une dose passée</h3><small>Une seule saisie pour toute la période. Comprimés à chaque moment (0 = rien).</small>' +
      '<form class="bio-dose" data-act="biodose"><div class="bio-d2">' + [['du', 'Du'], ['au', 'Au']].map(function (x) {
        return '<label>' + x[1] + '<input id="bio-d' + x[0] + '" type="date" max="' + today() + '" value="' + esc(f[x[0]] || '') + '"></label>';
      }).join('') + '</div><div class="bio-d3">' + L.SLOTS.map(function (s) {
        return '<label>' + NOM[s] + '<input id="bio-d' + s + '" inputmode="decimal" placeholder="0" maxlength="4" autocomplete="off" value="' + esc(f[s] || '') + '"><small>' + (hs[s] ? 'vers ' + hs[s].heure : '—') + '</small></label>';
      }).join('') + '</div><input id="bio-dnote" placeholder="Note (ex : Dimazole 20 mg)" maxlength="60" autocomplete="off" aria-label="Note" value="' + esc(f.note || '') + '">' +
      '<small>' + (vues.length ? 'Heures : moyenne de tes prises déjà notées dans BLESS (' + vues.join(', ') + ').' : 'Pas encore de prise notée pour ce médicament : les heures moyennes apparaîtront après.') + '</small>' +
      '<button class="bleu" id="bio-dok" type="submit">' + doseBouton(f) + '</button></form>';
  }
  /* Dans l'Historique, une période = un seul bloc, à part des prises notées. */
  function periodesHistorique() {
    var l = state.bio.traitement.filter(function (x) { return x.fin; }).sort(function (a, b) { return a.date < b.date ? 1 : -1; });
    if (!l.length) return '';
    return '<section class="avant-bless"><h2>Avant BLESS</h2>' + l.map(function (x) {
      var nom = esc((med(x.medId) || { name: bioMedNom() }).name);
      return '<h3>' + periodeTexte(x) + '</h3>' + (x.parJour ? L.SLOTS.filter(function (s) { return x[s] > 0; }).map(function (s) {
        var h = heureDe(x, s);
        return '<div class="moment"><b>' + NOM[s] + '</b><div><div class="ligne"><span>' + nom + ' · ' + esc(demi(x[s])) + '</span>' + (h ? '<b>~ ' + h.heure + ' <span class="estime">estimé</span></b>' : '<span>heure inconnue</span>') + '</div></div></div>';
      }).join('') : '<div class="ligne rien"><span>' + nom + '</span><span>arrêt</span></div>') + '<small>Chaque jour, ' + plural(L.ecart(x.date, x.fin) + 1, 'jour') + '.</small>';
    }).join('') + '<small>Saisi à la main. Les heures sont des moyennes, pas des prises notées : elles ne comptent pas dans le récap pour le médecin.</small></section>';
  }
  function vBioParam() {
    var p = L.bioParam(ui.bioParam) || L.BIO[0], c = L.bioCourbe(state.bio.analyses, p.id), ch = bioChangements();
    var tous = c.points.concat(c.autres).sort(function (a, b) { return a.date < b.date ? 1 : a.date > b.date ? -1 : 0; });
    var table = tous.length ? '<h2>Historique complet</h2><table class="tbio"><tr><th>Date</th><th class="n">Résultat</th><th class="n">Réf. labo</th><th class="n">Écart</th>' + (ch.length ? '<th class="n">Dose</th>' : '') + '</tr>' +
      tous.map(function (x) {
        var h = L.bioHors(x), dose = ch.length ? L.doseLe(ch, x.date) : null;
        return '<tr><th>' + dateCourteAn(x.date) + '</th><td class="n"><b class="' + (h ? 'hors' : '') + '">' + esc(valeurTexte(x)) + h + '</b><br><small>' + esc(x.u || '—') + '</small></td><td class="n"><small>' + (esc(refTexte(x)) || '—') + '</small></td><td class="n">' + (x.ecart !== null && x.ecart !== undefined ? ecartTexte(x.ecart) : '<small>—</small>') + '</td>' +
          (ch.length ? '<td class="n"><small>' + (dose === null ? '—' : esc(cp(dose))) + '</small></td>' : '') + '</tr>';
      }).join('') + '</table><small>↑ ↓ : au-dessus ou en dessous des valeurs de référence saisies pour cette analyse. Écart : par rapport à la valeur d’avant, dans la même unité.</small>' : '';
    return page(esc(p.long), c.unite ? 'En ' + esc(c.unite) + ' · seules les valeurs saisies sont dessinées.' : 'Aucune valeur saisie.', grapheBio(p.id) + table + AVIS_BIO + retour());
  }
  /* Le formulaire : chaque paramètre est facultatif ; ce qui reste vide n'est pas enregistré. */
  function formBioVide() {
    var champs = {};
    L.BIO.forEach(function (p) { champs[p.id] = { val: '', signe: '', u: state.bio.unites[p.id] || '', min: '', max: '' }; });
    return { id: null, date: today(), labo: '', note: '', champs: champs };
  }
  function capterBio() {
    var f = ui.bioForm; if (!f) return;
    ['date', 'labo', 'note'].forEach(function (k) { var e = document.getElementById('bio-' + k); if (e) f[k] = e.value; });
    L.BIO.forEach(function (p) {
      ['val', 'signe', 'u', 'min', 'max'].forEach(function (k) { var e = document.getElementById('bio-' + p.id + '-' + k); if (e) f.champs[p.id][k] = e.value; });
    });
  }
  function vBioForm() {
    var f = ui.bioForm;
    if (!f) return vBio();
    var labos = [];
    state.bio.analyses.forEach(function (a) { if (a.labo && labos.indexOf(a.labo) < 0) labos.push(a.labo); });
    var blocs = L.BIO.map(function (p, i) {
      var c = f.champs[p.id];
      return (p.id === 'gb' ? '<h2>NFS</h2>' : i === 0 ? '<h2>Résultats <small>(remplis seulement ce qui est sur le compte rendu)</small></h2>' : '') +
        '<div class="boite large bio-champ"><label class="bio-lab" for="bio-' + p.id + '-val">' + esc(p.long) + '</label>' +
        '<div class="bio-ligne"><select id="bio-' + p.id + '-signe" aria-label="' + esc(p.nom) + ' : signe"><option value="">=</option><option value="<"' + (c.signe === '<' ? ' selected' : '') + '>&lt;</option><option value=">"' + (c.signe === '>' ? ' selected' : '') + '>&gt;</option></select>' +
          '<input id="bio-' + p.id + '-val" inputmode="decimal" placeholder="Résultat" autocomplete="off" value="' + esc(c.val) + '">' +
          '<input id="bio-' + p.id + '-u" list="bio-u-' + p.id + '" placeholder="Unité" maxlength="20" autocomplete="off" aria-label="' + esc(p.nom) + ' : unité" value="' + esc(c.u) + '">' +
          '<datalist id="bio-u-' + p.id + '">' + p.unites.map(function (u) { return '<option value="' + esc(u) + '">'; }).join('') + '</datalist></div>' +
        '<div class="bio-ref"><span>Réf. labo</span><input id="bio-' + p.id + '-min" inputmode="decimal" placeholder="min" autocomplete="off" aria-label="' + esc(p.nom) + ' : référence minimum" value="' + esc(c.min) + '"><span>à</span>' +
          '<input id="bio-' + p.id + '-max" inputmode="decimal" placeholder="max" autocomplete="off" aria-label="' + esc(p.nom) + ' : référence maximum" value="' + esc(c.max) + '"></div></div>';
    }).join('');
    return page(f.id ? 'Modifier l’analyse' : 'Nouvelle analyse', 'Une case vide n’est jamais comptée comme zéro.',
      '<h2>Date de la prise de sang</h2><input id="bio-date" type="date" max="' + today() + '" value="' + esc(f.date) + '" aria-label="Date de l’analyse">' +
      '<input id="bio-labo" list="bio-labos" placeholder="Laboratoire (facultatif)" maxlength="60" autocomplete="off" aria-label="Laboratoire" value="' + esc(f.labo) + '">' +
      '<datalist id="bio-labos">' + labos.map(function (x) { return '<option value="' + esc(x) + '">'; }).join('') + '</datalist>' +
      blocs +
      (state.bio.analyses.length ? '<button class="lien" data-act="bioreprendre">Reprendre les unités et valeurs de référence de la dernière analyse (cases vides seulement)</button>' : '') +
      '<small>« &lt; » ou « &gt; » : pour un résultat écrit comme « &lt; 0,01 ». Unités et valeurs de référence : recopie celles du compte rendu, elles changent d’un laboratoire à l’autre.</small>' +
      '<input id="bio-note" placeholder="Note (facultatif)" maxlength="120" autocomplete="off" aria-label="Note" value="' + esc(f.note) + '">' +
      (ui.msg ? '<div class="note alerte">' + esc(ui.msg.text) + '</div>' : '') +
      '<button class="principalb" data-act="bioenregistrer">Enregistrer</button>' +
      (f.id ? (ui.sure === 'bio' ? '<button class="puce danger" data-act="biosupprimer">Oui, supprimer cette analyse pour toujours</button>' : '<button class="puce danger" data-act="biosupprimer">Supprimer cette analyse</button>') : '') +
      '<div class="pied"><button class="secondaire" data-act="retour">Annuler</button></div>');
  }
  /* Le document pour l'endocrinologue : à imprimer ou enregistrer en PDF (comme le récap pour le médecin). */
  function vBioImprimer() {
    var b = state.bio, l = L.bioTriees(b.analyses), ch = bioChangements(), maintenant = new Date();
    var cols = L.BIO.filter(function (p) { return l.some(function (a) { return a.valeurs[p.id]; }); });
    var tableau = l.length ? '<table class="imp bio-imp-t"><tr><th>Date</th>' + cols.map(function (p) { return '<th>' + esc(p.nom) + '</th>'; }).join('') + (ch.length ? '<th>' + esc(bioMedNom()) + '</th>' : '') + '</tr>' +
      l.map(function (a) {
        return '<tr><th>' + dateMoyenne(a.date) + (a.labo ? '<br><small>' + esc(a.labo) + '</small>' : '') + '</th>' + cols.map(function (p) {
          var x = a.valeurs[p.id];
          if (!x) return '<td class="vide"></td>';
          var r = refTexte(x);
          return '<td><b>' + esc(valeurTexte(x)) + '</b>' + L.bioHors(x) + '<br><small>' + esc(x.u) + (r ? '<br>réf. ' + esc(r) : '') + '</small></td>';
        }).join('') + (ch.length ? '<td><small>' + (L.doseLe(ch, a.date) === null ? '' : esc(cp(L.doseLe(ch, a.date)))) + '</small></td>' : '') + '</tr>';
      }).join('') + '</table>' : '<div class="boite large">Aucune analyse enregistrée.</div>';
    var graphes = cols.map(function (p) { return '<section class="bio-imp-g"><h2>' + esc(p.long) + '</h2>' + grapheBio(p.id) + '</section>'; }).join('');
    var trait = ch.length ? '<section><h2>Traitement : ' + esc(bioMedNom()) + '</h2><table class="imp"><tr><th>Dates</th><th>Dose par jour</th><th>Source</th></tr>' +
      ch.filter(function (x) { return x.parJour !== null; }).map(function (x) { return '<tr><td>' + (x.fin ? periodeTexte(x) : 'À partir du ' + dateMoyenne(x.date)) + '</td><td>' + esc(cp(x.parJour).replace('cp/j', 'comprimé(s)')) + '</td><td>' + (x.source === 'bless' ? 'noté dans BLESS' : 'saisi par le patient') + (x.note ? ' · ' + esc(x.note) : '') + (x.fin && x.parJour ? '<br><small>' + periodeHeures(x) + '</small>' : '') + '</td></tr>'; }).join('') + '</table></section>' : '';
    return '<div class="ecran page medecin bio-imp"><h1>Suivi biologique thyroïdien</h1>' +
      '<p class="sous">' + (b.nom ? 'Patient : <b>' + esc(b.nom) + '</b> · ' : '') + plural(l.length, 'analyse') + (l.length ? ' du ' + dateMoyenne(l[0].date) + ' au ' + dateMoyenne(l[l.length - 1].date) : '') + ' · fait le ' + dateLongue(maintenant).toLowerCase() + ' avec BLESS</p>' +
      '<div class="ecran-seul"><input id="bio-nom" placeholder="Nom du patient (facultatif, pour le document)" maxlength="60" autocomplete="name" value="' + esc(b.nom) + '"></div>' +
      '<section><h2>Résultats par date</h2>' + tableau + '</section>' + graphes + trait +
      '<p class="sous">Valeurs recopiées par le patient depuis ses comptes rendus de laboratoire : elles ne remplacent pas les originaux. Case vide = non mesuré. ↑ ↓ = en dehors des valeurs de référence saisies pour cette analyse. Aucune interprétation n’est faite par l’application.</p>' +
      piedPDF() + '</div>';
  }

  /* ---------- affichage et actions ---------- */
  var VUES = {matieres: vMatieres, main: vMain, rappels: vRappels, copie: vCopie, apres: vApres, heure: vHeure, recap: vRecap, historique: vHistorique, marches: vMarches, cote: vCote, infos: vInfos, calendrier: vCalendrier, pluie: vPluie, plus: vPlus, reglages: vReglages, sante: vSante, dose: vDose, taches: vTaches, medecin: vMedecin, qibla: vQibla, pf: vPF, pfacces: vPfAcces, news: vNews, tapotements: vTapotements, photos: vPhotos, docs: vDocs, docajout: vDocForm, docvoir: vDocVoir, bio: vBio, bioform: vBioForm, bioparam: vBioParam, bioimprimer: vBioImprimer, matin: vMatin, soir: vSoir, coran: vCoran, passage: vPassage, musique: vMusique, album: vAlbum, radio: vRadio, radiosrc: vRadioSrc, utilisateurs: vUtilisateurs, livres: vLivres, livre: vLivre, videos: vVideos, formation: vFormation, tartil: Tartil.vues.tartil, tartilchap: Tartil.vues.tartilchap, tartilregle: Tartil.vues.tartilregle, tartilsigne: Tartil.vues.tartilsigne, tartilsourate: Tartil.vues.tartilsourate, tartiltest: Tartil.vues.tartiltest };
  Tartil.relier({ get state() { return state; }, save: save, render: render, esc: esc, page: page, retour: retour, today: today, demain: function () { return L.addDays(today(), 1); }, coran: function () { return CORAN; }, acces: accesPF, envoyer: versetsEnvoyer,
    vue: function () { return ui.view; }, ouvrir: function (v) { coranCharger(); ouvrir(v); }, sortir: function () { ACT.retour(); },
    silence: function () { if (Sons.etat().joue) Sons.pause(); if ((Voix.etat() || {}).joue) Voix.pause(); } });
  /* Pose les cadres TradingView sur leur place : taille réglée sur la largeur, pour que rien ne soit coupé. */
  function placerCours() {
    var b = document.getElementById('cours'), place = document.getElementById('tv-place');
    if (!b) return;
    if (!marchesOn()) b.textContent = '';
    if (!place || !place.offsetWidth) { b.style.visibility = 'hidden'; return; }
    var w = place.offsetWidth, k = Math.max(0.6, Math.min(0.9, (w - 2) / TVM.large)), h = Math.round(TVM.h * k) + 2;
    place.style.height = (TV.length * (h + TVM.ecart) - TVM.ecart) + 'px';
    if (!b.children.length) {
      b.innerHTML = TV.map(function (s) {
        var cfg = { symbol: s[0], width: '100%', colorTheme: 'dark', isTransparent: true, locale: 'fr' };
        return '<div class="tv-case"><iframe title="' + s[1] + ', TradingView" allowtransparency="true" scrolling="no" src="https://s.tradingview.com/embed-widget/single-quote/?locale=fr#' +
          encodeURIComponent(JSON.stringify(cfg)) + '"></iframe></div>';
      }).join('');
    }
    var r = place.getBoundingClientRect(), base = b.parentNode.getBoundingClientRect(), cle = w + '|' + h;
    b.style.left = (r.left - base.left) + 'px'; b.style.top = (r.top - base.top) + 'px'; b.style.width = w + 'px';
    if (b.getAttribute('data-taille') !== cle) {
      b.setAttribute('data-taille', cle);
      Array.prototype.forEach.call(b.children, function (c) {
        c.style.height = h + 'px';
        var f = c.firstChild.style;
        f.width = ((w - 2) / k + 2 * TVM.marge) + 'px'; f.transform = 'scale(' + k + ')';
        f.left = (-TVM.marge * k) + 'px'; f.top = (-TVM.haut * k) + 'px';
      });
    }
    b.style.visibility = 'visible';
  }
  /* Si un écran plante, on montre « Oups » au lieu d'un écran vide : les données ne sont pas touchées. */
  function render() {
    ui.minute = hhmm(new Date());
    var html;
    try { html = VUES[ui.view](); } catch (e) { noterErreur(e && e.message); html = vOups(); }
    var pan = app.querySelector('.panneau.cloche'), haut = pan ? pan.scrollTop : 0;
    app.innerHTML = html;
    if (haut && (pan = app.querySelector('.panneau.cloche'))) pan.scrollTop = haut;
    if (ui.anim) { ui.anim = false; if (app.firstElementChild) app.firstElementChild.classList.add('entre'); }
    if (ui.view === 'heure') calerRoues();
    placerWindy();
    placerCours();
  }
  /* Version de cette page : le même numéro que VERSION dans sw.js (vérifié par tests/sw.test.js). Avant mc-85, on lisait le plus ancien cache : un reste mal effacé affichait un vieux numéro. */
  var VERSION_APP = 93, resteVu = false;
  function lireVersion() {
    ui.version = VERSION_APP;
    /* Restes d'anciennes versions que l'iPhone n'a pas fini d'effacer. */
    if (resteVu || !window.caches) return;
    resteVu = true;
    caches.keys().then(function (ks) {
      if (ks.indexOf('mc-' + VERSION_APP) < 0) return;
      return Promise.all(ks.filter(function (k) { return /^mc-\d+$/.test(k) && Number(k.slice(3)) < VERSION_APP; }).map(function (k) { return caches.delete(k); }));
    }).catch(function () {});
  }
  function lireStockage() {
    if (!navigator.storage || !navigator.storage.persisted) return;
    navigator.storage.persisted().then(function (p) { ui.stockage = !!p; if (ui.view === 'sante') render(); }).catch(function () {});
  }
  function meteo() {
    var l = lieu();
    return Live.meteo.rafraichir(l).then(function (r) {
      var v = l.ville && Live.meteo.trouve(l.cle);
      if (v && (!state.villePos || state.villePos.ville !== l.ville)) {
        state.villePos = { ville: l.ville, lat: v.lat, lon: v.lon, nom: v.nom, pays: v.pays };
        save(); salat();
      }
      if (r === 'neuf') redessiner();
      return r;
    });
  }
  function ouvrir(v, sansPile) {
    if (/^tartil/.test(ui.view) && v !== ui.view) Tartil.quitter();
    if (v === 'marches' && !marchesOn()) v = 'main';
    if (v === 'monde' || v === 'mnews') { ui.nwOnglet = v === 'monde' ? 'monde' : 'bourse'; v = 'infos'; }
    /* La pile garde d'où on vient : Retour ramène à l'écran d'avant. Un écran de la barre du bas la vide. */
    if (!sansPile) { if (TOP[v]) ui.pile = []; else if (v !== ui.view) ui.pile.push(ui.view); }
    if (v === 'docs' && TOP[ui.view]) ui.docFiltre = null;
    if (v === 'copie') { ui.copieDocs = true; ui.copiePhotos = false; ui.copieMdp = ''; ui.copieInfos = null; ui.fichierPret = null; mesurerCopie(); }
    if (v !== 'copie') { ui.copieMdp = ''; ui.fichierPret = null; }
    if (v === 'heure') { ui.h = localValue(ui.chosen || new Date()); ui.autreJour = false; }
    if (v === 'marches') {
      chargerMasi(); avisAt = 0; chargerAvis(); coursAt = 0; chargerCours(); chargerPF();
      var vus = false;
      avisOuverts().forEach(function (a) { if (state.seen.avis.indexOf(a.id) < 0) { state.seen.avis.push(a.id); vus = true; } });
      if (vus) save();
    }
    if (v === 'sante' || v === 'plus') { lireVersion(); lireStockage(); if (v === 'sante') lireCopiesAvant(); }
    ui.anim = true; ui.restaurerCopie = null;
    ui.editTache = null;
    if (v !== 'qibla') { window.removeEventListener('deviceorientation', ecouterBoussole); window.removeEventListener('deviceorientationabsolute', ecouterBoussole); ui.capOk = false; ui.capVu = false; ui.capDemande = false; clearTimeout(ui.capAttente); }
    else if (ui.view !== 'qibla' || !ui.capVu) qiblaAuto();
    if (v === 'matin') ui.ayah = tirer(D.ayahs.length, state.seen.ayah);
    if (v === 'soir') ui.mot = tirer(D.mots.length, state.seen.mot);
    if (v === 'coran' && ui.view !== 'passage') ui.coranForm = null;
    ui.view = v; ui.panel = null; ui.pdf = null; ui.msg = null; ui.doseMsg = null; ui.doseForm = null; ui.edit = null; ui.sure = null; ui.sonMenu = null; ui.albumMenu = false; ui.syVoir = false; ui.restaurer = null; ui.restaurerFichier = null; ui.aDechiffrer = null; ui.restaurerAv = null;
    render();
    window.scrollTo(0, 0);
  }
  var ACT = {
    voir: function (v) { ouvrir(v); },
    voirduaas: function () { ouvrirDuaas(null); },
    tartil: function (v) { Tartil.agir(v); },
    coranonglet: function (v) { ui.coranOnglet = v; ui.coranForm = null; ui.msg = null; ui.sure = null; ui.sonMenu = null; render(); },
    coranform: function (v) { ui.coranForm = v || null; ui.coranS = ui.coranS || 1; ui.msg = null; render(); },
    passage: function (id) { ui.passageId = id; ouvrir('passage'); },
    passageajout: function () {
      if (!CORAN) return;
      var sv = +document.getElementById('cs-s').value || 1, n = CORAN[sv - 1][3].length;
      var a = Math.round(+document.getElementById('cs-a').value || 1), b = Math.round(+document.getElementById('cs-b').value || n);
      a = Math.min(Math.max(1, a), n); b = Math.min(Math.max(a, b), n);
      if (!state.passages) state.passages = [];
      state.passages.push({ id: 'p' + Date.now().toString(36), s: sv, a: a, b: b });
      ui.coranForm = null; ui.msg = { text: 'Ajouté : ' + titrePassage(state.passages[state.passages.length - 1]) + '.' }; save(); render();
    },
    passagetexte: function () {
      var t = document.getElementById('ct-texte').value.trim(), ti = document.getElementById('ct-titre').value.trim().slice(0, 60);
      if (!t) { ui.msg = { text: 'Colle d’abord un texte.' }; return render(); }
      if (!state.passages) state.passages = [];
      state.passages.push({ id: 'p' + Date.now().toString(36), titre: ti || 'Mon passage', texte: t.slice(0, 20000) });
      ui.coranForm = null; ui.msg = { text: 'Texte ajouté.' }; save(); render();
    },
    passageretirer: function () {
      if (ui.sure !== 'passage') { ui.sure = 'passage'; return render(); }
      state.passages = (state.passages || []).filter(function (p) { return p.id !== ui.passageId; });
      ui.sure = null; save(); ACT.retour();
    },
    coranfr: function () { state.coranFr = state.coranFr === false; save(); render(); },
    corantaille: function (d) { state.coranTaille = Math.min(40, Math.max(18, (state.coranTaille || 26) + Number(d))); save(); render(); pleinMaj(); },
    sonlancer: function (id) {
      var x = (state.sons || []).filter(function (s) { return s.id === id; })[0];
      if (!x) return;
      var e = Sons.etat();
      if (e.id === id) { if (e.joue) Sons.pause(); else Sons.jouer(); return; }
      ui.msg = null; ui.sure = null;
      Sons.lancer(x.genre, mesSons(x.genre).map(function (s) { return s.id; }), id);
      render();
    },
    sonjouer: function () { Sons.jouer(); },
    minouvrir: function () { ui.minOuvert = !ui.minOuvert; render(); },
    minregler: function (v) { minRegler(v === 'fin' ? 0 : v); if (v === 'fin') { Sons.finPiste(true); minDire(); } ui.minOuvert = false; render(); },
    lectalea: function () { state.lecture = { alea: !(state.lecture || {}).alea, rep: (state.lecture || {}).rep || 'tout' }; save(); Sons.regler(state.lecture); render(); },
    lectrep: function () { var m = state.lecture || {}, r = m.rep || 'tout'; state.lecture = { alea: !!m.alea, rep: r === 'tout' ? 'un' : r === 'un' ? 'non' : 'tout' }; save(); Sons.regler(state.lecture); render(); },
    nomson: function (id) {
      var x = id && NOMFICHE.id !== id && sonId(id), p = x && x.genre === 'musique' && !(x.titre && x.artiste) && Paroles._.pistes(x)[0];
      NOMFICHE = { id: x ? x.id : null, t: x ? (p && p.artiste ? p.titre : x.nom) : '', a: x ? x.artiste || (p && p.artiste) || '' : '', etat: '', l: [], i: -1, n: NOMFICHE.n + 1 };
      render();
    },
    nomenreg: function () {
      var x = sonId(NOMFICHE.id), t = document.getElementById('nm-t').value.trim(), a = document.getElementById('nm-a').value.trim(); if (!x || !t) return;
      var id = x.id, n = ++NOMFICHE.n, c = x.genre === 'coran', aLui = x.img ? /^(perso|choisi|aucune)$/.test(x.img) : !!pochetteSon(id);
      x.nom = x.titre = t; if (a) x.artiste = a; else delete x.artiste;
      if (c) { var s = devinerSourate({ titre: t }); if (s) x.sourate = s; }
      if (x.par === 'inconnu' || x.par === 'doute') { delete x.par; delete x.parErr; delete PAR.lu[id]; }
      NOMFICHE.t = t; NOMFICHE.a = a; NOMFICHE.l = []; NOMFICHE.i = -1; NOMFICHE.etat = 'cherche';
      save(); if (document.activeElement) document.activeElement.blur(); render();
      Paroles.images(t, a, c).then(function (r) {
        if (n !== NOMFICHE.n || !sonId(id)) return;
        NOMFICHE.l = r.l; NOMFICHE.etat = r.l.length ? '' : 'vide';
        if (r.sur && !aLui) return nomPoser(0);   /* une photo choisie par lui n'est changée que s'il en touche une autre */
      }).catch(function () { if (n === NOMFICHE.n) NOMFICHE.etat = 'reseau'; }).then(function () { if (n === NOMFICHE.n && /^(coran|musique|album)$/.test(ui.view) && !/^nm-/.test((document.activeElement || {}).id)) render(); });
    },
    nomphoto: function (i) { NOMFICHE.etat = ''; nomPoser(+i); },
    nomsans: function () {
      var x = sonId(NOMFICHE.id); if (!x) return;
      var id = x.id; NOMFICHE.n++; NOMFICHE.i = -1; x.img = 'aucune'; delete x.imgUrl; save();
      Sons.effacer('pochette:' + id).catch(function () {}).then(function () { if (/^blob:/.test(POCH[id] || '')) URL.revokeObjectURL(POCH[id]); POCH[id] = ''; render(); });
    },
    musonglet: function (v) { ui.musOnglet = v; ui.albumForm = null; ui.msg = null; ui.sure = null; ui.sonMenu = null; render(); },
    albumform: function (v) { ui.albumForm = v || null; ui.albumMenu = false; ui.sure = null; render(); if (v) setTimeout(function () { var i = document.getElementById('alb-nom'); if (i) { i.focus(); i.select(); } }, 30); },
    albumcreer: function () {
      var n = (document.getElementById('alb-nom').value || '').trim().slice(0, 40);
      if (!n) { ui.msg = { text: 'Donne un nom à l’album.' }; return render(); }
      if (!state.albums) state.albums = [];
      var a = { id: 'alb' + Date.now().toString(36), nom: n, pistes: [], ajout: Date.now() };
      state.albums.push(a); save();
      ui.albumForm = null; ui.msg = null; ui.albumId = a.id; ui.albumAjout = true; ouvrir('album');
    },
    albumouvrir: function (id) { ui.albumId = id; ui.albumForm = null; ui.albumAjout = false; ui.msg = null; ui.sure = null; ouvrir('album'); },
    albumrenommer: function () {
      var a = albumCourant(), n = (document.getElementById('alb-nom').value || '').trim().slice(0, 40);
      if (a && n) { a.nom = n; save(); }
      ui.albumForm = null; render();
    },
    albummenu: function () { ui.albumMenu = !ui.albumMenu; ui.sure = null; render(); },
    albumsupprimer: function () {
      if (ui.sure !== 'album') { ui.sure = 'album'; return render(); }
      var id = ui.albumId;
      state.albums = (state.albums || []).filter(function (a) { return a.id !== id; }); save();
      Sons.effacer('pochette:' + id).catch(function () {}); delete POCH[id];
      ui.sure = null; ui.musOnglet = 'albums'; ACT.retour();
    },
    albumajout: function (v) { ui.albumAjout = !!v; render(); },
    albumbasculer: function (id) {
      var a = albumCourant(); if (!a) return;
      var i = a.pistes.indexOf(id); if (i >= 0) a.pistes.splice(i, 1); else a.pistes.push(id);
      save(); render();
    },
    albumretirer: function (id) {
      var a = albumCourant(); if (!a) return;
      a.pistes = a.pistes.filter(function (p) { return p !== id; }); save(); render();
    },
    albumlire: function () { var a = albumCourant(); if (a && a.pistes.length) { ui.msg = null; Sons.lancer('musique', a.pistes.slice(), a.pistes[0]); render(); } },
    albumpiste: function (id) {
      var a = albumCourant(), e = Sons.etat(); if (!a) return;
      if (e.id === id) { if (e.joue) Sons.pause(); else Sons.jouer(); return; }
      ui.msg = null; Sons.lancer('musique', a.pistes.slice(), id); render();
    },
    versets: function (id) { versetsLancer(id); render(); },
    paroles: function (id) { parolesLancer([id]); render(); },
    pleinson: function (v) { var k = v.indexOf(':'); pleinOuvrir(v.slice(0, k), v.slice(k + 1)); },
    pleinfermer: function () { pleinFermer(); },
    parolesvue: function () { ui.parCaler = null; ui.parTout = !ui.parTout; render(); },
    paroleschrono: function (id) { ui.parCaler = ui.parCaler === id ? null : id; ui.parChoix = null; ui.parTout = false; delete PAR.note[id]; render(); parolesVoir(); },
    /* La ligne touchée est celle qu'on entend : le doigt arrive environ 0,3 s après la voix. */
    parolescaler: function (v) {
      var k = v.lastIndexOf(':'), id = v.slice(0, k), r = PAR.lu[id], f = r && r.choix[r.i], l = f && f.lignes && f.lignes[+v.slice(k + 1)], e = Sons.etat();
      if (!l || e.id !== id) return;
      r.main = 0; r.main = Math.round((e.t - 0.3 - Paroles.heure(l[0], r)) * 100) / 100;
      parolesRegler(id, 'C’est calé sur cette ligne.');
    },
    parolesdecaler: function (v) {
      var k = v.lastIndexOf(':'), id = v.slice(0, k), r = PAR.lu[id], d = +v.slice(k + 1); if (!r || !d) return;
      r.main = Math.round(((r.main || 0) + d) * 100) / 100;
      parolesRegler(id, d < 0 ? 'Paroles avancées d’une demi-seconde.' : 'Paroles retardées d’une demi-seconde.');
    },
    parolesrecaler: function (id) { PAR.recal[id] = 1; parolesLancer([id]); render(); },
    paroleschoix: function (id) { ui.parCaler = null; ui.parChoix = id && ui.parChoix !== id ? id : null; render(); },
    paroleslire: function (id) {
      var e = Sons.etat();
      if (e.id !== id) ACT.sonlancer(id);
      var z = document.querySelector('.paroles') || document.querySelector('.lecteur'); if (z && z.scrollIntoView) z.scrollIntoView({ block: 'center' });
    },
    parolesprendre: function (v) {
      var k = v.lastIndexOf(':'), x = sonId(v.slice(0, k)), r = x && PAR.lu[x.id], i = +v.slice(k + 1);
      if (!r || !r.choix[i]) return;
      if (i !== r.i || x.par !== 'ok') { r.i = i; r.decal = 0; r.main = 0; r.cal = r.choix[i].cal || null; r.etat = x.par = 'choisi'; }
      delete x.parErr; ui.parChoix = null; save(); render();
      Sons.garder('paroles:' + x.id, r).catch(function () {});
    },
    parolesoublier: function (id) { var x = sonId(id); if (!x) return; delete x.par; delete x.parErr; delete PAR.lu[id]; ui.parChoix = null; save(); Sons.effacer('paroles:' + id).catch(function () {}); render(); },
    parolescorriger: function () {
      var x = sonId(ui.parChoix), t = document.getElementById('par-titre').value.trim(), a = document.getElementById('par-artiste').value.trim();
      if (!x || !t) return;
      x.nom = x.titre = t; if (a) x.artiste = a; else delete x.artiste;
      delete x.par; delete PAR.lu[x.id]; ui.parChoix = null; if (x.img === 'rien') delete x.img; save();
      if (document.activeElement) document.activeElement.blur();
      parolesLancer([x.id]); render();
    },
    sourateVoir: function (n) { ui.passageId = 'sourate:' + n; ouvrir('passage'); },
    sourateChoisir: function (id) { ui.choixSourate = id; render(); },
    radiodirect: function (id) {
      var s = RADIO.source(id); if (!s || !s.direct) return;
      var e = Sons.etat();
      if (e.genre === 'radio' && e.flux && e.flux.id === 'live:' + id) { if (e.joue) Sons.pause(); else Sons.jouer(); return; }
      ui.msg = null; lancerDirect(id); render();
    },
    radiosrc: function (id) { ui.radioSrc = id; ui.msg = null; ouvrir('radiosrc'); },
    radiofav: function (id) {
      var l = state.radioFav = (state.radioFav || []).slice(), i = l.indexOf(id);
      if (i >= 0) l.splice(i, 1); else l.push(id);
      save(); render();
    },
    radiofiltre: function (v) { ui.radioF = v; render(); },
    radiolangue: function (v) { ui.radioL = v; render(); },
    radioep: function (arg) {
      var k = String(arg).split('|'), apple = +k[0], x = RADIO.podcast(apple), ep = RAD.ep[apple];
      if (!x || !ep || !ep.eps) return;
      var e = Sons.etat();
      if (e.genre === 'radio' && e.flux && e.flux.id === k[1]) { if (e.joue) Sons.pause(); else Sons.jouer(); return; }
      ui.msg = null;
      Sons.lancerFlux('radio', ep.eps.map(function (y) { return { id: y.id, url: y.url, nom: y.titre, artiste: x.pod.nom + ' · ' + x.src.nom, image: pochette(apple) || '', direct: false, src: x.src.id }; }), k[1]);
      render();
    },
    sonpause: function () { Sons.pause(); },
    sonprec: function () { Sons.precedent(); },
    sonsuiv: function () { Sons.suivant(); },
    miniouvrir: function (g) {
      if (g === 'livre') return Livres.revenir();
      ui.msg = null; if (g === 'musique') ui.musOnglet = 'morceaux'; if (g === 'coran') ui.coranOnglet = 'recit';
      ouvrir(g);
    },
    minijouer: function () {
      if (Livres.cache()) { if (Voix.etat().joue) Voix.pause(); else Voix.jouer(); }
      else if (Sons.etat().joue) Sons.pause(); else Sons.jouer();
    },
    miniprec: function () { if (Livres.cache()) Voix.sauter(-1); else Sons.precedent(); },
    minisuiv: function () { if (Livres.cache()) Voix.sauter(1); else Sons.suivant(); },
    ministop: function () { if (Livres.cache()) Livres.fermer(); else { Sons.arreter(); render(); } },
    sonstop: function () { Sons.arreter(); render(); },
    synchrovoir: function () { ui.syVoir = !ui.syVoir; render(); },
    versetsvoir: function (id) { ui.versetsVus = ui.versetsVus === id ? null : id; render(); },
    sonmenu: function (id) { ui.sonMenu = ui.sonMenu === id ? null : id; ui.sure = null; render(); },
    synchro: function () { synchroMusique(true); render(); },
    formation: function (id) { ui.formId = id; ui.vdMode = ''; ui.sure = null; ui.msg = null; ouvrir('formation'); },
    videojouer: ouvrirVideo,
    videostop: function () { Videos.arreter(); var z = document.getElementById('vd-av'); if (z) z.textContent = 'Arrêt après cette vidéo…'; },
    videomode: function (m) { ui.vdMode = m; ui.sure = null; ui.msg = null; render(); },
    videobouge: function (a) {
      var f = formationCourante(), k = a.split('|').map(Number), l = f && f.videos, x = l && l[k[0]]; if (!x || !l[k[0] + k[1]]) return;
      l.splice(k[0], 1); l.splice(k[0] + k[1], 0, x); x.sect = l[k[0]].sect || ''; save(); render();
    },
    formationnom: function () {
      var f = formationCourante(), n = document.getElementById('vd-nom').value.trim().slice(0, 80); if (!f) return;
      if (n) f.nom = n; save(); ui.vdMode = ''; ui.msg = null; if (document.activeElement) document.activeElement.blur(); render();
    },
    videosuppr: function (id) {
      var f = formationCourante(); if (!f) return;
      if (ui.sure !== 'video:' + id) { ui.sure = 'video:' + id; return render(); }
      ui.sure = null; f.videos = f.videos.filter(function (x) { return x.id !== id; }); save();
      Videos.effacer([id]).catch(function () {}); ui.msg = { text: 'Vidéo retirée de BLESS.' }; render();
    },
    formationsuppr: function () {
      var f = formationCourante(); if (!f) return;
      if (ui.sure !== 'form:' + f.id) { ui.sure = 'form:' + f.id; return render(); }
      ui.sure = null; ui.vdMode = '';
      state.formations = state.formations.filter(function (x) { return x !== f; }); save();
      Videos.effacer(f.videos.map(function (x) { return x.id; })).catch(function () {});
      ACT.retour(); ui.msg = { text: 'Formation supprimée.' }; render();
    },
    videoretrouver: function () {
      var l = ui.vdPerdues || []; ui.vdPerdues = null;
      Promise.all(l.map(function (id) { return Videos.lire('v:' + id).then(function (b) { return b && { id: id, nom: Videos.propre(b.name || 'Vidéo'), f: b.name || '', taille: b.size, duree: 0, sect: '', pos: 0, vu: false }; }); })).then(function (v) {
        v = v.filter(Boolean).sort(function (a, b) { return a.nom.localeCompare(b.nom, 'fr', { numeric: true }); });
        if (v.length) { state.formations.push({ id: 'fo' + Date.now().toString(36), nom: 'Vidéos retrouvées', ajout: Date.now(), lu: 0, videos: v }); save(); }
        render();
      }).catch(function () { ui.msg = { text: 'Ces vidéos n’ont pas pu être relues.' }; render(); });
    },
    livreouvrir: function (id) { ouvrirLivre(id); },
    livredebut: function (id) { ouvrirLivre(id, true); },
    livrefiche: function (id) { ui.livreId = id; ui.sure = null; ouvrir('livre'); },
    voixcatalogue: function () { if (!state.lvReglages) state.lvReglages = { taille: 100, police: 'serif', interligne: 1.6, theme: 'clair' }; CataVoix.ouvrir({ reglages: state.lvReglages, regle: function () { save(); }, ferme: function () { render(); } }); },
    livrecoll: function (v) { ui.livreColl = v || ''; render(); },
    livrecollform: function () { ui.livreNouvColl = true; render(); var i = document.getElementById('lv-coll'); if (i) i.focus(); },
    livrecollcreer: function () {
      var i = document.getElementById('lv-coll'), n = i ? i.value.trim().slice(0, 24) : '';
      ui.livreNouvColl = false;
      if (n) { if (!state.collections) state.collections = []; if (state.collections.indexOf(n) < 0) state.collections.push(n); save(); ui.livreColl = n; }
      render();
    },
    livrebascoll: function (c) { var l = livreCourant(); if (!l) return; l.coll = l.coll || []; var i = l.coll.indexOf(c); if (i >= 0) l.coll.splice(i, 1); else l.coll.push(c); save(); render(); },
    livremaj: function () {
      var l = livreCourant(); if (!l) return;
      var t = document.getElementById('lv-titre').value.trim(), a = document.getElementById('lv-auteur').value.trim();
      if (t) l.titre = t.slice(0, 120); l.auteur = a.slice(0, 80); save(); ui.msg = { text: 'Fiche enregistrée.' }; render();
    },
    livremarquex: function (i) { var l = livreCourant(); if (l && l.marques) { l.marques.splice(+i, 1); save(); render(); } },
    livresuppr: function (id) {
      if (ui.sure !== 'livre:' + id) { ui.sure = 'livre:' + id; return render(); }
      ui.sure = null;
      copieAvant('Avant de supprimer un livre');
      state.livres = (state.livres || []).filter(function (x) { return x.id !== id; }); save();
      if (Livres.cache() && (Voix.etat() || {}).id === id) Livres.fermer();
      Sons.effacer('livre:' + id).catch(function () {}); Sons.effacer('couv:' + id).catch(function () {});
      ui.msg = { text: 'Livre supprimé.' }; ACT.retour();
    },
    livressauver: sauverLivres,
    livresenvoyer: function () {
      var fs = ui.livresPrets || []; ui.livresPrets = null;
      if (!fs.length) return render();
      if (navigator.canShare && navigator.canShare({ files: fs })) { navigator.share({ files: fs }).catch(function () {}); return render(); }
      fs.forEach(function (f) { var a = document.createElement('a'); a.href = URL.createObjectURL(f); a.download = f.name; document.body.appendChild(a); a.click(); a.remove(); });
      render();
    },
    sonenvoyer: function (id) {
      var x = (state.sons || []).find(function (s) { return s.id === id; });
      if (!x || x.envoi === 2) return;
      if (x.taille > 300 * 1048576) { ui.msg = { text: 'Trop gros pour l’envoi gratuit (300 Mo au plus). Utilise LocalSend ou iCloud Drive.' }; return render(); }
      x.envoi = 1; save(); synchroMusique(true); render();
    },
    syaccepte: function (h) {
      var l = Synchro.proposes().filter(function (d) { return h === 'tout' ? (ui.view === 'coran' ? d.g === 'coran' : d.g !== 'coran') : d.h === h; });
      var o = optsSync();
      l.reduce(function (ch, d) { return ch.then(function () { return Synchro.accepter(o, d); }); }, Promise.resolve())
        .catch(function () {}).then(function () { render(); });
      render();
    },
    syrefus: function (h) { if (!state.refuses) state.refuses = {}; state.refuses[h] = Date.now(); Synchro.oublier(h); save(); render(); },
    utilmaj: function () { chargerUtil(true); },
    sonretirer: function (id) {
      if (ui.sure !== 'son:' + id) { ui.sure = 'son:' + id; return render(); }
      ui.sure = null;
      var sx = (state.sons || []).find(function (s) { return s.id === id; });
      if (sx && sx.h && sx.envoi && FACTEUR && accesPF()) Synchro.retirerPartout(optsSync(), sx.h);
      Sons.retirer(id);
      state.sons = (state.sons || []).filter(function (s) { return s.id !== id; });
      (state.albums || []).forEach(function (a) { a.pistes = a.pistes.filter(function (p) { return p !== id; }); });
      save();
      Sons.effacer(id).catch(function () {}); Sons.effacer('pochette:' + id).catch(function () {}); Sons.effacer('versets:' + id).catch(function () {}); Sons.effacer('paroles:' + id).catch(function () {});
      render();
    },
    news: function (v) { ui.newsNom = v; ui.newsLangue = 'tout'; if (newsEtat[v] && !newsEtat[v].cours) delete newsEtat[v]; ouvrir('news'); },
    newsfrais: function () { chargerNews(ui.newsNom, true); render(); },
    newslangue: function (v) { ui.newsLangue = v; render(); },
    pfchoix: function (v) { ui.pfP = +v || 1; render(); },
    pfcmpvoir: function () { ui.pfCmpOuvert = !ui.pfCmpOuvert; render(); },
    pfcontribvoir: function () { ui.pfContribOuvert = !ui.pfContribOuvert; render(); },
    pfcontrib: function (v) { ui.pfContrib = v === 'achat' ? 'achat' : 'jour'; render(); },
    retour: function () { if (ui.view === 'docajout') nettoyerFormDoc(); ouvrir(ui.pile.pop() || 'main', true); },
    /* La nouvelle version attend ce geste (sw.js) : elle prend la main, puis la page se recharge une fois. */
    majapp: function () {
      if (!navigator.serviceWorker) return location.reload();
      navigator.serviceWorker.getRegistration().then(function (r) {
        if (!r || !r.waiting) return location.reload();
        majVoulue = true; r.waiting.postMessage({ prendre: 1 });
        setTimeout(function () { location.reload(); }, 4000);
      }).catch(function () { location.reload(); });
    },
    renouvelernotif: activerNotif,
    majcheck: function () {
      if (!navigator.serviceWorker) { ui.msg = { text: 'Cet iPhone ne permet pas la mise à jour automatique.' }; return render(); }
      ui.msg = { text: 'Je cherche une nouvelle version…' }; render();
      navigator.serviceWorker.getRegistration().then(function (r) { return r ? r.update() : null; }).then(function () {
        setTimeout(function () { if (!ui.maj) { ui.msg = { text: 'BLESS est à jour.' }; if (ui.view === 'sante') render(); } }, 2500);
      }).catch(function () { ui.msg = { text: 'Pas de connexion pour le moment.' }; render(); });
    },
    rechargement: function () { location.reload(); },
    restaurerauto: function () {
      var c = L.aRestaurer(lireCopies(), state);
      if (!c) return;
      state = depuis(JSON.parse(JSON.stringify(c.data)));
      save(); ui.msg = { text: 'Copie du ' + dateCourte(c.day) + ' restaurée.' }; render();
    },
    pluscopie: function () { state.sauve = Object.assign({}, state.sauve, { plus: Date.now() + 2 * 86400000 }); save(); render(); },
    copiechoix: function (day) { ui.restaurerCopie = ui.restaurerCopie === day ? null : day; render(); },
    remplacercopie: function () {
      var c = lireCopies().filter(function (x) { return x.day === ui.restaurerCopie; })[0];
      if (!c) return;
      copieAvant('Avant de restaurer la copie du ' + dateCourte(c.day));
      state = depuis(JSON.parse(JSON.stringify(c.data)));
      ui.restaurerCopie = null; save(); ui.msg = { text: 'Copie du ' + dateCourte(c.day) + ' restaurée.' }; render();
    },
    essainotif: function () {
      ui.msg = { text: 'J’envoie une notification d’essai…' }; render();
      synchroniser(true, null, true).then(function (r) {
        ui.msg = { text: r && r.ok ? 'C’est parti : la notification arrive dans quelques secondes.' : (state.notif && state.notif.erreur) || 'Le facteur ne répond pas.' };
        if (ui.view === 'sante') render();
      });
    },
    effacererreurs: function () { try { localStorage.removeItem(ERREURS); } catch (e) { /* rien */ } render(); },
    panneau: function (p) {
      ui.panel = ui.panel === p ? null : p;
      ui.msg = null;
      if (p === 'avis' && ui.panel) { avisOuverts().forEach(function (a) { if (state.seen.avis.indexOf(a.id) < 0) state.seen.avis.push(a.id); }); save(); ui.journalVuAvant = journalVu(); marquerJournalLu(); }
      render();
    },
    montrer: function (id) { state.show[id] = !state.show[id]; save(); render(); },
    notifvoir: function (id) { var x = notifPar('id', id); if (x) voirNotif(x); },
    notifmasquer: function (id) { masquerNotifs([id]); render(); },
    notifeffacer: function () { if (confirm('Effacer toutes les notifications de la liste ?')) { effacerJournal(); render(); } },
    cible: function (arg) {
      var p = arg.split(':'), c = { day: p[0], slot: p[1] };
      var auto = L.placer(state, ui.chosen || new Date(), idsCoches());
      ui.cible = (auto.day === c.day && auto.slot === c.slot) ? null : c;
      ui.off = {}; ui.msg = null; ui.lastAct = Date.now(); render();
    },
    voix: function (id) { state.adhan.voix = id || null; save(); sonPret = false; preparerSon(); render(); },
    ecouter: function (id) { if (ui.joue) return arreter(); jouer('essai', id); render(); },
    jouer: function (nom) { jouer(nom); },
    stopadhan: arreter,
    edittache: function (id) { ui.editTache = Number(id); render(); var i = document.getElementById('edit-tache'); if (i) { i.focus(); i.setSelectionRange(i.value.length, i.value.length); } },
    savetache: function () {
      var i = document.getElementById('edit-tache'), t = state.tasks.filter(function (x) { return x.id === ui.editTache; })[0], v = i ? i.value.trim() : '';
      if (t && v) t.text = v;
      ui.editTache = null; save(); render();
    },
    stock: function () {
      var v = parseFloat(String(document.getElementById('stock-n').value).replace(',', '.')), m = med(ui.doseMed);
      if (!m || !(v >= 0) || v > 2000) return;
      m.stock = { n: Math.round(v * 2) / 2, at: Date.now() }; save(); render();
    },
    stockoff: function () { var m = med(ui.doseMed); if (m) { delete m.stock; save(); render(); } },
    actualiser: function () { chargerPF(true); actualiserCours(); chargerCote(true); ui.msg = null; render(); },
    pflier: function () {
      var champ = document.getElementById('pf-mdp'), mdp = champ ? champ.value : '';
      if (!mdp) return;
      if (!FACTEUR) { ui.msg = { text: 'Le facteur n’est pas joignable.' }; return render(); }
      var acc = { id: auHasard(), cle: auHasard() };
      ui.msg = { text: 'Vérification…' }; render();
      fetch(FACTEUR + 'pf-lier', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ id: acc.id, cle: acc.cle, mdp: mdp }) })
        .then(function (r) { return r.json().catch(function () { return {}; }).then(function (j) { return { s: r.status, j: j }; }); })
        .then(function (x) {
          if (x.s === 200 && x.j.ok) {
            state.pfAcces = acc; state.marches = true; save();
            ui.msg = { text: 'C’est fait : tes portefeuilles arrivent.' }; pfAt = 0; chargerPF(true); render();
          } else ui.msg = { text: x.s === 429 ? 'Trop d’essais. Réessaie dans une heure.' : x.s === 403 ? 'Mot de passe incorrect.' : 'Le facteur n’a pas pu répondre. Réessaie.' }, render();
        }).catch(function () { ui.msg = { text: 'Pas de connexion. Réessaie.' }; render(); });
    },
    pfdelier: function () {
      if (ui.sure !== 'pfdelier') { ui.sure = 'pfdelier'; return render(); }
      ui.sure = null; delete state.pfAcces; try { localStorage.removeItem(PKEY); } catch (e) { /* rien */ }
      save(); ui.msg = { text: 'Portefeuilles retirés de ce téléphone.' }; render();
    },
    imprimer: function () { preparerPDF(); },
    pdfpartager: function () {
      var f = ui.pdf && ui.pdf.fichier; if (!f) return preparerPDF();
      BlessPDF.partager(f).catch(function (e) { if (e && e.name === 'AbortError') return; ui.msg = { text: 'Le partage n’a pas marché : réessaie.' }; render(); });
    },
    hijri: function (d) { state.hijri = Math.max(-2, Math.min(2, (state.hijri || 0) + Number(d))); save(); render(); },
    boussole: function () {
      var D2 = window.DeviceOrientationEvent;
      try { if (!bipCtx && (window.AudioContext || window.webkitAudioContext)) { bipCtx = new (window.AudioContext || window.webkitAudioContext)(); bipCtx.resume(); } } catch (e) { /* sans son */ }
      if (D2 && typeof D2.requestPermission === 'function') D2.requestPermission().then(function (r) { if (r === 'granted') { ui.capRefus = false; brancherBoussole(); } else { ui.capRefus = true; render(); } }).catch(function () { ui.capRefus = true; render(); });
      else if (D2) brancherBoussole();
    },
    activernotif: activerNotif,
    coupernotif: couperNotif,
    mdonglet: function (v) { ui.mdOnglet = v; render(); window.scrollTo(0, 0); },
    mdregion: function (v) { ui.mdRegion = v; render(); },
    mnews: function (v) { ui.mnCote = v; if (ui.view === 'infos') render(); else ouvrir('mnews'); },
    nwonglet: function (v) { ui.nwOnglet = v; render(); window.scrollTo(0, 0); },
    cotepct: function () { ui.coteTri = 'var'; ui.coteChoix = null; ouvrir('cote'); },
    cotetri: function (v) { ui.coteTri = v; ui.coteChoix = null; render(); },
    cotechoix: function (v) { ui.coteChoix = ui.coteChoix === v ? null : v; render(); },
    cotepf: function (v) {
      var l = pfTous(), q = l.filter(function (p) { return (p.titres || []).some(function (t) { return t.n === v; }); })[0];
      if (q) ui.pfP = q.p;
      ui.pfTitre = v; ui.coteChoix = null; ouvrir('pf');
      setTimeout(function () { var e = document.querySelector('.titre.vise'); if (e) e.scrollIntoView({ block: 'center' }); }, 60);
      setTimeout(function () { ui.pfTitre = null; }, 8000);
    },
    masian: function (v) { ui.masiA = +v; render(); },
    masip: function (v) { ui.masiP = v; render(); },
    choixnotif: function (k) { state.notif.choix[k] = !choisi(k); save(); render(); },
    copier: function () {
      var t = lienPrise(), fini = function () { ui.msg = { text: 'Lien copié.' }; render(); };
      if (navigator.clipboard) navigator.clipboard.writeText(t).then(fini, function () { ui.msg = { text: 'Copie impossible : garde le doigt sur le lien pour le copier.' }; render(); });
    },
    graphemasi: function () { ui.masi = !ui.masi; render(); if (ui.masi) chargerMasi(); },
    maposition: function () {
      state.geo = true; state.geoRefus = false; save();
      ui.msg = { text: 'Je cherche ta position…' }; render();
      geoEssai = 0;
      actualiserPosition(true);
    },
    ville: function () {
      var nom = document.getElementById('ville').value.trim();
      if (!nom) return;
      ui.msg = { text: 'Je cherche…' }; render();
      var essai = { cle: nom, ville: nom };
      Live.meteo.rafraichir(essai).then(function (r) {
        var v = Live.meteo.trouve(nom);
        if (r === 'ville') ui.msg = { text: 'Ville introuvable. Vérifie l’orthographe.' };
        else if (!v) ui.msg = { text: 'Pas de connexion pour le moment.' };
        else {
          state.ville = nom; state.geo = false;
          state.villePos = { ville: nom, lat: v.lat, lon: v.lon, nom: v.nom, pays: v.pays };
          ui.msg = null; save(); salat();
        }
        render();
      });
    },
    copieopt: function (k) { ui[k] = !ui[k]; ui.fichierPret = null; render(); },
    copieenvoi: envoyerCopie,
    dechiffrer: function () {
      var el = document.getElementById('dc-mdp'), x = ui.aDechiffrer;
      if (!x || !el || !el.value) return;
      if (x.bless === 'complet') return ouvrirComplet(x, el.value);
      dechiffrer(x, el.value).then(function (t) { ui.restaurer = verifierSauvegarde(JSON.parse(t)); ui.aDechiffrer = null; ui.msg = { text: 'Copie ouverte.' }; render(); })
        .catch(function () { ui.msg = { text: 'Mot de passe faux, ou fichier abîmé.' }; render(); });
    },
    copieav: function (k) { ui.restaurerAv = ui.restaurerAv === k ? null : k; render(); },
    remplacerav: function () {
      var k = ui.restaurerAv; if (!k) return;
      Sons.lire(k).then(function (b) { return b.text(); }).then(function (t) {
        var x = JSON.parse(t);
        return copieAvant('Avant de revenir à une copie').then(function () { state = depuis(x.data); ui.restaurerAv = null; save(); ui.msg = { text: 'Copie restaurée.' }; render(); });
      }).catch(function () { ui.msg = { text: 'Cette copie n’a pas pu être lue.' }; render(); });
    },
    remplacer: function () {
      if (!ui.restaurer) return;
      if (ui.restaurerFichier) return restaurerComplet();
      copieAvant('Avant de restaurer un fichier');
      state = depuis(ui.restaurer);
      ui.restaurer = null; save(); ui.msg = { text: 'Sauvegarde restaurée.' }; render();
    },
    cocher: function (id) { ui.off[id] = !ui.off[id]; ui.msg = null; render(); },
    noter: function () { ui.panel = null; noter(ui.chosen || new Date()); },
    forcer: function (slot) { noter(ui.chosen || new Date(), slot); },
    oublinote: function (s) { ui.panel = null; noter(new Date(), s, today()); },
    reessayer: function () {
      var r = ui.reessai;
      if (r) return noter(new Date(r.at), r.slot, r.jour);
      ui.msg = save() ? { text: 'C’est gardé maintenant.' } : null; render();
    },
    rappelon: function () { state.rappels.on = !state.rappels.on; save(); render(); },
    maintenant: function () { ui.chosen = null; ui.msg = null; render(); },
    jourh: function (k) { ui.h = k + ui.h.slice(10); ui.autreJour = false; render(); },
    autrejour: function () { ui.autreJour = true; render(); },
    cran: function (arg) {
      var p = arg.split(':'), r = document.getElementById('roue-' + p[0]);
      r.scrollTo({ top: Number(p[1]) * r.firstElementChild.offsetHeight, behavior: 'smooth' });
    },
    annuler: annuler,
    valider: function () {
      var a = apercu();
      if (!a.ok) return;
      ui.chosen = a.date; ui.view = 'main';
      if (!actifs().length) return ouvrir('dose');
      noter(a.date);
    },
    periode: function (n) { ui.recapDays = Number(n); render(); },
    recapmed: function (id) { ui.recapMed = id; render(); },
    recappdf: function (id) { ui.pdfMeds = [id]; ouvrir('medecin'); },
    pdfmed: function (id) {
      if (ui.pdf && ui.pdf.etat === 'prep') return;
      var l = actifs(), c = pdfMeds().map(function (m) { return m.id; });
      if (!id) ui.pdfMeds = null;
      else if (c.length === l.length) ui.pdfMeds = [id];
      else if (c.indexOf(id) < 0) ui.pdfMeds = c.concat(id);
      else if (c.length > 1) ui.pdfMeds = c.filter(function (x) { return x !== id; });
      ui.pdf = null; render();
    },
    corriger: function (id) { ui.edit = id; ui.sure = null; ui.msg = null; render(); },
    garder: function (id) {
      var e = state.entries.find(function (x) { return x.id === id; });
      var h = document.getElementById('e-h').value, s = document.getElementById('e-s').value;
      if (!e || !h) return;
      var d = fromKey(e.day), p = h.split(':').map(Number);
      if (p[0] < 5) d.setDate(d.getDate() + 1);
      d.setHours(p[0], p[1], 0, 0);
      var autre = L.entryFor(state.entries, e.medId, e.day, s);
      if (d.getTime() > Date.now() + 60000) ui.msg = { text: 'Cette heure n’est pas encore passée.' };
      else if (autre && autre !== e) ui.msg = { text: 'Il y a déjà une prise notée ' + LE[s] + ' ce jour-là.' };
      else { e.at = d.getTime(); e.slot = s; e.id = e.medId + '|' + e.day + '|' + s; state.lastPress = []; save(); ui.edit = null; ui.msg = null; }
      render();
    },
    supprimer: function (id) {
      if (ui.sure !== id) { ui.sure = id; return render(); }
      state.entries = state.entries.filter(function (x) { return x.id !== id; });
      ui.edit = null; ui.sure = null; save(); render();
    },
    dosemed: function (id) { ui.doseMed = id; ui.sure = null; render(); },
    dose: function (arg) {
      var p = arg.split(':'), m = med(ui.doseMed), t = today();
      var v = version(m);
      v[p[0]] = Number(p[1]);
      v.from = t;
      if (m.doses[m.doses.length - 1].from === t) m.doses[m.doses.length - 1] = v;
      else m.doses.push(v);
      save(); render();
    },
    retirer: function () {
      if (ui.sure !== 'med') { ui.sure = 'med'; return render(); }
      med(ui.doseMed).removed = today();
      ui.sure = null; ui.doseMed = null; save(); render();
    },
    ajoutmed: function () {
      var nom = document.getElementById('nouveau-med').value.trim();
      if (!nom) return;
      var id = 'm' + state.nextId++;
      state.meds.push({ id: id, name: nom, removed: null, doses: [{ from: today(), matin: 0, midi: 0, soir: 0 }] });
      if (!state.firstDay) state.firstDay = today();
      ui.doseMed = id; save(); render();
    },
    ajouttache: function () {
      var texte = document.getElementById('nouvelle-tache').value.trim();
      if (!texte) return;
      state.tasks.push({ id: state.nextId++, text: texte, done: null });
      save(); render();
      document.getElementById('nouvelle-tache').focus();
    },
    faite: function (id) {
      state.tasks.forEach(function (t) { if (String(t.id) === id) t.done = t.done ? null : today(); });
      save(); render();
    },
    jeter: function (id) { state.tasks = state.tasks.filter(function (t) { return String(t.id) !== id; }); save(); render(); },
    basculermarches: function () {
      state.marches = !marchesOn();
      if (!state.marches) { if (ui.panel === 'avis') ui.panel = null; ui.masi = false; }
      else { avisAt = 0; chargerAvis(); chargerMasi(); }
      save(); render();
    },
    docnouveau: function () { ui.docForm = { id: null, date: today(), nature: '', autre: '', medecin: '', note: '', pages: [] }; ui.msg = null; ouvrir('docajout'); },
    docvue: function (k) { ui.docVue = k; ui.docFiltre = null; render(); },
    docfiltre: function (arg) {
      if (!arg) { ui.docFiltre = null; ui.docVue = 'date'; return render(); }
      var i = arg.indexOf('|'), champ = arg.slice(0, i), cle = arg.slice(i + 1), nom = cle;
      if (champ === 'date') nom = 'Le ' + dateComplete(cle);
      else { var g = L.docsGroupes(state.docs, champ).filter(function (x) { return x.cle === cle; })[0]; nom = g && g.nom ? g.nom : 'Sans médecin'; if (champ === 'nature') nom = 'Nature : ' + nom; else nom = g && g.nom ? 'Dr / médecin : ' + g.nom : 'Sans médecin'; }
      ui.docFiltre = { champ: champ, cle: cle, nom: nom };
      if (ui.view !== 'docs') ouvrir('docs'); else render();
    },
    docvoir: function (id) { ui.docId = id; ui.docSupprimer = null; ui.msg = null; ouvrir('docvoir'); },
    docmodifier: function (id) {
      var d = state.docs.filter(function (x) { return x.id === id; })[0]; if (!d) return;
      ui.docForm = { id: d.id, date: d.date, nature: d.nature, autre: '', medecin: d.medecin || '', note: d.note || '', pages: d.pages.map(function (p) { return { cle: p.cle, type: p.type }; }), retirees: [] };
      ui.msg = null; ouvrir('docajout');
    },
    docnature: function (n) { capterDoc(); ui.docForm.nature = n === 'Autre' && NATURES.indexOf(ui.docForm.nature) < 0 && ui.docForm.nature ? ui.docForm.nature : n; render(); },
    docmedecin: function (nom) { capterDoc(); ui.docForm.medecin = nom; render(); },
    docretirerpage: function (i) {
      capterDoc();
      var p = ui.docForm.pages.splice(Number(i), 1)[0];
      if (p && p.neuf) Live.docs.supprimer(p.cle).catch(function () {});
      else if (p) (ui.docForm.retirees = ui.docForm.retirees || []).push(p.cle);
      render();
    },
    docenregistrer: function () {
      capterDoc();
      var f = ui.docForm, nature = f.nature === 'Autre' ? String(f.autre || '').trim() : f.nature;
      if (f.nature && NATURES.indexOf(f.nature) < 0) nature = String(f.autre || f.nature).trim();
      if (!f.pages.length) { ui.msg = { text: 'Ajoute d’abord une photo ou un fichier.' }; return render(); }
      if (!nature) { ui.msg = { text: 'Choisis la nature du document (ou écris-la).' }; return render(); }
      if (!/^\d{4}-\d{2}-\d{2}$/.test(f.date)) { ui.msg = { text: 'Choisis la date du document.' }; return render(); }
      var d = { id: f.id || 'doc' + Date.now().toString(36) + Math.random().toString(36).slice(2, 6), date: f.date, nature: nature, medecin: String(f.medecin || '').trim().replace(/\s+/g, ' '), note: String(f.note || '').trim(),
        pages: f.pages.map(function (p) { return { cle: p.cle, type: p.type }; }), ajoute: Date.now() };
      var i = state.docs.findIndex(function (x) { return x.id === d.id; });
      if (i >= 0) { d.ajoute = state.docs[i].ajoute || d.ajoute; state.docs[i] = d; } else state.docs.push(d);
      (f.retirees || []).forEach(function (c) { Live.docs.supprimer(c).catch(function () {}); });
      ui.docForm = null; ui.msg = null; ui.docId = d.id;
      if (!save()) { ui.msg = { text: 'PAS enregistré : la mémoire de l’iPhone refuse d’écrire.' }; }
      if (!f.id) ouvrir('docvoir', true); else ACT.retour();
    },
    docannuler: function () { nettoyerFormDoc(); ACT.retour(); },
    docsupprimer: function (id) { ui.docSupprimer = id; render(); },
    docannulersup: function () { ui.docSupprimer = null; render(); },
    docsupprimer2: function (id) {
      var d = state.docs.filter(function (x) { return x.id === id; })[0];
      if (d) d.pages.forEach(function (p) { Live.docs.supprimer(p.cle).catch(function () {}); });
      state.docs = state.docs.filter(function (x) { return x.id !== id; });
      ui.docSupprimer = null; ui.docFiltre = null; save();
      ACT.retour();
    },
    docpartager: function (id) { partagerDocs(state.docs.filter(function (x) { return x.id === id; })); },
    docpartagertout: function () { ui.msg = { text: 'Je prépare les fichiers…' }; render(); partagerDocs(L.docsTries(state.docs)).then(function () { if (ui.msg && /prépare/.test(ui.msg.text)) { ui.msg = null; render(); } }); },
    bionouveau: function () { ui.bioForm = formBioVide(); ouvrir('bioform'); },
    biomodifier: function (id) {
      var a = state.bio.analyses.filter(function (x) { return x.id === id; })[0]; if (!a) return;
      var f = formBioVide(); f.id = a.id; f.date = a.date; f.labo = a.labo || ''; f.note = a.note || '';
      L.BIO.forEach(function (p) {
        var x = a.valeurs[p.id];
        f.champs[p.id] = x ? { val: versTexte(x.v), signe: x.signe || '', u: x.u || '', min: versTexte(x.min), max: versTexte(x.max) } : { val: '', signe: '', u: state.bio.unites[p.id] || '', min: '', max: '' };
      });
      ui.bioForm = f; ouvrir('bioform');
    },
    bioreprendre: function () {
      capterBio();
      var l = L.bioTriees(state.bio.analyses), f = ui.bioForm;
      L.BIO.forEach(function (p) {
        var s = L.bioSerie(l.filter(function (a) { return a.id !== f.id; }), p.id), d = s[s.length - 1], c = f.champs[p.id];
        if (!d) return;
        if (!c.u) c.u = d.u;
        if (!c.min && d.min !== null) c.min = versTexte(d.min);
        if (!c.max && d.max !== null) c.max = versTexte(d.max);
      });
      ui.msg = { text: 'Repris de la dernière analyse : vérifie-les sur ton compte rendu.' }; render();
    },
    bioenregistrer: function () {
      capterBio();
      var r = L.bioPreparer(ui.bioForm, today());
      if (r.erreur) { ui.msg = { text: r.erreur }; render(); window.scrollTo(0, document.body.scrollHeight); return; }
      var a = r.analyse;
      state.bio.analyses = L.bioEnregistrer(state.bio.analyses, a, 'an' + Date.now().toString(36) + Math.random().toString(36).slice(2, 6), Date.now());
      Object.keys(a.valeurs).forEach(function (k) { if (a.valeurs[k].u) state.bio.unites[k] = a.valeurs[k].u; });
      var ok = save(), noms = L.BIO.filter(function (p) { return a.valeurs[p.id]; }).map(function (p) { return p.nom; }).join(', ');
      ui.bioForm = null; ui.bioA = null; ui.bioB = null;   /* la comparaison repart des deux plus récentes */
      ACT.retour();
      ui.msg = { text: ok ? 'Analyse du ' + dateComplete(a.date) + ' enregistrée : ' + noms + '.' : 'PAS enregistré : la mémoire de l’iPhone refuse d’écrire.' };
      render();
    },
    biosupprimer: function () {
      if (ui.sure !== 'bio') { capterBio(); ui.sure = 'bio'; return render(); }
      var id = ui.bioForm && ui.bioForm.id;
      state.bio.analyses = state.bio.analyses.filter(function (x) { return x.id !== id; });
      ui.bioForm = null; save(); ACT.retour(); ui.msg = { text: 'Analyse supprimée.' }; render();
    },
    bioparam: function (id) { ui.bioParam = id; ouvrir('bioparam'); },
    biodose: function () {
      var f = capterDose(), m = med(bioMedId()) || null, r = L.periodePreparer(f, state.bio.traitement, m, today());
      if (r.erreur === 'bless') ui.doseMsg = 'BLESS suit déjà ' + m.name + ' depuis le ' + dateComplete(L.since(m)) + ' : la période doit finir avant.';
      else if (r.erreur === 'chevauche') ui.doseMsg = 'Ces dates touchent une période déjà saisie (' + periodeTexte(r.autre).toLowerCase() + '). Change les dates, ou retire-la d’abord.';
      else if (r.erreur) ui.doseMsg = r.erreur;
      else {
        r.periode.id = 't' + Date.now().toString(36);
        state.bio.traitement.push(r.periode);
        if (save()) { ui.doseForm = null; ui.doseMsg = 'Période ajoutée : ' + plural(L.ecart(f.du, f.au) + 1, 'jour') + ', ' + periodeTexte(r.periode).toLowerCase() + '.'; }
        else { state.bio.traitement.pop(); ui.doseMsg = 'PAS enregistré : la mémoire de l’iPhone refuse d’écrire.'; }
      }
      render();
      var z = document.getElementById('bio-dmsg'); if (z) z.scrollIntoView({ block: 'center' });
    },
    biodosesup: function (id) {
      if (ui.sure !== 'd' + id) { ui.sure = 'd' + id; return render(); }
      state.bio.traitement = state.bio.traitement.filter(function (x) { return x.id !== id; });
      ui.sure = null; save(); render();
    },
    photos2h: function () {
      var ph = state.photo;
      ph.aleatoire = !ph.aleatoire;
      ph.day = cleFond();   /* on garde la photo actuelle jusqu'au prochain changement */
      save(); render();
    },
    photoretirer: function () {
      if (ui.sure !== 'photo') { ui.sure = 'photo'; return render(); }
      ui.sure = null;
      var l = photos(), ph = state.photo, cur = l[ph.index] || l[0];
      if (!cur || l.length < 2) return render();
      var cle = cur.cle;
      if (String(cle).indexOf('b:') === 0) {
        mesPhotos = mesPhotos.filter(function (p) { return p.cle !== cle; });
        Live.photos.supprimer(cle).catch(function () { /* déjà partie */ });
      } else {
        ph.cachees = (ph.cachees || []).concat([cle]);
      }
      if (ph.ordre) ph.ordre = ph.ordre.filter(function (c) { return c !== cle; });
      var n = photos().length;
      ph.index = Math.min(ph.index, n - 1); ph.used = [ph.index];
      ui.msg = { text: 'Photo retirée.' };
      save(); render();
    },
    photogarder: function () { ui.sure = null; render(); },
    photoremettre: function () { state.photo.cachees = []; state.photo.used = [state.photo.index]; ui.msg = { text: 'Les photos de BLESS sont revenues.' }; save(); render(); },
    photo: function (i) {
      state.photo.index = Number(i);
      if (state.photo.used.indexOf(Number(i)) < 0) state.photo.used.push(Number(i));
      save(); render();
    },
    autreayah: function () { ui.ayah = tirer(D.ayahs.length, state.seen.ayah); render(); },
    autremot: function () { ui.mot = tirer(D.mots.length, state.seen.mot); render(); },
    commencer: function () { if (moment() === 'matin') { state.morning = today(); save(); } ouvrir('main'); },
    continuer: function () { if (moment() === 'soir') { state.evening = today(); save(); } ouvrir('main'); }
  };
  /* Quel écran d'accueil est dû maintenant ? Aucun entre 23 h et 5 h. */
  function moment() {
    var h = new Date().getHours();
    if (h >= 5 && h < 12) return 'matin';
    if (h === 22) return 'soir';
    return null;
  }
  /* Les prises notées avec 3 tapotements attendent chez le facteur : on les ajoute ici.
     voir : l'heure (ms) de la prise touchée dans la notification, pour l'afficher avec « Annuler ». */
  var prisesEnCours = false, priseAVoir = null;
  function recupererPrises(voir) {
    var n = state.notif;
    if (voir) priseAVoir = Number(voir);
    if (!FACTEUR || !n || !n.on) return;
    if (prisesEnCours) return;
    prisesEnCours = true;
    var joint = true;
    fetch(FACTEUR + 'prises', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ id: n.id, cle: n.cle }) })
      .then(function (r) { return r.json(); }).then(function (r) {
        var notees = [], ajoutees = [];
        (r.prises || []).forEach(function (t) {
          var when = new Date(t), ids = actifs().map(function (m) { return m.id; });
          var res = L.record(state, when, ids);
          state.tapes = (state.tapes || []).concat({ t: t, n: res.added.length, slot: res.slot, day: res.day, doublon: res.duplicates.length > 0 }).slice(-20);
          if (res.added.length) { Array.prototype.push.apply(state.entries, res.added); Array.prototype.push.apply(ajoutees, res.added); notees.push(hhmm(when)); }
        });
        if (r.prises && r.prises.length) {
          if (ajoutees.length) { state.lastPress = ajoutees.map(function (e) { return e.id; }); state.lastPressAt = Date.now(); }
          if (!save()) { ui.msg = { text: '⚠ Prise reçue mais PAS enregistrée : la mémoire de l’iPhone refuse d’écrire.' }; render(); return; }
          if (notees.length) ui.msg = { text: 'Noté avec 3 tapotements : ' + notees.join(', ') + '.' };
        }
      }).catch(function () { joint = false; }).then(function () {
        prisesEnCours = false;
        if (priseAVoir) { var t = priseAVoir; priseAVoir = null; montrerPrise(t, joint); }
        else if (ui.view === 'main') render();
      });
  }
  /* Écran « C'est noté » pour une prise des 3 tapotements, avec Annuler. */
  function montrerPrise(t, joint) {
    var faites = state.entries.filter(function (e) { return e.at === t; });
    var info = (state.tapes || []).filter(function (x) { return x.t === t; })[0];
    if (faites.length) {
      state.lastPress = faites.map(function (e) { return e.id; });
      state.lastPressAt = Date.now();
      save();
      ui.apres = { n: faites.length, slot: faites[0].slot, at: t, hier: faites[0].day < L.dayKey(new Date(t)), tape: true };
      ui.view = 'apres'; ui.msg = null;
    } else {
      ui.view = 'main';
      if (info && info.doublon) ui.msg = { text: 'Tapotements de ' + hhmm(new Date(t)) + ' : déjà noté avant, rien n’a été ajouté.' };
      else if (info) ui.msg = { text: 'Tapotements de ' + hhmm(new Date(t)) + ' : rien n’a été ajouté (déjà annulé, ou rien de prévu).' };
      else if (!joint) ui.msg = { text: 'Pas de connexion : la prise de ' + hhmm(new Date(t)) + ' attend chez le facteur. Rouvre BLESS avec internet.' };
      else ui.msg = { text: 'La prise de ' + hhmm(new Date(t)) + ' n’est plus là : elle a sans doute déjà été annulée.' };
    }
    render();
  }
  function lienPrise() { var n = state.notif || {}; return FACTEUR + 'prise?id=' + n.id + '&cle=' + n.cle; }
  /* Mise à jour : l'app cherche une nouvelle version toutes les 15 minutes, et propose de l'installer d'un toucher. */
  var majAt = 0;
  function chercherMaj() {
    if (!navigator.serviceWorker || Date.now() - majAt < 15 * 60000) return;
    majAt = Date.now();
    navigator.serviceWorker.getRegistration().then(function (r) { return r ? r.update() : null; }).catch(function () { /* hors ligne : rien à faire */ });
  }
  var avaitControleur = !!(navigator.serviceWorker && navigator.serviceWorker.controller);
  if (navigator.serviceWorker) navigator.serviceWorker.addEventListener('controllerchange', function () {
    if (majVoulue) return location.reload();
    if (!avaitControleur) { avaitControleur = true; return; }
    direMaj();
  });
  var majVoulue = false;
  function direMaj() {
    ui.maj = true; lireVersion();
    if (TOP[ui.view] && !(document.activeElement && /^(INPUT|SELECT)$/.test(document.activeElement.tagName))) render();
  }
  if (navigator.serviceWorker && navigator.serviceWorker.getRegistration) navigator.serviceWorker.getRegistration().then(function (r) {
    if (!r || !r.addEventListener) return;
    if (r.waiting && avaitControleur) direMaj();
    r.addEventListener('updatefound', function () {
      var n = r.installing;
      if (n) n.addEventListener('statechange', function () { if (n.state === 'installed' && r.waiting && navigator.serviceWorker.controller) direMaj(); });
    });
  }).catch(function () { /* rien */ });
  function reprendre() {
    var avant = state.tasks.length;
    state.tasks = L.rollTasks(state.tasks, today());
    if (state.tasks.length !== avant) save();
    var m = moment();
    actualiserPosition();
    meteo();
    salat();
    synchroniser(false);
    recupererPrises();
    chargerAvis();
    chargerJournal();
    chargerPF(Date.now() - pfAt > 15000);
    chargerCours(Date.now() - coursAt > 15000);
    verifierClePush();
    if (ui.view === 'cote') chargerCote(true);
    if (ui.view === 'infos' && ui.nwOnglet === 'bourse') chargerMarcheNews(true);
    if (ui.view === 'calendrier') chargerCal(true);
    if (ui.view === 'infos' && nwOnglet() === 'monde') chargerMonde(true);
    if (ui.view === 'cote' || ui.view === 'pf' || ui.view === 'marches') render();
    chercherMaj();
    if (ui.view === 'main' && m === 'matin' && state.morning !== today()) return ouvrir('matin');
    if (ui.view === 'main' && m === 'soir' && state.evening !== today()) return ouvrir('soir');
    if (ui.view === 'main') render();
  }

  var sansClic = false;
  document.addEventListener('click', function (ev) {
    ui.lastAct = Date.now();
    preparerSon();
    if (sansClic) { sansClic = false; ev.preventDefault(); ev.stopPropagation(); return; }
    var b = ev.target.closest('[data-act]');
    var dansPanneau = ev.target.closest('.panneau, #notif-plein');
    if (ui.panel && !dansPanneau && !(b && b.getAttribute('data-act') === 'panneau')) {
      ui.panel = null; ui.msg = null;
      ev.preventDefault(); ev.stopPropagation();
      render(); return;
    }
    if (ui.albumMenu && !ev.target.closest('.alb-menu, [data-act="albummenu"]')) { ui.albumMenu = false; ui.sure = null; ev.preventDefault(); ev.stopPropagation(); render(); return; }
    if (!b || b.tagName === 'FORM' || !(app.contains(b) || (PLEIN && PLEIN.el.contains(b)))) return;
    ACT[b.getAttribute('data-act')](b.getAttribute('data-arg'));
  }, true);
  app.addEventListener('submit', function (ev) {
    ev.preventDefault();
    ACT[ev.target.getAttribute('data-act')]();
  });
  app.addEventListener('focusout', function (ev) {
    if (ev.target.id === 'edit-tache' && ui.editTache !== null) setTimeout(function () { if (ui.editTache !== null && document.activeElement && document.activeElement.id !== 'edit-tache') ACT.savetache(); }, 150);
  });
  app.addEventListener('input', function (ev) {
    ui.lastAct = Date.now();
    if (ev.target.id === 'radio-q') { ui.radioQ = ev.target.value.slice(0, 60); radioResultatsMaj(); }
    if (ev.target.id === 'livre-q') { ui.livreQ = ev.target.value.slice(0, 60); var z = document.getElementById('lv-liste'); if (z) z.innerHTML = grilleLivres(); }
    if (/^bio-d(du|au|matin|midi|soir|note)$/.test(ev.target.id)) { var bd = document.getElementById('bio-dok'), fd = capterDose(); if (bd) bd.textContent = doseBouton(fd); }
    if (ev.target.id === 'cp-mdp') { ui.copieMdp = ev.target.value; if (ui.fichierPret) { ui.fichierPret = null; var bp = document.getElementById('cp-ok'); if (bp) bp.textContent = copieBouton(); } }
    if (ev.target.id === 'nm-t') NOMFICHE.t = ev.target.value;
    if (ev.target.id === 'nm-a') NOMFICHE.a = ev.target.value;
    if (ev.target.id === 'radio-vol') Sons.volume(+ev.target.value / 100);
  });
  /* le défilement ne remonte pas : on l'écoute à la descente */
  app.addEventListener('scroll', function (ev) {
    if (ev.target.classList && ev.target.classList.contains('roue')) roueTourne(ev.target);
  }, true);
  app.addEventListener('change', function (ev) {
    if (ev.target.id === 'quand-jour' && ev.target.value) { ui.h = ev.target.value + ui.h.slice(10); ui.autreJour = true; render(); }
    if (ev.target.id === 'fichier' && ev.target.files[0]) ajouterPhotos(Array.from(ev.target.files));
    if ((ev.target.id === 'doc-camera' || ev.target.id === 'doc-fichier') && ev.target.files[0]) ajouterPagesDoc(Array.from(ev.target.files));
    var mr = /^rappel-(matin|midi|soir|deux)$/.exec(ev.target.id);
    if (mr) {
      if (mr[1] === 'deux') state.rappels.deux = Number(ev.target.value) || 0;
      else if (/^\d\d:\d\d$/.test(ev.target.value)) state.rappels[mr[1]] = ev.target.value;
      else ev.target.value = state.rappels[mr[1]];
      save();
    }
    if (ev.target.id === 'restaurer' && ev.target.files[0]) lireSauvegarde(ev.target.files[0]);
    if (/^videos-(neuves|dossier|plus)$/.test(ev.target.id) && ev.target.files.length) importerVideos(Array.prototype.slice.call(ev.target.files), ev.target.id === 'videos-plus' ? formationCourante() : null);
    if (/^vr-/.test(ev.target.id) && formationCourante()) {
      var vx = formationCourante().videos.filter(function (y) { return 'vr-' + y.id === ev.target.id; })[0], vn = ev.target.value.trim().slice(0, 120);
      if (vx && vn) { vx.nom = vn; save(); } else if (vx) ev.target.value = vx.nom;
    }
    if (ev.target.id === 'livre-tri') { ui.livreTri = ev.target.value; render(); }
    if (ev.target.id === 'livre-fichier' && ev.target.files.length) importerLivres(Array.prototype.slice.call(ev.target.files));
    if (ev.target.id === 'livre-couv' && ev.target.files[0] && livreCourant()) poserCouv(ui.livreId, ev.target.files[0]).then(function () { ui.msg = { text: 'Couverture changée.' }; render(); }).catch(function () { ui.msg = { text: 'Cette image n’a pas pu être lue.' }; render(); });
    if ((ev.target.id === 'musique-fichier' || ev.target.id === 'coran-fichier') && ev.target.files[0]) importer(ev.target.id === 'coran-fichier' ? 'coran' : 'musique', Array.from(ev.target.files));
    if (ev.target.id === 'cs-s') { ui.coranS = +ev.target.value || 1; render(); }
    if (/^rs-/.test(ev.target.id)) {
      var rx = (state.sons || []).filter(function (y) { return y.id === ev.target.id.slice(3); })[0];
      if (rx) { rx.sourate = +ev.target.value || 0; save(); }
      ui.choixSourate = null; render();
    }
    if (ev.target.id === 'son-image' && ev.target.files[0]) {
      var sid = Sons.etat().id;
      if (sid) poserPochette(sid, ev.target.files[0]).then(function () { var sx = sonId(sid); if (sx) { sx.img = 'perso'; delete sx.imgUrl; save(); } NOMFICHE.i = -1; ui.msg = null; render(); }).catch(function () { ui.msg = { text: 'Cette image n’a pas pu être lue.' }; render(); });
    }
    if (ev.target.id === 'alb-image' && ev.target.files[0] && albumCourant()) {
      poserPochette(ui.albumId, ev.target.files[0]).then(function () { ui.albumMenu = false; ui.msg = null; render(); }).catch(function () { ui.msg = { text: 'Cette image n’a pas pu être lue.' }; render(); });
    }
    if (ev.target.id === 'lect-r') { Sons.avancer(+ev.target.value / 1000); ev.target.blur(); }
    if (ev.target.id === 'bio-a') { ui.bioA = ev.target.value; render(); }
    if (ev.target.id === 'bio-b') { ui.bioB = ev.target.value; render(); }
    if (ev.target.id === 'bio-med') { state.bio.medId = ev.target.value; save(); render(); }
    if (ev.target.id === 'bio-nom') { state.bio.nom = ev.target.value.trim().slice(0, 60); save(); render(); }
    if (ev.target.id === 'mon-adhan' && ev.target.files[0]) {
      Live.son(ev.target.files[0]).then(function (url) { monAdhan = url; state.adhan.voix = 'moi'; save(); sonPret = false; render(); })
        .catch(function () { ui.msg = { text: 'Ce fichier n’a pas pu être gardé.' }; render(); });
    }
  });
  /* ---------- glisser : entre les onglets (Aujourd’hui ↔ Récap ↔ News ↔ Finances ↔ Pluie ↔ Plus), entre les portefeuilles ; ailleurs vers la droite = retour ---------- */
  var tx = null, tirerCours = null, coursOccupe = false, indicateurCours = null, indicateurCoursTimer = null;
  function montrerIndicateurCours(texte, charge) {
    if (!indicateurCours) {
      indicateurCours = document.createElement('div');
      indicateurCours.className = 'cours-refresh';
      indicateurCours.setAttribute('role', 'status');
      indicateurCours.setAttribute('aria-live', 'polite');
      document.body.appendChild(indicateurCours);
    }
    clearTimeout(indicateurCoursTimer);
    indicateurCours.textContent = texte;
    indicateurCours.classList.toggle('charge', !!charge);
    indicateurCours.classList.add('visible');
  }
  /* Même geste partout : tirer vers le bas (iPhone) ou ↻ Actualiser (ordinateur). Une seule demande à la fois. */
  function actualiserCours() {
    if (coursOccupe || !coursVisibles().length) return;
    coursOccupe = true;
    montrerIndicateurCours('Actualisation…', true);
    chargerCours(true).then(function (ok) {
      var c = lireCache('bless-cours') || {}, t = ['masi', 'or', 'brent'].reduce(function (a, id) { return Math.max(a, (c[id] && c[id].t) || 0); }, 0);
      coursOccupe = false;
      montrerIndicateurCours(ok ? 'Reçu à ' + heureSec(c._recu) + (t ? ' · cotation ' + age(t) : '') : c._recu ? 'Pas de réponse. Anciens cours gardés.' : 'Pas de réponse. Vérifie la connexion.', false);
      indicateurCoursTimer = setTimeout(cacherIndicateurCours, 3500);
    });
  }
  function cacherIndicateurCours() {
    if (coursOccupe) return;
    if (indicateurCours) indicateurCours.classList.remove('visible', 'charge');
  }
  document.addEventListener('touchstart', function (ev) {
    var t = ev.touches[0], c = ev.target;
    var ignorerTirage = c.closest && c.closest('button:not(.touche), a, input, textarea, select, form, .panneau, .roue, iframe, [data-glisse]');
    tirerCours = ev.touches.length === 1 && app.contains(c) && /^(main|marches)$/.test(ui.view) && window.scrollY <= 0 && !ignorerTirage
      ? { x: t.clientX, y: t.clientY } : null;
    tx = (ev.touches.length > 1 || c.closest('.roue, input, textarea, select, #cours, .panneau, #notif-plein, #plein-son, [data-glisse]')) ? null : { x: t.clientX, y: t.clientY };
  }, { passive: true });
  document.addEventListener('touchmove', function (ev) {
    if (!tirerCours || coursOccupe || ev.touches.length !== 1 || window.scrollY > 0) return;
    var t = ev.touches[0], dy = t.clientY - tirerCours.y, dx = t.clientX - tirerCours.x;
    if (dy < 12 || dy < Math.abs(dx) * 1.5) return;
    montrerIndicateurCours(dy >= 80 ? 'Relâche pour actualiser les cours' : 'Tire vers le bas pour actualiser', false);
  }, { passive: true });
  document.addEventListener('touchend', function (ev) {
    var departCours = tirerCours; tirerCours = null;
    if (departCours && ev.changedTouches.length === 1 && /^(main|marches)$/.test(ui.view) && window.scrollY <= 0) {
      var fin = ev.changedTouches[0], dxCours = fin.clientX - departCours.x, dyCours = fin.clientY - departCours.y;
      if (dyCours >= 80 && dyCours > Math.abs(dxCours) * 1.5) {
        sansClic = true;
        setTimeout(function () { sansClic = false; }, 400);
        actualiserCours();
      } else cacherIndicateurCours();
    } else cacherIndicateurCours();
    if (!tx || glisse) { tx = null; return; }
    var t = ev.changedTouches[0], dx = t.clientX - tx.x, dy = t.clientY - tx.y;
    tx = null;
    if (Math.abs(dx) < 70 || Math.abs(dy) > Math.abs(dx) * 0.6) return;
    var tabs = ongletsListe().map(function (t) { return t[0]; }), it = tabs.indexOf(ui.view);
    if (it >= 0) { var j = it + (dx < 0 ? 1 : -1); if (j >= 0 && j < tabs.length) { ouvrir(tabs[j]); window.scrollTo(0, 0); } return; }
    if (ui.view === 'pf') {
      var l = pfTous(), ip = l.map(function (q) { return q.p; }).indexOf((pfLire() || {}).p), k = ip + (dx < 0 ? 1 : -1);
      if (l.length > 1 && k >= 0 && k < l.length) { ui.pfP = l[k].p; render(); return; }
      if (dx < 0) return;
    }
    if (dx > 0 && ui.view !== 'main') reculer();
  }, { passive: true });
  /* L'écran d'avant, depuis n'importe quel écran. */
  function reculer() { if (ui.view === 'matin') ACT.commencer(); else if (ui.view === 'soir') ACT.continuer(); else if (TOP[ui.view] || ui.view === 'apres') ouvrir('main'); else ACT.retour(); }

  /* ---------- mc-72 : glisser depuis le bord gauche = retour, partout. La page suit le doigt, celle d'avant apparaît dessous. ---------- */
  var BORD = 24, bord = null;
  /* Ce qui est ouvert au premier plan, et comment le fermer. */
  function auPremierPlan() {
    var e, clic = function (el, sel) { var b = el.querySelector(sel); return b && { el: el, fait: function () { b.click(); } }; };
    if (document.getElementById('porte')) return null;
    if ((e = document.getElementById('notif-plein'))) return { el: e, fait: fermerNotif };
    if (PLEIN) return { el: PLEIN.el, fait: pleinFermer };
    if ((e = document.querySelector('.cv-calque'))) return clic(e, '[data-c="ferme"]');
    if ((e = document.querySelector('.vd-calque'))) return clic(e, '[data-v="fermer"]');
    if (Livres.ouvert() && !Livres.cache()) return clic(document.querySelector('.lv-calque'), '[aria-label="Fermer le livre"]');
    if ((e = app.querySelector('.tj-f'))) return { el: e, fait: function () { Tartil.agir('ferme'); } };
    if (ui.panel && (e = app.querySelector('.panneau'))) return { el: e, fait: function () { ui.panel = null; ui.msg = null; render(); } };
    return ui.view === 'main' ? null : { el: null, fait: reculer };
  }
  function dessous() {
    var d = document.createElement('div'), v = ui.view, h = '';
    d.id = 'dessous'; d.setAttribute('aria-hidden', 'true'); d.inert = true;
    ui.view = TOP[v] || /^(matin|soir|apres)$/.test(v) ? 'main' : ui.pile[ui.pile.length - 1] || 'main';
    try { h = VUES[ui.view](); } catch (e) { h = ''; }
    ui.view = v;
    d.innerHTML = '<div>' + h + '</div>'; d.querySelectorAll('[id]').forEach(function (e) { e.removeAttribute('id'); }); document.body.appendChild(d);
    return d;
  }
  function bordPoser(x) { var b = bord; if (b.el) b.el.style.transform = x ? 'translateX(' + x + 'px)' : ''; else racineEl.style.left = x ? x + 'px' : ''; b.x = x; }
  var racineEl = document.getElementById('racine');
  function bordFinir(oui) {
    var b = bord, de = b.x, vers = oui ? window.innerWidth : 0, t0 = performance.now(), ms = matchMedia('(prefers-reduced-motion: reduce)').matches ? 0 : 170;
    b.fin = true;
    (function pas() {
      var k = ms ? Math.min(1, (performance.now() - t0) / ms) : 1;
      bordPoser(de + (vers - de) * (1 - Math.pow(1 - k, 3)));
      if (k < 1) return requestAnimationFrame(pas);
      if (oui) { b.fait(); if (!b.el && app.firstElementChild) app.firstElementChild.classList.remove('entre'); }
      bordPoser(0); if (b.sous) b.sous.remove(); racineEl.classList.remove('tire'); document.documentElement.classList.remove('bord-tire'); bord = null;
    })();
  }
  document.addEventListener('touchstart', function (ev) {
    if (bord) { if (!bord.fin && ev.touches.length > 1) { if (bord.pris) bordFinir(false); else bord = null; } return; }
    var t = ev.touches[0]; if (ev.touches.length !== 1 || t.clientX > BORD || ev.target.type === 'range') return;
    bord = { x0: t.clientX, y0: t.clientY, x: 0, v: 0, lx: t.clientX, lt: ev.timeStamp, cible: ev.target };
  }, { capture: true, passive: true });
  document.addEventListener('touchmove', function (ev) {
    var b = bord; if (!b) return;
    if (b.fin) { ev.stopPropagation(); return; }
    var t = ev.touches[0], dx = t.clientX - b.x0, dy = t.clientY - b.y0;
    if (!b.pris) {
      if (Math.hypot(dx, dy) < 9) return;
      var c = dx > Math.abs(dy) * 1.2 && !glisse && ev.cancelable && auPremierPlan();
      if (!c) { bord = null; return; }
      /* les autres gestes en cours (onglets, tâches, cloche, page du livre) sont annulés */
      b.cible.dispatchEvent(new Event('touchcancel', { bubbles: true }));
      tx = null; gN = null; finGlisse();
      b.pris = true; b.el = c.el; b.fait = c.fait;
      document.documentElement.classList.add('bord-tire');
      if (!b.el) { b.sous = dessous(); racineEl.classList.add('tire'); }
    }
    ev.preventDefault(); ev.stopPropagation();
    b.v = b.v * 0.4 + (t.clientX - b.lx) / Math.max(1, ev.timeStamp - b.lt) * 0.6; b.lx = t.clientX; b.lt = ev.timeStamp;
    bordPoser(Math.max(0, dx));
  }, { capture: true, passive: false });
  document.addEventListener('touchend', function (ev) {
    var b = bord; if (!b) return;
    if (!b.pris) { bord = null; return; }
    ev.stopPropagation(); if (ev.cancelable) ev.preventDefault();
    if (!b.fin) bordFinir(b.x > window.innerWidth * 0.35 || (b.v > 0.5 && b.x > 40 && ev.timeStamp - b.lt < 90));
  }, { capture: true, passive: false });
  document.addEventListener('touchcancel', function (ev) { if (bord && ev.isTrusted && !bord.fin) { if (bord.pris) bordFinir(false); else bord = null; } }, true);
  document.addEventListener('touchcancel', function () { tirerCours = null; cacherIndicateurCours(); }, { passive: true });

  /* ---------- déplacer une tâche ou une photo : garder le doigt dessus, puis glisser ----------
     L'élément se soulève et suit le doigt ; une place vide montre où il ira ; les autres glissent pour lui faire de la place. */
  var glisse = null, attente = null, attenteEl = null, depart = null;
  function pointDe(ev) { var t = ev.touches ? (ev.touches[0] || ev.changedTouches[0]) : ev; return { x: t.clientX, y: t.clientY }; }
  function freres(g) { return Array.prototype.filter.call(g.place.parentNode.children, function (e) { return e !== g.el && (e.getAttribute('data-glisse') === g.groupe || e === g.place); }); }
  /* Les autres éléments glissent doucement vers leur nouvelle place. */
  function animer(g, change) {
    var avant = new Map();
    freres(g).forEach(function (e) { if (e !== g.place) avant.set(e, e.getBoundingClientRect()); });
    change();
    avant.forEach(function (r, e) {
      var n = e.getBoundingClientRect(), dx = r.left - n.left, dy = r.top - n.top;
      if (!dx && !dy) return;
      e.style.transition = 'none'; e.style.transform = 'translate(' + dx + 'px,' + dy + 'px)';
      requestAnimationFrame(function () { e.style.transition = 'transform .18s ease'; e.style.transform = ''; });
    });
  }
  function soulever(el, p) {
    var r = el.getBoundingClientRect(), place = document.createElement('div');
    place.className = 'place ' + (el.getAttribute('data-glisse') === 'photos' ? 'place-photo' : 'place-tache');
    place.style.height = r.height + 'px';
    el.parentNode.insertBefore(place, el);
    glisse = { el: el, groupe: el.getAttribute('data-glisse'), place: place, dx: p.x - r.left, dy: p.y - r.top, w: r.width, h: r.height };
    el.classList.add('glisse');
    el.style.width = r.width + 'px'; el.style.height = r.height + 'px';
    el.style.left = r.left + 'px'; el.style.top = r.top + 'px';
    document.body.classList.add('en-glisse');
  }
  function debutGlisse(ev) {
    var el = ev.target.closest('[data-glisse]');
    if (!el || ev.target.closest('.coche, [data-act="jeter"], input, form')) return;
    depart = pointDe(ev);
    clearTimeout(attente);
    el.classList.add('presse');
    attente = setTimeout(function () { el.classList.remove('presse'); soulever(el, depart); }, 350);
    attenteEl = el;
  }
  function bougeGlisse(ev) {
    var p = pointDe(ev);
    if (!glisse) {
      if (attente && depart && Math.hypot(p.x - depart.x, p.y - depart.y) > 8) { attenteEl.classList.remove('presse'); clearTimeout(attente); attente = null; }
      return;
    }
    if (ev.cancelable) ev.preventDefault();
    var g = glisse;
    g.el.style.left = (p.x - g.dx) + 'px'; g.el.style.top = (p.y - g.dy) + 'px';
    g.el.style.pointerEvents = 'none';
    var sous = document.elementFromPoint(p.x, p.y), cible = sous && sous.closest('[data-glisse="' + g.groupe + '"]');
    if (!cible || cible === g.el) return;
    var r = cible.getBoundingClientRect(), apres = g.groupe === 'photos' ? p.x > r.left + r.width / 2 : p.y > r.top + r.height / 2;
    var ref = apres ? cible.nextSibling : cible;
    if (ref === g.place || ref === g.place.nextSibling) return;
    animer(g, function () { cible.parentNode.insertBefore(g.place, ref); });
    /* faire défiler la page si on approche du bord */
    if (p.y < 80) window.scrollBy(0, -12); else if (p.y > window.innerHeight - 80) window.scrollBy(0, 12);
  }
  function finGlisse() {
    if (attenteEl) attenteEl.classList.remove('presse');
    clearTimeout(attente); attente = null;
    if (!glisse) return;
    var g = glisse; glisse = null;
    var r = g.place.getBoundingClientRect();
    g.el.style.transition = 'left .16s ease, top .16s ease, transform .16s ease, box-shadow .16s ease';
    g.el.style.left = r.left + 'px'; g.el.style.top = r.top + 'px';
    g.el.classList.add('pose');
    sansClic = true; setTimeout(function () { sansClic = false; }, 400);
    setTimeout(function () {
      g.place.parentNode.insertBefore(g.el, g.place);
      g.place.remove();
      document.body.classList.remove('en-glisse');
      var cles = Array.prototype.map.call(document.querySelectorAll('[data-glisse="' + g.groupe + '"]'), function (e) { return e.getAttribute('data-cle'); });
      if (g.groupe === 'taches') {
        state.tasks.sort(function (a, b) { return cles.indexOf(String(a.id)) - cles.indexOf(String(b.id)); });
      } else if (g.groupe === 'passage') {
        state.passages.sort(function (a, b) { return cles.indexOf(a.id) - cles.indexOf(b.id); });
      } else {
        var cur = photos()[state.photo.index];
        state.photo.ordre = cles;
        var i = photos().map(function (x) { return x.cle; }).indexOf(cur && cur.cle);
        state.photo.index = i < 0 ? 0 : i; state.photo.used = [state.photo.index];
      }
      save(); render();
    }, 170);
  }
  app.addEventListener('touchstart', debutGlisse, { passive: true });
  app.addEventListener('touchmove', bougeGlisse, { passive: false });
  app.addEventListener('touchend', finGlisse);
  app.addEventListener('touchcancel', finGlisse);
  app.addEventListener('mousedown', function (ev) { if (ev.button === 0) debutGlisse(ev); });
  window.addEventListener('mousemove', bougeGlisse);
  window.addEventListener('mouseup', finGlisse);
  var gN = null;
  app.addEventListener('touchstart', function (ev) { var w = ev.target.closest('.notif-w'); if (!w || ev.touches.length !== 1) return; gN = { w: w, x: ev.touches[0].clientX, y: ev.touches[0].clientY, dx: 0, actif: false }; }, { passive: true });
  app.addEventListener('touchmove', function (ev) {
    if (!gN) return;
    var dx = ev.touches[0].clientX - gN.x, dy = ev.touches[0].clientY - gN.y;
    if (!gN.actif && Math.abs(dy) > Math.abs(dx)) { gN = null; return; }
    if (dx < -8) { gN.actif = true; gN.dx = dx; gN.w.classList.add('glisse'); gN.w.firstElementChild.nextElementSibling.style.transform = 'translateX(' + Math.max(dx, -160) + 'px)'; }
  }, { passive: true });
  app.addEventListener('touchend', function (ev) {
    if (!gN) return;
    var g = gN; gN = null;
    var el = g.w.firstElementChild.nextElementSibling;
    if (g.dx < -80) { if (ev.cancelable) ev.preventDefault(); el.style.transform = 'translateX(-110%)'; setTimeout(function () { masquerNotifs([g.w.dataset.nid]); render(); }, 180); }
    else { el.style.transform = ''; g.w.classList.remove('glisse'); if (g.actif && ev.cancelable) ev.preventDefault(); }
  });
  app.addEventListener('contextmenu', function (ev) { if (ev.target.closest('[data-glisse]')) ev.preventDefault(); });

  setInterval(function () {
    veilleAdhan();
    if (ui.view !== 'main') return;
    if ((ui.chosen || ui.cible) && Date.now() - ui.lastAct > 120000) { ui.chosen = null; ui.cible = null; ui.msg = null; render(); }
    else if (hhmm(new Date()) !== ui.minute && !(document.activeElement && document.activeElement.tagName === 'INPUT')) reprendre();
    else placerCours();
  }, 1000);
  /* Position : vérifiée toutes les 5 minutes tant que l'app est ouverte. */
  setInterval(function () { if (!document.hidden) actualiserPosition(); }, 5 * 60000);
  setInterval(function () { if (!document.hidden && /^(main|pf|marches)$/.test(ui.view)) chargerPF(); }, 10000);
  setInterval(function () { if (!document.hidden && (ui.view === 'main' || ui.view === 'marches')) chargerCours(); }, 10000 + 500);
  /* Les « il y a … » avancent chaque minute sur Marchés aussi (sur Aujourd'hui, l'écran se redessine déjà chaque minute). */
  setInterval(function () { if (!document.hidden && ui.view === 'marches') redessiner(); }, 60000);
  setInterval(function () { if (!document.hidden && ui.view === 'cote') chargerCote(); }, 10000 + 1000);
  setInterval(function () { if (!document.hidden && ui.view === 'news') chargerNews(ui.newsNom); }, 10 * 60000 + 3000);
  window.addEventListener('resize', function () { placerCours(); placerWindy(); });
  /* La carte est sous la grille des 7 jours : elle suit si la grille change de hauteur. */
  if (window.ResizeObserver) new ResizeObserver(function () { placerWindy(); }).observe(app);
  window.addEventListener('online', function () { if (ui.view === 'pluie') render(); synchroniser(false); chargerCours(true); verifierClePush(); });
  window.addEventListener('offline', redessiner);
  try { localStorage.removeItem('bless-pluie48'); } catch (e) { /* rien */ }
  document.addEventListener('visibilitychange', function () { if (!document.hidden) { reprendre(); signalerVisite(); } });
  window.addEventListener('online', function () { if (/^(musique|coran)$/.test(ui.view)) synchroMusique(true); });
  setTimeout(signalerVisite, 4000);
  setTimeout(function () { synchroMusique(false); }, 6000);
  window.addEventListener('storage', function (ev) {
    if (ev.key === KEY) { state = load(); render(); }
  });

  function proposerAdhan(nom) {
    if (!nom || Priere.NOMS.indexOf(nom) < 0 || !state.adhan.voix) return;
    ui.adhanProp = nom; ui.view = 'main'; render();
  }
  var q = new URLSearchParams(location.search);
  if (q.get('adhan')) { var nomAdhan = q.get('adhan'); history.replaceState(null, '', location.pathname); setTimeout(function () { proposerAdhan(nomAdhan); }, 0); }
  if (q.get('prise')) { var tPrise = q.get('prise'); history.replaceState(null, '', location.pathname); priseAVoir = Number(tPrise) || null; }
  if (q.get('notif')) { var nTouchee = q.get('notif'); history.replaceState(null, '', location.pathname); setTimeout(function () { voirNotifTouchee(nTouchee); }, 600); }
  /* mc-71 : l'ancien ✕ de la cloche cachait toute la liste au lieu de fermer : on remet une fois ce qu'il a caché. */
  try { if (!localStorage.getItem('bless-cloche-71')) { localStorage.removeItem(NMASQ); localStorage.setItem('bless-cloche-71', '1'); } } catch (e) { /* plein */ }
  document.addEventListener('keydown', function (ev) { if (ev.key === 'Escape') fermerNotif(); });
  if (navigator.serviceWorker) navigator.serviceWorker.addEventListener('message', function (ev) {
    if (ev.data && ev.data.accueil && ui.view !== 'main') ouvrir('main');
    if (ev.data && ev.data.adhan) proposerAdhan(ev.data.adhan);
    if (ev.data && ev.data.prise) recupererPrises(ev.data.prise === 'oui' ? null : ev.data.prise);
    if (ev.data && ev.data.notif) voirNotifTouchee(ev.data.notif, ev.data.n);
    else if (ev.data && ev.data.journal) chargerJournal();
  });
  lireVersion(); chargerCopies();
  if (localStorage.getItem('bless-appv') !== APPV) copieAvant('Avant la mise à jour ' + APPV).then(function () { try { localStorage.setItem('bless-appv', APPV); } catch (e) { /* plein */ } });
  else lireCopiesAvant();
  Live.son().then(function (u) { monAdhan = u; }).catch(function () {});
  Live.photos.toutes().then(function (p) { mesPhotos = p; }).catch(function () { /* pas de photos ajoutées */ }).then(function () {
    render();
    reprendre();
  });
})();
