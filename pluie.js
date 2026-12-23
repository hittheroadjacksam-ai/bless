/* Carte de la pluie (mc-67) : dessinée par BLESS, pluie seule. Prévision Open-Meteo (gratuit, sans clé), gardée 1 heure sur l'iPhone.
   Aucune frontière dessinée : seulement la côte et les villes. */
window.PluieCarte = (function () {
  'use strict';
  /* Trait de côte : Natural Earth (domaine public). */
  var COTE = [[[-13.72,28.91],[-13.78,28.85],[-13.86,28.87],[-13.82,29.01],[-13.79,29.06],[-13.65,29.12],[-13.54,29.14],[-13.5,29.21],[-13.46,29.24],[-13.42,29.2],[-13.45,29.15],[-13.48,29.01],[-13.55,28.96],[-13.72,28.91]],[[-14.2,28.17],[-14.33,28.06],[-14.47,28.08],[-14.49,28.1],[-14.36,28.13],[-14.23,28.22],[-14.15,28.41],[-14.03,28.62],[-14.0,28.71],[-13.95,28.74],[-13.89,28.74],[-13.86,28.74],[-13.83,28.69],[-13.83,28.59],[-13.86,28.41],[-13.93,28.25],[-14.2,28.17]],[[-15.4,28.15],[-15.41,28.07],[-15.38,27.99],[-15.39,27.87],[-15.44,27.81],[-15.56,27.75],[-15.66,27.76],[-15.71,27.78],[-15.81,27.89],[-15.81,27.99],[-15.72,28.06],[-15.68,28.15],[-15.45,28.14],[-15.43,28.15],[-15.42,28.16],[-15.4,28.15]],[[0.0,40.0],[0.0,26.0],[-14.51,26.0],[-14.47,26.16],[-14.41,26.25],[-14.31,26.3],[-14.17,26.42],[-13.95,26.49],[-13.7,26.64],[-13.58,26.74],[-13.5,26.87],[-13.41,27.15],[-13.26,27.43],[-13.18,27.66],[-13.04,27.77],[-12.95,27.91],[-12.79,27.98],[-12.47,28.01],[-11.99,28.13],[-11.55,28.31],[-11.43,28.38],[-11.3,28.53],[-11.08,28.71],[-10.67,28.94],[-10.49,29.06],[-10.2,29.38],[-10.01,29.64],[-9.85,29.81],[-9.74,29.96],[-9.67,30.11],[-9.62,30.35],[-9.65,30.45],[-9.77,30.6],[-9.85,30.64],[-9.88,30.72],[-9.83,30.85],[-9.83,31.07],[-9.81,31.42],[-9.67,31.71],[-9.35,32.09],[-9.29,32.24],[-9.25,32.49],[-9.25,32.57],[-8.84,32.92],[-8.6,33.19],[-8.51,33.25],[-8.3,33.37],[-7.56,33.64],[-7.14,33.83],[-6.9,33.97],[-6.76,34.13],[-6.35,34.78],[-5.96,35.68],[-5.92,35.79],[-5.75,35.82],[-5.62,35.83],[-5.52,35.86],[-5.4,35.93],[-5.28,35.9],[-5.34,35.86],[-5.34,35.75],[-5.25,35.61],[-5.11,35.47],[-4.84,35.28],[-4.63,35.21],[-4.33,35.16],[-3.98,35.24],[-3.79,35.24],[-3.69,35.28],[-3.59,35.23],[-3.39,35.21],[-3.21,35.24],[-3.06,35.32],[-2.97,35.41],[-2.96,35.36],[-2.95,35.32],[-2.93,35.29],[-2.87,35.17],[-2.84,35.13],[-2.73,35.14],[-2.64,35.11],[-2.42,35.12],[-2.22,35.1],[-2.02,35.09],[-1.91,35.09],[-1.67,35.18],[-1.48,35.3],[-1.34,35.36],[-1.21,35.5],[-1.09,35.58],[-0.92,35.67],[-0.43,35.86],[-0.35,35.86],[-0.19,35.82],[-0.05,35.83],[0.0,35.87],[0.0,39.96],[-0.08,39.88],[-0.33,39.52],[-0.33,39.42],[-0.2,39.06],[-0.13,38.97],[-0.03,38.89],[0.0,38.88],[0.0,38.62],[-0.05,38.59],[-0.38,38.44],[-0.52,38.32],[-0.55,38.2],[-0.65,38.15],[-0.68,37.99],[-0.74,37.89],[-0.75,37.85],[-0.81,37.77],[-0.82,37.71],[-0.72,37.63],[-0.77,37.6],[-0.82,37.58],[-0.94,37.57],[-1.33,37.56],[-1.64,37.39],[-1.8,37.23],[-1.94,36.95],[-2.11,36.78],[-2.19,36.75],[-2.31,36.82],[-2.45,36.83],[-2.6,36.81],[-2.67,36.75],[-2.79,36.71],[-2.9,36.74],[-3.15,36.76],[-3.26,36.76],[-3.43,36.71],[-3.58,36.74],[-3.83,36.76],[-4.37,36.72],[-4.43,36.7],[-4.5,36.63],[-4.67,36.51],[-4.94,36.5],[-5.17,36.42],[-5.23,36.37],[-5.33,36.24],[-5.36,36.13],[-5.38,36.13],[-5.41,36.16],[-5.44,36.15],[-5.46,36.07],[-5.55,36.04],[-5.63,36.03],[-5.81,36.09],[-5.96,36.18],[-6.04,36.19],[-6.17,36.33],[-6.23,36.43],[-6.27,36.53],[-6.26,36.56],[-6.27,36.6],[-6.38,36.64],[-6.41,36.73],[-6.33,36.85],[-6.26,36.9],[-6.22,36.91],[-6.32,36.91],[-6.4,36.83],[-6.49,36.95],[-6.88,37.19],[-6.86,37.25],[-6.86,37.28],[-6.93,37.21],[-6.97,37.2],[-7.17,37.21],[-7.41,37.18],[-7.49,37.17],[-7.83,37.01],[-7.94,37.01],[-8.14,37.08],[-8.48,37.1],[-8.6,37.12],[-8.74,37.07],[-8.85,37.08],[-8.94,37.02],[-9.0,37.03],[-8.93,37.17],[-8.81,37.43],[-8.82,37.59],[-8.79,37.73],[-8.82,37.87],[-8.88,37.96],[-8.8,38.18],[-8.81,38.3],[-8.88,38.45],[-8.67,38.42],[-8.73,38.48],[-8.8,38.52],[-8.86,38.51],[-8.91,38.51],[-9.1,38.46],[-9.19,38.44],[-9.21,38.45],[-9.2,38.54],[-9.25,38.66],[-9.18,38.69],[-9.09,38.7],[-9.02,38.75],[-8.98,38.8],[-9.0,38.9],[-8.94,39.0],[-8.79,39.08],[-8.87,39.07],[-8.95,39.02],[-9.09,38.83],[-9.14,38.74],[-9.25,38.71],[-9.36,38.7],[-9.41,38.71],[-9.47,38.73],[-9.48,38.8],[-9.47,38.85],[-9.43,38.96],[-9.41,39.11],[-9.35,39.25],[-9.36,39.28],[-9.37,39.34],[-9.32,39.39],[-9.25,39.43],[-9.15,39.54],[-9.0,39.82],[-8.9,40.0]]];
  var LON0 = -13.5, LAT0 = 36.75, PAS = 0.75, NX = 18, NY = 13;   /* grille de points : 18 × 13, du nord-ouest au sud-est */
  var CLE = 'bless-pluie48', NB = 48, FRAIS = 60 * 60000;
  var VILLES = [['Fès', -5.00, 34.03], ['Sefrou', -4.83, 33.83], ['El Hajeb', -5.37, 33.69], ['Rabat', -6.84, 34.02], ['Casablanca', -7.60, 33.57], ['Tanger', -5.80, 35.76], ['Marrakech', -8.00, 31.63], ['Agadir', -9.60, 30.42],
    ['Oujda', -1.91, 34.68], ['Errachidia', -4.43, 31.93], ['Meknès', -5.55, 33.89], ['Taza', -4.01, 34.21], ['Ifrane', -5.11, 33.53], ['Al Hoceïma', -3.93, 35.25], ['Nador', -2.93, 35.17], ['Tétouan', -5.37, 35.57],
    ['Kénitra', -6.58, 34.26], ['Beni Mellal', -6.36, 32.34], ['Khénifra', -5.67, 32.94], ['Safi', -9.24, 32.30], ['Essaouira', -9.77, 31.51], ['Ouarzazate', -6.89, 30.92], ['Midelt', -4.73, 32.68], ['Guelmim', -10.06, 28.99], ['Tan-Tan', -11.10, 28.44], ['Tarfaya', -12.93, 27.94], ['Zagora', -5.84, 30.33], ['Figuig', -1.23, 32.11]];
  var donnees = null, enCours = false, erreur = false, essai = 0;
  var vue = { lon: -5.6, lat: 33.3, z: 0 }, choix = { nom: 'Fès', lon: -5, lat: 34.03 }, quand = 0 /* heure choisie, 0 = maintenant */, lecture = null, el = null, cv = null;

  function lire() { if (donnees) return donnees; try { var g = JSON.parse(localStorage.getItem(CLE)); if (g && g.v && g.v.length === NX * NY * g.n) donnees = g; } catch (e) { /* rien de gardé */ } return donnees; }
  /* Open-Meteo donne la pluie tombée pendant l'heure QUI PRÉCÈDE : « 14 h » veut dire de 13 h à 14 h. On range donc par début d'heure. */
  function debut() { return Math.floor(Date.now() / 3600000) * 3600; }
  function charger(force) {
    var g = lire();
    if (enCours || (g && Date.now() - g.at < FRAIS && restant(g) >= NB)) return;
    if (!force && Date.now() - essai < 60000) return;
    enCours = true; essai = Date.now(); var las = [], los = [];
    for (var j = 0; j < NY; j++) for (var i = 0; i < NX; i++) { las.push(+(LAT0 - j * PAS).toFixed(2)); los.push(+(LON0 + i * PAS).toFixed(2)); }
    fetch('https://api.open-meteo.com/v1/forecast?latitude=' + las.join(',') + '&longitude=' + los.join(',') + '&hourly=precipitation&forecast_days=4&timeformat=unixtime&timezone=GMT').then(function (r) {
      if (!r.ok) throw new Error('http ' + r.status); return r.json();
    }).then(function (l) {
      if (!Array.isArray(l) || l.length !== NX * NY) throw new Error('forme');
      var t = l[0].hourly.time, d = debut(), a = t.indexOf(d + 3600);
      if (a < 0) throw new Error('heures');
      var n = Math.min(NB + 2, t.length - a), v = [];
      l.forEach(function (p) { for (var k = 0; k < n; k++) v.push(Math.round((p.hourly.precipitation[a + k] || 0) * 10)); });   /* dixièmes de mm */
      donnees = { at: Date.now(), t0: d, n: n, v: v }; erreur = false;
      try { localStorage.setItem(CLE, JSON.stringify(donnees)); } catch (e) { /* plein : la carte marche quand même */ }
    }).catch(function () { erreur = true; }).then(function () { enCours = false; tout(); });
    tout();
  }
  function decalage(g) { return Math.max(0, Math.round((debut() - g.t0) / 3600)); }
  function restant(g) { return Math.min(NB, g.n - decalage(g)); }
  function valeur(g, h, lon, lat) {
    var x = Math.max(0, Math.min(NX - 1.001, (lon - LON0) / PAS)), y = Math.max(0, Math.min(NY - 1.001, (LAT0 - lat) / PAS)), i = Math.floor(x), j = Math.floor(y), k = h + decalage(g);
    x -= i; y -= j;
    function p(a, b) { return g.v[((j + b) * NX + i + a) * g.n + k]; }
    return ((p(0, 0) * (1 - x) + p(1, 0) * x) * (1 - y) + (p(0, 1) * (1 - x) + p(1, 1) * x) * y) / 10;
  }
  function deux(n) { return n < 10 ? '0' + n : '' + n; }
  function heure(h) { return new Date((debut() + h * 3600) * 1000); }
  function dit(h) {
    if (h === 0) return 'Maintenant';
    var d = heure(h), a = new Date(), m = new Date(a.getFullYear(), a.getMonth(), a.getDate() + 1), j = new Date(d.getFullYear(), d.getMonth(), d.getDate());
    return (j < m ? 'Aujourd’hui' : +j === +m ? 'Demain' : ['Dimanche', 'Lundi', 'Mardi', 'Mercredi', 'Jeudi', 'Vendredi', 'Samedi'][d.getDay()]) + ' ' + d.getHours() + ' h';
  }
  function mm(v) { return String(Math.round(v * 10) / 10).replace('.', ',') + ' mm'; }

  /* ---------- dessin ---------- */
  function ech() { return cv.clientWidth / 7.4 * Math.pow(2, vue.z); }
  var ETIRE = 1.2;   /* un degré de latitude est plus long qu'un degré de longitude, à 33° nord */
  function X(lon) { return cv.clientWidth / 2 + (lon - vue.lon) * ech(); }
  function Y(lat) { return cv.clientHeight / 2 - (lat - vue.lat) * ech() * ETIRE; }
  function lonDe(x) { return vue.lon + (x - cv.clientWidth / 2) / ech(); }
  function latDe(y) { return vue.lat - (y - cv.clientHeight / 2) / ech() / ETIRE; }
  function borner() {
    vue.z = Math.max(-0.75, Math.min(2.5, vue.z));
    vue.lon = Math.max(LON0 + 1, Math.min(LON0 + (NX - 1) * PAS - 0.5, vue.lon)); vue.lat = Math.max(LAT0 - (NY - 1) * PAS + 0.5, Math.min(LAT0 - 0.8, vue.lat));
  }
  var TEINTES = [[0.1, 168, 212, 255, 120], [0.5, 120, 184, 255, 165], [2, 62, 130, 240, 200], [5, 28, 78, 205, 220], [10, 24, 34, 140, 235]];
  function teinte(v) {
    if (v < 0.05) return null;
    var a = TEINTES[0], i;
    if (v <= a[0]) return [a[1], a[2], a[3], a[4] * (v - 0.05) / 0.05];
    for (i = 1; i < TEINTES.length; i++) if (v < TEINTES[i][0]) { var b = TEINTES[i], c = TEINTES[i - 1], f = (v - c[0]) / (b[0] - c[0]); return [1, 2, 3, 4].map(function (k) { return c[k] + (b[k] - c[k]) * f; }); }
    return TEINTES[TEINTES.length - 1].slice(1);
  }
  var prevu = false, voile = document.createElement('canvas');
  function dessiner() { if (!prevu) { prevu = true; requestAnimationFrame(function () { prevu = false; peindre(); }); } }
  function peindre() {
    if (!cv || !cv.isConnected) return;
    var W = cv.clientWidth, H = cv.clientHeight, k = Math.min(3, window.devicePixelRatio || 1), g = lire();
    if (!W) return;
    if (cv.width !== Math.round(W * k) || cv.height !== Math.round(H * k)) { cv.width = Math.round(W * k); cv.height = Math.round(H * k); }
    var x = cv.getContext('2d'); x.setTransform(k, 0, 0, k, 0, 0);
    x.fillStyle = '#bcd9ee'; x.fillRect(0, 0, W, H);
    x.fillStyle = '#f3efe4'; x.strokeStyle = '#8fa9b8'; x.lineWidth = 1; x.lineJoin = 'round';
    COTE.forEach(function (r) { x.beginPath(); r.forEach(function (p, i) { x[i ? 'lineTo' : 'moveTo'](X(p[0]), Y(p[1])); }); x.closePath(); x.fill(); x.stroke(); });
    if (g && restant(g) > 0) {
      var pas = 4, w = Math.ceil(W / pas), h = Math.ceil(H / pas), hr = Math.min(quand, restant(g) - 1);
      voile.width = w; voile.height = h;
      var y = voile.getContext('2d'), im = y.createImageData(w, h), E = LON0 + (NX - 1) * PAS, S = LAT0 - (NY - 1) * PAS;
      for (var j = 0; j < h; j++) for (var i = 0; i < w; i++) {
        var lo = lonDe(i * pas), la = latDe(j * pas);
        if (lo < LON0 || lo > E || la > LAT0 || la < S) continue;
        var c = teinte(valeur(g, hr, lo, la)); if (!c) continue;
        var n = (j * w + i) * 4; im.data[n] = c[0]; im.data[n + 1] = c[1]; im.data[n + 2] = c[2]; im.data[n + 3] = c[3];
      }
      y.putImageData(im, 0, 0); x.imageSmoothingEnabled = true; x.imageSmoothingQuality = 'high'; x.drawImage(voile, 0, 0, w * pas, h * pas);
    }
    /* Villes : les plus utiles d'abord, une ville qui en gênerait une autre n'est pas écrite. */
    x.font = '700 12px -apple-system, sans-serif'; x.textBaseline = 'middle'; var pris = [[W - 60, H - 112, W, H], [0, H - 58, 138, H]];   /* place des boutons et de la légende */
    VILLES.forEach(function (v) {
      var a = X(v[1]), b = Y(v[2]), l = x.measureText(v[0]).width; if (a < 4 || a > W - 4 || b < 8 || b > H - 8) return;
      /* Le nom à droite du point, sinon à gauche, sinon dessous, sinon dessus. */
      var pl = [[a + 9, b], [a - 9 - l, b], [a - l / 2, b + 14], [a - l / 2, b - 14]].filter(function (t) {
        return t[0] > 3 && t[0] + l < W - 3 && !pris.some(function (q) { return t[0] - 2 < q[2] && t[0] + l + 2 > q[0] && t[1] - 7 < q[3] && t[1] + 7 > q[1]; });
      })[0];
      if (!pl || pris.some(function (q) { return a > q[0] && a < q[2] && b > q[1] && b < q[3]; })) return;
      pris.push([pl[0] - 2, pl[1] - 7, pl[0] + l + 2, pl[1] + 7], [a - 4, b - 4, a + 4, b + 4]); x.fillStyle = '#23405a'; x.beginPath(); x.arc(a, b, 3, 0, 7); x.fill();
      x.lineWidth = 3; x.strokeStyle = 'rgba(255,255,255,.9)'; x.strokeText(v[0], pl[0], pl[1]); x.fillStyle = '#16324a'; x.fillText(v[0], pl[0], pl[1]);
    });
    var cx = X(choix.lon), cy = Y(choix.lat); x.beginPath(); x.arc(cx, cy, 6.5, 0, 7); x.fillStyle = '#d3222a'; x.fill(); x.lineWidth = 2.5; x.strokeStyle = '#fff'; x.stroke();
  }
  /* ---------- textes sous la carte ---------- */
  function q(s) { return el && el.querySelector(s); }
  function phrase(s) {
    var a = -1, b;
    for (var i = quand; i < s.length; i++) if (s[i] >= 0.1) { a = i; break; }
    if (a < 0) return quand ? 'Plus de pluie prévue après.' : 'Pas de pluie prévue sur ' + s.length + ' heures.';
    for (b = a; b + 1 < s.length && s[b + 1] >= 0.1; b++) { /* fin de l'averse */ }
    var de = a === 0 ? 'Pluie en cours' : a === quand ? 'Pluie à cette heure' : 'Pluie dès ' + dit(a).toLowerCase(), tot = 0; for (i = a; i <= b; i++) tot += s[i];
    return de + (b === s.length - 1 ? '' : ', jusqu’à ' + dit(b + 1).toLowerCase()) + ' (' + mm(tot) + (a === quand && a ? ' encore).' : ' en tout).');
  }
  function textes() {
    if (!el || !el.isConnected) return;
    var g = lire(), n = g ? restant(g) : 0, info = q('.cp-info'), f = q('.cp-f'), cu = q('.cp-t input');
    if (quand > Math.max(0, n - 1)) quand = Math.max(0, n - 1);
    var ok = n > 0; f.hidden = !ok; q('.cp-t').hidden = !ok; q('.cp-l').hidden = !ok;
    info.hidden = ok && !erreur; q('.cp-re').hidden = !erreur || enCours;
    q('.cp-info span').textContent = enCours ? 'Je cherche la pluie…' : erreur ? (ok ? 'Pas de mise à jour pour le moment. Carte de ' + deux(new Date(g.at).getHours()) + ' h ' + deux(new Date(g.at).getMinutes()) + '.' : 'Prévision indisponible pour le moment.') : 'Je cherche la pluie…';
    if (!ok) return;
    cu.max = n - 1; cu.value = quand; cu.setAttribute('aria-valuetext', dit(quand)); q('.cp-h').textContent = dit(quand);
    var s = []; for (var i = 0; i < n; i++) s.push(valeur(g, i, choix.lon, choix.lat));
    q('.cp-n').textContent = choix.nom + ' · ' + dit(quand).toLowerCase(); q('.cp-v').textContent = s[quand] < 0.05 ? 'Pas de pluie' : mm(Math.max(0.1, s[quand])) + '/h';
    var mx = Math.max.apply(null, s.concat([2]));
    q('.cp-b').innerHTML = s.map(function (v, i) { return '<i style="height:' + (v < 0.05 ? 3 : Math.round(5 + 39 * v / mx)) + 'px" class="' + (v < 0.05 ? 'sec' : '') + (i === quand ? ' on' : '') + '"></i>'; }).join('');
    q('.cp-p').textContent = phrase(s);
  }
  function tout() { textes(); dessiner(); }
  function arreter() { if (lecture) clearInterval(lecture); lecture = null; var b = q('.cp-j'); if (b) { b.textContent = '▶'; b.setAttribute('aria-label', 'Faire défiler les heures'); } }
  function jouer() {
    if (lecture) return arreter();
    var g = lire(); if (!g) return;
    if (quand >= restant(g) - 1) quand = 0;
    var b = q('.cp-j'); b.textContent = '❚❚'; b.setAttribute('aria-label', 'Arrêter');
    lecture = setInterval(function () { var g = lire(); if (!cv || !cv.isConnected || document.hidden || !g || quand >= restant(g) - 1) return arreter(); quand++; tout(); }, 350);
  }
  function toucher(x, y) {
    var lo = lonDe(x), la = latDe(y), pres = null, dm = 24;   /* une ville à moins de 24 points d'écran */
    if (lo < LON0 || lo > LON0 + (NX - 1) * PAS || la > LAT0 || la < LAT0 - (NY - 1) * PAS) return;
    VILLES.forEach(function (v) { var d = Math.hypot(X(v[1]) - x, Y(v[2]) - y); if (d < dm) { dm = d; pres = v; } });
    choix = pres ? { nom: pres[0], lon: pres[1], lat: pres[2] } : { nom: 'Point touché', lon: lo, lat: la }; tout();
  }
  function zoomer(f, x, y) {
    x = x == null ? cv.clientWidth / 2 : x; y = y == null ? cv.clientHeight / 2 : y;
    var lo = lonDe(x), la = latDe(y); vue.z += f; vue.z = Math.max(-0.75, Math.min(2.5, vue.z));
    vue.lon += lo - lonDe(x); vue.lat += la - latDe(y); borner(); dessiner();
  }
  function gestes() {
    var doigts = {}, depart = null, bouge = false, plusieurs = false;
    function pos(e) { var r = cv.getBoundingClientRect(); return { x: e.clientX - r.left, y: e.clientY - r.top }; }
    function l() { return Object.keys(doigts).map(function (k) { return doigts[k]; }); }
    cv.addEventListener('pointerdown', function (e) { if (!l().length) { bouge = plusieurs = false; } doigts[e.pointerId] = pos(e); depart = pos(e); if (l().length > 1) plusieurs = true; try { cv.setPointerCapture(e.pointerId); } catch (x) { /* doigt déjà levé */ } });
    cv.addEventListener('pointermove', function (e) {
      var a = doigts[e.pointerId]; if (!a) return;
      var b = pos(e), t = l();
      if (t.length === 1) {
        if (!bouge && Math.hypot(b.x - depart.x, b.y - depart.y) < 8) return;
        bouge = true; vue.lon -= (b.x - a.x) / ech(); vue.lat += (b.y - a.y) / ech() / ETIRE; doigts[e.pointerId] = b; borner(); dessiner();
      } else if (t.length === 2) {
        var o = t[0] === a ? t[1] : t[0], d0 = Math.hypot(a.x - o.x, a.y - o.y), d1 = Math.hypot(b.x - o.x, b.y - o.y);
        doigts[e.pointerId] = b; if (d0 > 10 && d1 > 10) zoomer(Math.log(d1 / d0) / Math.LN2, (b.x + o.x) / 2, (b.y + o.y) / 2);
      }
    });
    function fin(e) { if (!doigts[e.pointerId]) return; delete doigts[e.pointerId]; if (e.type === 'pointerup' && !bouge && !plusieurs) { var p = pos(e); toucher(p.x, p.y); } }
    cv.addEventListener('pointerup', fin); cv.addEventListener('pointercancel', fin);
    /* Safari : sans cela, pincer la carte zoome toute la page. */
    ['touchmove', 'gesturestart'].forEach(function (n) { cv.addEventListener(n, function (e) { if (e.cancelable) e.preventDefault(); }, { passive: false }); });
    cv.addEventListener('wheel', function (e) { e.preventDefault(); var p = pos(e); zoomer(-e.deltaY / 400, p.x, p.y); }, { passive: false });
  }
  function html() {
    return '<div id="pluie-carte"><div class="cp"><canvas role="img" aria-label="Carte de la pluie au Maroc"></canvas><div class="cp-z"><button aria-label="Agrandir">+</button><button aria-label="Réduire">−</button></div>' +
      '<div class="cp-l" hidden><i></i><span>faible</span><span>forte</span></div><div class="cp-info" role="status"><span></span><button class="cp-re" hidden>Réessayer</button></div></div>' +
      '<div class="cp-t" hidden><button class="cp-j" aria-label="Faire défiler les heures">▶</button><div><b class="cp-h"></b><input type="range" min="0" max="47" step="1" value="0" aria-label="Heure"></div></div>' +
      '<div class="cp-f" hidden><b class="cp-n"></b><strong class="cp-v"></strong><div class="cp-b" aria-hidden="true"></div><small class="cp-p"></small></div></div>';
  }
  function monter() {
    var e = document.getElementById('pluie-carte'); if (!e) return;
    if (e !== el) {
      arreter(); el = e; cv = e.querySelector('canvas'); gestes();
      var z = e.querySelectorAll('.cp-z button'); z[0].addEventListener('click', function () { zoomer(0.6); }); z[1].addEventListener('click', function () { zoomer(-0.6); });
      q('.cp-j').addEventListener('click', jouer); q('.cp-re').addEventListener('click', function () { charger(true); });
      q('.cp-t input').addEventListener('input', function () { arreter(); quand = Number(this.value); tout(); });
    }
    charger(false); tout();
  }
  window.addEventListener('resize', dessiner);
  /* Retour dans l'app sur cet écran : la carte se remet à l'heure et se met à jour si elle a plus d'une heure. */
  document.addEventListener('visibilitychange', function () { if (!document.hidden && cv && cv.isConnected) { charger(false); tout(); } });
  window.addEventListener('online', function () { if (cv && cv.isConnected) charger(true); });
  return { html: html, monter: monter };
})();
