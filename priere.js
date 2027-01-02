/* Horaires de salat. Au Maroc : ceux du ministère des Habous (habous.gov.ma), ville la plus proche.
   Ailleurs : calculés avec adhan-js (Ligue islamique mondiale, 18° / 17°). */
window.Priere = (function () {
  'use strict';
  var NOMS = ['Fajr', 'Dhuhr', 'Asr', 'Maghrib', 'Isha'];
  var KEY = 'bless-salat';
  /* [code Habous, nom, latitude, longitude] */
  var VILLES = [
    [1, 'Rabat', 34.02, -6.83], [2, 'Khémisset', 33.82, -6.07], [3, 'Tiflet', 33.89, -6.31], [4, 'Rommani', 33.53, -6.61],
    [5, 'Oulmès', 33.43, -6.00], [6, 'Bouznika', 33.79, -7.16], [7, 'Kénitra', 34.26, -6.58], [8, 'Sidi Kacem', 34.22, -5.71],
    [10, 'Sidi Slimane', 34.26, -5.93], [11, 'Souk El Arbaa', 34.68, -5.99], [13, 'Moulay Bousselham', 34.88, -6.29],
    [14, 'Tanger', 35.77, -5.80], [15, 'Tétouan', 35.57, -5.37], [16, 'Larache', 35.19, -6.16], [17, 'Asilah', 35.47, -6.03],
    [18, 'Chefchaouen', 35.17, -5.27], [19, 'Martil', 35.62, -5.28], [20, 'M’diq', 35.68, -5.32], [21, 'Ksar El Kébir', 35.00, -5.90],
    [23, 'Al Hoceïma', 35.25, -3.93], [25, 'Fnideq', 35.85, -5.36], [29, 'Ouezzane', 34.80, -5.58], [31, 'Oujda', 34.68, -1.91],
    [32, 'Berkane', 34.92, -2.32], [33, 'Figuig', 32.11, -1.23], [34, 'Bouarfa', 32.53, -1.96], [35, 'Guercif', 34.23, -3.36],
    [36, 'Jerada', 34.31, -2.16], [38, 'Taourirt', 34.41, -2.89], [39, 'Nador', 35.17, -2.93], [49, 'Saïdia', 35.08, -2.23],
    [55, 'Driouch', 34.98, -3.39], [58, 'Casablanca', 33.57, -7.59], [59, 'Mohammédia', 33.69, -7.38], [60, 'Benslimane', 33.61, -7.12],
    [61, 'Settat', 33.00, -7.62], [65, 'Berrechid', 33.27, -7.59], [66, 'El Jadida', 33.25, -8.51], [67, 'Azemmour', 33.29, -8.34],
    [68, 'Sidi Bennour', 32.65, -8.43], [70, 'Khénifra', 32.94, -5.67], [73, 'Béni Mellal', 32.34, -6.35], [74, 'Azilal', 31.96, -6.57],
    [75, 'Fquih Ben Salah', 32.50, -6.69], [76, 'Demnate', 31.73, -7.00], [78, 'Kasba Tadla', 32.60, -6.27], [79, 'Khouribga', 32.89, -6.91],
    [80, 'Oued Zem', 32.86, -6.57], [81, 'Fès', 34.03, -5.00], [82, 'Sefrou', 33.83, -4.83], [83, 'Moulay Yacoub', 34.09, -5.18],
    [84, 'Boulemane', 33.36, -4.73], [85, 'Missour', 33.05, -3.99], [86, 'Ribat El Kheir', 33.82, -4.40], [87, 'El Menzel', 33.84, -4.55],
    [88, 'Imouzzer Kandar', 33.73, -5.01], [89, 'Taza', 34.21, -4.01], [90, 'Taounate', 34.54, -4.64], [94, 'Tahla', 34.05, -4.42],
    [96, 'Karia Ba Mohamed', 34.37, -5.21], [97, 'Ketama', 34.92, -4.57], [99, 'Meknès', 33.89, -5.55], [100, 'Ifrane', 33.53, -5.11],
    [101, 'El Hajeb', 33.69, -5.37], [103, 'Azrou', 33.44, -5.22], [104, 'Marrakech', 31.63, -8.00], [105, 'El Kelâa des Sraghna', 32.05, -7.41],
    [106, 'Essaouira', 31.51, -9.77], [107, 'Chichaoua', 31.54, -8.76], [108, 'Benguerir', 32.23, -7.95], [111, 'Safi', 32.30, -9.24],
    [113, 'Youssoufia', 32.25, -8.53], [117, 'Agadir', 30.43, -9.60], [118, 'Taroudant', 30.47, -8.88], [119, 'Tiznit', 29.70, -9.73],
    [121, 'Taliouine', 30.53, -7.92], [122, 'Tafraout', 29.72, -8.97], [123, 'Tata', 29.75, -7.97], [127, 'Oulad Teima', 30.39, -9.21],
    [128, 'Errachidia', 31.93, -4.42], [129, 'Rissani', 31.28, -4.27], [130, 'Erfoud', 31.43, -4.23], [133, 'Imilchil', 32.15, -5.63],
    [134, 'Tinjdad', 31.51, -5.03], [135, 'Rich', 32.26, -4.50], [136, 'Midelt', 32.68, -4.74], [137, 'Zagora', 30.33, -5.84],
    [138, 'Ouarzazate', 30.92, -6.91], [139, 'Tinghir', 31.51, -5.53], [141, 'Kalaat M’Gouna', 31.24, -6.13], [142, 'Agdz', 30.70, -6.45],
    [143, 'Boumalne Dadès', 31.37, -5.99], [148, 'Sidi Ifni', 29.38, -10.17], [149, 'Guelmim', 28.99, -10.06], [150, 'Assa', 28.61, -9.43],
    [152, 'Tan-Tan', 28.44, -11.10], [156, 'Laâyoune', 27.15, -13.20], [157, 'Es-Semara', 26.74, -11.67], [158, 'Boujdour', 26.13, -14.48],
    [159, 'Tarfaya', 27.94, -12.92], [165, 'Dakhla', 23.68, -15.96]
  ];

  function pad(n) { return String(n).padStart(2, '0'); }
  function km(a, b, c, d) {
    var r = Math.PI / 180, x = (d - b) * r * Math.cos((a + c) * r / 2), y = (c - a) * r;
    return Math.sqrt(x * x + y * y) * 6371;
  }
  function proche(lat, lon) {
    var m = null;
    VILLES.forEach(function (v) {
      var d = km(lat, lon, v[2], v[3]);
      if (!m || d < m.km) m = { code: v[0], nom: v[1], km: d };
    });
    return m;
  }
  /* Le pays donné par la localisation fait foi ; sans lui, un rectangle qui s'arrête au détroit. */
  function auMaroc(lieu) {
    if (lieu.pays) return lieu.pays === 'MA' || lieu.pays === 'EH';
    return lieu.lat >= 20.7 && lieu.lat <= 35.95 && lieu.lon >= -17.2 && lieu.lon <= -1.0 && proche(lieu.lat, lieu.lon).km < 100;
  }

  /* ---------- calcul ---------- */
  function calcul(lieu, date, maroc) {
    var A = window.adhan, c = new A.Coordinates(lieu.lat, lieu.lon), p;
    if (maroc) {
      p = A.CalculationMethod.Other();
      p.fajrAngle = 19; p.ishaAngle = 17;
      p.adjustments.sunrise = -3; p.adjustments.dhuhr = 5; p.adjustments.maghrib = 5;
    } else p = A.CalculationMethod.MuslimWorldLeague();
    p.highLatitudeRule = A.HighLatitudeRule.recommended(c);
    var t = new A.PrayerTimes(c, date, p);
    var h = [t.fajr, t.dhuhr, t.asr, t.maghrib, t.isha];
    return h.some(function (x) { return isNaN(x); }) ? null : h;
  }

  /* ---------- horaires officiels, gardés sur le téléphone mois par mois ---------- */
  var cache = {};
  try { cache = JSON.parse(localStorage.getItem(KEY) || '{}') || {}; } catch (e) { cache = {}; }
  function cle(code, d) { return code + '-' + d.getFullYear() + '-' + pad(d.getMonth() + 1); }
  function officiel(code, date) {
    var mois = cache[cle(code, date)], j = mois && mois[date.getDate() - 1];
    if (!j) return null;
    /* colonnes : Fajr, Chorouq, Dhuhr, Asr, Maghrib, Isha, à l'heure du Maroc (GMT) */
    return [0, 2, 3, 4, 5].map(function (i) {
      var p = j[i].split(':');
      return new Date(Date.UTC(date.getFullYear(), date.getMonth(), date.getDate(), Number(p[0]), Number(p[1])));
    });
  }
  function valide(x, annee, mois) {
    return !!x && x.annee === annee && x.mois === mois && x.fuseau === 'GMT' && Array.isArray(x.h) && x.h.length >= 28 && x.h.length <= 31 &&
      x.h.every(function (j) { return Array.isArray(j) && j.length === 6 && j.every(function (v) { return /^\d\d:\d\d$/.test(v); }); });
  }
  /* Le fichier du ministère est un script : il est lu dans un cadre isolé, qui ne voit rien de l'app
     et ne peut que renvoyer les horaires de la ville demandée. */
  function telecharger(code, annee, mois) {
    return new Promise(function (oui, non) {
      var f = document.createElement('iframe'), attente;
      f.setAttribute('sandbox', 'allow-scripts');
      f.setAttribute('aria-hidden', 'true');
      f.style.display = 'none';
      function fini(h) {
        clearTimeout(attente);
        window.removeEventListener('message', recu);
        f.remove();
        if (h) oui(h); else non(new Error('habous'));
      }
      function recu(ev) {
        if (ev.source !== f.contentWindow) return;
        fini(valide(ev.data, annee, mois) ? ev.data.h : null);
      }
      window.addEventListener('message', recu);
      attente = setTimeout(function () { fini(null); }, 25000);
      f.srcdoc = '<script src="https://www.habous.gov.ma/data/horaires-' + annee + '-' + pad(mois) + '.js"></scr' + 'ipt>' +
        '<script>var m=(window.HORAIRES_MOIS||[])[0];var v=m&&m.villes.filter(function(x){return x.c===' + Number(code) + '})[0];' +
        'parent.postMessage(v?{annee:m.annee,mois:m.mois,fuseau:m.fuseau,h:v.h}:null,"*")</scr' + 'ipt>';
      document.body.appendChild(f);
    });
  }
  var essais = {};
  /* Va chercher ce qui manque (ce mois-ci, et le suivant en fin de mois). La promesse dit 'neuf' ou 'pareil'. */
  function charger(lieu, now) {
    if (lieu.lat == null || !auMaroc(lieu)) return Promise.resolve('pareil');
    var code = proche(lieu.lat, lieu.lon).code;
    var dates = [now];
    if (now.getDate() >= 25) dates.push(new Date(now.getFullYear(), now.getMonth() + 1, 1, 12));
    return Promise.all(dates.map(function (d) {
      var k = cle(code, d);
      if (cache[k] || Date.now() - (essais[k] || 0) < 10 * 60000) return false;
      essais[k] = Date.now();
      return telecharger(code, d.getFullYear(), d.getMonth() + 1).then(function (h) {
        cache[k] = h;
        var limite = now.getFullYear() + '-' + pad(now.getMonth() + 1);
        Object.keys(cache).forEach(function (x) { if (x.slice(x.indexOf('-') + 1) < limite) delete cache[x]; });
        try { localStorage.setItem(KEY, JSON.stringify(cache)); } catch (e) { /* plein */ }
        return true;
      }).catch(function () { return false; });
    })).then(function (r) { return r.indexOf(true) >= 0 ? 'neuf' : 'pareil'; });
  }

  /* Les 5 horaires d'un jour à cet endroit, et d'où ils viennent. */
  function jour(lieu, date) {
    if (lieu.lat == null) return null;
    var maroc = auMaroc(lieu), v = maroc ? proche(lieu.lat, lieu.lon) : null;
    var h = maroc ? officiel(v.code, date) : null;
    var source = h ? 'officiel' : (maroc ? 'secours' : 'calcul');
    if (!h) h = calcul(lieu, date, maroc);
    return h ? { h: h, source: source, ville: maroc ? v.nom : (lieu.nom || 'Ma position') } : null;
  }

  /* Lever et coucher (Maghrib) du soleil d'un jour ; sans ville connue, 7 h et 19 h. */
  function soleil(lieu, date) {
    var y = date.getFullYear(), m = date.getMonth(), j = date.getDate(), s = { lever: new Date(y, m, j, 7), coucher: new Date(y, m, j, 19) };
    if (lieu.lat == null) return s;
    var maroc = auMaroc(lieu), h = jour(lieu, date), l = maroc && (cache[cle(proche(lieu.lat, lieu.lon).code, date)] || [])[j - 1];
    if (h) s.coucher = h.h[3];
    if (l) { var p = l[1].split(':'); s.lever = new Date(Date.UTC(y, m, j, Number(p[0]), Number(p[1]))); }
    else { var A = window.adhan, t = new A.PrayerTimes(new A.Coordinates(lieu.lat, lieu.lon), date, A.CalculationMethod.MuslimWorldLeague()).sunrise; if (!isNaN(t)) s.lever = t; }
    return s;
  }
  /* { nuit, fin } : fait-il nuit, et quand cela change */
  function nuit(lieu, now) {
    var s = soleil(lieu, now);
    if (now < s.lever) return { nuit: true, fin: s.lever };
    if (now < s.coucher) return { nuit: false, fin: s.coucher };
    return { nuit: true, fin: soleil(lieu, new Date(now.getFullYear(), now.getMonth(), now.getDate() + 1, 12)).lever };
  }

  return { nuit: nuit, soleil: soleil, NOMS: NOMS, VILLES: VILLES, proche: proche, auMaroc: auMaroc, jour: jour, charger: charger };
})();
