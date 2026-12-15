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
  var api = { SLOTS: SLOTS, stock: stock, since: since, dayKey: dayKey, placer: placer, hierSoir: hierSoir, addDays: addDays, slotOf: slotOf, doseAt: doseAt, expected: expected, entryFor: entryFor, record: record, recap: recap, rollTasks: rollTasks };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  else root.Logic = api;
})(typeof self !== 'undefined' ? self : this);
