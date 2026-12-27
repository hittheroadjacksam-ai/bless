/* Règles des prises, sans écran. Utilisées par la page et par les tests. */
(function (root) {
  'use strict';
  var SLOTS = ['matin', 'midi', 'soir'];
  function pad(n) { return String(n).padStart(2, '0'); }
  function iso(d) { return d.getFullYear() + '-' + pad(d.getMonth() + 1) + '-' + pad(d.getDate()); }
  /* La journée commence à minuit. */
  function dayKey(date) { return iso(date); }
  function addDays(key, n) {
    var p = key.split('-').map(Number);
    return iso(new Date(p[0], p[1] - 1, p[2] + n, 12));
  }
  function slotOf(date) {
    var h = date.getHours();
    if (h < 12) return 'matin';
    if (h >= 12 && h < 17) return 'midi';
    return 'soir';
  }
  /* Premier jour d'un médicament dans l'app. */
  function since(med) { return med.doses[0].from; }
  /* Dose du jour : la dernière version commencée ce jour-là ou avant. Avant l'ajout, la première
     version sert encore, pour pouvoir noter après coup la prise de la veille. */
  function doseAt(med, day, slot) {
    if (med.removed && (med.removed <= day || med.removed <= since(med))) return 0;
    var found = med.doses[0];
    med.doses.forEach(function (v) { if (v.from <= day) found = v; });
    return found[slot];
  }
  function expected(meds, day, slot) {
    return meds.filter(function (m) { return doseAt(m, day, slot) > 0; });
  }
  function entryFor(entries, medId, day, slot) {
    return entries.find(function (e) { return e.medId === medId && e.day === day && e.slot === slot; }) || null;
  }
  /* Le soir d'hier n'est pas fini pour ces médicaments : prévu et pas encore noté. */
  function hierSoir(state, day, ids, avantAjout) {
    var hier = addDays(day, -1);
    return expected(state.meds, hier, 'soir').filter(function (m) {
      return (!ids || ids.indexOf(m.id) >= 0) && (avantAjout || hier >= since(m)) && !entryFor(state.entries, m.id, hier, 'soir');
    });
  }
  /* Où compte une prise. Avant 5 h, elle va au soir d'hier s'il n'est pas noté, sinon au matin. */
  function placer(state, when, ids) {
    var day = dayKey(when);
    if (when.getHours() < 5 && hierSoir(state, day, ids, true).length) return { day: addDays(day, -1), slot: 'soir' };
    return { day: day, slot: slotOf(when) };
  }
  /* Ne modifie pas l'état : rend les prises à ajouter et les doublons. forced : case choisie, forcedDay : jour choisi. */
  function record(state, when, ids, forced, forcedDay) {
    var p = placer(state, when, ids);
    var day = forcedDay || (forced ? dayKey(when) : p.day);
    var slot = forced || p.slot;
    var added = [];
    var duplicates = [];
    expected(state.meds, day, slot).forEach(function (m) {
      if (ids.indexOf(m.id) < 0) return;
      if (entryFor(state.entries, m.id, day, slot)) { duplicates.push(m.id); return; }
      added.push({ id: m.id + '|' + day + '|' + slot, medId: m.id, day: day, slot: slot, at: when.getTime() });
    });
    return { day: day, slot: slot, added: added, duplicates: duplicates };
  }
  /* Minutes depuis 5 h, pour que 1 h du matin vienne après 23 h. */
  function since5(ms) {
    var d = new Date(ms);
    return (d.getHours() * 60 + d.getMinutes() - 300 + 1440) % 1440;
  }
  function clock(min) {
    var t = (Math.round(min) + 300) % 1440;
    return pad(Math.floor(t / 60)) + ':' + pad(t % 60);
  }
  function recap(state, medId, nDays, now) {
    var med = state.meds.find(function (m) { return m.id === medId; });
    var today = dayKey(now);
    var days = [];
    var taken = 0;
    var total = 0;
    var times = { matin: [], midi: [], soir: [] };
    for (var i = nDays; i >= 1; i--) {
      var day = addDays(today, -i);
      if (!med || !state.firstDay || day < state.firstDay) continue;
      var row = { day: day, matin: null, midi: null, soir: null };
      SLOTS.forEach(function (slot) {
        var e = entryFor(state.entries, medId, day, slot);
        var due = doseAt(med, day, slot) > 0 && (day >= since(med) || !!e);
        if (due) total++;
        if (e) {
          if (due) taken++;
          times[slot].push(since5(e.at));
        }
        row[slot] = e ? true : (due ? false : null);
      });
      days.push(row);
    }
    var slots = {};
    SLOTS.forEach(function (slot) {
      var t = times[slot];
      slots[slot] = t.length ? {
        avg: clock(t.reduce(function (a, b) { return a + b; }, 0) / t.length),
        min: clock(Math.min.apply(null, t)),
        max: clock(Math.max.apply(null, t))
      } : null;
    });
    return { taken: taken, expected: total, slots: slots, days: days };
  }
  /* Les tâches faites un jour passé disparaissent. */
  function rollTasks(tasks, today) {
    return tasks.filter(function (t) { return !t.done || t.done >= today; });
  }
  /* Comprimés qui restent dans la boîte, et pour combien de jours. */
  function stock(state, med, now) {
    if (!med.stock) return null;
    var pris = state.entries.reduce(function (n, e) {
      return n + (e.medId === med.id && e.at >= med.stock.at ? doseAt(med, e.day, e.slot) : 0);
    }, 0);
    var reste = Math.max(0, med.stock.n - pris), jour = dayKey(now);
    var parJour = SLOTS.reduce(function (n, s) { return n + doseAt(med, jour, s); }, 0);
    return { reste: reste, jours: parJour ? Math.floor(reste / parJour) : null };
  }
  /* ---- copies de sécurité : une par jour, les 14 dernières ---- */
  var GARDER = 14;
  function nbAnalyses(state) { return state.bio && Array.isArray(state.bio.analyses) ? state.bio.analyses.length : 0; }
  function vide(state) { return !(state.meds && state.meds.length) && !(state.entries && state.entries.length) && !nbAnalyses(state); }
  /* Ajoute ou met à jour la copie du jour. Des données vides ne remplacent jamais une copie et n'en créent pas. */
  function copier(liste, state, now) {
    if (vide(state)) return liste;
    var day = dayKey(now);
    var l = liste.filter(function (c) { return c.day !== day; });
    l.push({ day: day, at: now.getTime(), meds: state.meds.length, prises: state.entries.length, analyses: nbAnalyses(state), data: JSON.parse(JSON.stringify(state)) });
    l.sort(function (a, b) { return a.day < b.day ? -1 : a.day > b.day ? 1 : 0; });
    return l.slice(-GARDER);
  }
  /* Si les données ont disparu : la copie la plus récente qui contient quelque chose. */
  function aRestaurer(liste, state) {
    if (!vide(state)) return null;
    for (var i = liste.length - 1; i >= 0; i--) if (liste[i].meds || liste[i].prises || liste[i].analyses) return liste[i];
    return null;
  }
  /* Nombre de jours sans copie dans Fichiers, s'il est temps de la rappeler (7 jours, ou plus tard si « plus tard »). */
  function rappelCopie(state, now) {
    var ref = state.sauve && state.sauve.at ? state.sauve.at : (state.firstDay ? new Date(state.firstDay + 'T00:00:00').getTime() : null);
    if (ref === null || vide(state)) return null;
    var jours = Math.floor((now.getTime() - ref) / 86400000);
    if (jours < 7 || (state.sauve && state.sauve.plus && now.getTime() < state.sauve.plus)) return null;
    return jours;
  }
  /* Annuler la dernière prise reste proposé 10 minutes, tant que ces prises existent. */
  function annulable(state, now) {
    var ids = state.lastPress || [];
    if (!ids.length || now.getTime() - (state.lastPressAt || 0) > 10 * 60000) return false;
    return state.entries.some(function (e) { return ids.indexOf(e.id) >= 0; });
  }
  /* ---- jours fériés du Maroc ----
     Dates fixes : fixées par décret, donc confirmées. Les fêtes religieuses (Aïds, Mawlid, nouvel an hégirien)
     dépendent de l'observation de la lune : elles ne figurent que si on les passe dans `confirmes`
     (paires [AAAA-MM-JJ, nom]) après l'annonce officielle du ministère des Habous. */
  var FERIES_FIXES = [[1, 1, 'Nouvel an'], [1, 11, 'Manifeste de l’indépendance'], [1, 14, 'Nouvel an amazigh'], [5, 1, 'Fête du Travail'],
    [7, 30, 'Fête du Trône'], [8, 14, 'Oued Eddahab'], [8, 20, 'Révolution du Roi et du Peuple'], [8, 21, 'Fête de la Jeunesse'],
    [11, 6, 'Marche verte'], [11, 18, 'Fête de l’Indépendance']];
  function ecart(a, b) {
    var p = a.split('-').map(Number), q = b.split('-').map(Number);
    return Math.round((Date.UTC(q[0], q[1] - 1, q[2]) - Date.UTC(p[0], p[1] - 1, p[2])) / 86400000);
  }
  /* Les jours fériés confirmés de `day` à `day` + `jours` : [{ day, nom, dans }], dans l'ordre. */
  function feries(day, jours, confirmes) {
    var an = Number(day.slice(0, 4)), tous = [];
    [an, an + 1].forEach(function (y) {
      FERIES_FIXES.forEach(function (f) { tous.push({ day: y + '-' + pad(f[0]) + '-' + pad(f[1]), nom: f[2] }); });
    });
    (confirmes || []).forEach(function (c) { tous.push({ day: c[0], nom: c[1] }); });
    return tous.map(function (f) { return { day: f.day, nom: f.nom, dans: ecart(day, f.day) }; })
      .filter(function (f) { return f.dans >= 0 && f.dans <= jours; })
      .sort(function (a, b) { return a.dans - b.dans; });
  }
  /* ---- Bourse de Casablanca : fermée le week-end et les jours fériés ---- */
  function bourseFermee(day, confirmes) {
    var j = new Date(day + 'T12:00:00Z').getUTCDay(), f = feries(day, 0, confirmes)[0];
    return f ? f.nom : (j === 0 || j === 6) ? 'week-end' : null;
  }
  /* La séance suivante (sens = 1) ou précédente (sens = -1), sans compter `day`. */
  function seanceVoisine(day, sens, confirmes) {
    for (var i = 1; i < 30; i++) { var k = addDays(day, sens * i); if (!bourseFermee(k, confirmes)) return k; }
    return addDays(day, sens);
  }
  /* ---- rappel de prise oubliée ----
     r = { on, matin, midi, soir ('HH:MM'), deux (minutes, 0 = pas de deuxième) }, meds = médicaments en cours.
     Rend les créneaux qui ne sont pas entièrement notés, d'hier à J+6 : { day, slot, t, deux, reste, prevus }. */
  var RAPPELS = { on: true, matin: '10:00', midi: '14:30', soir: '22:30', deux: 60 };
  function rappelsPrises(state, meds, r, now) {
    var out = [], j = dayKey(now);
    if (!r || !r.on) return out;
    for (var k = -1; k < 7; k++) SLOTS.forEach(function (s) {
      var day = addDays(j, k), prevus = expected(meds, day, s);
      var reste = prevus.filter(function (m) { return !entryFor(state.entries, m.id, day, s); });
      if (!reste.length || (state.firstDay && day < state.firstDay)) return;
      var d = day.split('-').map(Number), h = String(r[s] || RAPPELS[s]).split(':').map(Number);
      var t = new Date(d[0], d[1] - 1, d[2], h[0], h[1]).getTime();
      out.push({ day: day, slot: s, t: t, deux: r.deux ? t + r.deux * 60000 : null, reste: reste.length, prevus: prevus.length });
    });
    return out;
  }
  /* ---- documents médicaux : tri, regroupement, filtre ---- */
  function normNom(t) { return String(t || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/\s+/g, ' ').trim().toLowerCase(); }
  /* Du plus récent au plus ancien (à date égale, le dernier ajouté d'abord). */
  function docsTries(docs) {
    return docs.slice().sort(function (a, b) { return a.date < b.date ? 1 : a.date > b.date ? -1 : (b.ajoute || 0) - (a.ajoute || 0); });
  }
  /* Regroupe par nature ou par médecin, sans tenir compte des majuscules, accents et espaces en trop.
     Le nom affiché est l'écriture du document le plus récent ; '' regroupe les documents sans médecin. */
  function docsGroupes(docs, champ) {
    var m = {}, ordre = [];
    docsTries(docs).forEach(function (d) {
      var k = normNom(d[champ]);
      if (!m[k]) { m[k] = { cle: k, nom: String(d[champ] || '').trim().replace(/\s+/g, ' '), n: 0, dernier: d.date }; ordre.push(k); }
      m[k].n++;
    });
    return ordre.map(function (k) { return m[k]; });
  }
  function docsFiltrer(docs, champ, cle) {
    return docsTries(docs).filter(function (d) { return champ === 'date' ? d.date === cle : normNom(d[champ]) === cle; });
  }
  /* ---- analyses de la thyroïde ----
     Chaque analyse a sa date et seulement les valeurs réellement saisies : une case vide n'est jamais un zéro.
     Les unités et les valeurs de référence viennent du compte rendu, saisies par la personne : rien n'est fixé ici
     (les unités proposées ne sont que des suggestions). Aucune interprétation médicale. */
  var BIO = [
    { id: 'tsh', nom: 'TSH', long: 'TSH', unites: ['mUI/L', 'µUI/mL'] },
    { id: 'ft3', nom: 'T3 libre', long: 'T3 libre (FT3)', unites: ['pmol/L', 'pg/mL'] },
    { id: 'ft4', nom: 'T4 libre', long: 'T4 libre (FT4)', unites: ['pmol/L', 'ng/dL', 'ng/L'] },
    { id: 'trab', nom: 'TRAb', long: 'Anticorps anti-récepteurs de la TSH (TRAb)', unites: ['UI/L', 'U/L'] },
    { id: 'gb', nom: 'Leucocytes', long: 'Leucocytes (globules blancs, NFS)', unites: ['/mm³', 'G/L', '10³/µL'] },
    { id: 'pnn', nom: 'Neutrophiles', long: 'Neutrophiles (PNN, NFS)', unites: ['/mm³', 'G/L', '10³/µL', '%'] }
  ];
  function bioParam(id) { return BIO.filter(function (p) { return p.id === id; })[0] || null; }
  /* Lit un nombre tapé : « 0,45 », « 4 500 », « 4.5 ». Rend null si la case est vide, false si ce n'est pas un nombre. */
  function lireNombre(t) {
    var s = String(t === undefined || t === null ? '' : t).replace(/[\s  ]/g, '').replace(',', '.');
    if (s === '') return null;
    if (!/^\d+(\.\d+)?$|^\.\d+$/.test(s)) return false;
    return Number(s);
  }
  /* Deux écritures d'une même unité (même nombre, autre nom) comptent ensemble. Aucune conversion de chiffres. */
  function familleUnite(u) {
    var s = String(u || '').replace(/\s+/g, '').toLowerCase().replace('μ', 'µ').replace('mm3', 'mm³').replace('10^3', '10³').replace('10^9', '10⁹');
    var memes = { 'µui/ml': 'mui/l', 'mui/l': 'mui/l', '10³/µl': 'g/l', '10⁹/l': 'g/l', 'g/l': 'g/l', '/µl': '/mm³', '/mm³': '/mm³', 'u/l': 'ui/l', 'ui/l': 'ui/l' };
    return memes[s] || s;
  }
  /* Le formulaire devient une analyse, ou une erreur. f = { id, date, labo, note, champs: { tsh: { val, signe, u, min, max } } } */
  function bioPreparer(f, aujourdhui) {
    if (!/^\d{4}-\d{2}-\d{2}$/.test(f.date || '')) return { erreur: 'Choisis la date de l’analyse.' };
    if (aujourdhui && f.date > aujourdhui) return { erreur: 'Cette date n’est pas encore passée.' };
    var valeurs = {}, n = 0, erreur = null;
    BIO.forEach(function (p) {
      var c = (f.champs || {})[p.id] || {};
      if (erreur) return;
      var v = lireNombre(c.val), mn = lireNombre(c.min), mx = lireNombre(c.max);
      if (v === false) { erreur = p.nom + ' : ce n’est pas un nombre.'; return; }
      if (mn === false || mx === false) { erreur = p.nom + ' : valeur de référence illisible.'; return; }
      if (v === null) return;   /* vide : ce paramètre n'a pas été mesuré, on ne garde rien */
      if (mn !== null && mx !== null && mn > mx) { erreur = p.nom + ' : le minimum de référence dépasse le maximum.'; return; }
      var x = { v: v, u: String(c.u || '').trim().slice(0, 20) };
      if (c.signe === '<' || c.signe === '>') x.signe = c.signe;
      if (mn !== null) x.min = mn;
      if (mx !== null) x.max = mx;
      valeurs[p.id] = x; n++;
    });
    if (erreur) return { erreur: erreur };
    if (!n) return { erreur: 'Écris au moins un résultat (les autres peuvent rester vides).' };
    return { analyse: { id: f.id || null, date: f.date, labo: String(f.labo || '').trim().slice(0, 60), note: String(f.note || '').trim().slice(0, 120), valeurs: valeurs } };
  }
  /* Ajoute une nouvelle analyse, ou remplace celle qui a le même identifiant (modification). Les autres ne bougent jamais. */
  function bioEnregistrer(liste, a, id, now) {
    var l = (liste || []).slice(), i = a.id ? l.findIndex(function (x) { return x.id === a.id; }) : -1;
    var neuf = Object.assign({}, a, { id: a.id || id, ajoute: i >= 0 ? l[i].ajoute : now });
    if (i >= 0) l[i] = neuf; else l.push(neuf);
    return l;
  }
  /* Du plus ancien au plus récent (à date égale, l'ordre d'ajout). */
  function bioTriees(liste) {
    return (liste || []).slice().sort(function (a, b) { return a.date < b.date ? -1 : a.date > b.date ? 1 : (a.ajoute || 0) - (b.ajoute || 0); });
  }
  /* Toutes les valeurs saisies d'un paramètre, dans l'ordre des dates. Les analyses sans ce paramètre sont ignorées. */
  function bioSerie(liste, id) {
    return bioTriees(liste).filter(function (a) { return a.valeurs && a.valeurs[id] && typeof a.valeurs[id].v === 'number'; })
      .map(function (a) { var x = a.valeurs[id]; return { date: a.date, analyse: a.id, v: x.v, signe: x.signe || '', u: x.u || '', min: x.min === undefined ? null : x.min, max: x.max === undefined ? null : x.max }; });
  }
  /* Ce qu'on dessine : seulement les valeurs saisies, dans l'unité de la plus récente. Les autres unités sont mises à part. */
  function bioCourbe(liste, id) {
    var s = bioSerie(liste, id);
    if (!s.length) return { unite: '', points: [], autres: [], ref: null };
    var u = s[s.length - 1].u, f = familleUnite(u);
    var points = s.filter(function (x) { return familleUnite(x.u) === f; }), autres = s.filter(function (x) { return familleUnite(x.u) !== f; });
    var ref = null;
    for (var i = points.length - 1; i >= 0; i--) if (points[i].min !== null || points[i].max !== null) { ref = { min: points[i].min, max: points[i].max, date: points[i].date }; break; }
    points.forEach(function (p, k) {
      var av = points[k - 1];
      p.ecart = av && !p.signe && !av.signe ? Math.round((p.v - av.v) * 1000) / 1000 : null;
    });
    return { unite: u, points: points, autres: autres, ref: ref };
  }
  /* Hors des valeurs de référence saisies pour cette analyse : '↑', '↓' ou ''. Simple comparaison, pas un avis. */
  function bioHors(x) {
    if (!x) return '';
    /* « < 0,01 » sous un minimum de 0,27 est forcément en dessous ; sinon, avec un signe, on ne sait pas. */
    if (x.signe === '<') return x.min !== null && x.min !== undefined && x.v <= x.min ? '↓' : '';
    if (x.signe === '>') return x.max !== null && x.max !== undefined && x.v >= x.max ? '↑' : '';
    if (x.max !== null && x.max !== undefined && x.v > x.max) return '↑';
    if (x.min !== null && x.min !== undefined && x.v < x.min) return '↓';
    return '';
  }
  /* Deux analyses côte à côte : une ligne par paramètre mesuré au moins une fois. */
  function bioComparer(a, b) {
    return BIO.map(function (p) {
      var x = a && a.valeurs[p.id] || null, y = b && b.valeurs[p.id] || null;
      if (!x && !y) return null;
      var ecart = x && y && !x.signe && !y.signe && familleUnite(x.u) === familleUnite(y.u) ? Math.round((y.v - x.v) * 1000) / 1000 : null;
      return { id: p.id, nom: p.nom, a: x, b: y, ecart: ecart };
    }).filter(Boolean);
  }
  /* Le traitement : changements de dose (comprimés par jour) venant du médicament de BLESS et des doses passées saisies.
     À date égale, BLESS l'emporte. Les répétitions de la même dose sont retirées.
     Une période (mc-73) a une date de fin : le lendemain la dose est inconnue (null), sauf si une autre dose prend la suite. */
  function bioDoses(meds, medId, manuels) {
    var l = (manuels || []).filter(function (d) { return !d.fin || !d.medId || d.medId === medId; })
      .map(function (d, i) { return { date: d.date, parJour: d.parJour, note: d.note || '', source: 'manuel', id: d.id, fin: d.fin || null, matin: d.matin, midi: d.midi, soir: d.soir, medId: d.medId || null, o: i }; });
    var m = (meds || []).filter(function (x) { return x.id === medId; })[0];
    if (m) {
      m.doses.forEach(function (v, i) { l.push({ date: v.from, parJour: (v.matin || 0) + (v.midi || 0) + (v.soir || 0), note: '', source: 'bless', o: 1000 + i }); });
      if (m.removed) l.push({ date: m.removed, parJour: 0, note: 'retiré de BLESS', source: 'bless', o: 2000 });
    }
    l.filter(function (x) { return x.fin; }).forEach(function (p) {
      var apres = addDays(p.fin, 1);
      if (!l.some(function (x) { return x !== p && x.date > p.date && x.date <= apres; })) l.push({ date: apres, parJour: null, note: '', source: 'manuel', o: -1 });
    });
    l.sort(function (a, b) { return a.date < b.date ? -1 : a.date > b.date ? 1 : (a.source === b.source ? a.o - b.o : a.source === 'manuel' ? -1 : 1); });
    var r = [];
    l.forEach(function (x) {
      if (r.length && r[r.length - 1].date === x.date) r.pop();
      if (!r.length || r[r.length - 1].parJour !== x.parJour || x.note || x.fin || r[r.length - 1].fin) r.push(x);
    });
    return r;
  }
  /* Vérifie une période saisie : { periode } ou { erreur }. f = { du, au, matin, midi, soir, note } (textes) ; m = le médicament suivi, ou null.
     Une période ne recouvre jamais une autre période, ni les jours que BLESS suit déjà. */
  function periodePreparer(f, manuels, m, aujourdhui) {
    var d = /^\d{4}-\d{2}-\d{2}$/;
    if (!d.test(f.du || '') || !d.test(f.au || '')) return { erreur: 'Choisis la date de début et la date de fin.' };
    if (f.du > f.au) return { erreur: 'La date de début est après la date de fin.' };
    if (f.au > aujourdhui) return { erreur: 'La date de fin n’est pas encore passée.' };
    var n = SLOTS.map(function (s) { return lireNombre(f[s]); });
    if (n.every(function (x) { return x === null; })) return { erreur: 'Écris les comprimés : matin, midi ou soir (0 partout pour un arrêt).' };
    if (n.some(function (x) { return x === false || x > 10; })) return { erreur: 'Le nombre de comprimés n’est pas lisible.' };
    if (m && f.au >= since(m) && !(m.removed && f.du >= m.removed)) return { erreur: 'bless' };
    var autre = (manuels || []).filter(function (x) { return x.fin && (!x.medId || !m || x.medId === m.id) && x.date <= f.au && x.fin >= f.du; })[0];
    if (autre) return { erreur: 'chevauche', autre: autre };
    return { periode: { date: f.du, fin: f.au, matin: n[0] || 0, midi: n[1] || 0, soir: n[2] || 0, parJour: (n[0] || 0) + (n[1] || 0) + (n[2] || 0),
      note: String(f.note || '').trim().slice(0, 60), medId: m ? m.id : null } };
  }
  /* L'heure moyenne des prises réellement notées pour ce médicament à ce moment : { heure, n }, ou null s'il n'y en a pas.
     Le soir et le midi se comptent depuis 5 h (1 h du matin vient après 23 h), le matin depuis minuit. */
  function heureMoyenne(entries, medId, slot) {
    var t = (entries || []).filter(function (e) { return e.medId === medId && e.slot === slot; }).map(function (e) {
      var d = new Date(e.at); return slot === 'matin' ? d.getHours() * 60 + d.getMinutes() : since5(e.at);
    });
    if (!t.length) return null;
    var m = t.reduce(function (a, b) { return a + b; }, 0) / t.length;
    return { heure: clock(slot === 'matin' ? m + 1140 : m), n: t.length };
  }
  /* La dose ce jour-là, ou null si on ne la connaît pas. */
  function doseLe(changes, day) {
    var d = null;
    (changes || []).forEach(function (c) { if (c.date <= day) d = c.parJour; });
    return d;
  }
  /* Le médicament de BLESS qui ressemble à Dimazole, s'il y en a un. */
  function bioMedDefaut(meds) {
    var l = (meds || []).filter(function (m) { return /dimazol|thiamazol|methimazol|carbimazol/.test(normNom(m.name)); });
    return l.length ? (l.filter(function (m) { return !m.removed; })[0] || l[0]).id : null;
  }
  function bioVide() { return { analyses: [], traitement: [], unites: {}, medId: null, nom: '' }; }
  /* Une ancienne sauvegarde sans analyses, ou abîmée, reçoit des listes vides : rien d'autre ne change. */
  function bioNormaliser(b) {
    var v = bioVide();
    if (!b || typeof b !== 'object') return v;
    return { analyses: Array.isArray(b.analyses) ? b.analyses.filter(function (a) { return a && a.date && a.valeurs; }) : [],
      traitement: Array.isArray(b.traitement) ? b.traitement.filter(function (d) { return d && d.date && typeof d.parJour === 'number'; }) : [],
      unites: b.unites && typeof b.unites === 'object' ? b.unites : {}, medId: b.medId === undefined ? null : b.medId, nom: typeof b.nom === 'string' ? b.nom : '' };
  }
  /* ---------- mc-80 : cours (MASI, or, Brent) ---------- */
  function coursBon(x) { return !!(x && typeof x.v === 'number' && isFinite(x.v) && x.v > 0 && (x.pct == null || (typeof x.pct === 'number' && isFinite(x.pct)))); }
  /* La nouvelle réponse remplace l'ancienne, sauf pour un cours manquant ou faux : l'ancien reste, marqué « cache ». Rien de bon : null. */
  function coursFusion(avant, neuf, now) {
    var r = { at: neuf && neuf.at, _recu: now }, bon = 0;
    ['masi', 'or', 'brent'].forEach(function (id) {
      var n = neuf && neuf[id], a = avant && avant[id];
      if (coursBon(n)) { r[id] = n; bon++; } else if (coursBon(a)) r[id] = Object.assign({}, a, { cache: true });
    });
    return bon ? r : null;
  }
  /* '' = bon ; 'ferme' = dernière clôture ; 'vieux' = ancienne donnée. */
  function coursEtat(id, x, now, seance, coupe) {
    var t = (x && x.t) || 0, d = new Date(now), j = d.getUTCDay(), h = d.getUTCHours();
    var ferme = (x && x.ferme) || (id === 'masi' ? !seance : j === 6 || (j === 0 && h < 23) || (j === 5 && h >= 22));
    if (coupe) return 'vieux';
    if (ferme && !(x && x.cache)) return 'ferme';
    return !t || (x && (x.cache || x.panne || x.ancien)) || now - t > 30 * 60000 ? 'vieux' : '';
  }
  function coursSource(x) {
    if (!x || !x.src) return '';
    var type = { comptant: 'prix au comptant', cfd: 'cours continu (CFD)', terme: 'contrat à terme' }[x.type];
    return (x.src === 'Bourse' ? 'Bourse de Casablanca' : x.src) + (type ? ' · ' + type : '') + (typeof x.differe === 'number' ? ' · différé ' + x.differe + ' min' : '');
  }
  var api = { coursFusion: coursFusion, coursEtat: coursEtat, coursSource: coursSource, BIO: BIO, bioParam: bioParam, lireNombre: lireNombre, familleUnite: familleUnite, bioPreparer: bioPreparer, bioEnregistrer: bioEnregistrer, bioTriees: bioTriees,
    bioSerie: bioSerie, bioCourbe: bioCourbe, bioHors: bioHors, bioComparer: bioComparer, bioDoses: bioDoses, doseLe: doseLe, periodePreparer: periodePreparer, heureMoyenne: heureMoyenne, bioMedDefaut: bioMedDefaut, bioVide: bioVide, bioNormaliser: bioNormaliser,
    bourseFermee: bourseFermee, seanceVoisine: seanceVoisine, RAPPELS: RAPPELS, rappelsPrises: rappelsPrises, normNom: normNom, docsTries: docsTries, docsGroupes: docsGroupes, docsFiltrer: docsFiltrer, feries: feries, ecart: ecart, vide: vide, copier: copier, aRestaurer: aRestaurer, rappelCopie: rappelCopie, annulable: annulable, SLOTS: SLOTS, stock: stock, since: since, dayKey: dayKey, placer: placer, hierSoir: hierSoir, addDays: addDays, slotOf: slotOf, doseAt: doseAt, expected: expected, entryFor: entryFor, record: record, recap: recap, rollTasks: rollTasks };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  else root.Logic = api;
})(typeof self !== 'undefined' ? self : this);
