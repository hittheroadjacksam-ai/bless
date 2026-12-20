/* BLESS mc-37 – synchro de la musique et des récitations entre appareils (PC <-> iPhone), via le facteur.
   Même accès que les portefeuilles (mot de passe donné une fois dans Réglages). Rien de personnel n'est envoyé :
   le fichier son, son titre, artiste, album, pochette. Un même fichier n'est jamais gardé deux fois (empreinte SHA-256). */
var Synchro = (function () {
  'use strict';
  var PART = 20 * 1048576, MAX_FICHIER = 300 * 1048576;
  var etat = { phase: 'repos', texte: '', fait: 0, total: 0, at: 0 }, enCours = false, ecouteur = null;

  function dire(phase, texte, fait, total) {
    etat = { phase: phase, texte: texte, fait: fait || 0, total: total || 0, at: phase === 'ok' ? Date.now() : etat.at };
    if (ecouteur) ecouteur(etat);
  }
  function q(base, acc, chemin, extra) {
    return base + chemin + '?id=' + encodeURIComponent(acc.id) + '&cle=' + encodeURIComponent(acc.cle) + (extra || '');
  }
  function attendre(ms) { return new Promise(function (r) { setTimeout(r, ms); }); }
  /* 3 essais, de plus en plus espacés ; une erreur « plein » ou « quota » ne se réessaie pas. */
  function essayer(f, n) {
    return f().catch(function (e) {
      if (n >= 2 || (e && e.definitif)) throw e;
      return attendre(1500 * (n + 1) + Math.random() * 800).then(function () { return essayer(f, n + 1); });
    });
  }
  function verifier(r) {
    if (r.ok) return r;
    return r.json().catch(function () { return {}; }).then(function (j) {
      var e = new Error(j.err || ('http ' + r.status));
      e.definitif = r.status === 403 || r.status === 507 || r.status === 429 || r.status === 413;
      e.code = j.err || r.status;
      throw e;
    });
  }
  function hex(buf) { return Array.prototype.map.call(new Uint8Array(buf), function (b) { return ('0' + b.toString(16)).slice(-2); }).join(''); }
  function empreinte(blob) { return blob.arrayBuffer().then(function (b) { return crypto.subtle.digest('SHA-256', b); }).then(hex); }
  function enDataURL(blob) {
    return new Promise(function (oui) { if (!blob) return oui(null); var f = new FileReader(); f.onload = function () { oui(f.result); }; f.onerror = function () { oui(null); }; f.readAsDataURL(blob); });
  }

  /* o = { base, acc, sons (liste de l'app), lire(id), garder(id, blob), pochette(id) -> Blob|null, poserPochette(id, blob),
           ajouter(fiche) -> id, retirer(id), album(id) -> nom|'' , sauver() } */
  function lancer(o) {
    if (enCours) return Promise.resolve(etat);
    if (!o.acc || !o.base) { dire('off', 'Relie d’abord cet appareil (Réglages > Mes portefeuilles sur ce téléphone).'); return Promise.resolve(etat); }
    if (!navigator.onLine) { dire('erreur', 'Pas d’internet : synchro au prochain retour du réseau.'); return Promise.resolve(etat); }
    enCours = true; dire('attente', 'Synchro : lecture de la bibliothèque…');
    var distant = {}, morts = {}, envois = [], recus = [], trop = 0;
    return essayer(function () { return fetch(q(o.base, o.acc, 'sons/liste')).then(verifier).then(function (r) { return r.json(); }); }, 0).then(function (r) {
      if (!r || !Array.isArray(r.sons)) { var er = new Error('route'); er.code = 'route'; er.definitif = true; throw er; }
      r.sons.forEach(function (x) { if (x.x) morts[x.h] = x.d; else distant[x.h] = x; });
      /* 1. empreinte des fichiers locaux qui n'en ont pas encore (une seule fois par fichier) */
      var sans = o.sons.filter(function (x) { return !x.h && !x.trop; });
      return sans.reduce(function (ch, x, i) {
        return ch.then(function () {
          dire('attente', 'Synchro : préparation ' + (i + 1) + '/' + sans.length + '…', i, sans.length);
          return o.lire(x.id).then(function (b) {
            if (!b) return;
            if (b.size > MAX_FICHIER) { x.trop = 1; return; }
            return empreinte(b).then(function (h) { x.h = h; });
          }).catch(function () {});
        });
      }, Promise.resolve()).then(function () { o.sauver(); });
    }).then(function () {
      /* 2. retirés sur un autre appareil : retirés ici aussi (sauf s'ils ont été importés ici après) */
      o.sons.filter(function (x) { return x.h && morts[x.h] && (x.ajout || 0) < morts[x.h]; }).forEach(function (x) { o.retirer(x.id); });
      var locaux = {};
      o.sons.forEach(function (x) { if (x.h) locaux[x.h] = x; });
      envois = o.sons.filter(function (x) { return x.h && !distant[x.h] && !(morts[x.h] && (x.ajout || 0) < morts[x.h]); });
      recus = Object.keys(distant).filter(function (h) { return !locaux[h]; }).map(function (h) { return distant[h]; });
      trop = o.sons.filter(function (x) { return x.trop; }).length;
      return envois.reduce(function (ch, x, i) { return ch.then(function () { return envoyer(o, x, i, envois.length); }); }, Promise.resolve());
    }).then(function () {
      return recus.reduce(function (ch, d, i) { return ch.then(function () { return recevoir(o, d, i, recus.length); }); }, Promise.resolve());
    }).then(function () {
      enCours = false;
      var n = o.sons.filter(function (x) { return x.h; }).length;
      dire('ok', 'Synchro à jour · ' + n + ' fichier' + (n > 1 ? 's' : '') + (envois.length ? ' · ' + envois.length + ' envoyé' + (envois.length > 1 ? 's' : '') : '') + (recus.length ? ' · ' + recus.length + ' reçu' + (recus.length > 1 ? 's' : '') : '') + (trop ? ' · ' + trop + ' trop gros (plus de 300 Mo), restés ici' : '') + '.');
      return etat;
    }).catch(function (e) {
      enCours = false;
      var c = e && e.code;
      dire('erreur', c === 'acces' || c === 403 ? 'Synchro refusée : relie cet appareil avec ton mot de passe (Réglages).' :
        c === 'plein' ? 'Synchro arrêtée : l’espace gratuit (1 Go) est plein. Retire des morceaux pour continuer.' :
        c === 'quota' ? 'Synchro en pause jusqu’à demain (limite gratuite du jour atteinte). Rien n’est perdu.' :
        c === 404 || c === 'route' ? 'La synchro n’est pas encore active sur le facteur.' :
        'Synchro interrompue (réseau). Elle reprendra où elle s’est arrêtée.');
      return etat;
    });
  }

  function envoyer(o, x, i, n) {
    return o.lire(x.id).then(function (b) {
      if (!b) return;
      var parts = Math.ceil(b.size / PART), lbl = 'Envoi ' + (i + 1) + '/' + n + ' : ' + x.nom;
      var ch = Promise.resolve();
      for (var k = 0; k < parts; k++) (function (k) {
        ch = ch.then(function () {
          dire('envoi', lbl + (parts > 1 ? ' (' + (k + 1) + '/' + parts + ')' : ''), i, n);
          return essayer(function () {
            return fetch(q(o.base, o.acc, 'sons/part', '&h=' + x.h + '&i=' + k + '&o=' + b.size), { method: 'PUT', body: b.slice(k * PART, (k + 1) * PART) }).then(verifier);
          }, 0);
        });
      })(k);
      return ch.then(function () { return o.pochette(x.id); }).then(enDataURL).then(function (poch) {
        var corps = { h: x.h, o: b.size, t: x.titre || x.nom, a: x.artiste || '', al: o.album(x.id) || x.albumTag || '', n: x.nomFichier || '', ty: b.type || '', g: x.genre, du: x.duree || 0, s: x.sourate || 0 };
        if (poch) corps.pochette = poch;
        return essayer(function () {
          return fetch(q(o.base, o.acc, 'sons/fin', '&h=' + x.h), { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(corps) }).then(verifier);
        }, 0);
      });
    });
  }

  function recevoir(o, d, i, n) {
    var bouts = [], lbl = 'Réception ' + (i + 1) + '/' + n + ' : ' + (d.t || d.n || 'morceau');
    var ch = Promise.resolve();
    for (var k = 0; k < (d.p || 1); k++) (function (k) {
      ch = ch.then(function () {
        dire('reception', lbl + (d.p > 1 ? ' (' + (k + 1) + '/' + d.p + ')' : ''), i, n);
        return essayer(function () { return fetch(q(o.base, o.acc, 'sons/part', '&h=' + d.h + '&i=' + k)).then(verifier).then(function (r) { return r.blob(); }); }, 0).then(function (b) { bouts.push(b); });
      });
    })(k);
    return ch.then(function () {
      var blob = new Blob(bouts, { type: d.ty || 'audio/mpeg' });
      if (blob.size !== d.o) throw new Error('taille');
      var id = 'son' + Date.now().toString(36) + Math.random().toString(36).slice(2, 7);
      return o.garder(id, blob).then(function () {
        o.ajouter({ id: id, genre: d.g === 'coran' ? 'coran' : 'musique', nom: d.t || d.n || 'Sans titre', titre: d.t || undefined, artiste: d.a || undefined, albumTag: d.al || undefined,
          nomFichier: d.n || '', taille: d.o, duree: d.du || 0, ajout: Date.now(), h: d.h, sourate: d.s || undefined }, d.al || '');
        if (!d.c) return;
        return fetch(q(o.base, o.acc, 'sons/pochette', '&h=' + d.h)).then(verifier).then(function (r) { return r.text(); })
          .then(function (u) { return fetch(u); }).then(function (r) { return r.blob(); }).then(function (pb) { return o.poserPochette(id, pb); }).catch(function () {});
      });
    });
  }

  /* Retirer partout : efface sur le facteur, les autres appareils le retireront à leur prochaine synchro. */
  function retirerPartout(base, acc, h) {
    if (!base || !acc || !h) return Promise.resolve();
    return fetch(q(base, acc, 'sons', '&h=' + h), { method: 'DELETE' }).then(verifier).catch(function () {});
  }

  return { lancer: lancer, retirerPartout: retirerPartout, etat: function () { return etat; }, enCours: function () { return enCours; }, ecouter: function (f) { ecouteur = f; } };
})();
