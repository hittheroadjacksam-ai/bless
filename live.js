/* Ce qui vient d'internet (météo, cours) et le rangement des photos ajoutées. */
window.Live = (function () {
  'use strict';

  /* ---------- météo : Open-Meteo, seule la ville est envoyée ---------- */
  var MKEY = 'mes-comprimes-v1-meteo';
  var cache = null, encours = null;
  try { cache = JSON.parse(localStorage.getItem(MKEY) || 'null'); } catch (e) { cache = null; }

  function temps(code) {
    if (code === 0) return 'Ciel clair';
    if (code <= 2) return 'Peu nuageux';
    if (code === 3) return 'Couvert';
    if (code <= 48) return 'Brouillard';
    if (code <= 57) return 'Bruine';
    if (code <= 67) return 'Pluie';
    if (code <= 77) return 'Neige';
    if (code <= 82) return 'Averses';
    if (code <= 86) return 'Averses de neige';
    return 'Orage';
  }
  function json(url) {
    return fetch(url).then(function (r) { if (!r.ok) throw new Error(r.status); return r.json(); });
  }
  function chercher(ville) {
    var base = 'https://geocoding-api.open-meteo.com/v1/search?count=1&language=fr&name=' + encodeURIComponent(ville);
    return json(base + '&countryCode=MA').then(function (a) {
      return a.results ? a : json(base);
    }).then(function (a) {
      if (!a.results) { var e = new Error('ville'); e.ville = true; throw e; }
      return a.results[0];
    });
  }
  /* La météo à montrer : rien si elle date d'un autre jour ou de plus de 3 heures. */
  function lire(ville) {
    if (!cache || cache.ville !== ville) return null;
    var age = Date.now() - cache.at;
    if (age > 3 * 3600000 || new Date(cache.at).toDateString() !== new Date().toDateString()) return null;
    return { nom: cache.nom, t: cache.t, min: cache.min, max: cache.max, temps: temps(cache.code) };
  }
  /* Rafraîchit au besoin. La promesse dit 'neuf', 'pareil', 'ville' (introuvable) ou 'panne'. */
  function rafraichir(ville) {
    if (cache && cache.ville === ville && Date.now() - cache.at < 15 * 60000 && lire(ville)) return Promise.resolve('pareil');
    if (encours) return encours;
    var lieu = cache && cache.ville === ville ? Promise.resolve({ latitude: cache.lat, longitude: cache.lon, name: cache.nom }) : chercher(ville);
    encours = lieu.then(function (l) {
      return json('https://api.open-meteo.com/v1/forecast?latitude=' + l.latitude + '&longitude=' + l.longitude +
        '&current=temperature_2m,weather_code&daily=temperature_2m_max,temperature_2m_min&timezone=auto&forecast_days=1').then(function (d) {
        cache = { ville: ville, nom: l.name, lat: l.latitude, lon: l.longitude, t: Math.round(d.current.temperature_2m), code: d.current.weather_code,
          min: Math.round(d.daily.temperature_2m_min[0]), max: Math.round(d.daily.temperature_2m_max[0]), at: Date.now() };
        try { localStorage.setItem(MKEY, JSON.stringify(cache)); } catch (e) { /* plein */ }
        return 'neuf';
      });
    }).catch(function (e) { return e && e.ville ? 'ville' : 'panne'; }).then(function (r) { encours = null; return r; });
    return encours;
  }

  /* ---------- cours : widgets TradingView, posés par-dessus la case (les déplacer les rechargerait) ---------- */
  var SYMBOLES = { masi: 'CSEMA:MASI', or: 'OANDA:XAUUSD', brent: 'TVC:UKOIL' };
  var NOMS = { masi: 'MASI · différé', or: 'Or · $ l’once', brent: 'Brent · $ baril' };
  var construit = '', tour = 0;
  function boite() { return document.getElementById('cours'); }
  function montrerUn() {
    var w = boite().children;
    for (var i = 0; i < w.length; i++) w[i].style.visibility = i === tour % w.length ? 'inherit' : 'hidden';
  }
  function construire(ids, sombre) {
    var cle = ids.join(',') + (sombre ? '|s' : '');
    if (cle === construit) return;
    construit = cle;
    boite().textContent = '';
    ids.forEach(function (id) {
      var w = document.createElement('div'); w.className = 'widget';
      var nom = document.createElement('div'); nom.className = 'nom'; nom.textContent = NOMS[id];
      var cadre = document.createElement('div'); cadre.className = 'cadre';
      var c = document.createElement('div'); c.className = 'tradingview-widget-container';
      var dedans = document.createElement('div'); dedans.className = 'tradingview-widget-container__widget';
      var s = document.createElement('script');
      s.async = true;
      s.src = 'https://s3.tradingview.com/external-embedding/embed-widget-single-quote.js';
      s.text = JSON.stringify({ symbol: SYMBOLES[id], width: 200, colorTheme: sombre ? 'dark' : 'light', isTransparent: true, locale: 'fr' });
      c.appendChild(dedans); c.appendChild(s); cadre.appendChild(c); w.appendChild(nom); w.appendChild(cadre); boite().appendChild(w);
    });
    montrerUn();
  }
  /* slot : la case vide de l'écran affiché (ou null) ; ids : les cours à montrer. */
  function placer(slot, ids) {
    var b = boite();
    if (!ids.length) { construit = ''; b.textContent = ''; }
    if (!slot || !ids.length) { b.style.visibility = 'hidden'; return; }
    construire(ids, window.matchMedia('(prefers-color-scheme: dark)').matches);
    var r = slot.getBoundingClientRect(), base = b.parentNode.getBoundingClientRect();
    b.style.left = (r.left - base.left) + 'px';
    b.style.top = (r.top - base.top) + 'px';
    b.style.width = r.width + 'px';
    b.style.height = r.height + 'px';
    b.style.visibility = 'visible';
  }
  function tourner() { tour++; if (boite().children.length) montrerUn(); }

  /* ---------- photos ajoutées : gardées sur l'iPhone ---------- */
  function ouvrir() {
    return new Promise(function (oui, non) {
      var r = indexedDB.open('mes-comprimes', 1);
      r.onupgradeneeded = function () { r.result.createObjectStore('photos', { autoIncrement: true }); };
      r.onsuccess = function () { oui(r.result); };
      r.onerror = function () { non(r.error); };
    });
  }
  function photos() {
    return ouvrir().then(function (db) {
      return new Promise(function (oui, non) {
        var r = db.transaction('photos').objectStore('photos').getAll();
        r.onsuccess = function () { oui(r.result.map(function (b) { return URL.createObjectURL(b); })); };
        r.onerror = function () { non(r.error); };
      });
    });
  }
  function ajouterPhoto(blob) {
    return ouvrir().then(function (db) {
      return new Promise(function (oui, non) {
        var t = db.transaction('photos', 'readwrite');
        t.objectStore('photos').add(blob);
        t.oncomplete = function () { oui(URL.createObjectURL(blob)); };
        t.onerror = t.onabort = function () { non(t.error); };
      });
    });
  }
  /* Réduit une image de la galerie avant de la garder. */
  function reduire(file) {
    return new Promise(function (oui, non) {
      var url = URL.createObjectURL(file), img = new Image();
      img.onload = function () {
        var k = Math.min(1, 900 / img.width, 1600 / img.height), c = document.createElement('canvas');
        c.width = Math.round(img.width * k); c.height = Math.round(img.height * k);
        c.getContext('2d').drawImage(img, 0, 0, c.width, c.height);
        URL.revokeObjectURL(url);
        c.toBlob(function (b) { if (b) oui(b); else non(new Error('image')); }, 'image/jpeg', 0.8);
      };
      img.onerror = function () { URL.revokeObjectURL(url); non(new Error('image')); };
      img.src = url;
    });
  }

  return { meteo: { lire: lire, rafraichir: rafraichir }, cours: { placer: placer, tourner: tourner }, photos: { toutes: photos, ajouter: ajouterPhoto, reduire: reduire } };
})();
