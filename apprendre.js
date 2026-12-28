/* Coran, onglet « Tajwid » : les règles, les signes, les sourates en couleur et les tests, en Hafs ou en Warsh.
   Le cours et les exemples Warsh sont dans apprendre-data.js, les textes arabes dans apprendre-ar.js. En Hafs, les règles sont trouvées dans le texte (tajwid.js).
   Le son des récitants est lu sur everyayah.com, jamais copié. L'enregistrement (en option) reste dans la mémoire vive et
   s'efface en quittant l'écran ; il n'est envoyé pour vérifier les mots que si on appuie sur le bouton. */
var Tartil = (function () {
  'use strict';
  var D = typeof TARTIL_DATA === 'undefined' ? null : TARTIL_DATA, X = typeof TARTIL_AR === 'undefined' ? null : TARTIL_AR, A = null, S = null, el = null, P = null, tic = 0, R = null, micro = 0;
  var SON = 'https://everyayah.com/data/', MAX = 27, N = {}, REP = null, repEnCours = null, LU = {}, ici = { x: 0, y: 0 };
  /* n : numérotation des fichiers. Yassin Al-Jazaery dit la basmala au début du verset 1 : on commence après (en secondes). */
  var RECIT = {
    abdul: { nom: 'Abdul Basit', ar: 'عبد الباسط عبد الصمد', d: 'warsh/warsh_Abdul_Basit_128kbps/', n: 'warsh' },
    dosary: { nom: 'Ibrahim Al-Dosary', ar: 'إبراهيم الدوسري', d: 'warsh/warsh_ibrahim_aldosary_128kbps/', n: 'hafs' }
  };
  var VITESSES = [0.5, 0.75, 1], ERREUR_SON = 'Le son ne vient pas. Vérifie internet, puis appuie encore sur ▶.';
  /* Les couleurs : règle → famille. */
  var FAM = { ikhfa: 'v', 'idgham-nez': 'v', ghunna: 'v', 'mim-ikhfa': 'v', 'mim-idgham': 'v', iqlab: 'p', sakt: 'p', sin: 'p', imala: 'p', ishmam: 'p', tashil: 'p', 'idgham-sans': 'g', 'lam-solaire': 'g', jumelles: 'g', 'meme-sortie': 'g', proches: 'g',
    qalqala: 'b', 'qalqala-g': 'b', 'madd-6': 'r', 'madd-lettres': 'r', 'madd-colle': 'r', 'madd-separe': 'o', 'madd-arid': 'o', 'madd-lin': 'o' };
  var LEG = [['v', 'nez, 2 temps'], ['p', 'iqlâb, cas uniques'], ['g', 'fondu'], ['b', 'qalqala'], ['r', 'madd fixe'], ['o', 'madd au choix']];
  var LEGA = { v: 'غنّة، حركتان', p: 'إقلاب وما انفرد به حفص', g: 'إدغام', b: 'قلقلة', r: 'مدّ واجب أو لازم', o: 'مدّ جائز' };
  /* Deux réponses qui seraient justes toutes les deux : jamais ensemble dans un test. */
  var PAREIL = { 'madd-lettres': ['madd-6'], 'madd-badal': ['madd-nat'], 'madd-sila': ['madd-nat', 'madd-separe'], 'madd-iwad': ['madd-nat'], 'madd-arid': ['madd-nat'], 'madd-lin': ['madd-arid'], 'izhar-mot': ['izhar'], 'w-lin': ['madd-colle'], 'w-mim-sila': ['madd-separe'], 'w-naql': ['w-ibdal'] };

  function T() {
    var t = A.state.tartil; if (!t || typeof t !== 'object') t = A.state.tartil = {};
    if (t.l !== 'warsh') t.l = 'hafs';
    if (['regles', 'signes', 'sourates'].indexOf(t.o) < 0) t.o = 'regles';
    if (['fr', 'ar'].indexOf(t.g) < 0) t.g = 'deux';   /* langue du cours */
    if (!RECIT[t.rec]) t.rec = 'abdul';
    if (VITESSES.indexOf(t.v) < 0) t.v = 0.75;
    if (!Array.isArray(t.s)) { t.s = []; (A.state.passages || []).forEach(function (p) { if (p.s >= 1 && p.s <= 114 && t.s.indexOf(p.s) < 0) t.s.push(p.s); }); }
    ['q', 'a', 'z'].forEach(function (k) { if (!t[k] || typeof t[k] !== 'object') t[k] = {}; });   /* q notes des tests, a règles à revoir, z couleurs cachées */
    return t;
  }
  function esc(x) { return A.esc(x); }
  function b(cl, arg, txt, plus) { return '<button class="' + cl + '" data-act="tartil" data-arg="' + arg + '"' + (plus || '') + '>' + txt + '</button>'; }
  function hafs() { return T().l === 'hafs'; }
  function nombre(n) { return String(n).replace(/(\d)(?=(\d{3})+$)/g, '$1\u202f'); }
  function virgule(n) { return String(n).replace('.', ','); }
  function secondes(n) { return n < 10 ? virgule(n.toFixed(1)) + ' s' : Math.round(n) + ' s'; }
  function f3(n) { return ('00' + n).slice(-3); }
  function nomS(s) { return A.coran()[s - 1][fr() ? 1 : 0]; }
  function texte(s, a) { return hafs() ? A.coran()[s - 1][3][a - 1][0] : D.texteWarsh[s + ':' + a]; }
  function chapitre(id, l) { return D.chapitres[l || T().l].filter(function (c) { return c.id === id; })[0]; }
  function chapDe(r) { return D.chapitres[T().l].filter(function (c) { return c.r.indexOf(r) >= 0; })[0]; }
  function regle(id) { var r = D.regles[id], w = !hafs() && D.wregles[id], o = {}, k; for (k in r) o[k] = r[k]; if (w) for (k in w) o[k] = w[k]; o.id = id; return o; }
  /* La langue du cours : français, arabe ou les deux. L() choisit une étiquette : en « Les deux », elle reste en français. */
  function fr() { return !X || T().g !== 'ar'; }
  function ar() { return !!X && T().g !== 'fr'; }
  function L(f, a) { return fr() ? f : a; }
  function aR(id) { var r = X.regles[id], w = !hafs() && r.w, o = {}, k; for (k in r) o[k] = r[k]; if (w) { for (k in w) o[k] = w[k]; o.m = null; } return o; }
  function z(cl, t) { return ar() && t ? '<span class="z ' + cl + '" dir="rtl" lang="ar">' + t + '</span>' : ''; }
  function tR(id) { return L(D.regles[id].t, X && X.regles[id].t); }
  function tC(c) { return L(c.t, X && X.chapitres[c.id].t); }
  function tS(id) { return L(signe(id).t, X && X.signes[id].t); }
  function qui(q, l) { return q.replace(/§/g, '<b lang="ar">' + l + '</b>'); }
  function page(t, s, h) { return A.page(fr() ? t : '<span class="z z-h" dir="rtl" lang="ar">' + t + '</span>', fr() ? s : '<span class="z z-h" dir="rtl" lang="ar">' + s + '</span>', fr() ? h : '<div class="tj-dr" dir="rtl">' + h + '</div>'); }
  function segL() { return X ? '<div class="ap-e tj-seg tj-lg" role="group" aria-label="Langue du cours">' + [['fr', 'Français'], ['deux', 'Les deux'], ['ar', '<span class="z" lang="ar">العربية</span>']].map(function (x) { return b(x[0] === T().g ? 'a' : '', 'langue:' + x[0], x[1], ' aria-pressed="' + (x[0] === T().g) + '"'); }).join('') + '</div>' : ''; }
  function pret() { if (!REP && !repEnCours) { repEnCours = fetch('coran/reperes.json').then(function (r) { if (!r.ok) throw new Error(r.status); return r.json(); }).then(function (d) { REP = d; }).catch(function () { repEnCours = null; }); } return !!A.coran(); }
  /* Le début et la fin de chaque mot d'un verset, en secondes ; null si on ne les connaît pas. */
  function reperes(s, a) {
    var q = REP && REP[s - 1] && REP[s - 1][a - 1], t = 0, o = [];
    if (!q) return null;
    q.forEach(function (x) { if (x < 0) t -= x; else { o.push([t / 100, (t + x) / 100]); t += x; } });
    return o;
  }
  function lire(s) { return LU[s] || (LU[s] = A.coran()[s - 1][3].map(function (v, i) { return Tajwid.analyser(v[0], s, i + 1); })); }
  var ORDRE = (function () { var o = []; for (var i = 114; i > 0; i--) o.push(i); return o; })();
  /* Les n premiers exemples d'une règle (Hafs) : [{ s, a, d, n, l, r }] */
  function chercher(r, lettre, n, sourates) {
    var o = [], l = sourates || ORDRE;
    for (var i = 0; i < l.length && o.length < n; i++) lire(l[i]).forEach(function (v, a) { v.forEach(function (x) { if (x.r === r && (!lettre || x.l === lettre)) o.push({ s: l[i], a: a + 1, d: x.d, n: x.n, l: x.l, r: r }); }); });
    return o.slice(0, n);
  }
  function mots(t, d, n) { var i = t.slice(0, d).split(' ').length - 1; return [i, i + t.slice(d, d + n).split(' ').length - 1]; }
  /* Six exemples variés : des lettres et des mots différents, les sourates apprises d'abord. */
  function choisis(r, lettre) {
    var mes = T().s, l = chercher(r, lettre, 400, mes.concat(ORDRE.filter(function (s) { return mes.indexOf(s) < 0; }))), o = [], vu = {}, let_ = {};
    for (var tour = 0; tour < 2 && o.length < 6; tour++) l.forEach(function (x) {
      var m = cle(x); if (o.length >= 6 || vu[m] || (!tour && let_[x.l])) return; vu[m] = 1; let_[x.l] = 1; o.push(x);
    });
    return o;
  }
  function cle(x) { var t = texte(x.s, x.a), m = mots(t, x.d, x.n); return t.split(' ').slice(m[0], m[1] + 1).join(' ').replace(/[\u06d6-\u06db\u06de]/g, ''); }

  /* ---------- l'onglet ---------- */
  function onglet() {
    if (!D || typeof Tajwid === 'undefined') return '<div class="boite large">Le cours n’a pas pu être lu. Ferme BLESS et rouvre-la.</div>';
    if (!pret()) return '<div class="boite large">Lecture du Coran…</div>';
    var t = T();
    setTimeout(colorier, 0);
    return (fr() ? '' : '<div class="tj-dr" dir="rtl">') + '<div class="ap-c tj-tete"><div class="ap-r"><b>' + L('Ma lecture', 'روايتي') + '</b><div class="ap-e ap-choix" role="group" aria-label="Ma lecture">' + ['hafs', 'warsh'].map(function (x) { return b(x === t.l ? 'a' : '', 'lecture:' + x, x === 'hafs' ? L('Hafs', 'حفص') : L('Warsh', 'ورش'), ' aria-pressed="' + (x === t.l) + '"'); }).join('') + '</div></div>' + segL() + '</div>' +
      '<div class="ap-e tj-seg">' + [['regles', L('Règles', 'الأحكام')], ['signes', L('Signes', 'العلامات')], ['sourates', L('Mes sourates', 'سوري')]].map(function (x) { return b(x[0] === t.o ? 'a' : '', 'onglet:' + x[0], x[1], ' aria-pressed="' + (x[0] === t.o) + '"'); }).join('') + '</div>' +
      (t.o === 'signes' ? oSignes() : t.o === 'sourates' ? oSourates() : oRegles()) + (fr() ? '' : '</div>');
  }
  function note(k) { var q = T().q[T().l + ':' + k]; return q === undefined ? '' : q + ' / 10'; }
  function oRegles() {
    var t = T(), l = D.chapitres[t.l], faibles = Object.keys(t.a[t.l] || {}).filter(function (r) { return D.regles[r] && chapDe(r); });
    return (faibles.length ? '<div class="ap-c"><b>' + L('À revoir', 'للمراجعة') + '</b><div class="tj-puces">' + faibles.slice(0, 6).map(function (r) { return b('puce', 'regle:' + r, tR(r)); }).join('') + '</div></div>' : '') +
      '<div class="ap-c ap-liste ap-regles">' + l.map(function (c, i) {
        return b('ap-l', 'chap:' + c.id, '<i class="tj-n" data-c="' + c.c + '">' + (i + 1) + '</i>' + (fr() ? '<span><b>' + c.t + '</b><small>' + c.s + (ar() && note(c.id) ? ' · ' + note(c.id) : '') + '</small></span>' + (ar() ? z('z-n', X.chapitres[c.id].t) : '<small class="tj-note">' + (note(c.id) || c.r.length + (D.regles[c.r[0]].fiche ? ' fiches' : c.r.length > 1 ? ' règles' : ' règle')) + '</small>')
          : '<span>' + z('z-l', X.chapitres[c.id].t) + z('z-s', X.chapitres[c.id].s) + '</span><small class="tj-note">' + note(c.id) + '</small>'));
      }).join('') + '</div>' + b('principalb ap-v', 'test:tout', L('Me tester sur tout', 'اختبرني في كل الأحكام')) + sources_();
  }
  function sources_() { return '<small class="source-coran" dir="ltr">Résumés à faire valider par ton enseignant. Voix : everyayah.com, avec internet. Repères des mots : Collin Fair, quran-align (CC BY 4.0). Texte et police Warsh : Complexe du roi Fahd.' + (ar() ? ' Vers : Tuḥfat al-aṭfâl, de Sulaymân al-Jamzûrî.' : '') + '</small>'; }
  function vChap() {
    var c = N.chap && chapitre(N.chap); if (!c || !pret()) return vide('Tajwid');
    var w = hafs() ? '' : ' wa'; setTimeout(colorier, 0);
    return page(tC(c), fr() ? 'Chapitre ' + (D.chapitres[T().l].indexOf(c) + 1) + ' · ' + c.r.length + (D.regles[c.r[0]].fiche ? ' fiches' : c.r.length > 1 ? ' règles' : ' règle') + (hafs() ? '' : ' · Warsh') : hafs() ? 'رواية حفص' : 'رواية ورش', '<div class="ap-c">' + (fr() ? '<span>' + c.i + '</span>' : '') + z('z-d', X && X.chapitres[c.id].i) + '</div><div class="ap-c ap-liste ap-regles">' + c.r.map(function (id) {
      var r = regle(id), x = hafs() ? !r.fiche && choisis(id)[0] : r.x && r.x[0] && { s: r.x[0][0], a: r.x[0][1], d: r.x[0][3], n: r.x[0][4] }, h = '';
      if (x) { var e = extrait(x, 0, r.c); h = '<span class="tj-ex"><span class="tj-a' + w + '" dir="rtl" lang="ar"' + e.h + '>' + esc(e.t) + '</span><small>' + x.s + ':' + x.a + '</small></span>'; }
      return b('ap-l', 'regle:' + id, '<i class="tj-b" data-c="' + r.c + '"></i><span>' + (fr() ? '<b>' + r.t + '</b><small>' + r.s + '</small>' : '') + z(fr() ? 'z-s' : 'z-l', X && X.regles[id].t) + (fr() ? '' : z('z-s', aR(id).s)) + (r.l && r.l.length < 9 && id !== 'istila' ? '<small class="tj-ls" lang="ar" dir="rtl">' + r.l.split('').join(' ') + '</small>' : '') + '</span>' + h);
    }).join('') + '</div>' + (D.regles[c.r[0]].fiche ? '' : b('principalb ap-v', 'test:' + c.id, L('Me tester sur ce chapitre', 'اختبرني في هذا الباب'))) + A.retour());
  }
  function vide(t) { return A.page(t, '', '<div class="boite large">' + (A.coran() ? 'Ouvre Coran, puis « Tajwid ».' : 'Lecture du Coran…') + '</div>' + A.retour()); }

  /* ---------- une règle ---------- */
  function vRegle() {
    if (!N.regle || !pret() || !chapDe(N.regle)) return vide('Tajwid');
    var r = regle(N.regle), c = chapDe(N.regle), y = ar() && aR(N.regle), sous = tC(c) + ' · ' + (c.r.indexOf(N.regle) + 1) + L(' sur ', ' من ') + c.r.length, wa = hafs() ? '' : ' wa';
    setTimeout(colorier, 0);
    var suite = c.r[c.r.indexOf(N.regle) + 1], bas = (suite ? b('secondaire', 'regle:' + suite, L('Suivant : ', 'التالي: ') + tR(suite)) : r.fiche ? '' : b('principalb ap-v', 'test:' + c.id, L('Me tester sur ce chapitre', 'اختبرني في هذا الباب'))) + A.retour();
    if (r.fiche) return page(tR(N.regle), sous, segL() + '<div class="ap-c ap-liste ap-regles">' + r.fiche.map(function (f, i) { var g = y && y.fiche[i]; return '<div class="ap-l tj-fi"><span>' + (fr() ? '<b>' + f[0] + '</b>' + (f[2] ? '<small>' + f[2] + '</small>' : '') : '') + (g ? z('z-l', g[0]) + z('z-s', g[1]) : '') + '</span><span class="tj-a" dir="rtl" lang="ar">' + f[1] + '</span></div>'; }).join('') + '</div>' + bas);
    var h = segL() + '<div class="ap-c">' + (y ? z('z-t', y.t) : '') + (fr() ? '<span>' + r.d + '</span>' : '') + (y ? z('z-d' + (fr() ? ' z-sep' : ''), y.d) : '') + (r.l ? '<small>' + (r.l.length > 1 ? (hafs() ? L('Touche une lettre pour voir ses exemples :', 'المس حرفًا لترى أمثلته:') : L('Les lettres :', 'الحروف:')) : L('La lettre :', 'الحرف:')) + '</small><div class="tj-lets" dir="rtl" lang="ar">' + r.l.split('').map(function (x) {
      return hafs() ? b(N.lettre === x ? 'a' : '', 'filtre:' + x, x, ' aria-pressed="' + (N.lettre === x) + '"') : '<b>' + x + '</b>'; }).join('') + '</div>' : '') + '</div>' +
      '<div class="ap-c"><div class="ap-r">' + (fr() ? '<b>Comment le voir' + (y ? '' : ' dans le Coran') + '</b>' : '') + (y ? z('z-n', 'علامته في المصحف') : '') + '</div>' + r.v.map(function (v, i) { return '<div class="tj-voir"><span class="tj-a' + wa + '" dir="rtl" lang="ar">' + v[0] + '</span><span>' + (fr() ? v[1] : '') + (y ? z('z-s', y.v[i]) : '') + '</span></div>'; }).join('') + '</div>' + (y && y.m ? vers(y.m) : '');
    if (!hafs()) return page(tR(N.regle), sous + L(' · Warsh', ' · ورش'), h + '<div class="ap-c ap-liste"><b>' + L('Exemples', 'أمثلة') + '</b>' + r.x.map(function (x) { return ligne({ s: x[0], a: x[1], d: x[3], n: x[4], w: x }, r.c); }).join('') + err() + '</div>' + recitants() + bas);
    var m = N.mode || 'choisis', nb = N.nb || 20, l, fini = true;
    if (m === 'choisis') l = choisis(N.regle, N.lettre);
    else { l = chercher(N.regle, N.lettre, nb + 1, m === 'mes' ? T().s : r.n < 30 ? ORDRE.slice().reverse() : null); fini = l.length <= nb; l = l.slice(0, nb); }
    h += '<div class="ap-c ap-liste"><div class="ap-r"><b>' + L('Exemples', 'أمثلة') + '</b><small>' + nombre(r.n) + L(' dans le Coran', ' في القرآن') + '</small></div>' + (r.n > 8 ? '<div class="ap-e tj-modes">' + [['choisis', L('Pour toi', 'مختارة')], ['mes', L('Mes sourates', 'سوري')], ['tous', L('Tous', 'الكل')]].map(function (x) { return b(m === x[0] ? 'a' : '', 'mode:' + x[0], x[1], ' aria-pressed="' + (m === x[0]) + '"'); }).join('') + '</div>' : '') +
      (l.length ? l.map(function (x) { return ligne(x, r.c); }).join('') : '<p class="tj-rien">' + (m === 'mes' && !T().s.length ? L('Ajoute d’abord tes sourates : Coran, « Tajwid », « Mes sourates ».', 'أضف سورك أولًا من: سوري.') : L('Aucun exemple ici.', 'لا أمثلة هنا.')) + '</p>') +
      err() + (fini ? '' : b('secondaire tj-plus', 'plus', L('Voir 20 exemples de plus', 'عشرون مثالًا آخر'))) + '</div><small class="ap-centre">' + L('Touche ▶ pour écouter Al-Husary, ou le texte pour ouvrir la sourate.', 'المس ▶ لتسمع الحصري، أو النص لتفتح السورة.') + '</small>';
    return page(tR(N.regle), sous, h + bas);
  }
  /* Le vers de la Tuhfat al-atfâl qui va avec la règle. */
  function vers(m) { return '<div class="ap-c"><div class="ap-r"><b>' + L('À retenir', 'للحفظ') + '</b><small>' + L('Tuḥfat al-aṭfâl', 'تحفة الأطفال') + '</small></div>' + z('z-b', m[0].join('<br>')) + (fr() ? '<small>' + m[1] + '</small>' : '') + '</div>'; }
  function err() { return '<div class="note" id="ap-err" hidden></div>'; }
  function recitants() { return '<div class="ap-c"><small>' + L('Récitant (tout le verset est lu)', 'القارئ، وتُقرأ الآية كاملة') + '</small><div class="ap-e">' + Object.keys(RECIT).map(function (k) { return b(k === T().rec ? 'a' : '', 'recitant:' + k, L(RECIT[k].nom, RECIT[k].ar), ' aria-pressed="' + (k === T().rec) + '"'); }).join('') + '</div></div>'; }
  /* Un morceau du verset autour de la règle, avec la place à colorer. */
  function extrait(x, avant, c) {
    var t = texte(x.s, x.a), m = mots(t, x.d, x.n), w = t.split(' '), i = Math.max(0, m[0] - (avant || 0)), d = w.slice(0, i).join(' ').length + (i ? 1 : 0), long = m[1] - m[0] > 2;
    return { t: w.slice(i, m[1] + 1).join(' '), i: i, m: m, h: long ? '' : ' data-h=\'' + JSON.stringify([[x.d - d, x.n, FAM[x.r] || c || 'z']]) + '\'' };
  }
  function ligne(x, c) {
    var w = !hafs(), e = extrait(x, w ? 0 : 1, c), ref = x.s + ':' + x.a, val = w ? 'jw:' + x.w.slice(0, 3).join(':') : 'j:' + ref + ':' + e.i + ':' + e.m[1];
    return '<div class="tj-l" data-l="' + val + '">' + b('tj-p', val, '▶', ' aria-label="Écouter ' + esc(nomS(x.s)) + ', verset ' + x.a + '"') +
      '<span class="tj-ref"><b>' + esc(nomS(x.s)) + '</b><small>' + L('verset ', 'آية ') + x.a + '</small></span>' +
      (w ? b('tj-t wa', 'voix:' + x.w.slice(0, 3).join(':'), '<span dir="rtl" lang="ar"' + e.h + '>' + esc(e.t) + '</span>', ' aria-label="Lire ce verset"') : b('tj-t', 'verset:' + ref, '<span dir="rtl" lang="ar"' + e.h + '>' + esc(e.t) + '</span>')) + '</div>';
  }

  /* ---------- les signes ---------- */
  function signe(id) { var o = null; D.signes[T().l].forEach(function (g) { g.l.forEach(function (x) { if (x.id === id) o = x; }); }); return o; }
  function oSignes() {
    var wa = hafs() ? '' : ' wa';
    return D.signes[T().l].map(function (g, i) {
      return '<div class="ap-c ap-liste"><div class="ap-r">' + (fr() ? '<b>' + g.t + '</b>' : '') + z('z-n', X && X[hafs() ? 'groupes' : 'groupesW'][i]) + '</div>' + g.l.map(function (x) { return b('ap-l', 'signe:' + x.id, '<span class="tj-g' + wa + '" dir="rtl" lang="ar">' + x.g + '</span><span>' + (fr() ? '<b>' + x.t + '</b><small>' + x.s + '</small>' : '') + z(fr() ? 'z-s' : 'z-l', X && X.signes[x.id].t) + (fr() ? '' : z('z-s', X.signes[x.id].s)) + '</span><small class="tj-note">' + (x.n ? (x.id === 'trois' ? x.n / 2 + L(' paires', ' زوجًا') : nombre(x.n)) : '') + '</small>'); }).join('') + '</div>';
    }).join('') + (hafs() ? b('principalb ap-v', 'test:signes', L('Me tester sur les signes', 'اختبرني في العلامات')) : '<small>' + L('Les autres signes se lisent comme dans le mushaf Hafs.', 'بقية العلامات كما في مصحف حفص.') + '</small>') + sources_();
  }
  function lieux(x, n) {
    var o = [], l = x.n < 30 ? ORDRE.slice().reverse() : ORDRE;
    for (var i = 0; i < l.length && o.length < n; i++) A.coran()[l[i] - 1][3].forEach(function (v, a) { var re = new RegExp(x.re, 'g'), m; while ((m = re.exec(v[0]))) o.push({ s: l[i], a: a + 1, d: m.index, n: m[0].length }); });
    return o.slice(0, n);
  }
  function vSigne() {
    var x = N.signe && signe(N.signe); if (!x || !pret()) return vide('Signes');
    var wa = hafs() ? '' : ' wa', nb = N.nb || 8, l = hafs() ? lieux(x, nb + 1) : x.x.map(function (q) { return { s: q[0], a: q[1], d: q[3], n: q[4], w: q }; });
    setTimeout(colorier, 0);
    return page(tS(x.id), L('Signe du Coran', 'من علامات المصحف') + (hafs() ? '' : L(' · Warsh', ' · ورش')) + (x.n ? ' · ' + nombre(x.n) + L(' fois', ' مرة') : ''), segL() + '<div class="ap-c">' + z('z-t', X && X.signes[x.id].t) + '<span class="tj-grand' + wa + '" dir="rtl" lang="ar">' + x.g + '</span>' + (fr() ? '<span>' + x.d + '</span>' : '') + z('z-d' + (fr() ? ' z-sep' : ''), X && X.signes[x.id].d) + '</div>' +
      '<div class="ap-c ap-liste"><b>' + (hafs() && x.n <= nb ? L('Tous les endroits', 'كل المواضع') : L('Exemples', 'أمثلة')) + '</b>' + l.slice(0, nb).map(function (y) { return ligne(y, 'z'); }).join('') + err() + (l.length > nb ? b('secondaire tj-plus', 'plus', L('Voir 20 exemples de plus', 'عشرون مثالًا آخر')) : '') + '</div>' +
      (x.r && D.regles[x.r] ? b('secondaire', 'regle:' + x.r, L('Voir la règle : ', 'انظر الحكم: ') + tR(x.r)) : '') + A.retour());
  }

  /* ---------- mes sourates ---------- */
  function oSourates() {
    if (!hafs()) return '<div class="ap-c"><b>' + L('Les couleurs marchent en Hafs', 'الألوان في رواية حفص فقط') + '</b><span>' + L('En Warsh, je ne sais pas encore trouver les règles tout seul dans une sourate. Tu as les règles et leurs exemples dans « Règles ».', 'في رواية ورش تجد الأحكام وأمثلتها في: الأحكام.') + '</span>' + b('secondaire', 'lecture:hafs', L('Voir mes sourates en Hafs', 'سوري برواية حفص')) + '</div>';
    var t = T(), C = A.coran();
    return '<div class="ap-c"><label class="tj-choix"><b>' + L('Ouvrir une sourate', 'افتح سورة') + '</b><select id="tj-s">' + C.map(function (c, i) { return '<option value="' + (i + 1) + '">' + (i + 1) + '. ' + esc(c[fr() ? 1 : 0]) + '</option>'; }).join('') + '</select></label><div class="ap-r e">' + b('secondaire', 'ajoute', L('＋ Je l’apprends', '＋ أحفظها')) + b('principalb ap-v', 'ouvre', L('Ouvrir', 'افتح')) + '</div></div>' +
      '<div class="ap-c ap-liste"><b>' + L('Les sourates que j’apprends', 'السور التي أحفظها') + '</b>' + (t.s.length ? t.s.map(function (s) { return '<div class="tj-s">' + b('ap-l', 'sourate:' + s, '<i class="tj-n" data-c="n">' + s + '</i><span><b>' + esc(nomS(s)) + '</b><small>' + C[s - 1][3].length + L(' versets', ' آية') + (note('s' + s) ? L(' · test ', ' · الاختبار ') + note('s' + s) : '') + '</small></span>') + b('tj-x', 'oublie:' + s, '✕', ' aria-label="Retirer ' + esc(nomS(s)) + ' de ma liste"') + '</div>'; }).join('')
        : '<p class="tj-rien">' + L('Choisis une sourate au-dessus, puis « Je l’apprends ». Ses exemples passeront en premier dans les règles.', 'اختر سورة ثم المس: أحفظها. ستظهر أمثلتها أولًا في الأحكام.') + '</p>') + '</div>';
  }
  /* Une grande sourate est coupée en parties d'environ 110 mots. */
  function parties(s) {
    var o = [], d = 0, n = 0, v = A.coran()[s - 1][3];
    v.forEach(function (x, i) { n += x[0].split(' ').length; if (n >= 110 || i === v.length - 1) { o.push([d + 1, i + 1]); d = i + 1; n = 0; } });
    return o;
  }
  function chiffres(n) { return String(n).replace(/\d/g, function (x) { return '٠١٢٣٤٥٦٧٨٩'[x]; }); }
  function vSourate() {
    var s = N.sourate; if (!s || !pret()) return vide('Mes sourates');
    var t = T(), l = parties(s), p = l[Math.min(N.partie || 0, l.length - 1)], v = [], a;
    for (a = p[0]; a <= p[1]; a++) v.push('<span class="tj-v" data-vs="' + s + ':' + a + '" data-h=\'' + JSON.stringify(lire(s)[a - 1].filter(function (x) { return FAM[x.r] && !t.z[FAM[x.r]] || x.r === 'madd-sila' && x.g && !t.z.o; }).map(function (x) { return [x.d, x.n, FAM[x.r] || 'o']; })) + '\'>' +
      texte(s, a).split(' ').map(function (m, i) { return '<u data-act="tartil" data-arg="mot:' + a + ':' + i + '">' + esc(m) + '</u>'; }).join(' ') + '</span> ' + b('tj-num', 'versetj:' + a, '﴿' + chiffres(a) + '﴾', ' aria-label="Écouter à partir du verset ' + a + '"'));
    setTimeout(function () { colorier(); if (N.vers) { var z = document.querySelector('[data-vs="' + s + ':' + N.vers + '"]'); if (z) { z.classList.add('ici'); z.scrollIntoView({ block: 'center' }); } N.vers = 0; } }, 0);
    return page(esc(nomS(s)), L('Touche une lettre en couleur pour connaître la règle.', 'المس حرفًا ملوّنًا لتعرف حكمه.'),
      (l.length > 1 ? '<div class="tj-nav">' + b('puce', 'partie:' + ((N.partie || 0) - 1), '‹', (N.partie ? '' : ' disabled') + ' aria-label="Partie précédente"') + '<select id="tj-p" aria-label="Partie">' + l.map(function (x, i) { return '<option value="' + i + '"' + (i === (N.partie || 0) ? ' selected' : '') + '>' + L('Versets ', 'الآيات ') + x[0] + L(' à ', ' إلى ') + x[1] + '</option>'; }).join('') + '</select>' + b('puce', 'partie:' + ((N.partie || 0) + 1), '›', ((N.partie || 0) < l.length - 1 ? '' : ' disabled') + ' aria-label="Partie suivante"') + '</div>' : '') +
      '<div class="ap-c"><div class="tj-leg">' + LEG.map(function (x) { return b(t.z[x[0]] ? 'non' : '', 'couleur:' + x[0], '<i data-c="' + x[0] + '"></i>' + L(x[1], LEGA[x[0]]), ' aria-pressed="' + !t.z[x[0]] + '"'); }).join('') + '</div>' +
      (p[0] === 1 && s !== 1 && s !== 9 ? '<div class="basmala" dir="rtl" lang="ar">' + esc(texteBasmala()) + '</div>' : '') + '<div class="tj-txt" dir="rtl" lang="ar">' + v.join(' ') + '</div>' + err() + '</div>' +
      '<div class="ap-r e">' + b('puce', 'vitesse', L('Vitesse ', 'السرعة ') + virgule(t.v)) + b('principalb ap-v', 'versetj:' + p[0], joue() ? L('❚❚ Pause', '❚❚ توقّف') : L('▶ Écouter', '▶ استمع'), ' id="ap-jouer"') + '</div>' +
      b('secondaire', 'test:s' + s, L('Me tester sur cette sourate', 'اختبرني في هذه السورة')) + (t.s.indexOf(s) < 0 ? b('secondaire', 'apprends:' + s, L('＋ J’apprends cette sourate', '＋ أحفظ هذه السورة')) : '') +
      '<small>' + L('Les couleurs sont posées par BLESS à partir des signes du mushaf. À la fin d’un verset, elles supposent que tu t’arrêtes.', 'يضع التطبيق الألوان انطلاقًا من علامات المصحف، على أساس الوقف في آخر كل آية.') + '</small>' + A.retour() + '<div id="tj-fiche"></div>');
  }
  function texteBasmala() { return A.coran()[0][3][0][0]; }

  /* ---------- la fiche d'une lettre touchée ---------- */
  function plage(z, d, n) {   /* le morceau [d, d + n] du texte d'un élément, même s'il est coupé en mots */
    var w = document.createTreeWalker(z, NodeFilter.SHOW_TEXT), x, p = 0, g = document.createRange(), ok = false;
    while ((x = w.nextNode())) { var f = p + x.data.length; if (!ok && d < f) { g.setStart(x, d - p); ok = true; } if (ok && d + n <= f) { g.setEnd(x, d + n - p); return g; } p = f; }
    return null;
  }
  var RANG = { 'madd-nat': 3, istila: 4, 'ra-epais': 2, 'ra-fin': 2, 'mim-izhar': 2, izhar: 1 };
  function toucher(a, m) {
    var s = N.sourate, z = document.querySelector('[data-vs="' + s + ':' + a + '"]'), t = texte(s, a), w = t.split(' '), d = w.slice(0, m).join(' ').length + (m ? 1 : 0), f = d + w[m].length;
    if (!z) return;
    var l = lire(s)[a - 1].filter(function (x) { return x.d < f && x.d + x.n > d; }).map(function (x) {
      var g = plage(z, x.d, x.n), e = 9999;
      if (g) [].forEach.call(g.getClientRects(), function (q) { if (ici.y < q.top - 12 || ici.y > q.bottom + 12) return; e = Math.min(e, ici.x < q.left ? q.left - ici.x : ici.x > q.right ? ici.x - q.right : 0); });
      return { x: x, e: Math.round(e / 7), r: FAM[x.r] ? 0 : RANG[x.r] || 1 };
    }).sort(function (p, q) { return p.e - q.e || p.r - q.r; }).map(function (p) { return p.x; });
    var vu = {}; l = l.filter(function (x) { var k = x.r + x.d; if (vu[k]) return false; vu[k] = 1; return true; });
    N.f = { a: a, m: m, l: l, i: 0 }; fiche();
    var h = document.querySelector('.tj-f'), e = ici.y + 50 - h.getBoundingClientRect().top; if (e > 0) window.scrollBy(0, e);   /* la lettre touchée reste visible */
  }
  function fiche() {
    var z_ = document.getElementById('tj-fiche'), F = N.f; if (!z_) return;
    if (window.CSS && CSS.highlights) CSS.highlights.delete('tj-z');
    if (!F) { z_.innerHTML = ''; return; }
    var s = N.sourate, t = texte(s, F.a), x = F.l[F.i], r = x && D.regles[x.r], m = x ? mots(t, x.d, x.n) : [F.m, F.m], w = t.split(' ').slice(m[0], m[1] + 1).join(' ');
    z_.innerHTML = '<div class="tj-f"' + (fr() ? '' : ' dir="rtl"') + ' role="dialog" aria-label="La règle"><div class="ap-r">' + (fr() ? '<b class="ap-titre">' + (r ? r.t : 'Pas de règle ici') + '</b>' : '') + z('z-f', r ? X && X.regles[x.r].t : 'لا حكم هنا') + b('tj-x', 'ferme', '✕', ' aria-label="Fermer"') + '</div>' +
      '<div class="tj-a tj-fm" dir="rtl" lang="ar">' + esc(w) + '</div>' + (fr() ? '<span>' + (r ? qui(r.q || r.s, x.l) : 'Lis ce mot normalement.') + '</span>' : '') + z('z-d', r ? X && qui(X.regles[x.r].q, x.l) : 'اقرأ هذه الكلمة قراءة عادية.') +
      (F.l.length > 1 ? '<div class="tj-puces">' + F.l.map(function (y, i) { return i === F.i ? '' : b('puce', 'autre:' + i, tR(y.r)); }).join('') + '</div>' : '') +
      '<div class="ap-r e">' + b('principalb ap-v', 'j:' + s + ':' + F.a + ':' + m[0] + ':' + m[1], L('▶ Écouter', '▶ استمع')) + (r ? b('secondaire', 'regle:' + x.r, L('Voir la règle', 'انظر الحكم')) : '') + '</div>' +
      (t.split(' ').length <= 25 ? b('lien', 'voix:' + s + ':' + F.a + ':' + F.a, L('🎙 M’enregistrer sur ce verset', '🎙 سجّل تلاوتي لهذه الآية')) : '') + '</div>';
    if (x && window.CSS && CSS.highlights) { var g = plage(document.querySelector('[data-vs="' + s + ':' + F.a + '"]'), x.d, x.n); if (g) { var h = new Highlight(g); h.priority = 2; CSS.highlights.set('tj-z', h); } }
  }
  /* Couleur des lettres sans couper les mots : couper un mot arabe peut détacher ses lettres. */
  function colorier() {
    var ok = window.CSS && CSS.highlights, H = {};
    if (ok) ['v', 'p', 'g', 'b', 'r', 'o', 'n', 'm', 'z'].forEach(function (c) { CSS.highlights.delete('tj-' + c); });
    document.querySelectorAll('[data-h]').forEach(function (z) {
      JSON.parse(z.getAttribute('data-h')).forEach(function (q) {
        var g = plage(z, q[0], q[1]); if (!g) return;
        if (ok) { if (!H[q[2]]) CSS.highlights.set('tj-' + q[2], H[q[2]] = new Highlight()); H[q[2]].add(g); }
        else { var u = g.startContainer.parentElement; if (u && !u.getAttribute('data-c')) u.setAttribute('data-c', q[2]); }   /* ancien iPhone : le mot entier */
      });
    });
    if (N.f && document.getElementById('tj-fiche')) fiche();
  }

  /* ---------- les tests ---------- */
  function hasard(l) { return l[Math.floor(Math.random() * l.length)]; }
  function melange(l) { l = l.slice(); for (var i = l.length - 1; i > 0; i--) { var j = Math.floor(Math.random() * (i + 1)), x = l[i]; l[i] = l[j]; l[j] = x; } return l; }
  function ambigu(p, q) { return (PAREIL[p] || []).indexOf(q) >= 0 || (PAREIL[q] || []).indexOf(p) >= 0; }
  function exemplesW(r) { return (D.wregles[r].x || []).map(function (x) { return { s: x[0], a: x[1], d: x[3], n: x[4], w: x, r: r }; }); }
  function preparer(k) {
    var h = hafs(), q = [], vus = {}, i;
    if (k === 'signes') {
      var g = []; D.signes.hafs.forEach(function (y) { g = g.concat(y.l); });
      return melange(g).slice(0, 10).map(function (y) { var x = hasard(lieux(y, 40)), a = melange(g.filter(function (o) { return o !== y && o.id !== 'losange'; })).slice(0, 3); return { x: x, r: y.id, o: melange([y].concat(a)).map(function (o) { return [o.id, o.t]; }), p: y.d, g: y.g }; });
    }
    var sour = /^s\d+$/.test(k) ? +k.slice(1) : 0, chap = !sour && k !== 'tout' && chapitre(k), tous = [];
    D.chapitres[T().l].forEach(function (c) { tous = tous.concat(c.r); });
    tous = tous.filter(function (r) { return !D.regles[r].fiche; });
    var bas = chap ? chap.r : tous.filter(function (r) { return FAM[r] || r === 'izhar' || r === 'madd-sila' || r === 'madd-badal' || /^w-/.test(r); }), sac = {};
    bas.forEach(function (r) { sac[r] = h ? chercher(r, null, sour ? 999 : 80, sour ? [sour] : null) : exemplesW(r); });
    bas = bas.filter(function (r) { return sac[r].length; });
    for (i = 0; q.length < 10 && i < 200; i++) {
      var r = i < bas.length * 2 && i % 2 === 0 ? melange(bas)[0] : hasard(bas); if (!r) break;
      var x = hasard(sac[r]), c = r + cle(x); if (vus[c] && i < 120) continue; vus[c] = 1;
      var ici_ = h ? lire(x.s)[x.a - 1].filter(function (y) { return y.d < x.d + x.n && y.d + y.n > x.d; }).map(function (y) { return y.r; }) : D.chapitres.warsh.reduce(function (o, c) { return o.concat(c.r); }, []).filter(function (y) { return exemples_(y, x); });
      var autre = function (y) { return y !== r && !ambigu(r, y) && ici_.indexOf(y) < 0; }, ch = chapDe(r).r.filter(autre), reste = tous.filter(function (y) { return autre(y) && ch.indexOf(y) < 0; });
      q.push({ x: x, r: r, o: melange([r].concat(melange(ch).slice(0, 3), melange(reste)).slice(0, 4)).map(function (y) { return [y, D.regles[y].t]; }) });
    }
    return q;
  }
  function exemples_(y, x) { return (D.wregles[y].x || []).some(function (q) { return q[0] === x.s && q[1] === x.a && q[3] < x.d + x.n && q[3] + q[4] > x.d; }); }
  function nomTest(k) { return k === 'tout' ? L('Tout le cours', 'كل الأحكام') : k === 'signes' ? L('Les signes', 'العلامات') : /^s\d+$/.test(k) ? nomS(+k.slice(1)) : chapitre(k) ? tC(chapitre(k)) : ''; }
  function vTest() {
    var q = N.q; if (!q || !pret()) return vide('Test');
    if (!q.l.length) return page(L('Test', 'اختبار'), esc(nomTest(q.k)), '<div class="boite large">' + L('Pas assez d’exemples ici pour un test.', 'الأمثلة هنا قليلة لا تكفي للاختبار.') + '</div>' + A.retour());
    var sig = q.k === 'signes';
    if (q.i >= q.l.length) {
      var rate = q.l.filter(function (x) { return x.rep !== x.r; }), vu = {};
      return page(L('Résultat', 'النتيجة'), esc(nomTest(q.k)), '<div class="ap-c ap-centre"><b class="tj-score">' + (q.l.length - rate.length) + L(' sur ', ' من ') + q.l.length + '</b><span>' + (!rate.length ? L('Sans faute, bravo.', 'بلا خطأ، أحسنت.') : rate.length < 4 ? L('Très bien. Relis ce qui suit.', 'جيد جدًّا. راجع ما يلي.') : L('Relis ces points, puis recommence.', 'راجع هذه الأحكام ثم أعد الاختبار.')) + '</span></div>' +
        (rate.length ? '<div class="ap-c ap-liste ap-regles">' + rate.filter(function (x) { if (vu[x.r]) return false; vu[x.r] = 1; return true; }).map(function (x) { var y = sig ? signe(x.r) : D.regles[x.r]; return b('ap-l', (sig ? 'signe:' : 'regle:') + x.r, '<span>' + (fr() ? '<b>' + y.t + '</b><small>' + y.s + '</small>' : '') + z(fr() ? 'z-s' : 'z-l', X && (sig ? X.signes : X.regles)[x.r].t) + '</span><small>' + L('Revoir ›', 'راجع') + '</small>'); }).join('') + '</div>' : '') +
        b('principalb ap-v', 'test:' + q.k, L('Recommencer', 'أعد الاختبار')) + A.retour());
    }
    var x = q.l[q.i], t = texte(x.x.s, x.x.a), m = mots(t, x.x.d, x.x.n), w = t.split(' '), i = Math.max(0, m[0] - 3), f = Math.min(w.length, m[1] + 3), d = w.slice(0, i).join(' ').length + (i ? 1 : 0), fait = x.rep !== undefined, r = !sig && regle(x.r);
    setTimeout(colorier, 0);
    return page(L('Test', 'اختبار'), L('Question ', 'السؤال ') + (q.i + 1) + L(' sur ', ' من ') + q.l.length + ' · ' + esc(nomTest(q.k)), '<div class="ap-j"><i style="width:' + 100 * (q.i + (fait ? 1 : 0)) / q.l.length + '%"></i></div><div class="ap-c"><b>' + (sig ? L('Que veut dire le signe surligné ?', 'ما معنى العلامة المظلّلة؟') : L('Quelle règle sur la partie surlignée ?', 'ما الحكم في الجزء المظلّل؟')) + '</b>' +
      (sig ? '<span class="tj-grand" dir="rtl" lang="ar">' + x.g + '</span>' : '') +
      '<div class="tj-a tj-q' + (hafs() ? '' : ' wa') + '" dir="rtl" lang="ar" data-h=\'' + JSON.stringify([[x.x.d - d, x.x.n, 'z']]) + '\'>' + esc(w.slice(i, f).join(' ')) + '</div><small class="ap-centre">' + esc(nomS(x.x.s)) + L(', verset ', '، آية ') + x.x.a + (f === w.length ? L(' · fin du verset', ' · آخر الآية') : '') + '</small>' +
      b('secondaire', hafs() ? 'j:' + x.x.s + ':' + x.x.a + ':' + i + ':' + (f - 1) : 'jw:' + x.x.w.slice(0, 3).join(':'), L('▶ Écouter', '▶ استمع')) + err() + '</div><div class="tj-rep">' + x.o.map(function (o) {
        return b('tj-o' + (fait ? o[0] === x.r ? ' bon' : o[0] === x.rep ? ' non' : '' : ''), 'rep:' + o[0], '<span>' + (fr() ? o[1] : '') + z(fr() ? 'z-s' : 'z-l', X && (sig ? X.signes : X.regles)[o[0]].t) + '</span><span>' + (fait ? o[0] === x.r ? '✓' : o[0] === x.rep ? '✕' : '' : '') + '</span>', fait ? ' disabled' : ''); }).join('') + '</div>' +
      (fait ? '<div class="ap-c" id="tj-pq"><b>' + (x.rep === x.r ? L('Oui', 'صحيح') : L('Non, c’est « ', 'لا، الجواب: ') + (sig ? tS(x.r) : tR(x.r)) + L(' »', '')) + '</b>' + (fr() ? '<span>' + (sig ? x.p : hafs() && r.q ? qui(r.q, x.x.l) : r.s) + '</span>' : '') + (ar() ? z('z-d', sig ? X.signes[x.r].d : hafs() && X.regles[x.r].q ? qui(X.regles[x.r].q, x.x.l) : aR(x.r).s) : '') + '</div>' + b('principalb ap-v', 'suivante', q.i + 1 < q.l.length ? L('Question suivante', 'السؤال التالي') : L('Voir le résultat', 'النتيجة')) : '') + A.retour());
  }

  /* ---------- s'enregistrer (en option) ---------- */
  function motsDe(l, u) { return (l === 'warsh' ? D.texteWarsh[u.v.join(':')] : A.coran()[u.v[0] - 1][3][u.v[1] - 1][0]).split(' '); }
  function vVoix() {
    if (!S || !pret()) return vide('M’enregistrer');
    var w = motsDe(S.l, S.u), res = S.e === 3 && S.res;
    return A.page('M’enregistrer', (S.l === 'hafs' ? 'Hafs' : 'Warsh') + ' · ' + esc(nomS(S.u.v[0])) + ' · verset ' + S.u.v[1], '<div class="ap-c"><div class="ap-ar tj-voix' + (S.l === 'hafs' ? '' : ' wa') + '" id="ap-ar" dir="rtl" lang="ar" data-vs="' + S.u.v.join(':') + '">' + w.map(function (m, i) { return '<u class="' + (res ? res[i] ? 'bon' : 'non' : '') + '">' + esc(m) + '</u>'; }).join(' ') + '</div>' + b('secondaire', 'lui', '▶ Écouter le récitant') + (S.e === 3 ? '' : err()) + '</div>' + (S.e === 3 ? comparer() : seul()) + A.retour());
  }
  function seul() {
    var en = R && R.etat === 'on', att = R && R.etat !== 'on';
    return '<div class="ap-c ap-micro"><b>' + (en ? 'Je t’écoute. Lis le verset.' : 'À toi : lis le verset.') + '</b><span class="ap-chrono" id="ap-chrono">' + (en ? secondes((Date.now() - R.t0) / 1000) : '') + '</span>' +
      b('principalb ' + (en ? 'ap-stop' : 'ap-v'), en ? 'stop' : 'micro', en ? '■ J’ai fini' : att ? 'Un instant…' : '🎙 Commencer', att ? ' disabled' : '') +
      (S.err ? '<div class="note">' + esc(S.err) + '</div>' : '') + '<small>L’iPhone te demandera d’utiliser le micro. L’enregistrement reste sur ton iPhone et s’efface quand tu quittes cet écran.</small></div>';
  }
  function onde(o) {
    if (!o) return '<span class="ap-o vide"></span>';
    return '<span class="ap-o" aria-hidden="true">' + o.map(function (x) { return '<i style="height:' + Math.max(6, Math.round(100 * x)) + '%"></i>'; }).join('') + '</span>';
  }
  function comparer() {
    var m = S.moi, d = S.lui, n = S.res ? S.res.filter(Boolean).length : 0, q = m && d && m.duree / d.duree;
    if (!m) return seul();
    return '<div class="ap-c"><div class="ap-r">' + b('puce', 'lui', '▶ Lui') + onde(d && d.onde) + '<small>' + (d ? secondes(d.duree) : '') + '</small></div><div class="ap-r">' + b('puce', 'moi', '▶ Moi') + onde(m.onde) + '<small>' + secondes(m.duree) + '</small></div>' +
      (q ? '<span>' + (q < 0.7 ? 'Tu as lu plus vite que lui.' : q > 1.5 ? 'Tu as lu plus lentement que lui.' : 'Ton rythme est proche du sien.') + '</span>' : '') +
      (S.res ? '<div class="ap-r"><span>Mots reconnus</span><b class="' + (n === S.res.length ? 'ap-bon' : 'ap-non') + '">' + n + ' sur ' + S.res.length + '</b></div>' + (n < S.res.length ? '<small>En orange : les mots que la machine n’a pas reconnus.</small>' : '')
        : A.acces() ? b('secondaire', 'verifier', S.envoi ? 'Vérification…' : 'Vérifier les mots', S.envoi ? ' disabled' : '') : '<small>Pour vérifier les mots, relie d’abord cet appareil (Réglages).</small>') +
      '<div class="note" id="ap-err"' + (S.err ? '' : ' hidden') + '>' + esc(S.err || '') + '</div>' + b('secondaire', 'refaire', '🎙 Recommencer') +
      '<small>BLESS vérifie les mots et la durée, pas les règles de tajwid. « Vérifier les mots » envoie ton enregistrement sur internet, seulement quand tu appuies.</small></div>';
  }

  /* ---------- le son ---------- */
  function sources(l, u) {
    if (l === 'hafs') return [{ url: SON + 'Husary_Muallim_128kbps/' + f3(u.v[0]) + f3(u.v[1]) + '.mp3', de: 0, v: u.v }];
    var q = RECIT[T().rec];
    return [{ url: SON + q.d + f3(u.v[0]) + f3(q.n === 'warsh' ? u.v[1] : u.h) + '.mp3', de: 0, v: u.v }];
  }
  function lecteurSon() {
    if (el) return el;
    el = document.createElement('audio'); el.preload = 'auto';
    el.addEventListener('ended', function () { bout(); });
    el.addEventListener('error', function () { if (P && el.getAttribute('src')) panne(); });
    return el;
  }
  function joue() { return !!(P && !P.pause && P.genre === 'suite'); }
  /* o = { genre, l: [{ url, de, a, v }], v } */
  function lancer(o) {
    arreter(); A.silence();
    P = o; P.i = 0; P.pause = false; P.pret = false;
    piste(); clearInterval(tic); tic = setInterval(suivre, 50); maj();
  }
  function piste() {
    var e = lecteurSon(), x = P.l[P.i], moi = P;
    P.pret = false; x.rep = S || !x.v ? null : reperes(x.v[0], x.v[1]);
    if (S && S.l === 'hafs' && x.v) x.rep = reperes(x.v[0], x.v[1]);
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
  function bout() { if (!P || P.pause) return; if (++P.i < P.l.length) return piste(); arreter(); maj(); }
  function suivre() {
    if (!P || P.pause || !P.pret) return;
    var x = P.l[P.i], t = el.currentTime;
    if (x.a && t >= x.a) { el.pause(); return bout(); }
    allumer(x, t);
  }
  function eteindre() { document.querySelectorAll('u.on').forEach(function (u) { u.classList.remove('on'); }); }
  function allumer(x, t) {   /* le mot dit s'allume dans le texte */
    var z = x.v && document.querySelector('[data-vs="' + x.v.join(':') + '"]'), on = -1;
    if (!z || !x.rep || P.genre === 'moi') return;
    x.rep.forEach(function (r, i) { if (t >= r[0] && t < r[1] + 0.02) on = i; });
    var u = z.querySelectorAll('u'), k = u[on]; if (k && k.classList.contains('on')) return;
    eteindre(); if (!k) return; k.classList.add('on');
    if (P.genre === 'suite' && !N.f) { var q = k.getBoundingClientRect(); if (q.bottom > innerHeight - 120 || q.top < 60) k.scrollIntoView({ block: 'center', behavior: 'smooth' }); }
  }
  function arreter() {
    clearInterval(tic); tic = 0; P = null;
    if (el) el.pause();
    eteindre();
    document.querySelectorAll('.tj-l.on').forEach(function (x) { x.classList.remove('on'); });
  }
  function maj() { var x = document.getElementById('ap-jouer'); if (x) x.textContent = joue() ? L('❚❚ Pause', '❚❚ توقّف') : L('▶ Écouter', '▶ استمع'); }
  function dire(m) { var x = document.getElementById('ap-err'); if (x) { x.textContent = m || ''; x.hidden = !m; } }
  function panne() { arreter(); maj(); dire(ERREUR_SON); }
  function jouerMots(v) {
    var q = v.split(':').map(Number), x = sources('hafs', { v: [q[0], q[1]] })[0], r = reperes(q[0], q[1]), deja = P && P.cle === v; dire('');
    if (deja) { arreter(); return maj(); }
    if (r && r[q[3]]) { x.de = Math.max(0, r[q[2]][0] - 0.03); if (q[3] < r.length - 1) x.a = r[q[3]][1] + 0.03; }
    lancer({ genre: 'mot', cle: v, l: [x], v: T().v }); marquer('j:' + v);
  }
  function marquer(k) { var x = document.querySelector('.tj-l[data-l="' + k + '"]'); if (x) x.classList.add('on'); }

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
    var s = S, l = sources(S.l, S.u);
    if (S.lui) return;
    Promise.all(l.map(function (x) { return fetch(x.url).then(function (r) { if (!r.ok) throw new Error(r.status); return r.blob(); }).then(function (z) { return Versets._.son(z, 0); }).then(function (u) { return mesurer(u, x.de); }); })).then(function (m) {
      if (S !== s || m.indexOf(null) >= 0) return;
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
      S.res = reconnus(motsDe(S.l, S.u), l.map(function (x) { return x[0]; }).join(' ').split(/\s+/));
    }).catch(function (e) {
      if (S !== s || S.moi !== m) return;
      var c = e && e.code;
      S.err = c === 'quota' ? 'La vérification gratuite est épuisée pour aujourd’hui. Compare à l’oreille, et reviens demain.' : c === 403 ? 'Relie d’abord cet appareil (Réglages).' : c === 'reseau' ? 'Pas de réponse d’internet. Réessaie dans un moment.' : 'La vérification n’est pas disponible pour le moment. Compare à l’oreille.';
    }).then(function () { if (S === s && S.moi === m) { S.envoi = false; if (A.vue() === 'tartil') A.render(); } });
  }

  /* ---------- les boutons ---------- */
  function nettoyer() { annuler(); arreter(); oublierVoix(); N.f = null; if (window.CSS && CSS.highlights) ['v', 'p', 'g', 'b', 'r', 'o', 'n', 'm', 'z'].forEach(function (c) { CSS.highlights.delete('tj-' + c); }); }
  function haut() { window.scrollTo(0, 0); }
  function aller(vue) { if (A.vue() === vue) { arreter(); A.render(); haut(); } else A.ouvrir(vue); }
  function ouvrirS(s, a) { N.sourate = s; N.f = null; N.vers = a || 0; N.partie = 0; if (a) parties(s).forEach(function (p, i) { if (a >= p[0] && a <= p[1]) N.partie = i; }); aller('tartilsourate'); }
  function choix() { var x = document.getElementById('tj-s'); return x ? +x.value : 0; }
  var FAIRE = {
    lecture: function (v) { T().l = v === 'warsh' ? 'warsh' : 'hafs'; A.save(); A.render(); },
    langue: function (g) { T().g = g; A.save(); A.render(); },
    onglet: function (o) { T().o = o; A.save(); A.render(); },
    chap: function (id) { N.chap = id; aller('tartilchap'); },
    regle: function (id) { N.regle = id; N.lettre = ''; N.nb = 0; N.mode = 'choisis'; aller('tartilregle'); },
    signe: function (id) { N.signe = id; N.nb = 0; aller('tartilsigne'); },
    filtre: function (x) { arreter(); N.lettre = N.lettre === x ? '' : x; N.nb = 0; A.render(); },
    mode: function (x) { arreter(); N.mode = x; N.nb = 0; A.render(); },
    plus: function () { N.nb = (N.nb || (A.vue() === 'tartilsigne' ? 8 : 20)) + 20; A.render(); },
    ajoute: function () { var s = choix(); if (s && T().s.indexOf(s) < 0) { T().s.push(s); A.save(); } A.render(); },
    apprends: function (s) { if (T().s.indexOf(+s) < 0) T().s.push(+s); A.save(); A.render(); },
    oublie: function (s) { var t = T(); t.s = t.s.filter(function (x) { return x !== +s; }); A.save(); A.render(); },
    ouvre: function () { var s = choix(); if (s) ouvrirS(s); },
    sourate: function (s) { ouvrirS(+s); },
    verset: function (v) { v = v.split(':'); ouvrirS(+v[0], +v[1]); },
    partie: function (i) { arreter(); N.partie = Math.max(0, +i); N.f = null; A.render(); haut(); },
    couleur: function (c) { var t = T(); if (t.z[c]) delete t.z[c]; else t.z[c] = 1; A.save(); A.render(); },
    mot: function (v) { v = v.split(':'); toucher(+v[0], +v[1]); },
    autre: function (i) { N.f.i = +i; fiche(); },
    ferme: function () { N.f = null; fiche(); },
    j: jouerMots,
    jw: function (v) { var q = v.split(':').map(Number), deja = P && P.cle === v; dire(''); if (deja) return arreter(); lancer({ genre: 'mot', cle: v, l: sources('warsh', { v: [q[0], q[1]], h: q[2] }), v: T().v }); marquer('jw:' + v); },
    versetj: function (a) {
      if (P && P.genre === 'suite' && (P.a === +a || +a === parties(N.sourate)[N.partie || 0][0])) { P.pause = !P.pause; if (P.pause) el.pause(); else { A.silence(); demarrer(); } return maj(); }
      var s = N.sourate, p = parties(s)[N.partie || 0], l = []; dire(''); if (N.f) { N.f = null; fiche(); }
      for (var i = +a; i <= p[1]; i++) l.push(sources('hafs', { v: [s, i] })[0]);
      lancer({ genre: 'suite', a: +a, l: l, v: T().v });
    },
    vitesse: function () { var t = T(), x = document.querySelector('[data-arg="vitesse"]'); t.v = VITESSES[(VITESSES.indexOf(t.v) + 1) % 3]; if (P && el) { P.v = t.v; el.playbackRate = t.v; } A.save(); if (x) x.textContent = L('Vitesse ', 'السرعة ') + virgule(t.v); },
    recitant: function (k) { if (!RECIT[k]) return; arreter(); T().rec = k; A.save(); A.render(); },
    test: function (k) { N.q = { k: k, i: 0, l: preparer(k) }; aller('tartiltest'); },
    rep: function (r) {
      var q = N.q, x = q && q.l[q.i], t = T(); if (!x || x.rep !== undefined) return;
      x.rep = r;
      if (q.k !== 'signes') { var a = t.a[t.l] || (t.a[t.l] = {}); if (r === x.r) delete a[x.r]; else a[x.r] = 1; }
      if (q.i === q.l.length - 1) { var n = q.l.filter(function (y) { return y.rep === y.r; }).length, k = t.l + ':' + q.k; n = Math.round(10 * n / q.l.length); if (!(t.q[k] >= n)) t.q[k] = n; }
      A.save(); A.render(); var z = document.getElementById('tj-pq'); if (z && z.getBoundingClientRect().bottom > innerHeight) z.scrollIntoView({ block: 'center' });
    },
    suivante: function () { arreter(); N.q.i++; A.render(); haut(); },
    voix: function (v) { var q = v.split(':').map(Number); S = { l: T().l, u: { v: [q[0], q[1]], h: q[2] }, e: 2 }; A.ouvrir('tartil'); },
    micro: enregistrer,
    stop: stop,
    refaire: function () { arreter(); S.err = null; S.e = 2; A.render(); haut(); },
    lui: function () { dire(''); lancer({ genre: 'lui', l: sources(S.l, S.u), v: 1 }); },
    moi: function () { if (S.moi) lancer({ genre: 'moi', l: [{ url: S.moi.url, de: 0 }], v: 1 }); },
    verifier: verifier
  };
  function agir(arg) { var i = String(arg || '').indexOf(':'), k = i < 0 ? arg : arg.slice(0, i); if (FAIRE[k]) FAIRE[k](i < 0 ? undefined : arg.slice(i + 1)); }

  if (typeof document !== 'undefined') {
    document.addEventListener('visibilitychange', function () { if (document.hidden && R) stop(); });
    document.addEventListener('click', function (e) { if (e.clientX || e.clientY) ici = { x: e.clientX, y: e.clientY }; }, true);
    document.addEventListener('change', function (e) { if (e.target && e.target.id === 'tj-p') FAIRE.partie(e.target.value); });
  }

  return { relier: function (x) { A = x; }, onglet: onglet, vues: { tartil: vVoix, tartilchap: vChap, tartilregle: vRegle, tartilsigne: vSigne, tartilsourate: vSourate, tartiltest: vTest }, agir: agir, quitter: nettoyer, _: { reconnus: reconnus, mesurer: mesurer, sources: sources, preparer: preparer, reperes: reperes, etat: function () { return { S: S, P: P, R: R, el: el, N: N, REP: REP }; } } };
})();
if (typeof module !== 'undefined') module.exports = Tartil;
