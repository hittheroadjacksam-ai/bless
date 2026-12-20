/* BLESS : fabrique un vrai fichier PDF (A4) à partir d'une page de l'app, sans internet.
   Pourquoi : sur iPhone, dans une app posée sur l'écran d'accueil, « Imprimer » (window.print) ne fait souvent rien.
   Le PDF est ensuite partagé avec la feuille de partage de l'iPhone : Imprimer, Enregistrer dans Fichiers, Mail, WhatsApp…
   html2canvas (licence MIT) dessine la page ; ce fichier découpe l'image en pages A4 et écrit le PDF. */
var BlessPDF = (function () {
  'use strict';
  var A4W = 595.28, A4H = 841.89, MARGE = 28, LARG = 760;

  function chargerH2C() {
    if (window.html2canvas) return Promise.resolve(window.html2canvas);
    return new Promise(function (oui, non) {
      var s = document.createElement('script');
      s.src = 'vendor/html2canvas.min.js';
      s.onload = function () { window.html2canvas ? oui(window.html2canvas) : non(new Error('html2canvas')); };
      s.onerror = function () { non(new Error('html2canvas')); };
      document.head.appendChild(s);
    });
  }

  /* Filigrane : le mot en grand, en diagonale, très clair, plus une ligne de petits mots répétés. */
  function filigrane(g, w, h, mot) {
    g.save();
    g.translate(w / 2, h / 2); g.rotate(-Math.PI / 6);
    g.textAlign = 'center'; g.textBaseline = 'middle';
    g.fillStyle = 'rgba(29, 95, 209, 0.07)';
    g.font = '900 ' + Math.round(w * 0.26) + 'px -apple-system, Helvetica, Arial, sans-serif';
    g.fillText(mot, 0, 0);
    g.fillStyle = 'rgba(29, 95, 209, 0.045)';
    g.font = '700 ' + Math.round(w * 0.022) + 'px -apple-system, Helvetica, Arial, sans-serif';
    for (var r = -3; r <= 3; r++) { if (r === 0) continue; var l = []; for (var i = 0; i < 8; i++) l.push(mot); g.fillText(l.join('        '), 0, r * w * 0.24); }
    g.restore();
  }
  function octets(str) { var u = new Uint8Array(str.length); for (var i = 0; i < str.length; i++) u[i] = str.charCodeAt(i) & 255; return u; }
  function b64(dataUrl) { var bin = atob(dataUrl.split(',')[1]); return octets(bin); }

  /* pages : [{ jpeg: Uint8Array, w, h }] en pixels. Écrit un PDF minimal : une image JPEG par page. */
  function ecrirePDF(pages, titre) {
    var morceaux = [], pos = 0, offs = [];
    function ajoute(x) { var u = typeof x === 'string' ? octets(x) : x; morceaux.push(u); pos += u.length; }
    function objet(n, corps) { offs[n] = pos; ajoute(n + ' 0 obj\n'); corps(); ajoute('\nendobj\n'); }
    var n = pages.length, kids = [];
    for (var i = 0; i < n; i++) kids.push((4 + i * 3) + ' 0 R');
    ajoute('%PDF-1.4\n%\xE2\xE3\xCF\xD3\n');
    objet(1, function () { ajoute('<< /Type /Catalog /Pages 2 0 R >>'); });
    objet(2, function () { ajoute('<< /Type /Pages /Count ' + n + ' /Kids [' + kids.join(' ') + '] >>'); });
    var t = String(titre || 'BLESS').replace(/[()\\]/g, ' ').replace(/[^\x20-\x7E]/g, function (c) { var m = { 'é': 'e', 'è': 'e', 'ê': 'e', 'à': 'a', 'ô': 'o', 'ï': 'i', 'î': 'i', 'ç': 'c', 'ù': 'u', 'û': 'u' }; return m[c] || ' '; });
    objet(3, function () { ajoute('<< /Title (' + t + ') /Producer (BLESS) >>'); });
    pages.forEach(function (p, i) {
      var base = 4 + i * 3, lw = A4W - 2 * MARGE, lh = p.h * lw / p.w;
      var cs = 'q ' + lw.toFixed(2) + ' 0 0 ' + lh.toFixed(2) + ' ' + MARGE + ' ' + (A4H - MARGE - lh).toFixed(2) + ' cm /Im0 Do Q';
      objet(base, function () { ajoute('<< /Type /Page /Parent 2 0 R /MediaBox [0 0 ' + A4W + ' ' + A4H + '] /Resources << /XObject << /Im0 ' + (base + 2) + ' 0 R >> >> /Contents ' + (base + 1) + ' 0 R >>'); });
      objet(base + 1, function () { ajoute('<< /Length ' + cs.length + ' >>\nstream\n' + cs + '\nendstream'); });
      objet(base + 2, function () { ajoute('<< /Type /XObject /Subtype /Image /Width ' + p.w + ' /Height ' + p.h + ' /ColorSpace /DeviceRGB /BitsPerComponent 8 /Filter /DCTDecode /Length ' + p.jpeg.length + ' >>\nstream\n'); ajoute(p.jpeg); ajoute('\nendstream'); });
    });
    var total = 4 + n * 3, xref = pos, lignes = ['xref\n0 ' + total + '\n0000000000 65535 f \n'];
    for (var k = 1; k < total; k++) lignes.push(String(offs[k]).padStart(10, '0') + ' 00000 n \n');
    ajoute(lignes.join('') + 'trailer\n<< /Size ' + total + ' /Root 1 0 R /Info 3 0 R >>\nstartxref\n' + xref + '\n%%EOF\n');
    return new Blob(morceaux, { type: 'application/pdf' });
  }

  /* Fabrique le PDF de l'élément (la page affichée), sans les boutons. Rend une promesse de File. */
  /* opts (facultatif) : { filigrane: 'BLESS', pied: 'texte du bas' } : filigrane en diagonale et « page 1 / 3 » sur chaque page. */
  function depuis(el, nomFichier, titre, opts) {
    opts = opts || {};
    return chargerH2C().then(function (h2c) {
      var boite = document.createElement('div');
      boite.className = el.className + ' pdf-rendu';
      boite.style.cssText = 'position:absolute;left:-5000px;top:0;width:' + LARG + 'px;';
      boite.innerHTML = el.innerHTML;
      Array.prototype.forEach.call(boite.querySelectorAll('.ecran-seul'), function (x) { x.remove(); });
      document.body.appendChild(boite);
      /* Points de coupe possibles : début d'une section, d'un graphique, d'une ligne de tableau. */
      var haut = boite.getBoundingClientRect().top, coupes = [];
      Array.prototype.forEach.call(boite.querySelectorAll('section, h2, tr, .graphe, p, .boite'), function (x) { coupes.push(x.getBoundingClientRect().top - haut); });
      return h2c(boite, { scale: 2, backgroundColor: '#ffffff', logging: false, useCORS: true }).then(function (cv) {
        boite.remove();
        var ech = cv.width / LARG, pagePx = Math.floor((A4H - 2 * MARGE) * cv.width / (A4W - 2 * MARGE)), pages = [], y = 0;
        coupes = coupes.map(function (c) { return Math.round(c * ech); }).filter(function (c) { return c > 0; }).sort(function (a, b) { return a - b; });
        while (y < cv.height - 4) {
          var fin = Math.min(cv.height, y + pagePx);
          if (fin < cv.height) {
            var ok = coupes.filter(function (c) { return c > y + pagePx * 0.4 && c <= fin; });
            if (ok.length) fin = ok[ok.length - 1];
          }
          var c2 = document.createElement('canvas'); c2.width = cv.width; c2.height = fin - y;
          var g = c2.getContext('2d'); g.fillStyle = '#fff'; g.fillRect(0, 0, c2.width, c2.height); g.drawImage(cv, 0, -y);
          pages.push({ canvas: c2 });
          y = fin;
        }
        /* Toutes les pages ont la hauteur d'une page A4 (la dernière est complétée en blanc) : le pied tombe toujours en bas. */
        pages = pages.map(function (p, i) {
          var c3 = p.canvas;
          if (opts.filigrane || opts.pied) {
            c3 = document.createElement('canvas'); c3.width = cv.width; c3.height = pagePx;
            var g = c3.getContext('2d'); g.fillStyle = '#fff'; g.fillRect(0, 0, c3.width, c3.height);
            g.drawImage(p.canvas, 0, 0);
            if (opts.filigrane) { g.save(); g.globalCompositeOperation = 'multiply'; filigrane(g, c3.width, c3.height, opts.filigrane); g.restore(); }
            if (opts.pied) {
              var k = c3.width / 1000;
              g.fillStyle = '#7A8AA8'; g.font = '600 ' + Math.round(15 * k) + 'px -apple-system, Helvetica, Arial, sans-serif'; g.textBaseline = 'bottom';
              g.textAlign = 'left'; g.fillText(opts.pied, 0, c3.height - 2 * k);
              g.textAlign = 'right'; g.fillText('Page ' + (i + 1) + ' / ' + pages.length, c3.width, c3.height - 2 * k);
            }
          }
          return { jpeg: b64(c3.toDataURL('image/jpeg', 0.9)), w: c3.width, h: c3.height };
        });
        var blob = ecrirePDF(pages, titre);
        var f; try { f = new File([blob], nomFichier, { type: 'application/pdf' }); } catch (e) { f = blob; f.name = nomFichier; }
        f.pages = pages.length; return f;
      }, function (e) { boite.remove(); throw e; });
    });
  }

  /* Ouvre la feuille de partage de l'iPhone avec le PDF (doit partir d'un toucher). Sinon, télécharge le fichier. */
  function partager(f) {
    if (navigator.canShare && navigator.canShare({ files: [f] })) return navigator.share({ files: [f], title: f.name });
    var a = document.createElement('a'); a.href = URL.createObjectURL(f); a.download = f.name; document.body.appendChild(a); a.click(); a.remove();
    return Promise.resolve();
  }

  return { depuis: depuis, partager: partager, _ecrire: ecrirePDF };
})();
