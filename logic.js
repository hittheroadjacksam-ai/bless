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
  function vide(state) { return !(state.meds && state.meds.length) && !(state.entries && state.entries.length); }
  /* Ajoute ou met à jour la copie du jour. Des données vides ne remplacent jamais une copie et n'en créent pas. */
  function copier(liste, state, now) {
    if (vide(state)) return liste;
    var day = dayKey(now);
    var l = liste.filter(function (c) { return c.day !== day; });
    l.push({ day: day, at: now.getTime(), meds: state.meds.length, prises: state.entries.length, data: JSON.parse(JSON.stringify(state)) });
    l.sort(function (a, b) { return a.day < b.day ? -1 : a.day > b.day ? 1 : 0; });
    return l.slice(-GARDER);
  }
  /* Si les données ont disparu : la copie la plus récente qui contient quelque chose. */
  function aRestaurer(liste, state) {
    if (!vide(state)) return null;
    for (var i = liste.length - 1; i >= 0; i--) if (liste[i].meds || liste[i].prises) return liste[i];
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
  var api = { normNom: normNom, docsTries: docsTries, docsGroupes: docsGroupes, docsFiltrer: docsFiltrer, feries: feries, ecart: ecart, vide: vide, copier: copier, aRestaurer: aRestaurer, rappelCopie: rappelCopie, annulable: annulable, SLOTS: SLOTS, stock: stock, since: since, dayKey: dayKey, placer: placer, hierSoir: hierSoir, addDays: addDays, slotOf: slotOf, doseAt: doseAt, expected: expected, entryFor: entryFor, record: record, recap: recap, rollTasks: rollTasks };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  else root.Logic = api;
})(typeof self !== 'undefined' ? self : this);
