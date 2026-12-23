/* BLESS : les paroles d'un morceau (mc-53).
   1. Le titre, l'artiste et la durée servent à chercher dans LRCLIB (base de paroles gratuite, sans compte).
   2. Deux extraits de 28 s passent par le facteur (Whisper chez Cloudflare) ; jamais le fichier entier.
   3. Ici, on compare les mots entendus avec chaque texte trouvé. Le texte n'est « confirmé » que si les mots correspondent. */
var Paroles = (function () {
  'use strict';
  var API = 'https://lrclib.net/api/', FEN = 28, HZ = 16000;

  /* ---------- mots ---------- */
  function plat(t) {
    return String(t || '').toLowerCase().normalize('NFD').replace(/[\u0300-\u036f\u0610-\u061a\u064b-\u065f\u0670\u06d6-\u06ed\u0640]/g, '')
      .replace(/[أإآٱ]/g, 'ا').replace(/ى/g, 'ي').replace(/ة/g, 'ه').replace(/œ/g, 'oe').replace(/æ/g, 'ae').replace(/ß/g, 'ss').replace(/['’‘`]/g, '');
  }
  function mots(t) { return plat(t).replace(/([\u3040-\u30ff\u3400-\u9fff])/g, ' $1 ').split(/[^\p{L}\p{N}]+/u).filter(Boolean); }
  function arabe(t) { var a = (String(t).match(/[\u0621-\u064a]/g) || []).length, l = (String(t).match(/[a-zà-ÿ]/gi) || []).length; return a > l; }
  /* Même mot écrit en arabe ou en lettres latines (« 3omri », « عمري ») : on ne garde que les consonnes, par familles de sons. */
  var AR = { 'ب': 'b', 'ت': 't', 'ث': 't', 'ط': 't', 'ج': 'j', 'ح': 'h', 'خ': 'k', 'ه': 'h', 'د': 'd', 'ذ': 'd', 'ض': 'd', 'ظ': 'd', 'ر': 'r', 'ز': 'z', 'س': 's', 'ش': 's', 'ص': 's', 'غ': 'g', 'ف': 'f', 'ڤ': 'f', 'ق': 'k', 'ك': 'k', 'گ': 'g', 'ل': 'l', 'م': 'm', 'ن': 'n' };
  function os(w) {
    var r = arabe(w) ? w.split('').map(function (c) { return AR[c] || ''; }).join('')
      : w.replace(/kh|5/g, 'K').replace(/gh/g, 'G').replace(/ch|sh/g, 'S').replace(/th/g, 't').replace(/dh/g, 'd').replace(/7/g, 'h').replace(/9|q|c/g, 'k').replace(/p/g, 'b').replace(/v/g, 'f').replace(/[aeiouyw0-9]/g, '').toLowerCase();
    return r.replace(/(.)\1+/g, '$1');
  }
  function proche(a, b) {
    if (a === b) return true;
    var n = Math.max(a.length, b.length), m = Math.min(a.length, b.length);
    if (m < 4 || m / n < 0.75) return false;
    var p = [], i, j;
    for (j = 0; j <= b.length; j++) p[j] = j;
    for (i = 1; i <= a.length; i++) { var d = p[0]; p[0] = i; for (j = 1; j <= b.length; j++) { var s = p[j]; p[j] = Math.min(p[j] + 1, p[j - 1] + 1, d + (a[i - 1] === b[j - 1] ? 0 : 1)); d = s; } }
    return 1 - p[b.length] / n >= 0.75;
  }
  /* Le meilleur passage commun : rend les paires [n° du mot entendu, n° du mot du texte]. */
  function aligner(H, L, egal) {
    var h = H.length, l = L.length, S = new Int16Array((h + 1) * (l + 1)), T = new Uint8Array((h + 1) * (l + 1)), best = 0, ou = 0, w = l + 1;
    for (var i = 1; i <= h; i++) for (var j = 1; j <= l; j++) {
      var k = i * w + j, d = S[k - w - 1] + (egal(H[i - 1], L[j - 1]) ? 2 : -1), u = S[k - w] - 1, g = S[k - 1] - 1, v = Math.max(0, d, u, g);
      S[k] = v; T[k] = !v ? 0 : v === d ? 1 : v === u ? 2 : 3;
      if (v > best) { best = v; ou = k; }
    }
    var paires = [];
    while (ou && T[ou]) {
      if (T[ou] === 1) { var a = Math.floor(ou / w) - 1, b = ou % w - 1; if (egal(H[a], L[b])) paires.unshift([a, b]); ou -= w + 1; }
      else ou -= T[ou] === 2 ? w : 1;
    }
    return paires;
  }

  /* ---------- texte avec les heures : « [01:14.20] ligne » ---------- */
  function lignes(lrc) {
    var out = [];
    String(lrc || '').split(/\r?\n/).forEach(function (r) {
      var h = r.match(/\[\d+:\d+(?:[.:]\d+)?\]/g); if (!h) return;
      var txt = r.replace(/\[\d+:\d+(?:[.:]\d+)?\]|<\d+:\d+(?:[.:]\d+)?>/g, '').trim();
      h.forEach(function (x) { var m = /(\d+):(\d+)(?:[.:](\d+))?/.exec(x); out.push([+m[1] * 60 + +m[2] + (m[3] ? +('0.' + m[3]) : 0), txt]); });
    });
    return out.sort(function (a, b) { return a[0] - b[0]; });
  }
  /* Entendu : [{ t0, m: [[mot, début, fin], …] }]. Rend { part: 0 à 1, n: mots reconnus, decal: secondes ou null }. */
  function comparer(entendu, f) {
    var lg = f.lignes && f.lignes.length ? f.lignes : null, src = lg || String(f.texte || '').split('\n').map(function (x) { return [null, x]; });
    var L = [], quand = [];
    src.forEach(function (r) { mots(r[1]).forEach(function (w, i) { L.push(w); quand.push(i === 0 ? r[0] : null); }); });
    var tous = entendu.map(function (e) { return e.m.map(function (x) { return x[0]; }).join(' '); }).join(' ');
    var croise = arabe(tous) !== arabe(L.join(' ')), LL = croise ? L.map(os) : L, n = 0, total = 0, decs = [], unique = {};
    entendu.forEach(function (e) {
      var H = [], h = [];
      e.m.forEach(function (x) { mots(x[0]).forEach(function (w, i) { H.push(croise ? os(w) : w); h.push(i === 0 ? e.t0 + x[1] : null); }); });
      var p = aligner(H, LL, croise ? function (a, b) { return a.length > 1 && a === b; } : proche), d = [];
      if (croise) total += H.filter(function (w) { return w.length > 1; }).length; else total += H.length;
      n += p.length;
      p.forEach(function (x) { unique[H[x[0]]] = 1; if (quand[x[1]] !== null && h[x[0]] !== null) d.push(h[x[0]] - quand[x[1]]); });
      d.sort(function (a, b) { return a - b; });
      if (d.length >= 2) decs.push(d[Math.floor(d.length / 2)]);
    });
    /* Refrain chanté plusieurs fois : le passage retrouvé peut être le mauvais. On ne corrige l'heure que si les deux extraits disent la même chose. */
    var decal = decs.length === 2 && Math.abs(decs[0] - decs[1]) < 1.5 ? (decs[0] + decs[1]) / 2 : null;
    return { part: total ? n / total : 0, n: n, total: total, varies: Object.keys(unique).length, decal: decal };
  }
  /* Réglé sur 16 vraies chansons : la bonne donne 35 à 90 %, une autre chanson jamais plus de 8 %. */
  function sur(c) { return c.n >= 10 && c.varies >= 6 && c.part >= 0.33; }

  /* ---------- LRCLIB ---------- */
  function nettoyer(t) {
    return String(t || '').replace(/\.(mp3|m4a|mp4|mov|wav|aac|flac)$/i, '').replace(/[_]+/g, ' ')
      .replace(/[\(\[\{][^\)\]\}]*(official|officiel|clip|video|vidéo|audio|lyric|paroles|remaster|visuali[sz]er|hd|hq|4k|prod|exclusive|كلمات|حصري|فيديو|الرسمي)[^\)\]\}]*[\)\]\}]/gi, ' ')
      .replace(/\b(official (music )?(video|audio)|clip officiel|lyrics? video|music video|lyrics)\b/gi, ' ').replace(/[\(\[]\s*(feat|ft)\.?[^\)\]]*[\)\]]/gi, ' ').replace(/\s(feat|ft)\.?\s.*$/i, ' ')
      .replace(/^\s*\d{1,3}\s*[.\-–]\s+/, '').replace(/\s+/g, ' ').replace(/^[\s\-–|]+|[\s\-–|]+$/g, '').trim();
  }
  /* Le titre et l'artiste probables, du plus sûr au moins sûr. */
  function pistes(x) {
    var l = [], vu = {};
    function mettre(t, a) { t = nettoyer(t); a = nettoyer(a); var k = plat(t + '|' + a); if (t && !vu[k]) { vu[k] = 1; l.push({ titre: t, artiste: a }); } }
    var noms = [x.titre, x.nom, x.nomFichier].filter(Boolean);
    noms.forEach(function (n) {
      var p = nettoyer(n).split(/\s+[-–|]\s+/);
      if (p.length > 1) { mettre(p[1], p[0]); mettre(p[0], p[1]); }
      if (p.length < 2 || x.artiste) mettre(n, x.artiste);
    });
    if (x.artiste && x.titre) l.sort(function (a, b) { return (plat(b.titre) === plat(nettoyer(x.titre)) && b.artiste ? 1 : 0) - (plat(a.titre) === plat(nettoyer(x.titre)) && a.artiste ? 1 : 0); });
    return l.filter(function (p) { return !/^(piste|track|titre|audio|enregistrement|recording|sans titre|video|img|unknown)?\s*[\d\s.\-]*$/i.test(p.titre); }).slice(0, 4);
  }
  function ressemble(a, b) {
    var A = mots(a), B = mots(b); if (!A.length || !B.length) return 0;
    var croise = arabe(a) !== arabe(b); if (croise) { A = A.map(os).filter(Boolean); B = B.map(os).filter(Boolean); }
    var n = A.filter(function (w) { return B.some(function (z) { return proche(w, z); }); }).length, m = B.filter(function (w) { return A.some(function (z) { return proche(w, z); }); }).length;
    return A.length + B.length ? (n + m) / (A.length + B.length) : 0;
  }
  var dernier = 0;
  function demander(chemin, essai) {
    var att = Math.max(0, dernier + 500 - Date.now()); dernier = Date.now() + att;
    return new Promise(function (r) { setTimeout(r, att); }).then(function () { return fetch(API + chemin); }).catch(function () { var e = new Error('réseau'); e.code = 'reseau'; throw e; }).then(function (r) {
      if (r.ok) return r.json();
      if (r.status === 404) return [];
      if ((essai || 0) < 2) { var s = Math.min(20, +(r.headers.get('retry-after') || 3)); return new Promise(function (o) { setTimeout(o, s * 1000 + 300); }).then(function () { return demander(chemin, (essai || 0) + 1); }); }
      var e = new Error('LRCLIB ' + r.status); e.code = 'base'; throw e;
    });
  }
  /* Rend les textes possibles, le plus probable d'abord : { id, titre, artiste, album, duree, lignes, texte, instru, note, fort }. */
  function chercher(x) {
    var essais = [], ps = pistes(x), vus = {}, out = [];
    ps.forEach(function (p) {
      if (p.artiste) essais.push([p, 'search?track_name=' + encodeURIComponent(p.titre) + '&artist_name=' + encodeURIComponent(p.artiste)]);
    });
    if (ps[0]) essais.push([ps[0], 'search?q=' + encodeURIComponent((ps[0].titre + ' ' + ps[0].artiste).trim())]);
    if (ps[0] && ps[0].artiste) essais.push([ps[0], 'search?track_name=' + encodeURIComponent(ps[0].titre)]);
    return essais.reduce(function (ch, e) {
      return ch.then(function () {
        if (out.some(function (f) { return f.fort; })) return;
        return demander(e[1]).then(function (l) {
          (Array.isArray(l) ? l : []).forEach(function (d) {
            if (vus[d.id]) return; vus[d.id] = 1;
            if (!d.plainLyrics && !d.syncedLyrics && !d.instrumental) return;
            var st = ressemble(e[0].titre, d.trackName), sa = e[0].artiste ? ressemble(e[0].artiste, d.artistName) : 0, ec = x.duree && d.duration ? Math.abs(x.duree - d.duration) : 30;
            if (st < 0.5) return;
            var lg = lignes(d.syncedLyrics);
            out.push({ id: d.id, titre: d.trackName, artiste: d.artistName, album: d.albumName || '', duree: Math.round(d.duration || 0), lignes: lg.length ? lg : null,
              texte: d.plainLyrics || lg.map(function (r) { return r[1]; }).join('\n'), instru: !!d.instrumental && !d.plainLyrics,
              note: st * 3 + sa * 3 + (ec <= 2 ? 3 : ec <= 5 ? 2 : ec <= 15 ? 1 : 0) + (lg.length ? 0.5 : 0), fort: st >= 0.85 && sa >= 0.7 && ec <= 3 });
          });
        });
      });
    }, Promise.resolve()).then(function () {
      out.sort(function (a, b) { return b.note - a.note; });
      var textes = {};   /* la même chanson est souvent là plusieurs fois : un seul exemplaire de chaque texte */
      return out.filter(function (f) { var k = f.instru ? 'instru' : mots(f.texte).slice(0, 60).join(' '); if (textes[k]) return false; textes[k] = 1; return true; }).slice(0, 6);
    });
  }

  /* ---------- extraits ---------- */
  function extraits(tot, f) {
    if (tot <= FEN + 4) return [0];
    var max = tot - FEN, cib = [0.3, 0.62].map(function (p) { return Math.min(max, tot * p); });
    if (!f || !f.lignes) return cib;
    /* Avec les heures du texte, on prend les moments les plus chantés, un dans chaque moitié. */
    function dense(a, b) { var best = -1, t0 = a; for (var t = a; t <= b; t += 4) { var n = 0; f.lignes.forEach(function (r) { if (r[0] >= t && r[0] < t + FEN - 3) n += mots(r[1]).length; }); if (n > best) { best = n; t0 = t; } } return best > 0 ? t0 : null; }
    var mi = max / 2, a = dense(0, Math.max(0, mi - FEN / 2)), b = dense(Math.min(max, mi + FEN / 2), max);
    return [a === null ? cib[0] : a, b === null ? cib[1] : b];
  }
  /* o = { son: x, blob, envoyer(b64) -> Promise(mots) ou null, progres(texte) }
     Rend { etat: 'ok' | 'titre' | 'doute' | 'inconnu' | 'instru', choix: [textes], i, decal, sansEcoute: code } */
  function trouver(o) {
    o.progres('Recherche du titre…');
    return chercher(o.son).then(function (l) {
      if (!l.length) return { etat: 'inconnu', choix: [] };
      if (l[0].instru && l[0].fort) return { etat: 'instru', choix: l, i: 0 };
      l = l.filter(function (f) { return !f.instru; });
      if (!l.length) return { etat: 'inconnu', choix: [] };
      function sansEcoute(code) { return { etat: l[0].fort ? 'titre' : 'doute', choix: l, i: 0, decal: null, sansEcoute: code }; }
      if (!o.envoyer || !o.blob) return sansEcoute('acces');
      o.progres('Préparation du son…');
      return Versets._.son(o.blob, o.son.duree || 0).then(function (u) {
        var ts = extraits(u.length / HZ, l[0]), ent = [];
        return ts.reduce(function (ch, t, i) {
          return ch.then(function () {
            o.progres('Vérification à l’écoute… extrait ' + (i + 1) + ' sur ' + ts.length);
            var bout = u.subarray(Math.round(t * HZ), Math.round((t + FEN) * HZ));
            if (Versets._.muet(bout)) return;
            return o.envoyer(Versets._.b64(Versets._.wav(bout))).then(function (m) { ent.push({ t0: t, m: m }); });
          });
        }, Promise.resolve()).then(function () { return juger(l, ent); });
      }).catch(function (e) { return sansEcoute((e && e.code) || 'son'); });
    });
  }
  function juger(l, ent) {
    var notes = l.map(function (f) { return comparer(ent, f); }), b = 0;
    notes.forEach(function (c, i) { if (c.part > notes[b].part + 0.05) b = i; });
    var ok = sur(notes[b]), f = l[b], c = notes[b];
    if (!ok) return { etat: 'doute', choix: l, i: 0, decal: null };
    return { etat: 'ok', choix: l, i: b, part: Math.round(c.part * 100), decal: f.lignes && c.decal !== null && Math.abs(c.decal) > 0.8 ? Math.round(c.decal * 10) / 10 : 0 };
  }
  /* ---------- mc-57 : le vrai nom et l'image du morceau (recherche de musique d'Apple, gratuite, sans compte) ----------
     Rend { url, titre, artiste, album, sorte: 'morceau' } si le morceau est bien reconnu, { url, sorte: 'artiste' } s'il n'y a qu'une pochette du même artiste, ou null. */
  function apple(terme, artiste) {
    /* Pas de « media=music » : depuis un iPhone, Apple renvoie alors vers son app Musique et la recherche échoue. */
    return fetch('https://itunes.apple.com/search?entity=song&country=FR&limit=' + (artiste ? 5 : 15) + (artiste ? '&attribute=artistTerm' : '') + '&term=' + encodeURIComponent(terme)).then(function (r) {
      if (!r.ok) throw new Error('Apple ' + r.status);
      return r.json();
    }).then(function (d) { return (d.results || []).filter(function (x) { return /^https:\/\/[a-z0-9.-]+\.mzstatic\.com\/[\w\/.%:,@+-]+$/.test(x.artworkUrl100 || ''); }); });
  }
  function grande(u) { return u.replace(/\/\d+x\d+bb\./, '/600x600bb.'); }
  function meilleur(l, ps, duree) {
    var best = null, note = 0;
    l.forEach(function (d) { ps.forEach(function (p) {
      var st = ressemble(p.titre, nettoyer(d.trackName)), sa = p.artiste ? ressemble(p.artiste, d.artistName) : 0, ec = duree && d.trackTimeMillis ? Math.abs(duree - d.trackTimeMillis / 1000) : 99;
      if (st < 0.75 || (p.artiste ? sa < 0.6 : ec > 3)) return;   /* sans artiste, la durée doit tomber juste */
      var n = st * 3 + sa * 3 + (ec <= 3 ? 2 : ec <= 10 ? 1 : 0);
      if (n > note) { note = n; best = d; }
    }); });
    return best;
  }
  function image(x) {
    var ps = pistes(x); if (!ps.length) return Promise.resolve(null);
    return apple((ps[0].titre + ' ' + ps[0].artiste).trim()).then(function (l) {
      var d = meilleur(l, ps, x.duree);
      if (d) return { url: grande(d.artworkUrl100), titre: d.trackName, artiste: d.artistName, album: d.collectionName || '', sorte: 'morceau' };
      if (!ps[0].artiste) return null;
      function meme(l) { return l.filter(function (d) { return ressemble(ps[0].artiste, d.artistName) >= 0.6; }).sort(function (a, b) { return ressemble(ps[0].artiste, b.artistName) - ressemble(ps[0].artiste, a.artistName); })[0]; }
      var a = meme(l);
      return (a ? Promise.resolve(a) : apple(ps[0].artiste, true).then(meme)).then(function (a) { return a ? { url: grande(a.artworkUrl100), sorte: 'artiste' } : null; });
    });
  }
  /* mc-61 : jusqu'à 4 photos au choix, d'après le titre et l'artiste (ou le récitateur) écrits à la main.
     Rend { l: [{ url, titre, artiste }], sur: vrai si la première est sûrement la bonne }. */
  function images(titre, artiste, coran) {
    titre = nettoyer(titre); artiste = nettoyer(artiste);
    var vus = {}, l = [];
    function noter(d) { return (coran ? 0.5 : 3) * ressemble(titre, nettoyer(d.trackName)) + 3 * (artiste ? ressemble(artiste, d.artistName) : 0); }
    function ajouter(r) { r.forEach(function (d) { var k = d.collectionId || d.artworkUrl100; if (!vus[k] && !vus[d.artworkUrl100]) { vus[k] = vus[d.artworkUrl100] = 1; d.n = noter(d); l.push(d); } }); }
    function proches() { return artiste ? l.filter(function (d) { return ressemble(artiste, d.artistName) >= 0.5; }).length : l.length; }
    return apple((titre + ' ' + artiste).trim()).then(function (r) {
      ajouter(r);
      if (!artiste || proches() >= 4) return;
      return apple(artiste, true).then(ajouter).then(function () {
        if (l.length < 4) return apple(artiste).then(ajouter);
      }).catch(function (e) { if (!l.length) throw e; });
    }).then(function () {
      l.sort(function (a, b) { return b.n - a.n; });
      var d = l[0], sa = d && artiste ? ressemble(artiste, d.artistName) : 0;
      return { sur: !!d && sa >= 0.6 && (coran || ressemble(titre, nettoyer(d.trackName)) >= 0.75),
        l: l.slice(0, 4).map(function (d) { return { url: grande(d.artworkUrl100), titre: d.trackName, artiste: d.artistName }; }) };
    });
  }
  /* La ligne chantée à la seconde t (-1 avant la première). */
  function actuelle(lg, t, decal) { var n = -1; t -= decal || 0; for (var i = 0; i < lg.length && lg[i][0] <= t + 0.25; i++) n = i; return n; }
  return { trouver: trouver, image: image, images: images, actuelle: actuelle, _: { mots: mots, os: os, comparer: comparer, sur: sur, lignes: lignes, pistes: pistes, nettoyer: nettoyer, chercher: chercher, extraits: extraits, juger: juger, ressemble: ressemble } };
})();
if (typeof module !== 'undefined') module.exports = Paroles;
