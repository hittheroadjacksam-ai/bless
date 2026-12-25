/* Ce qui vient d'internet (position, météo, cours) et le rangement des photos ajoutées. */
window.Live = (function () {
  'use strict';

  /* ---------- position du téléphone ---------- */
  function json(url) {
    return fetch(url).then(function (r) { if (!r.ok) throw new Error(r.status); return r.json(); });
  }
  /* Arrondie à environ 1 km : c'est tout ce qui sort du téléphone. */
  function lirePosition() {
    return new Promise(function (oui, non) {
      if (!navigator.geolocation) return non(new Error('position'));
      navigator.geolocation.getCurrentPosition(function (p) {
        oui({ lat: Math.round(p.coords.latitude * 100) / 100, lon: Math.round(p.coords.longitude * 100) / 100 });
      }, function (err) {
        var e = new Error('position'); e.refus = err.code === 1; non(e);
      }, { enableHighAccuracy: false, timeout: 15000, maximumAge: 600000 });
    });
  }
  /* Nom de la ville et pays de la position (BigDataCloud, service gratuit fait pour le navigateur). */
  function nommer(lat, lon) {
    return json('https://api.bigdatacloud.net/data/reverse-geocode-client?latitude=' + lat + '&longitude=' + lon + '&localityLanguage=fr').then(function (d) {
      return { nom: String(d.city || d.locality || d.principalSubdivision || '').slice(0, 40) || null, pays: /^[A-Z]{2}$/.test(d.countryCode) ? d.countryCode : null };
    });
  }

  /* ---------- météo : Open-Meteo ---------- */
  var MKEY = 'mes-comprimes-v1-meteo';
  var cache = null, encours = null, encoursCle = null;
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
  function lire(cle) {
    if (!cache || cache.cle !== cle) return null;
    var age = Date.now() - cache.at;
    if (age > 3 * 3600000 || new Date(cache.at).toDateString() !== new Date().toDateString()) return null;
    return { nom: cache.nom, t: cache.t, min: cache.min, max: cache.max, temps: temps(cache.code), code: cache.code, jour: cache.jour };
  }
  /* Coordonnées trouvées pour la ville demandée. */
  function trouve(cle) {
    return cache && cache.cle === cle ? { lat: cache.lat, lon: cache.lon, nom: cache.nom, pays: cache.pays } : null;
  }
  /* lieu : { cle, lat, lon, nom, pays } ou { cle, ville }. La promesse dit 'neuf', 'pareil', 'ville' (introuvable) ou 'panne'. */
  function rafraichir(lieu) {
    var cle = lieu.cle;
    if (cache && cache.cle === cle && Date.now() - cache.at < 15 * 60000 && lire(cle)) return Promise.resolve('pareil');
    if (encours && encoursCle === cle) return encours;
    var ou = lieu.lat != null ? Promise.resolve({ latitude: lieu.lat, longitude: lieu.lon, name: lieu.nom, country_code: lieu.pays }) : chercher(lieu.ville);
    encoursCle = cle;
    encours = ou.then(function (l) {
      return json('https://api.open-meteo.com/v1/forecast?latitude=' + l.latitude + '&longitude=' + l.longitude +
        '&current=temperature_2m,weather_code,is_day&daily=temperature_2m_max,temperature_2m_min&timezone=auto&forecast_days=1').then(function (d) {
        cache = { cle: cle, nom: l.name, lat: l.latitude, lon: l.longitude, pays: l.country_code || null, t: Math.round(d.current.temperature_2m), code: d.current.weather_code, jour: d.current.is_day,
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
      var r = indexedDB.open('mes-comprimes', 3);
      r.onupgradeneeded = function () {
        if (!r.result.objectStoreNames.contains('photos')) r.result.createObjectStore('photos', { autoIncrement: true });
        if (!r.result.objectStoreNames.contains('sons')) r.result.createObjectStore('sons');
        if (!r.result.objectStoreNames.contains('docs')) r.result.createObjectStore('docs');
      };
      r.onsuccess = function () { oui(r.result); };
      r.onerror = function () { non(r.error); };
    });
  }
  function photos() {
    return ouvrir().then(function (db) {
      return new Promise(function (oui, non) {
        var liste = [], r = db.transaction('photos').objectStore('photos').openCursor();
        r.onsuccess = function () {
          var c = r.result;
          if (!c) return oui(liste);
          liste.push({ cle: 'b:' + c.key, src: URL.createObjectURL(c.value) });
          c.continue();
        };
        r.onerror = function () { non(r.error); };
      });
    });
  }
  function ajouterPhoto(blob) {
    return ouvrir().then(function (db) {
      return new Promise(function (oui, non) {
        var t = db.transaction('photos', 'readwrite'), r = t.objectStore('photos').add(blob);
        t.oncomplete = function () { oui({ cle: 'b:' + r.result, src: URL.createObjectURL(blob) }); };
        t.onerror = t.onabort = function () { non(t.error); };
      });
    });
  }
  /* Pour la copie dans Fichiers : [{ cle: 'b:N', blob }]. */
  function photosBrutes() {
    return ouvrir().then(function (db) {
      return new Promise(function (oui, non) {
        var l = [], r = db.transaction('photos').objectStore('photos').openCursor();
        r.onsuccess = function () { var c = r.result; if (!c) return oui(l); l.push({ cle: 'b:' + c.key, blob: c.value }); c.continue(); };
        r.onerror = function () { non(r.error); };
      });
    });
  }
  /* Retire pour de bon une photo ajoutée (clé « b:N »). */
  function supprimerPhoto(cle) {
    var k = Number(String(cle).replace('b:', ''));
    return ouvrir().then(function (db) {
      return new Promise(function (oui, non) {
        var t = db.transaction('photos', 'readwrite'); t.objectStore('photos').delete(k);
        t.oncomplete = function () { oui(); };
        t.onerror = t.onabort = function () { non(t.error); };
      });
    });
  }
  /* L'adhan ajouté depuis l'iPhone : un seul fichier, gardé sur l'iPhone. */
  function son(blob) {
    return ouvrir().then(function (db) {
      return new Promise(function (oui, non) {
        var t = db.transaction('sons', blob === undefined ? 'readonly' : 'readwrite'), st = t.objectStore('sons');
        var r = blob === undefined ? st.get('adhan') : st.put(blob, 'adhan');
        t.oncomplete = function () { oui(blob === undefined ? (r.result ? URL.createObjectURL(r.result) : null) : URL.createObjectURL(blob)); };
        t.onerror = t.onabort = function () { non(t.error); };
      });
    });
  }
  /* Documents médicaux : une page = un fichier (photo réduite ou PDF), gardé sur l'iPhone sous une clé de texte. */
  function docsOp(mode, faire) {
    return ouvrir().then(function (db) {
      return new Promise(function (oui, non) {
        var t = db.transaction('docs', mode), r = faire(t.objectStore('docs'));
        t.oncomplete = function () { oui(r && r.result); };
        t.onerror = t.onabort = function () { non(t.error); };
      });
    });
  }
  function docAjouter(blob) {
    var cle = 'd' + Date.now().toString(36) + Math.random().toString(36).slice(2, 8);
    return docsOp('readwrite', function (st) { return st.put(blob, cle); }).then(function () { return cle; });
  }
  /* Restaurer une copie : le document reprend exactement sa clé. */
  function docRemettre(cle, blob) { return docsOp('readwrite', function (st) { return st.put(blob, cle); }); }
  function docLire(cle) { return docsOp('readonly', function (st) { return st.get(cle); }); }
  function docSupprimer(cle) { return docsOp('readwrite', function (st) { return st.delete(cle); }); }
  /* Une photo de document reste assez grande pour être lue (2200 px) ; un PDF est gardé tel quel (15 Mo au plus). */
  function docReduire(file) {
    if (file.type === 'application/pdf') return file.size <= 15 * 1048576 ? Promise.resolve(file) : Promise.reject(new Error('gros'));
    return new Promise(function (oui, non) {
      var url = URL.createObjectURL(file), img = new Image();
      img.onload = function () {
        var k = Math.min(1, 2200 / Math.max(img.width, img.height)), c = document.createElement('canvas');
        c.width = Math.round(img.width * k); c.height = Math.round(img.height * k);
        c.getContext('2d').drawImage(img, 0, 0, c.width, c.height);
        URL.revokeObjectURL(url);
        c.toBlob(function (b) { if (b) oui(b); else non(new Error('image')); }, 'image/jpeg', 0.85);
      };
      img.onerror = function () { URL.revokeObjectURL(url); non(new Error('image')); };
      img.src = url;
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

  return { position: { lire: lirePosition, nommer: nommer }, meteo: { lire: lire, trouve: trouve, rafraichir: rafraichir }, cours: { placer: placer, tourner: tourner }, photos: { toutes: photos, brutes: photosBrutes, ajouter: ajouterPhoto, reduire: reduire, supprimer: supprimerPhoto }, docs: { ajouter: docAjouter, remettre: docRemettre, lire: docLire, supprimer: docSupprimer, reduire: docReduire }, son: son };
})();
