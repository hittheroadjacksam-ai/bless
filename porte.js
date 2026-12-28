/* Porte d'entrée (mc-13).
   Dans Safari (app pas encore sur l'écran d'accueil), on demande un code une seule fois.
   L'app ouverte depuis son icône ne demande JAMAIS de code.
   Le code n'est pas écrit ici : seulement son empreinte (SHA-256), en MAJUSCULES, sans espaces. Le dépôt est public,
   donc c'est un verrou pour décourager, pas une vraie sécurité. */
(function () {
  'use strict';
  var EMPREINTE = 'e985ca02c762acb80c077b330c9eb4f594744aa825d28764d6a708403c1f5fc3';
  var RETENU = 'bless-porte-ok';
  var SCRIPTS = ['logic.js', 'data.js', 'adhan.js', 'priere.js', 'live.js', 'pdf.js', 'sons.js', 'radio.js', 'synchro.js', 'voix-catalogue.js', 'voix.js', 'livres.js', 'videos.js', 'versets.js', 'paroles.js', 'tajwid.js', 'apprendre-data.js', 'apprendre-ar.js', 'apprendre.js', 'app.js'];

  function installee() {
    return navigator.standalone === true || !!(window.matchMedia && matchMedia('(display-mode: standalone)').matches);
  }
  function dejaOuvert() { try { return localStorage.getItem(RETENU) === EMPREINTE; } catch (e) { return false; } }
  function retenir() { try { localStorage.setItem(RETENU, EMPREINTE); } catch (e) { /* mode privé : on redemandera */ } }

  function lancerApp() {
    var p = document.getElementById('porte'); if (p) p.remove();
    document.getElementById('racine').hidden = false;
    SCRIPTS.forEach(function (f) { var s = document.createElement('script'); s.src = f; s.async = false; document.body.appendChild(s); });
  }

  if (installee() || dejaOuvert()) { lancerApp(); return; }

  function empreinte(t) {
    return crypto.subtle.digest('SHA-256', new TextEncoder().encode(t)).then(function (b) {
      return Array.prototype.map.call(new Uint8Array(b), function (x) { return ('0' + x.toString(16)).slice(-2); }).join('');
    });
  }

  document.getElementById('racine').hidden = true;
  var style = document.createElement('style');
  style.textContent =
    '#porte{min-height:100vh;box-sizing:border-box;padding:max(40px,env(safe-area-inset-top)) 24px 40px;display:flex;flex-direction:column;align-items:center;gap:16px;text-align:center}' +
    '#porte img{width:84px;height:84px;border-radius:20px}' +
    '#porte h1{margin:0;font-size:26px}#porte p{margin:0;font-size:17px;line-height:1.45;max-width:340px}' +
    '#porte input{width:220px;min-height:52px;font-size:24px;text-align:center;letter-spacing:4px;border-radius:14px;border:1.5px solid var(--bord,#9bb);background:var(--fond,#fff);color:var(--texte,#123)}' +
    '#porte button{min-height:52px;min-width:220px;border:0;border-radius:16px;background:var(--bleu,#1D5FD1);color:#fff;font-size:19px;font-weight:700}' +
    '#porte button:disabled{opacity:.5}#porte .err{color:var(--rouge,#C62828);font-weight:600;min-height:22px}' +
    '#porte ol{text-align:left;font-size:17px;line-height:1.6;margin:0;padding-left:24px;max-width:340px}';
  document.head.appendChild(style);

  var porte = document.createElement('div');
  porte.id = 'porte';
  porte.innerHTML =
    '<img src="img/icone-180.png" alt="">' +
    '<h1>BLESS</h1>' +
    '<p>Entre le code pour installer l’app.<br>On ne te le demandera qu’une fois.</p>' +
    '<form><input id="porte-code" type="password" autocomplete="off" autocapitalize="off" spellcheck="false" aria-label="Code">' +
    '<p class="err" role="alert"></p><button type="submit">Valider</button></form>';
  document.body.insertBefore(porte, document.body.firstChild);

  var form = porte.querySelector('form'), champ = porte.querySelector('input'), err = porte.querySelector('.err'), bouton = porte.querySelector('button');
  var rates = 0;
  setTimeout(function () { champ.focus(); }, 300);

  function bienvenue() {
    retenir();
    porte.innerHTML =
      '<img src="img/icone-180.png" alt="">' +
      '<h1>Code accepté</h1>' +
      '<p>Maintenant, mets BLESS sur l’écran d’accueil :</p>' +
      '<ol><li>Touche le bouton <b>Partager</b> (le carré avec une flèche vers le haut).</li>' +
      '<li>Touche <b>Sur l’écran d’accueil</b>.</li>' +
      '<li>Touche <b>Ajouter</b>.</li></ol>' +
      '<p>Ensuite, ouvre BLESS depuis son icône. Plus aucun code ne sera demandé.</p>' +
      '<button type="button">Voir l’app ici</button>';
    porte.querySelector('button').addEventListener('click', lancerApp);
  }

  form.addEventListener('submit', function (ev) {
    ev.preventDefault();
    var t = champ.value.replace(/\s+/g, '').toUpperCase();
    if (!t) { err.textContent = 'Écris le code.'; return; }
    bouton.disabled = true;
    empreinte(t).then(function (h) {
      if (h === EMPREINTE) { bienvenue(); return; }
      rates++; champ.value = '';
      if (rates >= 5) {
        err.textContent = 'Trop d’essais. Attends 30 secondes.';
        setTimeout(function () { rates = 0; err.textContent = ''; bouton.disabled = false; champ.focus(); }, 30000);
      } else {
        err.textContent = 'Code incorrect.'; bouton.disabled = false; champ.focus();
      }
    }, function () { err.textContent = 'Ouvre le site en https dans Safari.'; bouton.disabled = false; });
  });
})();
