/* BLESS : reconnaître tout seul les versets d'une récitation (mc-49).
   1. Le son est découpé sur l'iPhone en morceaux de 28 s (un toutes les 20 s), en WAV léger (16 kHz, µ-law).
   2. Chaque morceau passe par le facteur, qui le fait transcrire par Whisper chez Cloudflare (mots + heures).
   3. Ici, on cherche ces mots dans les 6 236 versets, puis on en tire la liste [[seconde, sourate, verset], …].
   Un passage douteux n'est pas affiché : [seconde, 0, 0] veut dire « rien à montrer ». */
var Versets = (function () {
  'use strict';
  var FEN = 28, PAS = 20, HZ = 16000, PARTIE = 300;

  /* ---------- texte ---------- */
  function mots(t) {
    return String(t || '').replace(/\u0670/g, 'ا').replace(/ٱ/g, 'ا').replace(/[\u0610-\u061a\u064b-\u065f\u06d6-\u06ed\u0640]/g, '')
      .replace(/[أإآٲٳ]/g, 'ا').replace(/ى/g, 'ي').replace(/ة/g, 'ه').replace(/ؤ/g, 'و').replace(/ئ/g, 'ي').replace(/ء/g, '')
      .replace(/[^\u0621-\u064a ]/g, ' ').split(/ +/).map(function (w) { return w.replace(/ا/g, ''); }).filter(Boolean);   /* sans les alifs : l'écriture uthmani ne les met pas aux mêmes endroits */
  }
  var IDX = null;
  function indexer(coran) {
    if (IDX && IDX.src === coran) return IDX;
    var m = [], ref = [], ou = new Map(), debut = {};
    coran.forEach(function (c, s) { c[3].forEach(function (v, a) {
      debut[(s + 1) + ':' + (a + 1)] = m.length;
      mots(v[0]).forEach(function (w) { if (!ou.has(w)) ou.set(w, []); ou.get(w).push(m.length); m.push(w); ref.push([s + 1, a + 1]); });
    }); });
    return (IDX = { src: coran, m: m, ref: ref, ou: ou, debut: debut });
  }
  var memo = new Map();
  function proche(a, b) {
    if (a === b) return 1;
    var k = a + '|' + b, v = memo.get(k);
    if (v !== undefined) return v;
    var p = new Array(b.length + 1).fill(0);
    for (var i = 1; i <= a.length; i++) { var d = 0; for (var j = 1; j <= b.length; j++) { var h = p[j]; p[j] = a[i - 1] === b[j - 1] ? d + 1 : Math.max(p[j], p[j - 1]); d = h; } }
    v = 2 * p[b.length] / (a.length + b.length);
    if (memo.size > 200000) memo.clear();
    memo.set(k, v);
    return v;
  }
  /* Pose les mots entendus sur une zone du Coran (début et fin libres). */
  function aligner(q, X, lo, hi) {
    var n = q.length, k = hi - lo, D = [], T = [], i, j;
    D.push(new Float32Array(k + 1)); T.push(null);
    for (i = 1; i <= n; i++) {
      var L = new Float32Array(k + 1), t = new Uint8Array(k + 1), P = D[i - 1];
      L[0] = -0.45 * i; t[0] = 1;
      for (j = 1; j <= k; j++) {
        var a = P[j - 1] + 2 * proche(q[i - 1], X.m[lo + j - 1]) - 0.9, b = P[j] - 0.45, c = L[j - 1] - 0.45;
        if (a >= b && a >= c) { L[j] = a; t[j] = 0; } else if (b >= c) { L[j] = b; t[j] = 1; } else { L[j] = c; t[j] = 2; }
      }
      D.push(L); T.push(t);
    }
    var fin = 0; for (j = 1; j <= k; j++) if (D[n][j] > D[n][fin]) fin = j;
    var paires = [], somme = 0, saut = 0, lettres = 0;
    i = n; j = fin;
    while (i > 0 && j > 0) {
      if (T[i][j] === 0) { var s = proche(q[i - 1], X.m[lo + j - 1]); if (s >= 0.55) { paires.push([i - 1, lo + j - 1]); somme += s * q[i - 1].length; } i--; j--; }
      else if (T[i][j] === 1) i--; else { saut++; j--; }
    }
    q.forEach(function (w) { lettres += w.length; });
    if (!paires.length) return null;
    paires.reverse();
    return { score: somme / (lettres + saut * 1.5), paires: paires, de: paires[0][1], a: paires[paires.length - 1][1] };
  }
  function candidats(q, X) {
    var votes = new Map(), N = X.m.length;
    q.forEach(function (w, j) {
      var L = X.ou.get(w); if (!L) return;
      var p = Math.log(N / L.length);
      L.forEach(function (g) { var b = Math.floor((g - j) / 8); votes.set(b, (votes.get(b) || 0) + p); votes.set(b + 1, (votes.get(b + 1) || 0) + p); });
    });
    var z = Array.from(votes).sort(function (a, b) { return b[1] - a[1]; }).slice(0, 40), res = [];
    z.forEach(function (x) { var r = aligner(q, X, Math.max(0, x[0] * 8 - 16), Math.min(N, x[0] * 8 + q.length + 24)); if (r) res.push(r); });
    res.sort(function (a, b) { return b.score - a.score; });
    var uniques = [];
    res.forEach(function (r) { if (uniques.length < 6 && !uniques.some(function (u) { return r.de <= u.a && r.a >= u.de; })) uniques.push(r); });
    return uniques;
  }
  /* morceaux : [{ t0, dur, m: [[mot, début, fin], …] }]. Rend chaque morceau avec r = l'endroit retenu (ou null). */
  function situer(morceaux, X) {
    morceaux.forEach(function (f) {
      if (f.w) return;
      f.w = []; (f.m || []).slice(0, 70).forEach(function (x) { mots(x[0]).forEach(function (w) { f.w.push([w, f.t0 + x[1], f.t0 + x[2]]); }); });
      f.c = f.w.length ? candidats(f.w.map(function (x) { return x[0]; }), X) : [];
      var c = f.c[0], d = f.c[1];
      f.r = c && f.w.length >= 4 && c.paires.length >= 4 && c.score >= 0.74 && c.score - (d ? d.score : 0) >= 0.08 ? c : null;
    });
    /* Un morceau hésitant est accepté s'il est la suite logique d'un morceau sûr (juste avant ou juste après). */
    var tri = morceaux.slice().sort(function (a, b) { return a.t0 - b.t0; });
    for (var tour = 0; tour < 2; tour++) tri.forEach(function (f, i) {
      if (f.r) return;
      [[tri[i - 1], 1], [tri[i + 1], -1]].forEach(function (v) {
        var g = v[0]; if (f.r || !g || !g.r || Math.abs(g.t0 - f.t0) > 32) return;
        f.r = f.c.filter(function (c) {
          var e = v[1] > 0 ? c.de - g.r.a : g.r.de - c.a;
          return c.paires.length >= 3 && c.score >= 0.62 && e >= -30 && e <= 40;
        })[0] || null;
      });
    });
    return tri;
  }
  /* La liste des versets avec l'heure où chacun commence. */
  function frise(morceaux, X) {
    var sur = situer(morceaux, X).filter(function (f) { return f.r; }), l = [];
    function maitre(t) {   /* entre deux morceaux qui se chevauchent : celui où ce moment est le plus loin du bord */
      var best = null, bd = -1;
      sur.forEach(function (f) { var d = Math.min(t - f.t0, f.t0 + f.dur - t); if (d > bd) { bd = d; best = f; } });
      return best;
    }
    sur.forEach(function (f) { f.r.paires.forEach(function (p) { var w = f.w[p[0]]; if (maitre(w[1]) === f) l.push({ t: w[1], f: w[2], g: p[1] }); }); });
    l.sort(function (a, b) { return a.t - b.t; });
    var out = [], v = null, avant = null;
    l.forEach(function (x, i) {
      var r = X.ref[x.g], k = r[0] + ':' + r[1], loin = avant && x.t - avant.f > 12 && !(x.g - avant.g >= -5 && x.g - avant.g <= 60);
      if (loin) { out.push([dix(avant.f + 2), 0, 0]); v = null; }
      if (k !== v) {
        var suite = l.slice(i, i + 4).filter(function (y) { var q = X.ref[y.g]; return q[0] === r[0] && q[1] === r[1]; }).length;
        var court = (X.debut[r[0] + ':' + (r[1] + 1)] || Infinity) - X.debut[k] <= 3;
        if (suite >= 2 || court) {
          /* Whisper compte la pause avant le premier mot : on part au plus tôt 1 s avant la fin de ce mot. */
          var t = x.g === X.debut[k] ? Math.max(x.t, Math.min(x.t + 1.5, x.f - 0.9)) : x.t;
          out.push([dix(t), r[0], r[1]]); v = k;
        }
      }
      avant = x;
    });
    if (avant) out.push([dix(avant.f + 4), 0, 0]);
    return out;
  }
  function dix(t) { return Math.round(t * 10) / 10; }
  /* Le verset à montrer à la seconde t. */
  function actuel(l, t) {
    var r = null;
    for (var i = 0; l && i < l.length && l[i][0] <= t; i++) r = l[i];
    return r && r[1] ? r : null;
  }
  /* « 17:70-100, 39:61-75 » : les passages, dans l'ordre d'écoute. */
  function passages(l) {
    var out = [];
    (l || []).forEach(function (x) {
      if (!x[1]) return;
      var d = out[out.length - 1];
      if (d && d.s === x[1] && x[2] >= d.a - 1 && x[2] <= d.b + 3) { d.b = Math.max(d.b, x[2]); d.a = Math.min(d.a, x[2]); } else out.push({ s: x[1], a: x[2], b: x[2] });
    });
    return out;
  }

  /* ---------- son : tout devient du 16 kHz mono µ-law, partie par partie (une longue récitation ne remplit pas la mémoire) ---------- */
  function lireBlob(b, d, f) { b = b.slice(d, f); return b.arrayBuffer ? b.arrayBuffer() : new Response(b).arrayBuffer(); }
  function mulaw(x) {
    var s = Math.max(-32635, Math.min(32635, Math.round(x * 32767))), neg = s < 0 ? 0x80 : 0;
    s = Math.abs(s) + 132;
    var e = 7; for (var m = 0x4000; e > 0 && !(s & m); m >>= 1) e--;
    return ~(neg | (e << 4) | ((s >> (e + 3)) & 15)) & 255;
  }
  function decoder(buf) {
    var C = window.OfflineAudioContext || window.webkitOfflineAudioContext, ctx = new C(1, 1, HZ);
    return new Promise(function (oui, non) { var p = ctx.decodeAudioData(buf, oui, function (e) { non(e || new Error('décodage')); }); if (p && p.catch) p.catch(non); }).then(function (a) {
      var n = a.length, out = new Uint8Array(n), nc = Math.min(2, a.numberOfChannels), g = a.getChannelData(0), d = nc > 1 ? a.getChannelData(1) : null;
      for (var i = 0; i < n; i++) out[i] = mulaw(d ? (g[i] + d[i]) / 2 : g[i]);
      return out;
    });
  }
  /* MP4 / M4A / MOV : on sort la piste AAC (sans la vidéo), en parties de 5 minutes. */
  function partiesMP4(blob) {
    function moov(pos, n) {
      if (n > 60 || pos + 8 > blob.size) return Promise.resolve(null);
      return lireBlob(blob, pos, pos + 16).then(function (b) {
        var v = new DataView(b), t = v.getUint32(0), nom = v.getUint32(4);
        if (t === 1) t = v.getUint32(8) * 4294967296 + v.getUint32(12);
        if (nom === 0x6d6f6f76) return t > 64 * 1048576 ? null : lireBlob(blob, pos, pos + t);
        return t < 8 ? null : moov(pos + t, n + 1);
      });
    }
    return moov(0, 0).then(function (b) {
      if (!b) return null;
      var v = new DataView(b), u = new Uint8Array(b);
      function enfants(d, f) { var l = []; while (d + 8 <= f) { var t = v.getUint32(d); if (t < 8 || d + t > f) break; l.push({ n: String.fromCharCode(u[d + 4], u[d + 5], u[d + 6], u[d + 7]), d: d + 8, f: d + t }); d += t; } return l; }
      function un(p, nom) { return p && enfants(p.d, p.f).filter(function (x) { return x.n === nom; })[0]; }
      var pistes = enfants(8, u.length).filter(function (x) { return x.n === 'trak'; }).map(function (tr) {
        var md = un(tr, 'mdia'), h = un(md, 'hdlr');
        return h && v.getUint32(h.d + 8) === 0x736f756e ? un(un(md, 'minf'), 'stbl') : null;
      }).filter(Boolean);
      if (!pistes.length) return null;
      var st = pistes[0], sd = un(st, 'stsd'), sz = un(st, 'stsz'), sc = un(st, 'stsc'), co = un(st, 'stco'), c64 = un(st, 'co64');
      if (!sd || !sz || !sc || !(co || c64) || v.getUint32(sd.d + 12) !== 0x6d703461) return null;
      /* AudioSpecificConfig (dans esds) : profil, fréquence, voies */
      var e = -1; for (var i = sd.d; i + 4 < sd.f; i++) if (v.getUint32(i) === 0x65736473) { e = i + 8; break; }
      if (e < 0) return null;
      function long(p) { var t = 0, o; do { o = u[p++]; t = (t << 7) | (o & 127); } while (o & 128); return [t, p]; }
      if (u[e] !== 3) return null;
      var p = long(e + 1)[1], dr = u[p + 2]; p += 3; if (dr & 0x80) p += 2; if (dr & 0x40) p += 1 + u[p]; if (dr & 0x20) p += 2;
      if (u[p] !== 4) return null;
      p = long(p + 1)[1] + 13; if (u[p] !== 5) return null;
      p = long(p + 1)[1];
      var aot = u[p] >> 3, fr = ((u[p] & 7) << 1) | (u[p + 1] >> 7), voies = (u[p + 1] >> 3) & 15, FQ = [96000, 88200, 64000, 48000, 44100, 32000, 24000, 22050, 16000, 12000, 11025, 8000, 7350];
      if (aot === 5 || aot === 29) aot = 2;   /* HE-AAC : le cœur est de l'AAC-LC */
      if (aot < 1 || aot > 4 || !FQ[fr] || !voies) return null;
      var fixe = v.getUint32(sz.d + 4), ns = v.getUint32(sz.d + 8), nc = v.getUint32((co || c64).d + 4), nr = v.getUint32(sc.d + 4), ech = [], s = 0, r = 0;
      for (var c = 0; c < nc && s < ns; c++) {
        while (r + 1 < nr && v.getUint32(sc.d + 8 + (r + 1) * 12) <= c + 1) r++;
        var o = co ? v.getUint32(co.d + 8 + c * 4) : v.getUint32(c64.d + 8 + c * 8) * 4294967296 + v.getUint32(c64.d + 12 + c * 8);
        for (var k = v.getUint32(sc.d + 12 + r * 12); k > 0 && s < ns; k--, s++) { var tl = fixe || v.getUint32(sz.d + 12 + s * 4); ech.push([o, tl]); o += tl; }
      }
      var par = Math.ceil(PARTIE * FQ[fr] / 1024), l = [];
      for (var q = 0; q < ech.length; q += par) (function (bout) {
        l.push(function () {
          var de = Infinity, a = 0, total = 0;
          bout.forEach(function (x) { de = Math.min(de, x[0]); a = Math.max(a, x[0] + x[1]); total += x[1] + 7; });
          return lireBlob(blob, de, a).then(function (src) {
            var S = new Uint8Array(src), O = new Uint8Array(total), w = 0;
            bout.forEach(function (x) {
              var t = x[1] + 7;
              O[w] = 0xFF; O[w + 1] = 0xF1; O[w + 2] = ((aot - 1) << 6) | (fr << 2) | (voies >> 2); O[w + 3] = ((voies & 3) << 6) | (t >> 11);
              O[w + 4] = (t >> 3) & 255; O[w + 5] = ((t & 7) << 5) | 31; O[w + 6] = 0xFC;
              O.set(S.subarray(x[0] - de, x[0] - de + x[1]), w + 7); w += t;
            });
            return O.buffer;
          });
        });
      })(ech.slice(q, q + par));
      return l.length ? l : null;
    });
  }
  /* MP3 long : coupé au début d'une trame, tous les 6 Mo environ. */
  function partiesMP3(blob) {
    var DEB = { 3: [0, 32, 40, 48, 56, 64, 80, 96, 112, 128, 160, 192, 224, 256, 320], 2: [0, 8, 16, 24, 32, 40, 48, 56, 64, 80, 96, 112, 128, 144, 160] };
    function trame(u, i) {
      if (i + 4 > u.length || u[i] !== 0xFF || (u[i + 1] & 0xE6) !== 0xE2) return 0;   /* couche III */
      var ver = (u[i + 1] >> 3) & 3, d = u[i + 2] >> 4, f = (u[i + 2] >> 2) & 3;
      if (ver === 1 || f === 3 || !d || d === 15) return 0;
      var hz = [44100, 48000, 32000][f] / (ver === 3 ? 1 : ver === 2 ? 2 : 4);
      return Math.floor((ver === 3 ? 144 : 72) * DEB[ver === 3 ? 3 : 2][d] * 1000 / hz) + ((u[i + 2] >> 1) & 1);
    }
    function caler(pos) {
      return lireBlob(blob, pos, pos + 8192).then(function (b) {
        var u = new Uint8Array(b);
        for (var i = 0; i < u.length - 4; i++) { var t = trame(u, i), t2 = t && trame(u, i + t); if (t2 && trame(u, i + t + t2)) return pos + i; }
        return -1;
      });
    }
    return lireBlob(blob, 0, 10).then(function (b) {
      var u = new Uint8Array(b), d0 = u[0] === 73 && u[1] === 68 && u[2] === 51 ? 10 + ((u[6] << 21) | (u[7] << 14) | (u[8] << 7) | u[9]) : 0, coupes = [], ch = Promise.resolve();
      for (var p = d0; p < blob.size - 200000 || p === d0; p += 6 * 1048576) (function (p) { ch = ch.then(function () { return caler(p); }).then(function (x) { coupes.push(x); }); })(p);
      return ch.then(function () {
        if (coupes.some(function (x) { return x < 0; })) return null;
        return coupes.map(function (x, i) { return function () { return lireBlob(blob, x, coupes[i + 1] || blob.size); }; });
      });
    });
  }
  /* Rend tout le son en µ-law 16 kHz. */
  function son(blob, duree) {
    function entier() {
      if (duree > 1800 || (!duree && blob.size > 60 * 1048576)) { var e = new Error('long'); e.code = 'long'; throw e; }
      return lireBlob(blob, 0, blob.size).then(decoder);
    }
    function parParties(l) {
      if (!l) throw new Error('parties');
      var bouts = [];
      return l.reduce(function (ch, f) { return ch.then(f).then(decoder).then(function (x) { bouts.push(x); }); }, Promise.resolve()).then(function () {
        var n = 0; bouts.forEach(function (x) { n += x.length; });
        var out = new Uint8Array(n); n = 0; bouts.forEach(function (x) { out.set(x, n); n += x.length; });
        return out;
      });
    }
    return lireBlob(blob, 0, 12).then(function (b) {   /* le format se lit dans le fichier, pas dans son nom */
      var u = new Uint8Array(b), T = String.fromCharCode.apply(null, u);
      if (/^(ftyp|moov|mdat|wide|free|skip)$/.test(T.slice(4, 8))) return partiesMP4(blob).then(parParties).catch(entier);
      if ((T.slice(0, 3) === 'ID3' || (u[0] === 0xFF && (u[1] & 0xE6) === 0xE2)) && !(duree && duree <= 900)) return partiesMP3(blob).then(parParties).catch(entier);
      return entier();
    });
  }
  function wav(u) {
    var n = u.length, b = new Uint8Array(46 + n), v = new DataView(b.buffer), T = function (o, s) { for (var i = 0; i < s.length; i++) b[o + i] = s.charCodeAt(i); };
    T(0, 'RIFF'); v.setUint32(4, 38 + n, true); T(8, 'WAVEfmt '); v.setUint32(16, 18, true); v.setUint16(20, 7, true); v.setUint16(22, 1, true);
    v.setUint32(24, HZ, true); v.setUint32(28, HZ, true); v.setUint16(32, 1, true); v.setUint16(34, 8, true); T(38, 'data'); v.setUint32(42, n, true);
    b.set(u, 46);
    return b;
  }
  function b64(u) { var s = ''; for (var i = 0; i < u.length; i += 24573) s += btoa(String.fromCharCode.apply(null, u.subarray(i, i + 24573))); return s; }
  function muet(u) {   /* µ-law : 0xFF et 0x7F sont le silence ; plus on s'en éloigne, plus c'est fort */
    var fort = 0, n = 0;
    for (var i = 0; i < u.length; i += 7, n++) if ((~u[i] & 127) > 36) fort++;
    return fort < n * 0.03;
  }

  /* o = { blob, duree, coran, envoyer(texte b64) -> Promise([[mot, début, fin], …]), progres(fait, total), cache: { « t0:dur »: mots }, garder(cache) } */
  function reconnaitre(o) {
    var X = indexer(o.coran), cache = o.cache || {};
    return son(o.blob, o.duree).then(function (u) {
      var tot = u.length / HZ, l = [], fait = 0, but = 0;
      for (var t = 0; t === 0 || t < tot - 3; t += PAS) { l.push({ t0: t, dur: Math.min(FEN, tot - t) }); if (t + FEN >= tot) break; }
      function traiter(liste) {
        var i = 0, erreur = null;
        but += liste.length;
        function suivant() {
          if (erreur || i >= liste.length) return Promise.resolve();
          var f = liste[i++], cle = f.t0 + ':' + Math.round(f.dur), bout = u.subarray(Math.round(f.t0 * HZ), Math.round((f.t0 + f.dur) * HZ)), p;
          if (cache[cle]) { f.m = cache[cle]; p = Promise.resolve(); }
          else if (muet(bout)) { f.m = []; p = Promise.resolve(); }
          else p = essayer(function () { return o.envoyer(b64(wav(bout))); }, 0).then(function (m) { f.m = cache[cle] = m; if (o.garder) o.garder(cache); });
          return p.then(function () { fait++; if (o.progres) o.progres(fait, but); }, function (e) { erreur = erreur || e; }).then(suivant);
        }
        return Promise.all([suivant(), suivant(), suivant()]).then(function () { if (erreur) throw erreur; });
      }
      return traiter(l).then(function () {
        situer(l, X);
        /* Un morceau raté : on le reprend en deux moitiés. */
        var reprise = [];
        l.forEach(function (f, i) {
          var voisin = (l[i - 1] && l[i - 1].r) || (l[i + 1] && l[i + 1].r);
          if (!f.r && voisin && f.dur > 16 && !muet(u.subarray(Math.round(f.t0 * HZ), Math.round((f.t0 + f.dur) * HZ)))) reprise.push({ t0: f.t0, dur: 14 }, { t0: f.t0 + 14, dur: f.dur - 14 });
        });
        return reprise.length ? traiter(reprise).then(function () { l = l.filter(function (f) { return f.r; }).concat(reprise); }) : null;
      }).then(function () { return frise(l, X); });
    });
  }
  function essayer(f, n) {
    return f().catch(function (e) {
      if (n >= 3 || (e && e.definitif)) throw e;
      return new Promise(function (r) { setTimeout(r, 1500 * (n + 1)); }).then(function () { return essayer(f, n + 1); });
    });
  }
  return { reconnaitre: reconnaitre, actuel: actuel, passages: passages, _: { mots: mots, indexer: indexer, situer: situer, frise: frise, partiesMP4: partiesMP4, partiesMP3: partiesMP3, wav: wav, mulaw: mulaw, son: son, b64: b64, muet: muet } };
})();
if (typeof module !== 'undefined') module.exports = Versets;
