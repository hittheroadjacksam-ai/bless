/* BLESS v2 – synchro entre appareils (PC <-> iPhone) via le facteur, sans abonnement.
   1. Données : réglages, albums, favoris radio, passages du Coran, titres/artistes. Jamais les données médicales.
      Chaque élément porte l'heure de sa dernière modification : en cas de conflit, la plus récente gagne.
   2. Musique : rien ne part tout seul. « Envoyer à mes appareils » sur un morceau ; l'autre appareil demande
      d'accepter ou de refuser, puis vérifie l'empreinte SHA-256 du fichier reçu. */
var Synchro = (function () {
  'use strict';
  var PART = 20 * 1048576, MAX_FICHIER = 300 * 1048576;
  var etat = { phase: 'repos', texte: '', at: Number(localStorage.getItem('bless-sync-at') || 0) }, enCours = false, ecouteur = null;
  var proposes = [];

  function dire(phase, texte) {
    etat = { phase: phase, texte: texte, at: phase === 'ok' ? Date.now() : etat.at };
    if (phase === 'ok') try { localStorage.setItem('bless-sync-at', String(etat.at)); } catch (e) { /* plein */ }
    if (ecouteur) ecouteur(etat);
  }
  function q(o, chemin, extra) { return o.base + chemin + '?id=' + encodeURIComponent(o.acc.id) + '&cle=' + encodeURIComponent(o.acc.cle) + (extra || ''); }
  function attendre(ms) { return new Promise(function (r) { setTimeout(r, ms); }); }
  function essayer(f, n) {
    n = n || 0;
    return f().catch(function (e) {
      if (n >= 2 || (e && e.definitif)) throw e;
      return attendre(1500 * (n + 1) + Math.random() * 800).then(function () { return essayer(f, n + 1); });
    });
  }
  function verifier(r) {
    if (r.ok) return r;
    return r.json().catch(function () { return {}; }).then(function (j) {
      var e = new Error(j.err || ('http ' + r.status));
      e.definitif = [403, 404, 413, 429, 507].indexOf(r.status) >= 0; e.code = j.err || r.status; throw e;
    });
  }
  function hex(buf) { return Array.prototype.map.call(new Uint8Array(buf), function (b) { return ('0' + b.toString(16)).slice(-2); }).join(''); }
  function empreinte(blob) { return blob.arrayBuffer().then(function (b) { return crypto.subtle.digest('SHA-256', b); }).then(hex); }
  function enDataURL(blob) { return new Promise(function (oui) { if (!blob) return oui(null); var f = new FileReader(); f.onload = function () { oui(f.result); }; f.onerror = function () { oui(null); }; f.readAsDataURL(blob); }); }
  function erreurTexte(e) {
    var c = e && e.code;
    return c === 'acces' || c === 403 ? 'Synchro refusée : relie cet appareil avec ton mot de passe (Réglages).' :
      c === 'plein' ? 'Espace gratuit (1 Go) plein : retire des morceaux envoyés pour continuer.' :
      c === 'quota' ? 'Limite gratuite du jour atteinte : la synchro reprend demain. Rien n’est perdu.' :
      c === 'integrite' ? 'Fichier refusé : son empreinte ne correspond pas (modifié pendant le transfert).' :
      c === 404 || c === 'route' ? 'La synchro n’est pas encore active sur le facteur.' :
      'Synchro interrompue (réseau). Elle reprendra à la prochaine ouverture.';
  }
  /* Empreinte des fichiers locaux qui n'en ont pas (une seule fois par fichier). */
  function empreintes(o) {
    var sans = o.sons.filter(function (x) { return !x.h && !x.trop; });
    return sans.reduce(function (ch, x) {
      return ch.then(function () {
        return o.lire(x.id).then(function (b) {
          if (!b) return;
          if (b.size > MAX_FICHIER) { x.trop = 1; return; }
          return empreinte(b).then(function (h) { x.h = h; });
        }).catch(function () {});
      });
    }, Promise.resolve()).then(function () { if (sans.length) o.sauver(); });
  }

  /* o = { base, acc, sons, lire, garder, pochette(id), poserPochette(id, blob), sauver(), elements() -> {cle:{t,v}}, appliquer(map), refuses{} } */
  function lancer(o) {
    if (enCours) return Promise.resolve(etat);
    if (!o.acc || !o.base) { dire('off', 'Relie d’abord cet appareil (Réglages > Mes portefeuilles sur ce téléphone).'); return Promise.resolve(etat); }
    if (!navigator.onLine) { dire('erreur', 'Pas d’internet : synchro au retour du réseau.'); return Promise.resolve(etat); }
    enCours = true; dire('attente', 'Synchro…');
    return empreintes(o).then(function () {
      var loc = o.elements();
      return essayer(function () {
        return fetch(q(o, 'donnees'), { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ e: loc }) }).then(verifier).then(function (r) { return r.json(); });
      });
    }).then(function (r) {
      if (!r || !r.e) { var er = new Error('route'); er.code = 'route'; er.definitif = true; throw er; }
      o.appliquer(r.e);
      return envoyerMarques(o);
    }).then(function () {
      return essayer(function () { return fetch(q(o, 'sons/liste')).then(verifier).then(function (r) { return r.json(); }); });
    }).then(function (r) {
      var locaux = {};
      o.sons.forEach(function (x) { if (x.h) locaux[x.h] = 1; });
      proposes = (r.sons || []).filter(function (d) { return !locaux[d.h] && !(o.refuses || {})[d.h]; });
      enCours = false;
      dire('ok', 'Réglages, albums, favoris à jour' + (proposes.length ? ' · ' + proposes.length + ' fichier' + (proposes.length > 1 ? 's' : '') + ' à accepter' : '') + '.');
      return etat;
    }).catch(function (e) { enCours = false; dire('erreur', erreurTexte(e)); return etat; });
  }

  /* Envoi des seuls morceaux marqués « Envoyer à mes appareils » (x.envoi = 1). */
  function envoyerMarques(o) {
    var l = o.sons.filter(function (x) { return x.envoi === 1 && x.h; });
    return l.reduce(function (ch, x, i) {
      return ch.then(function () {
        return o.lire(x.id).then(function (b) {
          if (!b) return;
          var parts = Math.ceil(b.size / PART), c2 = Promise.resolve();
          for (var k = 0; k < parts; k++) (function (k) {
            c2 = c2.then(function () {
              dire('envoi', 'Envoi ' + (i + 1) + '/' + l.length + ' : ' + x.nom + (parts > 1 ? ' (' + (k + 1) + '/' + parts + ')' : ''));
              return essayer(function () { return fetch(q(o, 'sons/part', '&h=' + x.h + '&i=' + k + '&o=' + b.size), { method: 'PUT', body: b.slice(k * PART, (k + 1) * PART) }).then(verifier); });
            });
          })(k);
          return c2.then(function () { return o.pochette(x.id); }).then(enDataURL).then(function (poch) {
            var corps = { h: x.h, o: b.size, t: x.titre || x.nom, a: x.artiste || '', al: x.albumTag || '', n: x.nomFichier || '', ty: b.type || '', g: x.genre, du: x.duree || 0, s: x.sourate || 0, src: o.appareil || '' };
            if (poch) corps.pochette = poch;
            return essayer(function () { return fetch(q(o, 'sons/fin', '&h=' + x.h), { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(corps) }).then(verifier); });
          }).then(function () { x.envoi = 2; o.sauver(); });
        });
      });
    }, Promise.resolve());
  }

  /* Accepter un fichier proposé : téléchargement, puis vérification de l'empreinte avant de le garder. */
  function accepter(o, d) {
    var bouts = [], ch = Promise.resolve();
    enCours = true;
    for (var k = 0; k < (d.p || 1); k++) (function (k) {
      ch = ch.then(function () {
        dire('reception', 'Réception : ' + (d.t || d.n || 'morceau') + (d.p > 1 ? ' (' + (k + 1) + '/' + d.p + ')' : ''));
        return essayer(function () { return fetch(q(o, 'sons/part', '&h=' + d.h + '&i=' + k)).then(verifier).then(function (r) { return r.blob(); }); }).then(function (b) { bouts.push(b); });
      });
    })(k);
    return ch.then(function () {
      var blob = new Blob(bouts, { type: d.ty || 'audio/mpeg' });
      return empreinte(blob).then(function (h) {
        if (h !== d.h || blob.size !== d.o) { var e = new Error('integrite'); e.code = 'integrite'; throw e; }
        var id = 'son' + Date.now().toString(36) + Math.random().toString(36).slice(2, 7);
        return o.garder(id, blob).then(function () {
          var x = { id: id, genre: d.g === 'coran' ? 'coran' : 'musique', nom: d.t || d.n || 'Sans titre', nomFichier: d.n || '', taille: d.o, duree: d.du || 0, ajout: Date.now(), h: d.h, envoi: 2 };
          if (d.t) x.titre = d.t; if (d.a) x.artiste = d.a; if (d.al) x.albumTag = d.al; if (d.s) x.sourate = d.s;
          o.ajouter(x);
          proposes = proposes.filter(function (y) { return y.h !== d.h; });
          if (!d.c) return;
          return fetch(q(o, 'sons/pochette', '&h=' + d.h)).then(verifier).then(function (r) { return r.text(); })
            .then(function (u) { return fetch(u); }).then(function (r) { return r.blob(); }).then(function (pb) { return o.poserPochette(id, pb); }).catch(function () {});
        });
      });
    }).then(function () { enCours = false; dire('ok', '✓ Empreinte vérifiée : « ' + (d.t || d.n) + ' » est identique au fichier envoyé.'); },
      function (e) { enCours = false; dire('erreur', erreurTexte(e)); throw e; });
  }
  function retirerPartout(o, h) {
    if (!o.base || !o.acc || !h) return Promise.resolve();
    return fetch(q(o, 'sons', '&h=' + h), { method: 'DELETE' }).then(verifier).catch(function () {});
  }
  return { lancer: lancer, accepter: accepter, retirerPartout: retirerPartout, proposes: function () { return proposes; }, oublier: function (h) { proposes = proposes.filter(function (y) { return y.h !== h; }); },
    etat: function () { return etat; }, enCours: function () { return enCours; }, ecouter: function (f) { ecouteur = f; }, empreinte: empreinte };
})();
