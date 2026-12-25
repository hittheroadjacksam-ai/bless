/* Apprendre à lire en tartil (écran Coran, onglet « Apprendre »), en Hafs ou en Warsh.
   Les leçons, les repères par mot et le texte Warsh sont dans apprendre-data.js. Le texte Hafs vient de coran/coran.json.
   Le son des récitants est lu sur everyayah.com, jamais copié. L'enregistrement reste dans la mémoire vive et
   s'efface en quittant la leçon ; il n'est envoyé pour vérifier les mots que si on appuie sur le bouton. */
var Tartil = (function () {
  'use strict';
  var D = typeof TARTIL_DATA === 'undefined' ? null : TARTIL_DATA, A = null, S = null, el = null, P = null, tic = 0, R = null, micro = 0;
  var SON = 'https://everyayah.com/data/', MAX = 27;
  /* n : numérotation des fichiers. Yassin Al-Jazaery dit la basmala au début du verset 1 : on commence après (en secondes). */
  var RECIT = {
    abdul: { nom: 'Abdul Basit', d: 'warsh/warsh_Abdul_Basit_128kbps/', n: 'warsh' },
    dosary: { nom: 'Ibrahim Al-Dosary', d: 'warsh/warsh_ibrahim_aldosary_128kbps/', n: 'hafs' },
    yassin: { nom: 'Yassin Al-Jazaery', d: 'warsh/warsh_yassin_al_jazaery_64kbps/', n: 'hafs', saut: { 93: 4.3, 97: 4.4, 108: 4.4, 110: 3.1, 112: 3.1, 113: 4.6 } }
  };
  var ETAPES = ['Écouter', 'Avec lui', 'Seul', 'Comparer'], VITESSES = [0.5, 0.75, 1], FOIS = [1, 3, 5], ERREUR_SON = 'Le son ne vient pas. Vérifie internet, puis appuie encore sur Écouter.';

  function T() {
    var t = A.state.tartil; if (!t || typeof t !== 'object') t = A.state.tartil = {};
    if (t.l !== 'warsh') t.l = 'hafs';
    ['f', 'r'].forEach(function (k) { if (!t[k]) t[k] = {}; });
    ['hafs', 'warsh'].forEach(function (l) { if (!Array.isArray(t.f[l])) t.f[l] = []; if (!t.r[l]) t.r[l] = {}; });
    if (!RECIT[t.rec]) t.rec = 'abdul';
    if (VITESSES.indexOf(t.v) < 0) t.v = 0.75;
    if (FOIS.indexOf(t.n) < 0) t.n = 3;
    return t;
  }
  function esc(x) { return A.esc(x); }
  function b(cl, arg, txt, plus) { return '<button class="' + cl + '" data-act="tartil" data-arg="' + arg + '"' + (plus || '') + '>' + txt + '</button>'; }
  function lecon(l, id) { return D[l].filter(function (x) { return x.id === id; })[0]; }
  function unite() { return lecon(S.l, S.id).v[S.i]; }
  function texteHafs(r) { return A.coran()[r[0] - 1][3][r[1] - 1]; }
  function motsDe(l, u) { return (l === 'warsh' ? u.w.map(function (r) { return D.texteWarsh[r.join(':')]; }).join(' ') : texteHafs(u.v)[0]).split(' '); }
  function repere(l, u) {
    var r = l === 'warsh' ? u.w : [u.v], s = r[0][0], a = r[0][1], z = r[r.length - 1][1];
    return A.coran()[s - 1][1] + ' · ' + (a === z ? 'verset ' + a : 'versets ' + a + ' et ' + z);
  }
  function f3(n) { return ('00' + n).slice(-3); }
  /* Les fichiers son d'un verset : [{ url, de }] */
  function sources(l, u) {
    if (l === 'hafs') return [{ url: SON + 'Husary_Muallim_128kbps/' + f3(u.v[0]) + f3(u.v[1]) + '.mp3', de: 0 }];
    var q = RECIT[T().rec];
    return (q.n === 'warsh' ? u.w : [u.h]).map(function (r) { return { url: SON + q.d + f3(r[0]) + f3(r[1]) + '.mp3', de: r[1] === 1 && q.saut && q.saut[r[0]] || 0 }; });
  }
  function virgule(n) { return String(n).replace('.', ','); }
  function secondes(n) { return n < 10 ? virgule(n.toFixed(1)) + ' s' : Math.round(n) + ' s'; }

  /* ---------- le parcours ---------- */
  function duJour() {
    var t = T(), l = t.l, auj = A.today(), dues = D[l].filter(function (x) { return t.r[l][x.id] && t.r[l][x.id] <= auj; });
    return dues[0] || D[l].filter(function (x) { return t.f[l].indexOf(x.id) < 0 && !t.r[l][x.id]; })[0] || D[l].filter(function (x) { return t.f[l].indexOf(x.id) < 0; })[0] || null;
  }
  function parcours() {
    if (!D) return '<div class="boite large">Les leçons n’ont pas pu être lues. Ferme BLESS et rouvre-la.</div>';
    var t = T(), l = t.l, faits = D[l].filter(function (x) { return t.f[l].indexOf(x.id) >= 0; }).length, j = duJour(), revoir = j && t.r[l][j.id];
    return '<div class="ap-c"><div class="ap-r"><b>Ma lecture</b><div class="ap-e ap-choix" role="group" aria-label="Ma lecture">' + ['hafs', 'warsh'].map(function (x) { return b(x === l ? 'a' : '', 'lecture:' + x, x === 'hafs' ? 'Hafs' : 'Warsh', ' aria-pressed="' + (x === l) + '"'); }).join('') + '</div></div></div>' +
      (j ? '<div class="ap-c"><div class="ap-r"><small>' + (revoir ? 'À revoir' : 'Leçon du jour') + '</small><small>environ 10 min</small></div><b class="ap-titre">' + j.t + '</b>' + b('principalb ap-v', 'ouvrir:' + j.id, 'Commencer') + '</div>'
        : '<div class="ap-c"><b class="ap-titre">Parcours terminé, bravo.</b><span>Tu peux refaire n’importe quelle leçon.</span></div>') +
      b('secondaire', 'regles', l === 'hafs' ? '⭐ Les essentiels en 7 règles' : '⭐ Ce qui change en Warsh') +
      '<div class="ap-c ap-liste"><div class="ap-r"><b>Mon parcours ' + (l === 'hafs' ? 'Hafs' : 'Warsh') + '</b><small>' + faits + (faits > 1 ? ' leçons' : ' leçon') + ' sur ' + D[l].length + '</small></div><div class="ap-j"><i style="width:' + 100 * faits / D[l].length + '%"></i></div>' +
      D[l].map(function (x, i) {
        var f = t.f[l].indexOf(x.id) >= 0, r = t.r[l][x.id], c = j && j.id === x.id;
        return b('ap-l', 'ouvrir:' + x.id, '<i class="ap-n' + (f ? ' f' : c ? ' c' : '') + '">' + (f ? '✓' : i + 1) + '</i><span><b>' + x.t + '</b><small>' + x.s + '</small></span><small>' + (r ? 'à revoir' : c ? 'à faire' : '') + '</small>');
      }).join('') + '</div><small>Hafs et Warsh gardent chacun leurs progrès. Change quand tu veux.</small><small class="source-coran">Voix : everyayah.com, avec internet. Repères des mots : Collin Fair, quran-align (CC BY 4.0). Texte et police Warsh : Complexe du roi Fahd.</small>';
  }

  /* ---------- les essentiels ---------- */
  function vRegles() {
    var l = T().l;
    if (!D || !A.coran()) return A.page('Les essentiels', '', '<div class="boite large">Lecture du Coran…</div>' + A.retour());
    return A.page(l === 'hafs' ? 'Les essentiels' : 'Ce qui change en Warsh', 'Touche une règle pour l’entendre.', '<div class="ap-c ap-liste ap-regles">' + D.regles[l].map(function (r, i) {
      var m = (l === 'warsh' ? D.texteWarsh[r[2].join(':')] : texteHafs(r[2])[0]).split(' ').slice(r[3], r[3] + (r[4] > 2 ? 3 : r[4])).join(' ');
      return b('ap-l', 'regle:' + i, '<i class="ap-n">' + (i + 1) + '</i><span><b>' + r[0] + '</b><small>' + r[1] + '</small></span><span class="ap-ex"><span class="ap-ar' + (l === 'warsh' ? ' wa' : '') + '" dir="rtl" lang="ar">' + esc(m) + '</span><small>' + r[2].join(':') + '</small></span>', ' id="ap-regle-' + i + '"');
    }).join('') + '</div><div class="note" id="ap-err" hidden></div><small>' + (l === 'hafs' ? 'Règles de base de la lecture Hafs, résumées. À faire valider par un enseignant.' : 'Résumé à faire valider par un enseignant de Warsh. Les numéros de versets peuvent différer de Hafs. Voix : ' + RECIT[T().rec].nom + '.') + '</small>' + A.retour());
  }

  /* ---------- la leçon ---------- */
  function vLecon() {
    if (!S || !D) return A.page('Apprendre', '', '<div class="boite large">Choisis une leçon dans Coran, « Apprendre ».</div>' + A.retour());
    if (!A.coran()) return A.page(lecon(S.l, S.id).t, '', '<div class="boite large">Lecture du Coran…</div>' + A.retour());
    var L = lecon(S.l, S.id), u = unite();
    setTimeout(apres, 0);
    return A.page(L.t, (S.l === 'hafs' ? 'Hafs' : 'Warsh') + ' · ' + repere(S.l, u) + ' · ' + (S.i + 1) + ' sur ' + L.v.length,
      '<div class="ap-e">' + ETAPES.map(function (x, k) { return b(k === S.e ? 'a' : k < S.e ? 'f' : '', 'etape:' + k, (k < S.e ? '✓ ' : '') + x, k === S.e ? ' aria-current="step"' : ''); }).join('') + '</div>' +
      verset(L, u) + (S.e === 2 ? seul() : S.e === 3 ? comparer(L) : lecteur(u)) + A.retour());
  }
  function verset(L, u) {
    var res = S.e === 3 && S.res, w = motsDe(S.l, u), hafs = S.l === 'hafs';
    return '<div class="ap-c"><div class="ap-ar' + (hafs ? '' : ' wa') + '" id="ap-ar" dir="rtl" lang="ar">' + w.map(function (m, i) {
      var c = res ? (res[i] ? 'bon' : 'non') : u.k.indexOf(i) >= 0 ? 'k' : '';
      return '<u class="' + c + '" data-m="' + i + '"' + (hafs && S.e < 2 ? ' data-act="tartil" data-arg="mot:' + i + '"' : '') + '>' + esc(m) + '</u>';
    }).join(' ') + '</div>' + (hafs ? '<small class="ap-centre">' + esc(texteHafs(u.v)[1]) + '</small>' : '') +
      (res ? '' : '<div class="ap-leg"><span><i class="k"></i>mot de la leçon</span>' + (L.l && window.CSS && CSS.highlights ? '<span><i class="' + L.l[0] + '"></i>' + L.l[1] + '</span>' : '') + '</div>') + '</div>';
  }
  /* Couleur d'une seule lettre sans couper le mot : couper un mot arabe peut détacher ses lettres. */
  function apres() {
    if (!window.CSS || !CSS.highlights) return;
    CSS.highlights.delete('tartil');
    var z = document.getElementById('ap-ar'), L = S && lecon(S.l, S.id), c = S && S.l === 'hafs' && !(S.e === 3 && S.res) && unite().c;
    if (!z || !c) return;
    var h = new Highlight();
    c.forEach(function (x) { var n = z.querySelector('[data-m="' + x[0] + '"]'), g = document.createRange(); if (!n || !n.firstChild) return; g.setStart(n.firstChild, x[1]); g.setEnd(n.firstChild, x[1] + x[2]); h.add(g); });
    z.setAttribute('data-couleur', L.l[0]); CSS.highlights.set('tartil', h);
  }
  function lecteur(u) {
    var t = T(), hafs = S.l === 'hafs';
    return '<div class="ap-c">' + (S.e === 1 ? '<b>Lis à voix haute en même temps que lui.</b>' : '') +
      '<div class="ap-r"><span><b>' + (hafs ? 'Al-Husary' : RECIT[t.rec].nom) + '</b><small>' + (hafs ? 'récitation d’enseignement, lente' : 'récitation en Warsh') + '</small></span><small id="ap-tour">' + tour() + '</small></div>' +
      '<div class="ap-j"><i id="ap-av"></i></div>' +
      '<div class="ap-r e">' + b('secondaire', hafs ? 'cemot' : 'debut', hafs ? '↺ Ce mot' : '↺ Du début') + b('principalb ap-v', 'jouer', joue() ? '❚❚ Pause' : '▶ Écouter', ' id="ap-jouer"') + '</div>' +
      '<div class="ap-r e">' + b('puce', 'vitesse', 'Vitesse ' + virgule(t.v)) + b('puce', 'fois', t.n === 1 ? 'Une seule fois' : 'Répéter ' + t.n + ' fois') + '</div>' +
      (hafs ? '' : '<div class="ap-e">' + Object.keys(RECIT).map(function (k) { return b(k === t.rec ? 'a' : '', 'recitant:' + k, RECIT[k].nom, ' aria-pressed="' + (k === t.rec) + '"'); }).join('') + '</div>') +
      '<div class="note" id="ap-err" hidden></div></div>' +
      '<div class="ap-c"><b>À écouter</b><span>' + u.e + '</span>' + (hafs ? '<small>Touche un mot pour l’entendre seul.</small>' : '') + '</div>' +
      b('secondaire', 'etape:' + (S.e + 1), S.e ? 'Je suis prêt à lire seul' : 'Je l’ai entendu, étape suivante');
  }
  function seul() {
    var en = R && R.etat === 'on', att = R && R.etat !== 'on';
    return '<div class="ap-c ap-micro"><b>' + (en ? 'Je t’écoute. Lis le verset.' : 'À toi : lis le verset, sans aide.') + '</b><span class="ap-chrono" id="ap-chrono">' + (en ? secondes((Date.now() - R.t0) / 1000) : '') + '</span>' +
      b('principalb ' + (en ? 'ap-stop' : 'ap-v'), en ? 'stop' : 'micro', en ? '■ J’ai fini' : att ? 'Un instant…' : '🎙 Commencer', att ? ' disabled' : '') +
      (S.err ? '<div class="note">' + esc(S.err) + '</div>' : '') + '<small>L’iPhone te demandera d’utiliser le micro. L’enregistrement reste sur ton iPhone et s’efface quand tu quittes la leçon.</small></div>' +
      b('secondaire', 'etape:3', S.moi ? 'Voir mon dernier essai' : 'Passer sans enregistrer');
  }
  function onde(o) {
    if (!o) return '<span class="ap-o vide"></span>';
    return '<span class="ap-o" aria-hidden="true">' + o.map(function (x) { return '<i style="height:' + Math.max(6, Math.round(100 * x)) + '%"></i>'; }).join('') + '</span>';
  }
  function comparer(L) {
    var m = S.moi, d = S.lui, n = S.res ? S.res.filter(Boolean).length : 0, h = '';
    if (m) {
      var q = d && m.duree / d.duree;
      h = '<div class="ap-c"><div class="ap-r">' + b('puce', 'lui', '▶ Lui') + onde(d && d.onde) + '<small>' + (d ? secondes(d.duree) : '') + '</small></div><div class="ap-r">' + b('puce', 'moi', '▶ Moi') + onde(m.onde) + '<small>' + secondes(m.duree) + '</small></div>' +
        (q ? '<span>' + (q < 0.7 ? 'Tu as lu plus vite que lui. Prends ton temps.' : q > 1.5 ? 'Tu as lu plus lentement que lui.' : 'Ton rythme est proche du sien.') + '</span>' : '') +
        (S.res ? '<div class="ap-r"><span>Mots reconnus</span><b class="' + (n === S.res.length ? 'ap-bon' : 'ap-non') + '">' + n + ' sur ' + S.res.length + '</b></div>' + (n < S.res.length ? '<small>En orange : les mots que la machine n’a pas reconnus. Réécoute-les.</small>' : '')
          : A.acces() ? b('secondaire', 'verifier', S.envoi ? 'Vérification…' : 'Vérifier les mots', S.envoi ? ' disabled' : '') : '<small>Pour vérifier les mots, relie d’abord cet appareil (Réglages).</small>') +
        '<div class="note" id="ap-err"' + (S.err ? '' : ' hidden') + '>' + esc(S.err || '') + '</div>' + b('secondaire', 'refaire', '🎙 Recommencer') +
        '<small>BLESS vérifie les mots et la durée, pas les règles. Il peut se tromper. « Vérifier les mots » envoie ton enregistrement sur internet pour qu’une machine l’écoute, seulement quand tu appuies.</small></div>';
    } else h = '<div class="ap-c"><span>Tu n’as pas enregistré ta voix pour ce verset.</span>' + b('secondaire', 'refaire', '🎙 M’enregistrer') + '</div>';
    h += '<div class="ap-c"><b>À toi de juger</b>' + L.x.map(function (x, i) { return '<div class="ap-r"><span>' + x + '</span>' + b('puce' + (S.juge[i] ? ' fait' : ''), 'juge:' + i, S.juge[i] ? 'Oui ✓' : 'Pas encore', ' aria-pressed="' + !!S.juge[i] + '"') + '</div>'; }).join('') + '</div>';
    if (S.i + 1 < L.v.length) return h + b('principalb ap-v', 'suivant', 'Verset suivant');
    return h + b('principalb ap-v', 'fini', 'Leçon acquise') + b('secondaire', 'demain', 'À revoir demain');
  }

  /* ---------- le son ---------- */
  function lecteurSon() {
    if (el) return el;
    el = document.createElement('audio'); el.preload = 'auto';
    el.addEventListener('ended', function () { bout(); });
    el.addEventListener('error', function () { if (P && el.getAttribute('src')) panne(); });
    return el;
  }
  function joue() { return !!(P && !P.pause); }
  function tour() { return P && P.genre === 'verset' ? 'écoute ' + P.tour + ' sur ' + P.n : ''; }
  /* o = { genre, l: [{ url, de, a }], n, v, montre(piste, t), etat() } */
  function lancer(o) {
    arreter(); A.silence();
    P = o; P.i = 0; P.tour = 1; P.pause = false; P.pret = false;
    piste(); clearInterval(tic); tic = setInterval(suivre, 50); maj();
  }
  function piste() {
    var e = lecteurSon(), x = P.l[P.i], moi = P;
    P.pret = false;
    if (e.getAttribute('src') !== x.url) e.src = x.url;
    var aller = function () {
      if (P !== moi) return;
      e.playbackRate = P.v; if ('preservesPitch' in e) e.preservesPitch = true;
      try { if (Math.abs(e.currentTime - (x.de || 0)) > 0.02) e.currentTime = x.de || 0; } catch (z) { /* pas encore prêt */ }
      P.pret = true;
    };
    if (e.readyState >= 1) aller(); else e.addEventListener('loadedmetadata', aller, { once: true });
    demarrer();
  }
  function demarrer() {
    var moi = P, p = lecteurSon().play();
    if (p && p.catch) p.catch(function (e) { if (P === moi && !P.pause && !(e && e.name === 'AbortError')) panne(); });
  }
  function bout() {
    if (!P || P.pause) return;
    if (++P.i < P.l.length) return piste();
    P.i = 0;
    if (++P.tour <= P.n) { maj(); return piste(); }
    arreter(); maj();
  }
  function suivre() {
    if (!P || P.pause || !P.pret) return;
    var x = P.l[P.i], t = el.currentTime;
    if (x.a && t >= x.a) { el.pause(); return bout(); }
    var i = document.getElementById('ap-av');
    if (i && P.genre === 'verset') { var d = (el.duration || 0) - (x.de || 0); i.style.width = d > 0 ? Math.min(100, 100 * (P.i + (t - (x.de || 0)) / d) / P.l.length) + '%' : 0; }
    montrer(t);
  }
  /* Le mot dit (Hafs), ou tout le verset (Warsh : pas de repères par mot). */
  function montrer(t) {
    var z = document.getElementById('ap-ar'), on = -1;
    if (!z || !S) return;
    if (P && P.genre === 'moi') return;
    if (S.l === 'warsh') { z.classList.toggle('on', !!P); return; }
    if (P) { D.reperes[unite().v.join(':')].forEach(function (r, i) { if (t * 1000 >= r[0] && t * 1000 < r[1] + 10) on = i; }); if (P.mot !== undefined && on >= 0) on = Math.min(on, P.fin); }
    z.querySelectorAll('u').forEach(function (u, i) { u.classList.toggle('on', i === on); });
  }
  function arreter() {
    clearInterval(tic); tic = 0; P = null;
    if (el) el.pause();
    if (S) montrer(0);
    document.querySelectorAll('.ap-l.on').forEach(function (x) { x.classList.remove('on'); });
  }
  function maj() {
    var x = document.getElementById('ap-jouer'), y = document.getElementById('ap-tour'), i = document.getElementById('ap-av');
    if (x) x.textContent = joue() ? '❚❚ Pause' : '▶ Écouter';
    if (y) y.textContent = tour();
    if (i && !P) i.style.width = 0;
  }
  function dire(m) { var x = document.getElementById('ap-err'); if (x) { x.textContent = m || ''; x.hidden = !m; } }
  function panne() { arreter(); maj(); dire(ERREUR_SON); }
  function ecouterVerset() { var t = T(); dire(''); lancer({ genre: 'verset', l: sources(S.l, unite()), n: t.n, v: t.v }); }
  function ecouterMots(v, i, j, vit) {
    var r = D.reperes[v.join(':')]; dire('');
    lancer({ genre: 'mot', l: [{ url: sources('hafs', { v: v })[0].url, de: r[i][0] / 1000, a: r[j][1] / 1000 }], n: 1, v: vit, mot: i, fin: j });
  }

  /* ---------- la voix ---------- */
  function session(x) { try { if (navigator.audioSession) navigator.audioSession.type = x; } catch (e) { /* ancien iPhone */ } }
  function enregistrer() {
    if (R) return;
    S.err = null;
    if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia || !window.MediaRecorder) { S.err = 'Cet iPhone ne permet pas d’enregistrer ici. Lis à voix haute, puis juge toi-même.'; return A.render(); }
    arreter(); A.silence(); session('play-and-record');
    var moi = R = { etat: 'attente', no: ++micro }, s = S;
    A.render();
    navigator.mediaDevices.getUserMedia({ audio: true }).then(function (flux) {
      if (R !== moi) { flux.getTracks().forEach(function (x) { x.stop(); }); return; }
      moi.flux = flux; moi.l = []; moi.m = new MediaRecorder(flux);
      moi.m.ondataavailable = function (e) { if (e.data && e.data.size) moi.l.push(e.data); };
      moi.m.onstop = function () { var type = moi.m.mimeType, l = moi.l; couper(moi); if (S === s && !moi.annule) garder(new Blob(l, { type: type || 'audio/mp4' })); };
      moi.m.start(); moi.t0 = Date.now(); moi.etat = 'on';
      moi.tic = setInterval(function () { var c = document.getElementById('ap-chrono'), d = (Date.now() - moi.t0) / 1000; if (c) c.textContent = secondes(d); if (d >= MAX) stop(); }, 200);
      A.render();
    }).catch(function (e) {
      if (R !== moi) return;
      couper(moi);
      S.err = e && (e.name === 'NotAllowedError' || e.name === 'SecurityError') ? 'BLESS n’a pas le droit d’utiliser le micro. Appuie encore sur « Commencer », puis sur « Autoriser ».' : 'Le micro ne répond pas. Ferme les autres apps qui l’utilisent, puis recommence.';
      A.render();
    });
  }
  function couper(r) { clearInterval(r.tic); if (r.flux) r.flux.getTracks().forEach(function (x) { x.stop(); }); if (R === r) R = null; session('auto'); }
  function stop() { if (R && R.m && R.m.state !== 'inactive') { R.etat = 'fin'; clearInterval(R.tic); R.m.stop(); } }
  function annuler() { if (!R) return; var r = R; r.annule = true; if (r.m && r.m.state !== 'inactive') r.m.stop(); couper(r); }
  function oublierVoix() { if (S && S.moi) URL.revokeObjectURL(S.moi.url); if (S) { S.moi = null; S.res = null; S.envoi = false; S.err = null; } }
  function garder(blob) {
    var s = S;
    oublierVoix();
    Versets._.son(blob, 0).then(function (u) {
      if (S !== s) return;
      var m = mesurer(u);
      if (!m) { S.err = 'Je n’ai rien entendu. Rapproche-toi du micro et recommence.'; return A.render(); }
      m.url = URL.createObjectURL(blob); m.son = u.subarray(0, 28 * 16000); S.moi = m; S.e = 3; A.render(); window.scrollTo(0, 0); mesurerLui();
    }).catch(function () { if (S === s) { S.err = 'Cet enregistrement n’a pas pu être lu. Recommence.'; A.render(); } });
  }
  /* Le son est en µ-law 16 kHz : début et fin de la voix, et la forme de l'onde. */
  function mesurer(u, de) {
    var pas = 320, f = [], max = 0, i, j;
    for (i = Math.round((de || 0) * 16000); i + pas <= u.length; i += pas) { var s = 0; for (j = 0; j < pas; j += 4) { var x = ~u[i + j] & 127, a = ((((x & 15) << 3) + 132) << (x >> 4)) - 132; s += a * a; } s = Math.sqrt(s / (pas / 4)); f.push(s); if (s > max) max = s; }
    if (max < 300) return null;
    var d = 0, z = f.length - 1; while (f[d] < max * 0.08) d++; while (f[z] < max * 0.08) z--;
    var n = 32, o = [];
    for (i = 0; i < n; i++) { var p = 0; for (j = d + Math.floor(i * (z - d + 1) / n); j <= Math.min(z, d + Math.floor((i + 1) * (z - d + 1) / n)); j++) p = Math.max(p, f[j]); o.push(p / max); }
    return { duree: (z - d + 1) * pas / 16000, onde: o };
  }
  function mesurerLui() {
    var s = S, i = S.i, l = sources(S.l, unite());
    if (S.lui) return;
    Promise.all(l.map(function (x) { return fetch(x.url).then(function (r) { if (!r.ok) throw new Error(r.status); return r.blob(); }).then(function (z) { return Versets._.son(z, 0); }).then(function (u) { return mesurer(u, x.de); }); })).then(function (m) {
      if (S !== s || S.i !== i || m.indexOf(null) >= 0) return;
      var d = 0, o = []; m.forEach(function (x) { d += x.duree; o = o.concat(x.onde); });
      S.lui = { duree: d, onde: o.filter(function (x, k) { return k % m.length === 0; }) };
      if (S.e === 3 && A.vue() === 'tartil') A.render();
    }).catch(function () { /* sans internet : pas de comparaison de durée */ });
  }
  function norme(w) { return Versets._.mots(String(w).replace(/ے/g, 'ي')).join(''); }
  /* Quels mots attendus ont été entendus ? Deux mots collés à l'écrit (d'un côté ou de l'autre) comptent aussi. */
  function reconnus(attendus, entendus) {
    var a = attendus.map(norme), h = entendus.map(norme).filter(Boolean), n = a.length, k = h.length, M = [], i, j;
    function pareil(x, y, colle) {   /* part des lettres communes, dans l'ordre */
      if (!x || !y) return false;
      var p = new Array(y.length + 1).fill(0);
      for (var q = 1; q <= x.length; q++) { var d = 0; for (var r = 1; r <= y.length; r++) { var z = p[r]; p[r] = x[q - 1] === y[r - 1] ? d + 1 : Math.max(p[r], p[r - 1]); d = z; } }
      return 2 * p[y.length] / (x.length + y.length) >= (colle ? 0.92 : Math.min(x.length, y.length) < 3 ? 0.8 : 0.72);
    }
    for (i = 0; i <= n; i++) { M.push([]); for (j = 0; j <= k; j++) {
      if (!i || !j) { M[i].push({ s: 0 }); continue; }
      var m = { s: M[i - 1][j].s, d: [1, 0] }, essai = function (di, dj, x, y) { if (i >= di && j >= dj && M[i - di][j - dj].s + di > m.s && pareil(x, y, di + dj > 2)) m = { s: M[i - di][j - dj].s + di, d: [di, dj], ok: true }; };
      if (M[i][j - 1].s > m.s) m = { s: M[i][j - 1].s, d: [0, 1] };
      essai(1, 1, a[i - 1], h[j - 1]);
      if (j > 1) essai(1, 2, a[i - 1], h[j - 2] + h[j - 1]);
      if (i > 1) essai(2, 1, a[i - 2] + a[i - 1], h[j - 1]);
      M[i].push(m);
    } }
    var out = a.map(function (x) { return !x; });
    for (i = n, j = k; i && j;) { var c = M[i][j]; if (c.ok) for (var q = 1; q <= c.d[0]; q++) out[i - q] = true; i -= c.d[0]; j -= c.d[1]; }
    return out;
  }
  function verifier() {
    if (!S.moi || S.envoi) return;
    var s = S, m = S.moi; S.envoi = true; S.err = null; A.render();
    A.envoyer(Versets._.b64(Versets._.wav(m.son))).then(function (l) {
      if (S !== s || S.moi !== m) return;
      S.res = reconnus(motsDe(S.l, unite()), l.map(function (x) { return x[0]; }).join(' ').split(/\s+/));
    }).catch(function (e) {
      if (S !== s || S.moi !== m) return;
      var c = e && e.code;
      S.err = c === 'quota' ? 'La vérification gratuite est épuisée pour aujourd’hui. Compare à l’oreille, et reviens demain.' : c === 403 ? 'Relie d’abord cet appareil (Réglages).' : c === 'reseau' ? 'Pas de réponse d’internet. Réessaie dans un moment.' : 'La vérification n’est pas disponible pour le moment. Compare à l’oreille.';
    }).then(function () { if (S === s && S.moi === m) { S.envoi = false; if (A.vue() === 'tartil') A.render(); } });
  }

  /* ---------- les boutons ---------- */
  function nettoyer() { annuler(); arreter(); oublierVoix(); if (window.CSS && CSS.highlights) CSS.highlights.delete('tartil'); }
  function poser(i) { nettoyer(); S = { l: S.l, id: S.id, i: i, e: 0, juge: [] }; A.render(); window.scrollTo(0, 0); }
  function finir(acquis) {
    var t = T(), l = S.l, id = S.id;
    t.f[l] = t.f[l].filter(function (x) { return x !== id; }); delete t.r[l][id];
    if (acquis) t.f[l].push(id); else t.r[l][id] = A.demain();
    A.save(); A.sortir();
  }
  var FAIRE = {
    lecture: function (v) { T().l = v === 'warsh' ? 'warsh' : 'hafs'; A.save(); A.render(); },
    ouvrir: function (id) { var l = T().l; if (!lecon(l, id)) return; S = { l: l, id: id, i: 0, e: 0, juge: [] }; A.ouvrir('tartil'); },
    regles: function () { A.ouvrir('tartilregles'); },
    regle: function (i) {
      var l = T().l, r = D.regles[l][+i], x = document.getElementById('ap-regle-' + i), deja = P && x && x.classList.contains('on');
      if (deja) return arreter();
      if (l === 'hafs') ecouterMots(r[2], r[3], r[3] + r[4] - 1, 0.75);
      else { dire(''); lancer({ genre: 'regle', l: sources('warsh', { w: [r[2]], h: r[5] }), n: 1, v: 0.75 }); }
      if (x) x.classList.add('on');
    },
    etape: function (k) { k = +k; annuler(); arreter(); S.err = null; S.e = Math.max(0, Math.min(3, k)); A.render(); window.scrollTo(0, 0); },
    jouer: function () {
      if (P && P.genre === 'verset') { P.pause = !P.pause; if (P.pause) el.pause(); else { A.silence(); demarrer(); } return maj(); }
      ecouterVerset();
    },
    debut: ecouterVerset,
    cemot: function () { var u = unite(); ecouterMots(u.v, u.k[0], u.k[u.k[1] === u.k[0] + 1 ? 1 : 0], T().v); },
    mot: function (i) { ecouterMots(unite().v, +i, +i, T().v); },
    vitesse: function () { var t = T(); t.v = VITESSES[(VITESSES.indexOf(t.v) + 1) % 3]; if (P && el) { P.v = t.v; el.playbackRate = t.v; } A.save(); A.render(); },
    fois: function () { var t = T(); t.n = FOIS[(FOIS.indexOf(t.n) + 1) % 3]; if (P && P.genre === 'verset') P.n = Math.max(t.n, P.tour); A.save(); A.render(); },
    recitant: function (k) { if (!RECIT[k]) return; arreter(); T().rec = k; S.lui = null; A.save(); A.render(); },
    micro: enregistrer,
    stop: stop,
    refaire: function () { arreter(); S.err = null; S.e = 2; A.render(); window.scrollTo(0, 0); },
    lui: function () { dire(''); lancer({ genre: 'lui', l: sources(S.l, unite()), n: 1, v: 1 }); },
    moi: function () { if (S.moi) lancer({ genre: 'moi', l: [{ url: S.moi.url, de: 0 }], n: 1, v: 1 }); },
    verifier: verifier,
    juge: function (i) { S.juge[i] = !S.juge[i]; A.render(); },
    suivant: function () { poser(S.i + 1); },
    fini: function () { finir(true); },
    demain: function () { finir(false); }
  };
  function agir(arg) { var i = String(arg || '').indexOf(':'), k = i < 0 ? arg : arg.slice(0, i); if (FAIRE[k]) FAIRE[k](i < 0 ? undefined : arg.slice(i + 1)); }

  if (typeof document !== 'undefined') document.addEventListener('visibilitychange', function () { if (document.hidden && R) stop(); });

  return { relier: function (x) { A = x; }, parcours: parcours, vLecon: vLecon, vRegles: vRegles, agir: agir, quitter: nettoyer, _: { reconnus: reconnus, mesurer: mesurer, sources: sources, etat: function () { return { S: S, P: P, R: R, el: el }; } } };
})();
if (typeof module !== 'undefined') module.exports = Tartil;
