/* Trouve les règles de tajwid (Hafs) dans le texte de l'app, à partir des signes du mushaf de Médine :
   ۡ = lettre dite clairement, lettre nue = fondue ou cachée, tanwîn décalé = fondu ou caché, ۢ / ۭ = iqlâb.
   Rend [{ r: règle, d: début, n: longueur, l: lettre qui décide, g: vrai si la sila est longue }], dans l'ordre du texte. */
var Tajwid = (function () {
  'use strict';
  var L = /[\u0621-\u063a\u0641-\u064a\u0671\u066e-\u066f]/, SUK = '\u06e1', SH = '\u0651', MADD = '\u0653', TAT = '\u0640';
  var HAMZA = 'ءأإؤئ', GORGE = 'هعحغخ', HAUT = 'خصضغطقظ', VOY = /[\u064b-\u0650\u0670\u08f0-\u08f2]/;
  var SORTIE = { 'دت': 1, 'تد': 1, 'تط': 1, 'طت': 1, 'ذظ': 1, 'ثذ': 1, 'بم': 1 };
  /* Lettres isolées au début de 29 sourates (et 42:2) : le premier mot du verset. */
  var DEBUT = { 2: 1, 3: 1, 7: 1, 10: 1, 11: 1, 12: 1, 13: 1, 14: 1, 15: 1, 19: 1, 20: 1, 26: 1, 27: 1, 28: 1, 29: 1, 30: 1, 31: 1, 32: 1, 36: 1, 38: 1, 40: 1, 41: 1, 42: 1, 43: 1, 44: 1, 45: 1, 46: 1, 50: 1, 68: 1 };
  function grappes(t) {   /* lettres avec leurs signes ; esp = premier du mot */
    var g = [], esp = true;
    for (var i = 0; i < t.length; i++) {
      var c = t[i];
      if (c === ' ') { esp = true; continue; }
      if (c === '\u06de' || c === '\u06e9' || c === '\u2009') continue;
      if (L.test(c) && c !== TAT || c === TAT) { g.push({ c: c, m: '', d: i, n: 1, esp: esp }); esp = false; }
      else if (g.length) { var z = g[g.length - 1]; z.m += c; z.n = i + 1 - z.d; }
    }
    return g.filter(function (x) { return x.c !== TAT || x.m; });   /* un trait de liaison sans signe ne compte pas */
  }
  function a_(x, s) { return !!x && x.m.indexOf(s) >= 0; }
  function hamza(x) { return !!x && (HAMZA.indexOf(x.c) >= 0 || /[\u0654\u0655]/.test(x.m)); }
  function sonne(x) { return a_(x, '\u064e') ? 'a' : a_(x, '\u064f') ? 'u' : a_(x, '\u0650') ? 'i' : /[\u064b\u08f0]/.test(x.m) ? 'an' : /[\u064c\u08f1]/.test(x.m) ? 'un' : /[\u064d\u08f2]/.test(x.m) ? 'in' : ''; }
  function analyser(t, s, v) {
    var g = grappes(t), out = [], i, debut = 0;
    function a(r, x, y, l, long) { out.push({ r: r, d: x.d, n: (y || x).d + (y || x).n - x.d, l: l || (y || x).c, g: !!long }); }
    if ((DEBUT[s] && v === 1) || (s === 42 && v === 2)) { debut = g.findIndex(function (x, k) { return k && x.esp; }); if (debut < 0) debut = g.length; for (i = 0; i < debut; i++) if (a_(g[i], MADD)) a('madd-lettres', g[i]); }
    function muet(k) { var x = g[k]; return x.c === 'ا' && !/[\u064b-\u0650\u0653\u0654\u0655\u0670]/.test(x.m) || x.c === 'ى' && !x.m || a_(x, '\u0652') || (x.c === 'و' && !x.m && g[k + 1] && g[k + 1].c === 'ا' && a_(g[k + 1], '\u0652')); }
    function suivante(k) { for (k++; k < g.length; k++) if (!muet(k)) return g[k]; return null; }
    /* La longue simple (2 temps) : la lettre longue nue après sa voyelle, ou le petit alif. */
    function longue(k) {
      var x = g[k], p = g[k - 1]; if (!x || a_(x, MADD)) return false;
      if (a_(x, '\u0670') && x.c !== 'ى') return true;
      if (!p || x.esp) return false;
      if (x.c === 'ى') return x.m === '\u0670';
      if (x.m) return false;
      var y = sonne(p); return x.c === 'ا' ? y === 'a' : x.c === 'و' ? y === 'u' : x.c === 'ي' ? y === 'i' : false;
    }
    var z = g.length - 1;
    for (i = debut; i < g.length; i++) {
      var x = g[i], n = g[i + 1], w = suivante(i), son = sonne(x), tan = /[\u064b-\u064d]/.test(x.m), ouvert = /[\u08f0-\u08f2]/.test(x.m);
      var nue = !/[\u064b-\u0653\u0670\u06e1\u06e2\u06ed\u08f0-\u08f2]/.test(x.m), dernier = i === z, w2 = w && w.c === 'ٱ';
      /* noun sâkin et tanwîn */
      if (/[\u06e2\u06ed]/.test(x.m)) { if (w) a('iqlab', x, w); }
      else if (w && ((x.c === 'ن' && nue) || ouvert)) a('ينمو'.indexOf(w.c) >= 0 ? 'idgham-nez' : 'لر'.indexOf(w.c) >= 0 ? 'idgham-sans' : 'ikhfa', x, w);
      else if (w && ((x.c === 'ن' && a_(x, SUK)) || tan) && (GORGE.indexOf(w.c) >= 0 || hamza(w))) a('izhar', x, w, hamza(w) ? 'ء' : w.c);
      else if (x.c === 'ن' && a_(x, SUK) && n && !n.esp && 'يو'.indexOf(n.c) >= 0) a('izhar-mot', x, n);
      /* mîm sâkin */
      if (x.c === 'م' && w && nue && w.c === 'ب') a('mim-ikhfa', x, w);
      else if (x.c === 'م' && w && nue && w.c === 'م') a('mim-idgham', x, w);
      else if (x.c === 'م' && w && a_(x, SUK)) a('mim-izhar', x, w);
      if ('نم'.indexOf(x.c) >= 0 && a_(x, SH) && !x.esp) a('ghunna', x);
      if ('قطبجد'.indexOf(x.c) >= 0) { if (dernier) a('qalqala-g', x); else if (a_(x, SUK)) a('qalqala', x); }
      /* lettres fondues */
      if (nue && n && a_(n, SH) && 'بتثدذطظلقكر'.indexOf(x.c) >= 0) {
        if (x.c === 'ل' && !n.esp) { if (i && 'اٱ'.indexOf(g[i - 1].c) >= 0 && n.c !== 'ل') a('lam-solaire', x, n); }
        else a(x.c === n.c ? 'jumelles' : SORTIE[x.c + n.c] ? 'meme-sortie' : 'proches', x, n);
      } else if (x.c === 'ط' && a_(x, SUK) && n && n.c === 'ت') a('meme-sortie', x, n);
      /* les madd */
      if (a_(x, MADD)) {
        if (x.c === 'ه' && /[\u06e5\u06e6]/.test(x.m)) { if (w) a('madd-sila', x, w, 'ه', true); }
        else if (x.c === 'أ') a('madd-badal', x);
        else if (n && !n.esp && (a_(n, SH) || a_(n, SUK) || (x.c === 'ا' && n.c === 'ل' && nueL(n) && g[i - 1] && g[i - 1].c === 'ء'))) a('madd-6', x, n);
        else if (n && !n.esp && hamza(n)) {
          var b = i, m = ''; while (!g[b].esp) b--; for (; b < i; b++) m += g[b].c;
          var mot = m + x.c; a(/^[وف]?[يه]ـ?$/.test(mot) && t.charAt(n.d) !== '\u0621' ? 'madd-separe' : 'madd-colle', x, n);
        } else if (w && hamza(w) && w.esp) a('madd-separe', x, w);
      } else if (x.c === 'ه' && /[\u06e5\u06e6]/.test(x.m) && !dernier && n.esp) a('madd-sila', x, null, 'ه');
      else if (longue(i) && !dernier) {
        var h = a_(x, '\u0670') && x.c !== 'ى' ? x : g[i - 1];
        if (i === z - 1 && !/[\u064b\u08f0]/.test(g[z].m)) a('madd-arid', h, g[z]);
        else if (hamza(h) && !n.esp && !hamza(n)) a('madd-badal', h, x);
        else if (!(n.esp && n.c === 'ٱ') && !(n.c === 'ا' && a_(n, '\u0652') && g[i + 2] && g[i + 2].c === 'ٱ')) a('madd-nat', h, x);
      }
      if (i === z - 1 && 'وي'.indexOf(x.c) >= 0 && a_(x, SUK) && i && sonne(g[i - 1]) === 'a') a('madd-lin', g[i - 1], g[z]);
      if (son === 'an' && x.c !== 'ة' && ((i === z - 1 && n.c === 'ا') || (dernier && x.c === 'ء'))) a('madd-iwad', x, g[z]);
      /* épais ou fin */
      if (HAUT.indexOf(x.c) >= 0 && !nue) a('istila', x);
      if (x.c === 'ر' && !dernier && !a_(x, '\u065c') && !/[\u06ea]/.test(x.m)) {
        if (son) a(son[0] === 'i' ? 'ra-fin' : 'ra-epais', x);
        else if (a_(x, SUK) && i) {
          var av = g[i - 1], q = av.c === 'ٱ' ? 'a' : sonne(av);
          if (q === 'a' || q === 'u') a('ra-epais', x);
          else if (q === 'i' && !(n && !n.esp && HAUT.indexOf(n.c) >= 0)) a('ra-fin', x);
          else if (q === 'i' && n.c !== 'ق') a('ra-epais', x);
        }
      }
      if (x.c === 'ل' && a_(x, SH) && n && n.c === 'ه' && !a_(n, SUK) && i && g[i - 1].c === 'ل' && (!g[i + 2] || g[i + 2].esp || g[i + 2].c === 'م')) {
        if (a_(g[i - 1], '\u0650')) a('lam-fin', g[i - 1], n);
        else { for (var k = i - 2, o = 'a'; k >= 0; k--) if (VOY.test(g[k].m)) { o = sonne(g[k]) || 'a'; break; } a(o === 'i' || o.length > 1 ? 'lam-fin' : 'lam-epais', x, n); }
      }
      /* cas uniques de Hafs */
      if (a_(x, '\u06dc')) a(x.c === 'ص' ? 'sin' : 'sakt', x);
      if (a_(x, '\u065c')) a(x.c === 'ر' ? 'imala' : 'autre', x);
      if (a_(x, '\u06ec')) a(hamza(x) || x.c === 'ا' || x.c === 'آ' ? 'tashil' : 'ishmam', x);
    }
    return out.sort(function (p, q) { return p.d - q.d || q.n - p.n; });
  }
  function nueL(x) { return !/[\u064b-\u0653\u06e1]/.test(x.m); }
  return { analyser: analyser, grappes: grappes };
})();
if (typeof module !== 'undefined') module.exports = Tajwid;
