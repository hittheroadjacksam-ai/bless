/* BLESS – Livres : lecture des PDF (PDF.js, Mozilla, Apache 2.0) et EPUB (epub.js, BSD + JSZip, MIT).
   Les outils (vendor/livres/) ne se chargent qu'à l'ouverture ou à l'import d'un livre.
   Le lecteur s'ouvre par-dessus BLESS (calque #livre-calque) : l'écran de l'app n'est pas touché. */
var Livres = (function () {
  'use strict';
  var V = 'vendor/livres/', pdfjs = null, epubOk = null;

  function script(src) {
    return new Promise(function (oui, non) { var s = document.createElement('script'); s.src = src; s.onload = oui; s.onerror = non; document.head.appendChild(s); });
  }
  function chargerPdf() {
    if (pdfjs) return Promise.resolve(pdfjs);
    return import('./' + V + 'pdf.min.mjs').then(function (m) {
      m.GlobalWorkerOptions.workerSrc = new URL(V + 'pdf.worker.min.mjs', location.href).href;
      pdfjs = m; return m;
    });
  }
  function chargerEpub() {
    if (!epubOk) epubOk = script(V + 'jszip.min.js').then(function () { return script(V + 'epub.min.js'); }).catch(function (e) { epubOk = null; throw e; });
    return epubOk;
  }
  function type(f) {
    var n = (f.name || '').toLowerCase();
    if (/\.epub$/.test(n) || f.type === 'application/epub+zip') return 'epub';
    if (/\.pdf$/.test(n) || f.type === 'application/pdf') return 'pdf';
    return null;
  }
  function versJpeg(canvas) { return new Promise(function (oui) { canvas.toBlob(function (b) { oui(b); }, 'image/jpeg', 0.82); }); }

  /* epub.js ne finit jamais book.ready si le fichier est abîmé : on écoute son échec, avec une limite de temps. */
  function epubPret(book) {
    return new Promise(function (oui, non) {
      var guet = setTimeout(rate, 30000);
      function rate() { clearTimeout(guet); var e = new Error('EPUB abîmé'); e.abime = true; non(e); }
      book.on('openFailed', rate);
      book.ready.then(function () { clearTimeout(guet); oui(); }, rate);
    });
  }
  /* Titre, auteur, nombre de pages et couverture, quand le fichier les donne. */
  function auteurPropre(a) { a = String(a || '').trim(); return /^(anonymous|unknown|inconnu|auteur|author|admin|user|utilisateur|\(?null\)?)$/i.test(a) ? '' : a; }
  function finPdf(doc) { try { if (doc && doc.loadingTask) doc.loadingTask.destroy(); else if (doc && doc.destroy) doc.destroy(); } catch (e) { /* rien */ } }
  function infos(blob, t) {
    if (t === 'pdf') {
      return chargerPdf().then(function (p) { return blob.arrayBuffer().then(function (b) { return p.getDocument({ data: b }).promise; }); }).then(function (doc) {
        return doc.getMetadata().catch(function () { return {}; }).then(function (m) {
          var inf = (m && m.info) || {};
          return doc.getPage(1).then(function (pg) {
            var v0 = pg.getViewport({ scale: 1 }), sc = 300 / v0.width, v = pg.getViewport({ scale: sc }), c = document.createElement('canvas');
            c.width = Math.round(v.width); c.height = Math.round(v.height);
            return pg.render({ canvasContext: c.getContext('2d'), viewport: v }).promise.then(function () { return versJpeg(c); });
          }).catch(function () { return null; }).then(function (couv) {
            var ti = String(inf.Title || '').trim().replace(/^Microsoft (Word|PowerPoint) - /i, '').replace(/\.(docx?|pptx?|odt)$/i, '');
            if (/^(untitled|sans titre|document\d*|titre|title|\d+)$/i.test(ti)) ti = '';
            var r = { titre: ti, auteur: auteurPropre(inf.Author), pages: doc.numPages, couverture: couv };
            finPdf(doc); return r;
          });
        });
      });
    }
    return chargerEpub().then(function () { return blob.arrayBuffer(); }).then(function (b) {
      var book = window.ePub(b);
      return epubPret(book).then(function () {
        return book.loaded.metadata.then(function (md) {
          return book.coverUrl().then(function (u) { return u ? fetch(u).then(function (r) { return r.blob(); }) : null; }).catch(function () { return null; }).then(function (couv) {
            return { titre: String(md.title || '').trim(), auteur: auteurPropre(md.creator), couverture: couv };
          });
        });
      }).then(function (r) {
        try { book.destroy(); } catch (e) { /* rien */ }
        return r;
      }, function (e) {
        try { book.destroy(); } catch (err) { /* rien */ }
        throw e;
      });
    });
  }

  /* ---------- lecteur ---------- */
  var majMini = null, suivie = false, cal = null, ferme = null, cache = false, reduit = null;
  function el(tag, cls, html) { var e = document.createElement(tag); if (cls) e.className = cls; if (html != null) e.innerHTML = html; return e; }
  function svg(d) { return '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="' + d + '"/></svg>'; }
  var IC = { retour: svg('M15 5l-7 7 7 7'), avance: svg('M9 5l7 7-7 7'), oreille: svg('M4 9v6h4l5 4V5L8 9zM16 8.5a5 5 0 0 1 0 7M18.5 6a8.5 8.5 0 0 1 0 12'), loupe: svg('M10.5 4a6.5 6.5 0 1 0 0 13 6.5 6.5 0 0 0 0-13zM15.5 15.5L20 20'), liste: svg('M4 6h16M4 12h11M4 18h14') };
  function bouton(txt, aria, f) { var b = el('button', 'lv-b', txt); b.type = 'button'; b.setAttribute('aria-label', aria); b.title = aria; b.addEventListener('click', f); return b; }
  /* « ‹ » pendant que la voix lit : le livre reste ouvert, invisible (il garde sa mise en page), et la voix continue. */
  function quitter() {
    if (!cal || !window.Voix || !(Voix.etat() || {}).joue) return fermer();
    cache = true; cal.classList.remove('lv-plein'); cal.classList.add('lv-cache'); cal.inert = true;
    document.documentElement.classList.remove('lv-ouvert');
    if (document.fullscreenElement) document.exitFullscreen().catch(function () {});
    if (reduit) reduit();
  }
  function revenir() {
    if (!cal || !cache) return;
    cache = false; cal.classList.remove('lv-cache'); cal.inert = false; document.documentElement.classList.add('lv-ouvert');
  }
  function fermer() {
    if (!cal) return;
    cache = false; reduit = null;
    if (window.Voix) Voix.fermer();
    var c = cal; cal = null;
    if (ferme) { var f = ferme; ferme = null; f(); }
    c.remove(); document.documentElement.classList.remove('lv-ouvert');
    if (document.fullscreenElement) document.exitFullscreen().catch(function () {});
  }
  function plein(oui) {
    if (!cal) return;
    if (typeof oui !== 'boolean') oui = !cal.classList.contains('lv-plein');
    cal.classList.toggle('lv-plein', oui); cal._pan.hidden = true;
    if (oui && document.documentElement.requestFullscreen && !document.fullscreenElement) document.documentElement.requestFullscreen().catch(function () {});
    else if (!oui && document.fullscreenElement) document.exitFullscreen().catch(function () {});
  }
  /* Sortie par le navigateur (Échap, geste) : les barres du lecteur reviennent aussi. */
  document.addEventListener('fullscreenchange', function () { if (cal && !document.fullscreenElement) cal.classList.remove('lv-plein'); });
  /* Sur un écran tactile, le livre occupe tout l'écran : les commandes passent par-dessus, le temps d'un toucher. */
  function tactile() { return !!(window.matchMedia && matchMedia('(pointer: coarse)').matches); }
  var tNu = 0;
  function barres(oui, puisCacher) {
    if (!cal || !cal.classList.contains('lv-tact')) return;
    clearTimeout(tNu); cal.classList.toggle('lv-nu', !oui);
    if (oui && puisCacher) tNu = setTimeout(function () { if (cal && cal._pan.hidden && !cache && !Voix.vue() && !cal.querySelector('.lv-haut :focus-visible, .lv-bas :focus-visible, .lv-mini :focus-visible')) barres(false); }, 3500);
  }
  function calme() { return !!(window.matchMedia && matchMedia('(prefers-reduced-motion: reduce)').matches); }
  /* Va de a à b en douceur ; finir() saute tout de suite à l'arrivée. */
  function animer(a, b, ms, pose) {
    var fin, t0 = 0, id = 0, clos = false, p = new Promise(function (oui) { fin = function () { if (clos) return; clos = true; cancelAnimationFrame(id); clearTimeout(garde); pose(b); oui(); }; }), garde = setTimeout(function () { fin(); }, ms + 250);
    if (calme() || Math.abs(a - b) < 1) fin();
    else id = requestAnimationFrame(function pas(t) { if (clos) return; t0 = t0 || t; var k = Math.min(1, (t - t0) / ms); if (k >= 1) return fin(); pose(a + (b - a) * (1 - Math.pow(1 - k, 3))); id = requestAnimationFrame(pas); });
    p.finir = fin; return p;
  }
  /* Les doigts : glisser, pincer, toucher, toucher deux fois, appuyer longtemps. Tout est écouté sur « sur », jamais dans la page du livre :
     l'iPhone ignore les touchers écoutés à l'intérieur d'une page protégée (WebKit 218086). */
  function gestes(sur, h) {
    var d = null, pi = null, tape = null, tl = 0;
    function centre(e) { var b = sur.getBoundingClientRect(), a = e.touches; return { x: (a[0].clientX + a[1].clientX) / 2 - b.left, y: (a[0].clientY + a[1].clientY) / 2 - b.top, e: Math.hypot(a[0].clientX - a[1].clientX, a[0].clientY - a[1].clientY) }; }
    function lacher(annule) { clearTimeout(tl); var x = d; d = null; if (x && x.mode === 'x') h.lache(annule ? 0 : x.dx, annule ? 0 : x.v); return x; }
    sur.addEventListener('touchstart', function (e) {
      if (e.touches.length === 2) { lacher(true); clearTimeout(tape && tape.t); tape = null; var c = centre(e); pi = { e: c.e || 1, x: c.x, y: c.y, k: 1 }; h.pinceDebut(pi); return; }
      if (e.touches.length > 1 || pi) return;
      var t = e.touches[0]; d = { x: t.clientX, y: t.clientY, dx: 0, v: 0, tt: e.timeStamp, lx: t.clientX, mode: '' };
      if (h.pose) h.pose();
      clearTimeout(tl); if (h.long) tl = setTimeout(function () { if (d && !d.mode && h.long(d.x, d.y)) d.mode = 'long'; }, 480);
    }, { passive: true });
    sur.addEventListener('touchmove', function (e) {
      if (pi) { if (e.touches.length < 2) return; if (e.cancelable) e.preventDefault(); var c = centre(e); pi.k = c.e / pi.e; h.pince(pi); return; }
      if (!d) return; var t = e.touches[0], dx = t.clientX - d.x, dy = t.clientY - d.y;
      if (!d.mode && Math.hypot(dx, dy) > 9) { clearTimeout(tl); d.mode = Math.abs(dx) > Math.abs(dy) * 1.2 && h.prend(dx < 0 ? 1 : -1) ? 'x' : 'y'; if (d.mode === 'x') d.x0 = t.clientX; }
      if (d.mode === 'long') { if (e.cancelable) e.preventDefault(); h.etend(t.clientX, t.clientY); }
      if (d.mode !== 'x') return;
      if (e.cancelable) e.preventDefault();
      var dt = Math.max(1, e.timeStamp - d.tt); d.v = d.v * 0.4 + (t.clientX - d.lx) / dt * 0.6; d.lx = t.clientX; d.tt = e.timeStamp; d.dx = t.clientX - d.x0; h.suit(d.dx);
    }, { passive: false });
    sur.addEventListener('touchend', function (e) {
      if (pi) { if (e.touches.length < 2) { var p = pi; pi = null; d = null; h.pinceFin(p); } return; }
      if (d && e.timeStamp - d.tt > 90) d.v = 0;
      var x = lacher(false); if (!x) return;
      if (x.mode === 'long') { if (e.cancelable) e.preventDefault(); return h.longFin(); }
      if (x.mode || e.timeStamp - x.tt > 480) return;
      if (e.cancelable) e.preventDefault();   /* pas de clic fantôme derrière */
      var b = sur.getBoundingClientRect(), px = x.x - b.left, py = x.y - b.top;
      if (tape && Math.hypot(tape.x - px, tape.y - py) < 40) { clearTimeout(tape.t); tape = null; return h.double(px, py); }
      if (h.touche(x.x, x.y, px / b.width)) return;
      if (tape) clearTimeout(tape.t);
      tape = { x: px, y: py, t: setTimeout(function () { tape = null; if (cal) barres(cal.classList.contains('lv-nu')); }, 270) };
    });
    sur.addEventListener('touchcancel', function () { if (pi) { var p = pi; pi = null; p.k = 1; h.pinceFin(p); } lacher(true); });
  }
  function bulle(t) { var b = cal && cal.querySelector('.lv-bulle'); if (b) { b.hidden = !t; b.textContent = t; } }
  function esc(s) { return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); }
  function message(t, ms) { var m = cal && cal.querySelector('.lv-msg'); if (!m) return; m.textContent = t; m.hidden = !t; clearTimeout(m._t); if (t) m._t = setTimeout(function () { m.hidden = true; }, ms || 3500); }

  /* Couleurs du lecteur : la teinte la plus présente de la couverture pour le fond, une autre bien visible pour les boutons. */
  var CLES = ['--c-fond', '--c-pan', '--c-trait', '--c-dit', '--c-doux', '--c-vif', '--c-enc', '--lv-f', '--lv-t', '--lv-2'], couvC = {}, teinture = null;
  function habit(url, secours) {
    function poser(h, s, h2) {
      if (!cal) return; var d = Math.round(s * 0.7);
      couvC = { '--c-fond': 'hsl(' + h + ' ' + s + '% 15%)', '--c-pan': 'hsl(' + h + ' ' + Math.round(s * 0.8) + '% 24%)', '--c-trait': 'hsl(' + h + ' ' + d + '% 33%)', '--c-dit': 'hsl(' + h + ' ' + Math.round(s * 0.45) + '% 58%)', '--c-doux': 'hsl(' + h + ' ' + d + '% 83%)', '--c-vif': 'hsl(' + h2 + ' ' + (s < 8 ? 12 : 92) + '% 71%)' };
      if (teinture) teinture();
    }
    if (!url) { var t = secours == null ? 330 : secours; poser(t, 48, (t + 60) % 360); return Promise.resolve(); }
    return new Promise(function (oui) {
      var i = new Image(); i.onerror = oui;
      i.onload = function () {
        try {
          var c = el('canvas'); c.width = c.height = 40; var g = c.getContext('2d'); g.drawImage(i, 0, 0, 40, 40);
          var d = g.getImageData(0, 0, 40, 40).data, B = [], Q = [], tot = 0, k;
          for (k = 0; k < 24; k++) { B.push(0); Q.push(0); }
          for (k = 0; k < d.length; k += 4) { var R = d[k] / 255, V = d[k + 1] / 255, U = d[k + 2] / 255, mx = Math.max(R, V, U), ch = mx - Math.min(R, V, U); if (ch < 0.1) continue; var h = mx === R ? ((V - U) / ch + 6) % 6 : mx === V ? (U - R) / ch + 2 : (R - V) / ch + 4; var c1 = Math.floor(h * 4) % 24; B[c1] += ch; Q[c1] += ch * (R * 0.3 + V * 0.59 + U * 0.11); tot += ch; }
          if (tot < 40) poser(225, 7, 45);   /* couverture grise ou blanche */
          else {
            var a = B.indexOf(Math.max.apply(null, B)), z = -1; B.forEach(function (v, n) { var e = Math.abs(n - a); e = Math.min(e, 24 - e); if (e >= 3 && v > tot * 0.05 && (z < 0 || v > B[z])) z = n; });
            if (z >= 0 && Q[z] / B[z] < Q[a] / B[a]) { k = z; z = a; a = k; }   /* la teinte la plus sombre fait le fond, la plus claire les boutons */
            poser(a * 15 + 7, Math.round(Math.min(52, 24 + tot / 1600 * 90)), (z < 0 ? a : z) * 15 + 7);
          }
        } catch (e) { /* on garde la teinte de secours */ }
        oui();
      };
      i.src = url;
    });
  }

  /* ---------- couleur de fond au choix (mc-74) : la même pour la page, l'écoute, les barres et les panneaux ----------
     r.fond = une clé ci-dessous ou « perso » (r.fondPerso = '#rrggbb') ; r.soir = false : pas de sombre automatique ; r.soirPause = jusqu'à quand la couleur choisie un soir reste. */
  var FONDS = [['blanc', 'Blanc', '#ffffff', '#241c26', '#8a3257'], ['creme', 'Crème', '#faf3e3', '#33291c', '#96511c'], ['sepia', 'Sépia', '#eedcb8', '#3b2f1e', '#8a4316'], ['vert', 'Vert', '#dcebd8', '#1f3324', '#2c6b3f'], ['bleu', 'Bleu', '#dce9f6', '#1b2c40', '#235c96'],
    ['rose', 'Rose', '#f8e2e5', '#40212a', '#a12f52'], ['livre', 'Livre'], ['gris', 'Gris', '#33363d', '#eceef2', '#f0b36a'], ['noir', 'Noir', '#121014', '#e6e0ea', '#f0b36a'], ['perso', 'La mienne']];
  function rvb(h) { return [1, 3, 5].map(function (i) { return parseInt(h.slice(i, i + 2), 16); }); }
  function hex(c) { return '#' + c.map(function (v) { return ('0' + Math.round(Math.max(0, Math.min(255, v))).toString(16)).slice(-2); }).join(''); }
  function mele(a, b, t) { var x = rvb(a), y = rvb(b); return hex(x.map(function (v, i) { return v + (y[i] - v) * t; })); }
  function lum(h) { var c = rvb(h).map(function (v) { v /= 255; return v <= 0.03928 ? v / 12.92 : Math.pow((v + 0.055) / 1.055, 2.4); }); return 0.2126 * c[0] + 0.7152 * c[1] + 0.0722 * c[2]; }
  function contraste(a, b) { var x = lum(a), y = lum(b); return (Math.max(x, y) + 0.05) / (Math.min(x, y) + 0.05); }
  /* La nuance la plus discrète qui se lit encore sur ce fond. */
  function lisible(fond, txt, min) { for (var t = 0.3; t < 1; t += 0.03) { var c = mele(fond, txt, t); if (contraste(fond, c) >= min) return c; } return txt; }
  /* Une couleur à lui : éclaircie ou assombrie juste assez pour que le texte se lise bien. */
  function fondPerso(h) {
    var clair = contraste(h, '#1d1a20') >= contraste(h, '#ffffff'), but = clair ? '#ffffff' : '#000000', t = 0, f = h, txt = clair ? '#1d1a20' : '#f4f1f6';
    while (contraste(f, txt) < 9 && t < 1) { t += 0.04; f = mele(h, but, Math.min(1, t)); }
    var vif = h, k = 0; while (contraste(f, vif) < 4.6 && k < 1) { k += 0.05; vif = mele(h, clair ? '#000000' : '#ffffff', k); }
    return ['perso', 'La mienne', f, txt, vif];
  }
  function cleFond(r) { return r.fond || { sepia: 'sepia', sombre: 'noir' }[r.theme] || 'livre'; }
  function fiche(r) { var k = cleFond(r); return k === 'perso' ? fondPerso(/^#[0-9a-f]{6}$/i.test(r.fondPerso || '') ? r.fondPerso : '#cfe3e0') : FONDS.filter(function (x) { return x[0] === k; })[0] || FONDS[6]; }
  function heure(d) { return d.getHours() + '\u00a0h\u00a0' + ('0' + d.getMinutes()).slice(-2); }
  /* { sombre, page, txt, vars } à cet instant */
  function teinte(K) {
    var r = K.r, x = fiche(r), dejaSombre = x[2] && lum(x[2]) < 0.18, s = K.o.soleil ? K.o.soleil() : { nuit: false }, auto = r.soir !== false && s.nuit && !dejaSombre && !(r.soirPause > Date.now()), v = {};
    if (auto || !x[2]) {
      Object.keys(couvC).forEach(function (k) { v[k] = couvC[k]; }); v['--c-enc'] = '#ffffff';
      v['--lv-f'] = auto ? '#141117' : '#ffffff'; v['--lv-t'] = auto ? '#ddd6e0' : '#241c26'; v['--lv-2'] = auto ? '#a49aa9' : '#6d6270';
    } else {
      var f = x[2], t = x[3], pan = mele(f, t, 0.09);
      v = { '--c-fond': f, '--c-pan': pan, '--c-trait': mele(f, t, 0.2), '--c-dit': lisible(f, t, 3.1), '--c-doux': lisible(pan, t, 4.8), '--c-vif': x[4], '--c-enc': t, '--lv-f': f, '--lv-t': t }; v['--lv-2'] = v['--c-doux'];
    }
    return { cle: auto ? 'soir' : x[0], sombre: !!(auto || dejaSombre), choisi: !!(x[2] && !auto), page: v['--lv-f'], txt: v['--lv-t'], vars: v, soleil: s, dejaSombre: dejaSombre };
  }
  function peindre(K) {
    if (!cal) return; var t = teinte(K); K.t = t;
    CLES.forEach(function (k) { if (t.vars[k]) cal.style.setProperty(k, t.vars[k]); else cal.style.removeProperty(k); });
    cal.dataset.theme = t.sombre ? 'sombre' : 'clair'; cal.dataset.fond = t.choisi ? 'choisi' : 'livre';
    if (K.habille) K.habille();
  }
  function couleurs(K) {
    var r = K.r, k = cleFond(r), t = teinte(K), s = t.soleil, soir = r.soir !== false, x = fiche(r), dit;
    if (!soir) dit = 'Ta couleur reste la même jour et nuit';
    else if (t.dejaSombre) dit = 'Ta couleur est déjà sombre : elle ne change pas';
    else if (t.cle === 'soir') dit = 'Il fait nuit : ta couleur (' + x[1] + ') revient à ' + heure(s.fin);
    else if (s.nuit) dit = 'Ce soir, la couleur que tu viens de choisir reste. Demain soir, sombre à nouveau';
    else dit = 'Du Maghrib au lever du soleil' + (s.fin ? ' : ce soir à ' + heure(s.fin) : '');
    return '<h4 id="lv-fonds-t">Couleur de fond</h4><div class="lv-fonds" role="group" aria-labelledby="lv-fonds-t">' + FONDS.map(function (c) {
      var on = c[0] === k, f = c[2] || (c[0] === 'livre' ? 'linear-gradient(135deg,' + (couvC['--c-vif'] || '#d98') + ' 50%,' + (couvC['--c-fond'] || '#312') + ' 50%)' : on ? x[2] : 'conic-gradient(#e8554d,#f2c14e,#5fb36a,#4b8fd6,#a565c9,#e8554d)');
      var coche = on ? '✓' : c[0] === 'perso' ? '+' : '', enc = c[0] === 'perso' && on ? x[3] : c[3] || '#fff';
      var rond = '<i style="background:' + f + ';color:' + enc + '">' + coche + '</i><span>' + c[1] + '</span>';
      return c[0] === 'perso' ? '<label class="' + (on ? 'on' : '') + '">' + rond + '<input type="color" data-perso value="' + (r.fondPerso || '#cfe3e0') + '" aria-label="La mienne : choisir une couleur"></label>'
        : '<button type="button" data-fond="' + c[0] + '" class="' + (on ? 'on' : '') + '" aria-pressed="' + on + '">' + rond + '</button>';
    }).join('') + '</div><button type="button" class="lv-soir" data-soir role="switch" aria-checked="' + soir + '"><span>Sombre tout seul le soir<small>' + dit + '</small></span><i></i></button>';
  }
  function choisirFond(K, k, perso) {
    var r = K.r, s = K.o.soleil ? K.o.soleil() : { nuit: false }; r.fond = k; if (perso) r.fondPerso = perso;
    r.soirPause = s.nuit && r.soir !== false ? +s.fin : 0;   /* choisie la nuit : on la montre tout de suite, jusqu'au matin */
    var x = fiche(r); r.theme = x[2] && lum(x[2]) < 0.18 ? 'sombre' : k === 'sepia' ? 'sepia' : 'clair';
    peindre(K); K.o.regle();
  }
  function basculeSoir(K) { K.r.soir = K.r.soir === false; K.r.soirPause = 0; peindre(K); K.o.regle(); }
  /* Rend vrai si le toucher concernait les couleurs. */
  function clicCouleur(K, b) { if (b.dataset.fond) choisirFond(K, b.dataset.fond); else if ('soir' in b.dataset) basculeSoir(K); else return false; return true; }
  function panCouleurs(K) {
    var pan = K.pan; panneau(pan, 'fond', 'Couleur', couleurs(K));
    pan.onclick = function (ev) { var b = ev.target.closest('button'); if (!b) return; if ('ferme' in b.dataset) pan.hidden = true; else if (clicCouleur(K, b)) refaire(K, b, function () { panCouleurs(K); }); };
    pan.onchange = function (ev) { if ('perso' in ev.target.dataset) { choisirFond(K, 'perso', ev.target.value); panCouleurs(K); } };
  }
  /* Le panneau est redessiné : le bouton touché garde sa place et le curseur du clavier. */
  function refaire(K, b, f) { var y = K.pan.scrollTop, q = b.dataset.fond ? '[data-fond=' + b.dataset.fond + ']' : 'soir' in b.dataset ? '[data-soir]' : ''; f(); K.pan.scrollTop = y; if (q) K.pan.querySelector(q).focus({ preventScroll: true }); }

  /* o = { livre, blob, couv, teinte, reglages, regle(), suivi(pos, pct, total), marque(pos, label), marques() -> [{pos,label}], fermer() } */
  function ouvrir(o) {
    fermer();
    cal = el('div', 'lv-calque'); cal.id = 'livre-calque'; if (tactile()) cal.classList.add('lv-tact'); cal.setAttribute('role', 'dialog'); cal.setAttribute('aria-label', o.livre.titre);
    document.body.appendChild(cal); document.documentElement.classList.add('lv-ouvert');
    ferme = o.fermer; reduit = o.reduit || null;
    var haut = el('div', 'lv-haut'), zone = el('div', 'lv-zone'), bas = el('div', 'lv-bas'), pan = el('div', 'lv-panneau'), voile = el('div', 'lv-voile'), msg = el('div', 'lv-msg'), mini = el('div', 'lv-mini');
    pan.hidden = true; msg.hidden = true; msg.setAttribute('role', 'status'); cal._pan = pan;
    voile.addEventListener('click', function () { pan.hidden = true; });
    var sortie = bouton('✕', 'Quitter le plein écran', function () { plein(false); }); sortie.classList.add('lv-sortie');
    var socle = el('div', 'lv-socle'), pied = el('div', 'lv-pied'), voir = bouton('Commandes', 'Afficher les commandes du livre', function () { barres(true); haut.querySelector('button').focus(); }); voir.classList.add('lv-voir');
    var bul = el('div', 'lv-bulle'); bul.hidden = true; socle.append(bas, mini);
    cal.append(voir, haut, zone, socle, pied, pan, voile, msg, bul, sortie);
    /* un glissé dans le livre ne doit pas faire changer d'onglet l'app qui est derrière */
    ['touchstart', 'touchmove', 'touchend', 'touchcancel'].forEach(function (t) { cal.addEventListener(t, function (e) { e.stopPropagation(); }, { passive: true }); });
    cal.addEventListener('gesturestart', function (e) { e.preventDefault(); });
    var titre = el('span', 'lv-titre', '<b dir="auto"></b><small dir="auto"></small>'), info = titre.firstChild, info2 = el('span', 'lv-info'), prog = el('button', 'lv-prog', '<span class="lv-barre"><b></b></span>'), pct = el('span', 'lv-pct');
    prog.type = 'button'; prog.setAttribute('aria-label', 'Aller à un endroit du livre'); info.textContent = titre.lastChild.textContent = o.livre.titre; titre.lastChild.hidden = true;
    var K = { o: o, r: o.reglages, zone: zone, pan: pan,
      /* t = chapitre (EPUB) ou page (PDF) */
      montrer: function (t, p, ou) {
        var pdf = o.livre.type === 'pdf'; info.textContent = !pdf && t ? t : o.livre.titre; titre.lastChild.hidden = pdf || !t || t === o.livre.titre;
        info2.textContent = pdf ? t : ''; pct.textContent = p + ' %'; prog.querySelector('b').style.width = p + '%';
        pied.textContent = pdf ? t.replace('p. ', 'Page ').replace(' / ', ' sur ') : (ou ? ou + ' · ' : '') + p + ' %';
      } };
    couvC = {}; teinture = function () { peindre(K); };
    /* la nuit tombe ou le jour se lève pendant la lecture : la couleur suit */
    var guet = setInterval(verifier, 30000); document.addEventListener('visibilitychange', verifier);
    function verifier() { if (cal && !document.hidden && teinte(K).cle !== (K.t || {}).cle) peindre(K); }
    document.addEventListener('keydown', clavier);
    ferme = (function (f) { return function () { clearInterval(guet); teinture = null; document.removeEventListener('visibilitychange', verifier); document.removeEventListener('keydown', clavier); if (urlCouv) URL.revokeObjectURL(urlCouv); f(); }; })(ferme);
    var urlCouv = null, x = (o.livre.type === 'pdf' ? lecteurPdf : lecteurEpub)(K);
    /* la couverture et ses couleurs habillent tout le lecteur */
    habit(null, o.teinte);
    Promise.resolve(o.couv).then(function (b) { if (b && cal && !urlCouv) { urlCouv = URL.createObjectURL(b); cal.style.setProperty('--couv', 'url("' + urlCouv + '")'); cal.classList.add('lv-imagee'); return habit(urlCouv, o.teinte); } }).catch(function () {});
    var aa = bouton('Aa', 'Affichage : taille, couleurs, plein écran', function () { message(''); panneau(pan, 'aa', 'Affichage', x.affichage()); brancher(pan, x, K); }); aa.classList.add('lv-aa');
    function ouvrirTable() { x.chapitres().then(function (l) { if (cal) table(pan, x, l, o); }); }
    x.lecture.table = ouvrirTable; x.lecture.couleur = function () { panCouleurs(K); };
    haut.append(bouton(IC.retour, 'Fermer le livre', quitter), el('span', 'lv-vign'), titre,
      bouton(IC.loupe, 'Chercher dans le livre', function () { recherche(pan, x); }), aa, bouton(IC.liste, 'Chapitres et marque-pages', ouvrirTable));
    bas.append(bouton(IC.retour, 'Page précédente', x.precedent), info2, prog, pct, bouton(IC.avance, 'Page suivante', x.suivant));
    /* la barre d'écoute du bas : la même avant, pendant et en pause */
    mini.innerHTML = '<button class="lv-m-t" data-n="voir"><span class="lv-vign"></span><span><b></b><small></small></span></button><button class="lv-m-x" data-n="stop" aria-label="Arrêter la lecture à voix haute">✕</button><button class="lv-m-j" data-n="jouer"></button>';
    mini.addEventListener('click', function (ev) {
      var b = ev.target.closest('button'); if (!b) return; pan.hidden = true;
      if (b.dataset.n === 'stop') Voix.fermer();
      else if (!Voix.ouverte()) Voix.ouvrir(o, x.lecture, zone, pan);
      else if (b.dataset.n === 'voir') Voix.vue('paroles');
      else if (Voix.etat().joue) Voix.pause(); else Voix.jouer();
    });
    var vueAvant = '';
    majMini = function () {
      if (!mini.isConnected) return;
      var vu = Voix.vue(); if (vueAvant && !vu) barres(true, true); vueAvant = vu;
      var e = Voix.etat(), v = K.r.vitesses || {}, lg = o.livre.langue, b = mini.querySelector('.lv-m-t b'), j = mini.querySelector('.lv-m-j');
      function voix(n, vit) { return (n ? n + ', vitesse ' : 'Vitesse ') + String(vit).replace('.', ',') + '×'; }
      b.textContent = !e ? 'Écouter d’ici' : e.joue ? 'Lecture en cours' : 'En pause';
      mini.querySelector('small').textContent = e ? (!e.joue && e.info) || voix(e.voixNom, e.vitesse) : lg ? voix(K.voixNom, v[lg] || 1) : 'Voix et vitesse au choix';
      mini.querySelector('.lv-m-x').hidden = !e;
      j.innerHTML = svg(e && e.joue ? 'M7 5h3.6v14H7zM13.4 5H17v14h-3.6z' : 'M8 5v14l11-7z'); j.setAttribute('aria-label', !e ? 'Écouter le livre' : e.joue ? 'Pause' : 'Reprendre la lecture');
    };
    if (!suivie) { suivie = true; Voix.ecouter(function () { if (cal && majMini) majMini(); }); }
    majMini();
    if (o.livre.langue) CataVoix.installees().then(function (l) { K.voixNom = (CataVoix.courante(K.r, o.livre.langue, l) || {}).nom; majMini(); }).catch(function () {});
    barres(true, true);
    if (tactile() && (K.r.gestes || 0) < 3) { K.r.gestes = (K.r.gestes || 0) + 1; o.regle(); x.pret.then(function () { setTimeout(function () { message('Glisse pour tourner. Pince pour agrandir. Touche le milieu pour les réglages.', 6000); }, 400); }); }
    prog.addEventListener('click', function (ev) {
      var b = prog.getBoundingClientRect(); if (!b.width || !ev.clientX) return;
      x.fraction(Math.max(0, Math.min(1, (ev.clientX - b.left) / b.width)));
    });
    function clavier(ev) {
      if (!cal) { document.removeEventListener('keydown', clavier); return; }
      if (cache || document.querySelector('.cv-calque')) return;
      var v = Voix.vue();
      if (v && pan.hidden) {   /* écran d'écoute : espace = pause, flèches = phrases */
        if (ev.key === 'Escape') Voix.vue(v === 'grand' ? 'paroles' : '');
        else if (/INPUT|SELECT/.test((ev.target || {}).tagName || '')) return;
        else if (ev.key === ' ' && !(ev.target.closest && ev.target.closest('button'))) { ev.preventDefault(); if (Voix.etat().joue) Voix.pause(); else Voix.jouer(); }
        else if (ev.key === 'ArrowRight') Voix.sauter(1); else if (ev.key === 'ArrowLeft') Voix.sauter(-1);
        return;
      }
      if (ev.key === 'Tab') barres(true);
      if (ev.key === 'Escape') { if (!pan.hidden) pan.hidden = true; else if (cal.classList.contains('lv-plein')) plein(false); else quitter(); return; }
      if (/INPUT|SELECT/.test((ev.target || {}).tagName || '')) return;
      if (ev.key === 'ArrowRight' || ev.key === 'PageDown') x.suivant();
      else if (ev.key === 'ArrowLeft' || ev.key === 'PageUp') x.precedent();
    }
    return x.pret;
  }

  /* ---------- panneaux du bas : affichage, recherche, chapitres et marque-pages ---------- */
  function panneau(pan, cle, titre, html) {
    pan.classList.remove('lv-grand'); pan.onchange = pan.oninput = pan.onclick = null;
    pan.innerHTML = '<b class="lv-pt">' + titre + '<button class="lv-b" data-ferme aria-label="Fermer">✕</button></b>' + html;
    pan.dataset.cle = cle; pan.hidden = false; pan.scrollTop = 0;
  }
  function curseur(cle, nom, min, max, pas, val, txt) { return '<label class="lv-cur"><span>' + nom + '</span><input type="range" data-r="' + cle + '" min="' + min + '" max="' + max + '" step="' + pas + '" value="' + val + '" aria-label="' + nom + '"><b>' + txt + '</b></label>'; }
  function choix(cle, l, val) { return '<div class="lv-seg">' + l.map(function (x) { return '<button data-k="' + cle + '" data-v="' + x[0] + '" class="t-' + x[0] + (x[0] === val ? ' actif' : '') + '" aria-pressed="' + (x[0] === val) + '">' + x[1] + '</button>'; }).join('') + '</div>'; }
  var PLEIN = '<button class="lv-b large" data-plein>⛶ Plein écran</button>';
  /* Pendant qu'on glisse, seul le chiffre bouge ; le livre se remet en page quand on lâche. */
  function brancher(pan, x, K) {
    pan.oninput = function (ev) { var i = ev.target; if (i.dataset.r) i.nextElementSibling.textContent = x.texteReglage(i.dataset.r, +i.value); };
    pan.onchange = function (ev) { var i = ev.target; if (i.dataset.r) x.changer(i.dataset.r, +i.value); else if ('perso' in i.dataset) { choisirFond(K, 'perso', i.value); encore(); } };
    function encore() { var y = pan.scrollTop; panneau(pan, 'aa', 'Affichage', x.affichage()); brancher(pan, x, K); pan.scrollTop = y; }
    pan.onclick = function (ev) {
      var b = ev.target.closest('button'); if (!b) return;
      if ('ferme' in b.dataset) pan.hidden = true;
      else if ('plein' in b.dataset) plein(true);
      else if (b.dataset.k) { x.changer(b.dataset.k, b.dataset.v); encore(); }
      else if (clicCouleur(K, b)) refaire(K, b, encore);
    };
  }
  /* Recherche sans tenir compte des accents ni des majuscules ; le texte garde sa longueur, donc ses positions. */
  function plat(s) { var r = ''; for (var i = 0; i < s.length; i++) { var c = s[i]; r += /\s/.test(c) ? ' ' : c < '\u0080' ? c.toLowerCase() : (c.normalize('NFD')[0].toLowerCase()[0] || c); } return r; }
  function extrait(t, i, n) { return esc((i > 32 ? '…' : '') + t.slice(Math.max(0, i - 32), i)) + '<mark>' + esc(t.slice(i, i + n)) + '</mark>' + esc(t.slice(i + n, i + n + 48)) + '…'; }
  var MAXI = 100;
  function recherche(pan, x) {
    panneau(pan, 'recherche', 'Chercher', '<form class="lv-cherche"><input type="search" enterkeyhint="search" placeholder="Mot ou phrase" aria-label="Mot à chercher" autocomplete="off"><button class="lv-b" type="submit">OK</button></form><div class="lv-res" role="status"></div>');
    var f = pan.querySelector('form'), q = f.querySelector('input'), res = pan.querySelector('.lv-res'), tour = 0, l = [];
    if (x.cherche) { q.value = x.cherche.q; l = x.cherche.l; voir(true); } else q.focus();
    f.addEventListener('submit', function (ev) {
      ev.preventDefault(); var mot = q.value.trim(), t = ++tour; q.blur(); if (!mot) return;
      l = []; x.cherche = null; res.innerHTML = '<small>Recherche…</small>';
      var n = 0;
      x.chercher(plat(mot), function (r) { l.push(r); return l.length < MAXI; }, function () { return tour === t && res.isConnected && !pan.hidden; }, function (p) { if (l.length !== n) { n = l.length; voir(false); } var s = res.querySelector('small'); if (s) s.textContent = 'Recherche… ' + p + ' %' + (l.length ? ' · ' + l.length + ' trouvé' + (l.length > 1 ? 's' : '') : ''); })
        .then(function (fini) { if (!fini) return; x.cherche = { q: mot, l: l }; voir(true); });
    });
    function voir(fini) {
      res.innerHTML = '<small>' + (!l.length ? (fini ? x.rien : '') : l.length + (l.length >= MAXI ? '+' : '') + ' résultat' + (l.length > 1 ? 's' : '')) + '</small>' + l.map(function (r, i) { return '<button class="lv-l" data-i="' + i + '" dir="auto"><b>' + esc(r.ou) + '</b> ' + r.ex + '</button>'; }).join('');
    }
    pan.onclick = function (ev) { var b = ev.target.closest('button'); if (!b) return; if ('ferme' in b.dataset) pan.hidden = true; else if (b.dataset.i) { pan.hidden = true; x.allerResultat(l[+b.dataset.i]); } };
  }
  function table(pan, x, l, o) {
    var m = o.marques(), ici = x.chapitreIci(l);
    panneau(pan, 'table', 'Chapitres et marque-pages', '<button class="lv-b large" data-ajout>🔖 Garder cet endroit</button>' +
      (m.length ? '<h4>Marque-pages</h4>' + m.map(function (k, i) { return '<div class="lv-lx"><button class="lv-l" data-m="' + i + '" dir="auto">🔖 ' + esc(k.label) + '</button><button class="lv-b" data-mx="' + i + '" aria-label="Retirer ce marque-page">✕</button></div>'; }).join('') : '') +
      '<h4>Chapitres</h4>' + (l.length ? l.map(function (c, i) { return '<button class="lv-l' + (i === ici ? ' ici' : '') + '" style="padding-left:' + (10 + Math.min(4, c.n) * 14) + 'px" data-c="' + i + '" dir="auto">' + esc(c.label) + '</button>'; }).join('') : '<small>Ce livre n’a pas de table des matières.</small>') +
      (x.total && x.total() ? '<form class="lv-cherche" data-page><input type="number" inputmode="numeric" min="1" max="' + x.total() + '" placeholder="Page 1 à ' + x.total() + '" aria-label="Aller à la page"><button class="lv-b" type="submit">Aller</button></form>' : ''));
    var g = pan.querySelector('.ici'); if (g && !m.length) g.scrollIntoView({ block: 'center' });
    var f = pan.querySelector('[data-page]'); if (f) f.addEventListener('submit', function (ev) { ev.preventDefault(); var n = parseInt(f.querySelector('input').value, 10); if (n >= 1) { pan.hidden = true; x.allerMarque(n); } });
    pan.onclick = function (ev) {
      var b = ev.target.closest('button'); if (!b) return; var d = b.dataset;
      if ('ferme' in d) pan.hidden = true;
      else if ('ajout' in d) { var e = x.endroit(); if (e) { o.marque(e.pos, e.label); pan.hidden = true; message('Endroit gardé : ' + e.label); } }
      else if (d.m) { pan.hidden = true; x.allerMarque(o.marques()[+d.m].pos); }
      else if (d.mx) { o.marques().splice(+d.mx, 1); o.regle(); table(pan, x, l, o); }
      else if (d.c) { pan.hidden = true; x.allerChapitre(l[+d.c]); }
    };
  }
  function attendre(ms) { return new Promise(function (oui) { setTimeout(oui, ms); }); }

  /* ---------- PDF ---------- */
  var SURFACE = 12e6;   /* points par image de page : au-delà, l'iPhone affiche une page blanche */
  function lecteurPdf(K) {
    var o = K.o, r = K.r, zone = K.zone, doc = null, page = 1, zoom = 1, total = 0, jeton = 0, posee = 0, vue = null, lu = null, plan = null, apres = null, bord = tactile() ? 0 : 16;
    var cadre = el('div', 'lv-pdf'), feuille = el('div', 'lv-feuille'), calqueLu = el('div', 'lv-lu-c'), gardees = {}, taches = {};
    feuille.append(calqueLu); cadre.append(feuille); zone.append(cadre);
    function ajuste() { return r.pdfAjuste || (zone.clientWidth > 700 ? 'page' : 'largeur'); }

    /* texte d'une page, avec la place de chaque morceau (voix, recherche, surlignage) */
    var textes = {}, bruts = {};
    function textePage(n) {
      if (!textes[n]) {
        Object.keys(textes).forEach(function (k) { if (Math.abs(k - n) > 12) delete textes[k]; });
        textes[n] = Promise.resolve().then(function () { return doc.getPage(n); }).then(function (pg) { return pg.getTextContent(); }).then(function (tc) {
          var t = '', morceaux = [], prec = null;
          tc.items.forEach(function (it) {
            if (it.str == null) return;
            var h = it.height || Math.abs(it.transform[3]) || 10, y = it.transform[5];
            if (prec && it.str.trim()) { var saut = Math.abs(prec.y - y); if (saut > prec.h * 2 || (saut > 1 && Math.abs(prec.h - h) > prec.h * 0.25)) t = t.replace(/\s*$/, '') + '\n\n'; }
            if (it.str) { morceaux.push({ d: t.length, f: t.length + it.str.length, it: it }); t += it.str; }
            if (it.str.trim()) prec = { y: y, h: h };
            if (it.hasEOL) { if (/\p{L}[-\u00AD]$/u.test(t)) { t = t.slice(0, -1); } else t += ' '; }
          });
          return { t: t, m: morceaux };
        }).catch(function () { delete textes[n]; return { t: '', m: [] }; });
      }
      return textes[n];
    }
    function phrasesDe(n, lg) {
      if (n < 1 || n > total) return Promise.resolve([]);
      return textePage(n).then(function (p) {
        var l = [], base = 0;
        p.t.split('\n\n').forEach(function (bloc) {
          if (!/^\s*[\d\s./–-]*\s*$/.test(bloc)) Voix.decouper(bloc, lg).forEach(function (x) { l.push({ texte: bloc.slice(x[0], x[1]).replace(/\s+/g, ' '), u: n, ref: { p: n, d: base + x[0], f: base + x[1] } }); });
          base += bloc.length + 2;
        });
        return l;
      });
    }
    /* phrase coupée par le changement de page : on la dit en entier, puis on saute son morceau sur la page suivante */
    function coupee(a, b) { var der = a[a.length - 1], s = b[0]; return !!(der && s && !/[.!?…:;؟۔»”")\]]$/.test(der.texte) && !/^[\p{Lu}\d«“"–—-]/u.test(s.texte)); }
    function unite(n, lg, debut) {
      return Promise.all([phrasesDe(n, lg), phrasesDe(n + 1, lg), debut ? [] : phrasesDe(n - 1, lg)]).then(function (x) {
        var l = x[0], fin = coupee(l, x[1]);
        if (fin) l[l.length - 1].texte += ' ' + x[1][0].texte;
        return coupee(x[2], x[0]) ? l.slice(1) : l;
      });
    }
    function vers(n, sens, lg, vides) {
      if (n < 1 || n > total || vides > 40) return Promise.resolve(null);
      return unite(n, lg, false).then(function (l) { return l.length ? l : vers(n + sens, sens, lg, vides + 1); });
    }
    function surligner() {
      calqueLu.innerHTML = '';
      if (!lu || lu.p !== page || !vue || posee !== page) return;
      var q0 = lu, v = vue;
      textePage(page).then(function (p) {
        if (lu !== q0 || page !== q0.p || vue !== v) return;
        var haut0 = null; calqueLu.innerHTML = '';
        p.m.forEach(function (m) {
          var d = Math.max(m.d, q0.d), f = Math.min(m.f, q0.f); if (d >= f || !m.it.str.trim()) return;
          var n = m.f - m.d, w = m.it.width, h = m.it.height || Math.abs(m.it.transform[3]), x0 = m.it.transform[4], y0 = m.it.transform[5], a = (d - m.d) / n, b = (f - m.d) / n;
          if (m.it.dir === 'rtl') { var z = a; a = 1 - b; b = 1 - z; }
          var T = v.transform, pt = function (X, Y) { return [T[0] * X + T[2] * Y + T[4], T[1] * X + T[3] * Y + T[5]]; }, q = pt(x0 + w * a, y0 - h * 0.22).concat(pt(x0 + w * b, y0 + h * 0.9));
          var e = el('i'), x = Math.min(q[0], q[2]), y = Math.min(q[1], q[3]);
          e.style.cssText = 'left:' + x + 'px;top:' + y + 'px;width:' + Math.abs(q[2] - q[0]) + 'px;height:' + Math.abs(q[3] - q[1]) + 'px'; calqueLu.append(e);
          if (haut0 === null || y < haut0) haut0 = y;
        });
        if (haut0 !== null && (haut0 < cadre.scrollTop + 10 || haut0 > cadre.scrollTop + cadre.clientHeight - 90)) cadre.scrollTo({ top: Math.max(0, haut0 - 60), behavior: 'smooth' });
      });
    }
    var lecture = {
      phrases: function (lg) { return pret.then(function () { return unite(page, lg, true); }).then(function (l) { return { liste: l, debut: 0, u: page }; }); },
      apres: function (u, lg) { return vers(u + 1, 1, lg, 0); },
      avant: function (u, lg) { return vers(u - 1, -1, lg, 0); },
      montrer: function (ref, verrouille) {
        lu = ref; if (ref.p !== page) { page = ref.p; cadre.scrollTop = 0; situer(); }
        if (verrouille) return;
        if (posee !== page) dessiner(); else surligner();
      },
      place: function () { return total ? { f: page / total, g: 'Page ' + page + ' sur ' + total, d: Math.round(page / total * 100) + ' %' } : null; },
      fraction: function (f) { tourner(Math.max(1, Math.round(f * total))); },
      effacer: function () { lu = null; calqueLu.innerHTML = ''; },
      texte: function () { return pret.then(function () { var l = []; for (var n = page; n <= Math.min(total, page + 3); n++) l.push(textePage(n)); return Promise.all(l); }).then(function (x) { return x.map(function (y) { return y.t; }).join(' '); }); },
      langue: function () { return pret.then(function () { return doc.getMetadata(); }).then(function (m) { return (m && m.info && m.info.Language) || ''; }).catch(function () { return ''; }); }
    };

    /* ----- affichage : la page voulue tout de suite, ses deux voisines préparées ensuite ----- */
    function situer() { var p = Math.round(page / total * 100); K.montrer('p. ' + page + ' / ' + total, p); o.suivi(page, p, total); }
    function image(n) {
      return doc.getPage(n).then(function (pg) {
        var v0 = pg.getViewport({ scale: 1 }), W = Math.max(200, zone.clientWidth - bord), H = Math.max(200, zone.clientHeight - bord);
        var ech = (ajuste() === 'page' ? Math.min(W / v0.width, H / v0.height) : Math.min(W, 1000) / v0.width) * zoom, v = pg.getViewport({ scale: ech });
        var dpr = Math.min(window.devicePixelRatio || 1, 2.5, Math.sqrt(SURFACE / (v.width * v.height))), cle = ech.toFixed(4) + '@' + dpr.toFixed(2), g = gardees[n];
        if (g && g.cle === cle) return g.fait;
        if (g && n === page && posee === n) { g.toile.style.width = v.width + 'px'; g.toile.style.height = v.height + 'px'; }   /* zoom : l'image actuelle s'étire en attendant la nette */
        if (taches[n]) taches[n].cancel();
        var c = el('canvas'), vd = pg.getViewport({ scale: ech * dpr });
        c.width = Math.floor(vd.width); c.height = Math.floor(vd.height); c.style.width = v.width + 'px'; c.style.height = v.height + 'px';
        var t = taches[n] = pg.render({ canvasContext: c.getContext('2d'), viewport: vd });
        return t.promise.then(function () {
          if (taches[n] === t) delete taches[n];
          var x = { toile: c, vue: v, cle: cle }; x.fait = x;
          if (gardees[n] && gardees[n].toile !== feuille.firstChild && !(vois && vois.contains(gardees[n].toile))) vider(gardees[n]);
          gardees[n] = x; return x;
        }, function (e) { if (taches[n] === t) delete taches[n]; c.width = 0; throw e; });
      });
    }
    function vider(x) { if (x && x.toile) x.toile.width = x.toile.height = 0; }
    function dessiner() {
      if (!doc || !cal) return;
      var n = page, j = ++jeton;
      Object.keys(taches).forEach(function (k) { if (+k !== n) taches[k].cancel(); });
      image(n).then(function (x) {
        if (j !== jeton) return;
        var a = feuille.firstChild; vue = x.vue; posee = n;
        if (a !== x.toile) { if (a !== calqueLu) { a.remove(); if (!Object.keys(gardees).some(function (k) { return gardees[k].toile === a; })) a.width = 0; } feuille.insertBefore(x.toile, calqueLu); }
        if (apres) { apres(); apres = null; }
        surligner();
        Object.keys(gardees).forEach(function (k) { if (Math.abs(k - n) > 1 || (zoom > 1.6 && +k !== n)) { vider(gardees[k]); delete gardees[k]; } });
        if (zoom > 1.6 || cache) return;
        attendre(60).then(function () { if (j === jeton && n < total) return image(n + 1); }).then(function () { if (j === jeton && n > 1) return image(n - 1); }).catch(function () {});
      }).catch(function (e) { if (j === jeton && !/Cancel/.test((e && e.name) || '')) message('Cette page n’a pas pu être affichée.'); });
    }
    function aller(n) { if (!doc) return false; n = Math.max(1, Math.min(total, n)); if (n === page && posee) return false; page = n; cadre.scrollTop = 0; calqueLu.innerHTML = ''; situer(); dessiner(); return true; }
    function tourner(n) { if (aller(n)) Voix.page(); }
    /* le point (cx, cy) de l'écran reste sous le doigt */
    function zoomer(z, cx, cy) {
      z = Math.max(0.5, Math.min(5, z)); if (Math.abs(z - zoom) < 0.01) return;
      if (cx == null) { cx = cadre.clientWidth / 2; cy = cadre.clientHeight / 2; }
      var k = z / zoom, t = feuille.firstChild, a = feuille.getBoundingClientRect(), b = cadre.getBoundingClientRect(), x = (cx - (a.left - b.left)) * k, y = (cy - (a.top - b.top)) * k;
      if (t !== calqueLu) { t.style.width = parseFloat(t.style.width) * k + 'px'; t.style.height = parseFloat(t.style.height) * k + 'px'; calqueLu.innerHTML = ''; }
      zoom = z; large(); a = feuille.getBoundingClientRect(); cadre.scrollLeft += a.left - b.left + x - cx; cadre.scrollTop += a.top - b.top + y - cy; dessiner();
    }
    /* page plus large que l'écran : le doigt la déplace ; sinon, il la tourne */
    function large() { cadre.classList.toggle('lv-large', zoom > 1.01); }
    var vois = null, anim = null, pris = 0;
    function poseX(x) { feuille.style.transform = x ? 'translate3d(' + x + 'px,0,0)' : ''; if (vois) vois.style.transform = 'translate3d(' + (x + pris * (cadre.clientWidth + 14)) + 'px,0,0)'; }
    function ranger() { poseX(0); if (vois) { vois.remove(); vois = null; } }
    function tournerDoux(sens, dep) {
      var n = page + sens, W = cadre.clientWidth + 14;
      if (n < 1 || n > total || !vois) { anim = animer(dep, 0, 200, poseX); return anim.then(function () { anim = null; ranger(); if (n >= 1 && n <= total && !vois && Math.abs(dep) > 40) tourner(n); }); }
      anim = animer(dep, -sens * W, 230, poseX);
      return anim.then(function () { anim = null; if (page + sens !== n) return ranger(); apres = ranger; if (aller(n)) Voix.page(); else ranger(); });
    }
    gestes(cadre, {
      pose: function () { if (anim) anim.finir(); },
      prend: function (sens) {
        if (anim || !doc || !posee) return false;
        var max = cadre.scrollWidth - cadre.clientWidth;
        if (max > 2 && (sens > 0 ? cadre.scrollLeft < max - 2 : cadre.scrollLeft > 2)) return false;
        barres(false); pris = sens; ranger();
        var g = gardees[page + sens];
        if (g) { vois = el('div', 'lv-voisine'); vois.append(g.toile); zone.append(vois); vois.scrollTop = 0; poseX(0); }
        return true;
      },
      suit: function (dx) { if (dx * pris > 0) dx = 0; poseX(vois ? dx : dx / 4); },
      lache: function (dx, v) { var W = cadre.clientWidth; if (dx * pris > 0) dx = 0; if (-dx * pris > W * 0.28 || -v * pris > 0.35) tournerDoux(pris, vois ? dx : -41 * pris); else { anim = animer(vois ? dx : dx / 4, 0, 200, poseX); anim.then(function () { anim = null; ranger(); }); } },
      pinceDebut: function (p) { ranger(); var a = feuille.getBoundingClientRect(), b = cadre.getBoundingClientRect(); feuille.style.transformOrigin = (p.x - a.left + b.left) + 'px ' + (p.y - a.top + b.top) + 'px'; barres(false); },
      pince: function (p) { p.k = Math.max(0.7 / zoom, Math.min(5 / zoom, p.k)); feuille.style.transform = 'scale(' + p.k + ')'; bulle(Math.round(Math.max(1, zoom * p.k) * 100) + ' %'); },
      pinceFin: function (p) { feuille.style.transform = feuille.style.transformOrigin = ''; bulle(''); zoomer(Math.max(1, zoom * p.k), p.x, p.y); },
      double: function (x, y) { if (zoom > 1.05) zoomer(1, x, y); else zoomer(2.2, x, y); },
      touche: function (X, Y, f) { if (zoom > 1.01 || anim || (f > 0.16 && f < 0.84)) return false; pris = f > 0.5 ? 1 : -1; if (page + pris < 1 || page + pris > total) return true; ranger(); var g = gardees[page + pris]; if (!g) { tourner(page + pris); return true; } vois = el('div', 'lv-voisine'); vois.append(g.toile); zone.append(vois); poseX(0); tournerDoux(pris, 0); return true; }
    });
    cadre.addEventListener('wheel', function (e) { if (!e.ctrlKey) return; e.preventDefault(); zoomer(zoom * (e.deltaY < 0 ? 1.1 : 1 / 1.1)); }, { passive: false });

    /* ----- table des matières du fichier ----- */
    function chapitres() {
      if (plan) return Promise.resolve(plan);
      return pret.then(function () { return doc.getOutline(); }).then(function (l) {
        var r0 = []; (function suite(x, n) { (x || []).forEach(function (c) { if (r0.length < 600) { r0.push({ label: String(c.title || '').trim() || '…', dest: c.dest, n: n }); suite(c.items, n + 1); } }); })(l, 0);
        return Promise.all(r0.map(function (c) { return page1(c.dest).then(function (p) { c.p = p; return c; }); }));
      }).then(function (l) { plan = l.filter(function (c) { return c.p; }); return plan; }).catch(function () { return []; });
    }
    function page1(dest) {
      return Promise.resolve(typeof dest === 'string' ? doc.getDestination(dest) : dest).then(function (d) { return !d ? 0 : typeof d[0] === 'number' ? d[0] + 1 : doc.getPageIndex(d[0]).then(function (i) { return i + 1; }); }).catch(function () { return 0; });
    }
    var pret = chargerPdf().then(function (p) { return o.blob.arrayBuffer().then(function (b) { return p.getDocument({ data: b }).promise; }); }).then(function (d) {
      if (!cal) { finPdf(d); throw new Error('ferme'); }
      doc = d; total = d.numPages; page = Math.max(1, Math.min(total, Number(o.livre.pos) || 1));
      var W = zone.clientWidth, H = zone.clientHeight, att = null, ro = window.ResizeObserver && new ResizeObserver(function () {
        if (!cal || (zone.clientWidth === W && zone.clientHeight === H)) return;
        clearTimeout(att); att = setTimeout(function () { var large = zone.clientWidth !== W; W = zone.clientWidth; H = zone.clientHeight; if (cal && (large || ajuste() === 'page')) dessiner(); }, 120);
      });
      if (ro) ro.observe(zone);
      ferme = (function (f) { return function () { jeton++; if (ro) ro.disconnect(); Object.keys(taches).forEach(function (k) { taches[k].cancel(); }); Object.keys(gardees).forEach(function (k) { vider(gardees[k]); }); gardees = {}; textes = {}; bruts = {}; finPdf(doc); f(); }; })(ferme);
      situer(); dessiner();
      if (page > 1) message('Repris à la page ' + page + '.');
    }).catch(function () { if (cal) zone.innerHTML = '<p class="lv-err">Ce PDF n’a pas pu être ouvert (fichier abîmé ou protégé).</p>'; });

    return { pret: pret, lecture: lecture, suivant: function () { tourner(page + 1); }, precedent: function () { tourner(page - 1); },
      fraction: function (f) { tourner(Math.max(1, Math.round(f * total))); }, total: function () { return total; },
      affichage: function () {
        return curseur('zoom', 'Zoom', 50, 400, 10, Math.round(zoom * 100), Math.round(zoom * 100) + ' %') + choix('pdfAjuste', [['largeur', 'Largeur'], ['page', 'Page entière']], ajuste()) + couleurs(K) + (tactile() ? '' : PLEIN) +
          '<small>Un PDF garde la mise en page de son éditeur : la taille du texte se règle avec le zoom. Tu peux aussi pincer la page, ou la toucher deux fois.</small>';
      },
      texteReglage: function (k, v) { return v + ' %'; },
      changer: function (k, v) {
        if (k === 'zoom') return zoomer(v / 100);
        r[k] = v; o.regle(); situer();
        if (k === 'pdfAjuste') { zoom = 1; large(); dessiner(); }
      },
      chapitres: chapitres, chapitreIci: function (l) { var k = -1; l.forEach(function (c, i) { if (c.p <= page) k = i; }); return k; },
      allerChapitre: function (c) { tourner(c.p); }, allerMarque: function (p) { tourner(Number(p)); }, endroit: function () { return { pos: page, label: 'Page ' + page }; },
      rien: 'Rien trouvé (un PDF scanné en image ne contient pas de texte).',
      allerResultat: function (x) { lu = x.ref; if (!aller(x.ref.p)) surligner(); var g = lu; setTimeout(function () { if (lu === g && !(Voix.etat() || {}).joue) lecture.effacer(); }, 6000); if (Voix.ouverte()) Voix.page(); },
      chercher: function (mot, trouve, encore, avance) {
        return pret.then(function suite1() {
          var n = 1;
          return (function suite() {
            if (!encore()) return false;
            if (n > total) return true;
            var lot = []; for (var i = 0; i < 8 && n <= total; i++, n++) lot.push(n);
            return Promise.all(lot.map(function (k) { return bruts[k] ? bruts[k] : textePage(k).then(function (p) { return (bruts[k] = p.t); }); })).then(function (l) {
              var plein0 = false;
              l.forEach(function (t, i) { var s = plat(t), d = -1; while (!plein0 && (d = s.indexOf(mot, d + 1)) >= 0) { if (!trouve({ ou: 'p. ' + lot[i], ex: extrait(t, d, mot.length), ref: { p: lot[i], d: d, f: d + mot.length } })) plein0 = true; d += mot.length; } });
              avance(Math.round((n - 1) / total * 100));
              return plein0 ? true : attendre(0).then(suite);
            });
          })();
        });
      } };
  }

  /* ---------- EPUB ---------- */
  var MARGES = [['Aucune', 0, 1100], ['Petites', 8, 820], ['Moyennes', 22, 700], ['Larges', 38, 600], ['Très larges', 56, 500]];
  var police = null;
  var BLOC = 'p,li,h1,h2,h3,h4,h5,h6,blockquote,td,th,dd,dt,figcaption,pre,div,section,article,body';
  function lecteurEpub(K) {
    var o = K.o, r = K.r, zone = K.zone, book = null, rend = null, pctNow = o.livre.pct || 0, cfiNow = o.livre.pos || null, ancre = cfiNow, bouge = true, chapNow = '', fini = false;
    if (r.marge == null) r.marge = 1;
    var tact = tactile(), boite = el('div', 'lv-epub'), boite2 = el('div', 'lv-epub lv-a-cote'), doigt = el('div', 'lv-geste'); boite2.setAttribute('aria-hidden', 'true'); zone.append(boite); if (tact) zone.append(boite2, doigt);
    function dims() {
      var m = MARGES[r.marge] || MARGES[1], W = zone.clientWidth, w = Math.max(200, Math.min(W - 2 * m[1], m[2])); w -= w % 2;
      return { w: w, h: Math.max(120, zone.clientHeight - (tact ? 0 : 12)), x: Math.floor((W - w) / 2) };
    }
    function placer() { var d = dims(); boite.style.left = d.x + 'px'; boite.style.width = d.w + 'px'; boite.style.height = d.h + 'px'; boite2.style.cssText = boite.style.cssText; boite2.style.transform = 'translateX(-300vw)'; return d; }
    var derniere = '';
    function retailler() { if (!rend || !cal) return; var d = placer(), k = d.w + 'x' + d.h; if (k === derniere) return; derniere = k; oublierCote(); rend.resize(d.w, d.h, ancre || undefined); }
    function encre(re) { if (!K.t) peindre(K); re.themes.override('color', K.t.txt); re.themes.override('background', K.t.page); }
    /* la couleur change : la page ouverte et celle d'à côté, sans les refaire */
    K.habille = function () { if (rend && !fini) { encre(rend); if (cote.r) encre(cote.r); } };
    function habiller(re) {
      re = re || rend;
      encre(re);
      re.themes.fontSize(r.taille + '%');
      re.themes.override('font-family', r.police === 'sans' ? '-apple-system, "Segoe UI", Roboto, sans-serif' : 'Literata, Georgia, "Times New Roman", serif');
      re.themes.override('line-height', String(r.interligne));
    }

    /* ----- images et styles : seulement ceux du chapitre ouvert (avant, tout le livre était préparé d'abord) ----- */
    var liens = {}, feuilles = {};
    function chemin(ref, base) { if (!ref || /^(data|blob|https?|#|mailto):?/i.test(ref)) return null; try { return new URL(ref, 'http://x' + base).pathname; } catch (e) { return null; } }
    function lien(p) { if (!liens[p]) liens[p] = Promise.resolve().then(function () { return book.archive.createUrl(p); }).catch(function () { return ''; }); return liens[p]; }
    function css(t, base) {
      var refs = {}, re = /url\(\s*(["']?)([^"')]+)\1\s*\)|@import\s+(["'])([^"']+)\3/g, m, l = [];
      while ((m = re.exec(t))) { var x = m[2] || m[4], p = chemin(x, base); if (p && !refs[x]) refs[x] = p; }
      Object.keys(refs).forEach(function (x) { l.push((/\.css$/i.test(refs[x]) ? feuilleCss(refs[x]) : lien(refs[x])).then(function (u) { refs[x] = u; })); });
      return Promise.all(l).then(function () { return t.replace(re, function (tout, a, x, b, y) { var u = refs[x || y]; return u ? (x ? 'url("' + u + '")' : '@import "' + u + '"') : tout; }); });
    }
    function feuilleCss(p) {
      if (!feuilles[p]) { feuilles[p] = Promise.resolve(''); feuilles[p] = Promise.resolve().then(function () { return book.archive.getText(p); }).then(function (t) { return css(t || '', p); }).then(function (t) { return URL.createObjectURL(new Blob([t], { type: 'text/css' })); }).catch(function () { return ''; }); }
      return feuilles[p];
    }
    function habits(doc, section) {
      var l = [], XL = 'http://www.w3.org/1999/xlink';
      function poser(e, at, ns) { var v = ns ? e.getAttributeNS(ns, at) : e.getAttribute(at), p = chemin(v, section.url); if (p) l.push(lien(p).then(function (u) { if (u) { if (ns) e.setAttributeNS(ns, 'xlink:' + at, u); else e.setAttribute(at, u); } })); }
      Array.prototype.forEach.call(doc.getElementsByTagName('*'), function (e) {
        var n = e.localName;
        if (n === 'img' || n === 'source' || n === 'audio' || n === 'video') { poser(e, 'src'); if (e.hasAttribute('srcset')) e.removeAttribute('srcset'); }
        else if (n === 'image') { poser(e, 'href', XL); poser(e, 'href'); }
        else if (n === 'link' && /stylesheet/i.test(e.getAttribute('rel') || '')) { var p = chemin(e.getAttribute('href'), section.url); if (p) l.push(feuilleCss(p).then(function (u) { if (u) e.setAttribute('href', u); })); }
        else if (n === 'style' && /url\(|@import/.test(e.textContent)) l.push(css(e.textContent, section.url).then(function (t) { e.textContent = t; }));
        if (/url\(/.test(e.getAttribute('style') || '')) l.push(css(e.getAttribute('style'), section.url).then(function (t) { e.setAttribute('style', t); }));
      });
      if (r.police !== 'sans') l.push(litterata().then(function (t) { if (t) { var e = doc.createElementNS('http://www.w3.org/1999/xhtml', 'style'); e.textContent = t; var h = doc.getElementsByTagName('head')[0]; if (h) h.appendChild(e); } }));
      return Promise.all(l);
    }
    /* la police du texte voyage avec chaque chapitre (il s'affiche dans un cadre à part) */
    function litterata() {
      if (!police) police = Promise.all(['literata', 'literata-italique'].map(function (n) { return fetch('polices/' + n + '.woff2').then(function (x) { if (!x.ok) throw 0; return x.blob(); }).then(function (b) { return URL.createObjectURL(new Blob([b], { type: 'font/woff2' })); }); }))
        .then(function (u) { return u.map(function (a, i) { return '@font-face{font-family:Literata;font-weight:200 900;font-style:' + (i ? 'italic' : 'normal') + ';src:url("' + a + '") format("woff2")}'; }).join(''); }).catch(function () { police = null; return ''; });
      return police;
    }

    /* ----- pourcentage : d'après le poids de chaque chapitre, connu dès l'ouverture ----- */
    var cumul = [], poids = [], lourd = 1;
    function peser() {
      var t = 0;
      book.spine.each(function (s) { var f = null; try { f = book.archive.zip.file(decodeURIComponent(s.url.substr(1))); } catch (e) { /* rien */ } var p = (f && f._data && f._data.uncompressedSize) || 1000; cumul[s.index] = t; poids[s.index] = p; t += p; });
      lourd = t || 1;
    }
    function pctDe(i, f) { return Math.max(0, Math.min(100, Math.round((cumul[i] + f * poids[i]) / lourd * 100))); }

    /* ----- texte des chapitres, lu en coulisse : la voix et la recherche n'attendent pas l'écran ----- */
    var docs = {}, ordre = [];
    function texteDe(i) {
      if (!docs[i]) {
        ordre.push(i); while (ordre.length > 6) delete docs[ordre.shift()];
        var s = book.spine.get(i);
        docs[i] = book.load(s.url).then(function (d) { return new DOMParser().parseFromString(new XMLSerializer().serializeToString(d.documentElement || d), 'text/html'); })
          .catch(function (e) { delete docs[i]; ordre = ordre.filter(function (k) { return k !== i; }); throw e; });
      }
      return docs[i];
    }
    function blocs(d) {
      var l = [], w = d.createTreeWalker(d.body, 4), bloc = null, c = null, n;
      while ((n = w.nextNode())) {
        var p = n.parentElement; if (!p || p.closest('script,style,rt,rp,[hidden],[aria-hidden=true]')) continue;
        var bl = p.closest(BLOC); if (bl !== bloc || !c) { bloc = bl; c = { t: '', m: [] }; l.push(c); }
        c.m.push({ n: n, d: c.t.length, f: c.t.length + n.data.length }); c.t += n.data.replace(/[\n\r\t]/g, ' ');
      }
      return l.filter(function (x) { return x.t.trim(); });
    }
    function portee(d, b, x0, x1) {
      var a = null, z = null;
      b.m.forEach(function (k) { if (a === null && x0 < k.f) a = [k.n, Math.max(0, x0 - k.d)]; if (x1 > k.d) z = [k.n, Math.min(k.f, x1) - k.d]; });
      if (!a || !z) return null;
      var g = d.createRange(); g.setStart(a[0], a[1]); g.setEnd(z[0], z[1]); return g;
    }
    function phrasesDe(i, lg) {
      return texteDe(i).then(function (d) {
        var l = [];
        blocs(d).forEach(function (b) { Voix.decouper(b.t, lg).forEach(function (x) { var g = portee(d, b, x[0], x[1]); if (g) l.push({ texte: b.t.slice(x[0], x[1]).replace(/\s+/g, ' '), u: i, ref: { i: i, r: g } }); }); });
        l.forEach(function (p, k) { p.ref.f = k / l.length; });
        return l;
      });
    }
    function cfiDe(i, g) { return new window.ePub.CFI(g, book.spine.get(i).cfiBase).toString(); }
    function vers(s, sens, lg, vides) {
      var t = s && (sens > 0 ? s.next() : s.prev()); if (!t || vides > 40) return Promise.resolve(null);
      return phrasesDe(t.index, lg).catch(function () { return []; }).then(function (l) { return l.length ? l : vers(t, sens, lg, vides + 1); });
    }
    var luCfi = null;
    function surbrillance(cfi, cls, coul) { try { rend.annotations.highlight(cfi, {}, null, cls, { fill: coul, 'fill-opacity': '0.38', 'mix-blend-mode': 'normal' }); } catch (e) { /* rien */ } }
    function visible(cfi) { var loc = rend.currentLocation(), E = new window.ePub.CFI(); return !!(loc && loc.start && E.compare(cfi, loc.start.cfi) >= 0 && E.compare(cfi, loc.end.cfi) <= 0); }
    var lecture = {
      phrases: function (lg) {
        return pret.then(function () {
          var loc = rend.currentLocation(), s = (loc && loc.start && book.spine.get(loc.start.href)) || book.spine.first();
          return phrasesDe(s.index, lg).then(function (l) {
            return texteDe(s.index).then(function (d) {
              var debut = 0, g = null; try { g = loc && loc.start && new window.ePub.CFI(loc.start.cfi).toRange(d); } catch (e) { /* début du chapitre */ }
              if (g) { debut = l.findIndex(function (x) { var k = x.ref.r.comparePoint(g.startContainer, g.startOffset); return k < 0 || (k === 0 && (x.ref.r.startContainer === g.startContainer ? x.ref.r.startOffset >= g.startOffset : !x.ref.r.startOffset)); }); if (debut < 0) debut = l.length; }
              return { liste: l, debut: debut, u: s.index };
            });
          });
        });
      },
      apres: function (u, lg) { return vers(book.spine.get(u), 1, lg, 0); },
      avant: function (u, lg) { return vers(book.spine.get(u), -1, lg, 0); },
      montrer: function (ref, verrouille) {
        lecture.effacer();
        var cfi, g = ref.r.cloneRange(), deb;
        try { cfi = cfiDe(ref.i, ref.r); g.collapse(true); deb = cfiDe(ref.i, g); } catch (e) { return; }
        /* écran verrouillé : rien ne se dessine, mais l'endroit est retenu */
        if (verrouille) { cfiNow = ancre = deb; pctNow = pctDe(ref.i, ref.f); o.suivi(deb, pctNow); return; }
        luCfi = cfi;
        var pose = function () { if (luCfi === cfi && rend) surbrillance(cfi, 'lv-lu', '#c9a227'); };
        if (visible(deb)) pose(); else { bouge = true; rend.display(deb).then(pose, pose); }
      },
      chapitre: function () { return chapNow; },
      effacer: function () { if (luCfi && rend) { try { rend.annotations.remove(luCfi, 'highlight'); } catch (e) { /* rien */ } } luCfi = null; },
      texte: function () { return pret.then(function () { var loc = rend.currentLocation(), s = (loc && loc.start && book.spine.get(loc.start.href)) || book.spine.first(); return texteDe(s.index); }).then(function (d) { return d.body.textContent; }); },
      langue: function () { return pret.then(function () { return book.loaded.metadata; }).then(function (m) { return m.language || ''; }); }
    };
    function nav(p) { bouge = true; Promise.resolve(p).then(function () { setTimeout(Voix.page, 60); }, function () { message('Cet endroit n’a pas pu être ouvert.'); }); }
    function suivant() { if (rend && !(tact && depuisBouton(1))) nav(rend.next()); }
    function precedent() { if (rend && !(tact && depuisBouton(-1))) nav(rend.prev()); }

    /* ----- mc-68 : la page suit le doigt -----
       Dans un chapitre, les pages sont déjà côte à côte : on fait défiler. Au bord du chapitre, le voisin est préparé à côté. */
    var ouPage = '', cote = {}, anim = null, pris = null, taille0 = 0;
    function boiteDe() { return rend && rend.manager && rend.manager.container; }
    function pasDe() { return (rend.manager.layout && rend.manager.layout.delta) || boite.clientWidth; }
    function droiteAGauche() { return !!(book && book.package && book.package.metadata.direction === 'rtl'); }
    /* phys : 1 = vers la droite du livre, -1 = vers la gauche */
    function peut(c, phys) { var s = c.scrollLeft, v = s + phys * pasDe(); c.scrollLeft = v; var ok = Math.abs(c.scrollLeft - v) < 3; c.scrollLeft = s; return ok; }
    function oublierCote() { clearTimeout(cote.t); if (cote.r) { try { cote.r.destroy(); } catch (e) { /* rien */ } } boite2.innerHTML = ''; boite2.style.transform = 'translateX(-300vw)'; cote = {}; }
    function preparerCote() {
      if (!tact || fini || cache || anim) return; clearTimeout(cote.t);
      var c = boiteDe(), sec = rend.location && book.spine.get(rend.location.start.index); if (!c || !sec) return;
      var g = droiteAGauche() ? -1 : 1, sens = !peut(c, g) ? 1 : !peut(c, -g) ? -1 : 0, but = sens && (sens > 0 ? sec.next() : sec.prev());
      if (!but) return; if (cote.i === but.index && cote.sens === sens) return;
      cote.t = setTimeout(function () {
        if (fini || !rend || cache || anim) return; oublierCote();
        var d = dims(), x = cote = { i: but.index, sens: sens, pret: false };
        x.r = book.renderTo(boite2, { width: d.w, height: d.h, flow: 'paginated', spread: 'none', allowScriptedContent: false }); book.rendition = rend;
        habiller(x.r);
        x.r.display(but.href).then(function () { return attendre(80); }).then(function () {
          if (cote !== x) return; var k = x.r.manager.container;
          if (sens < 0) k.scrollLeft = droiteAGauche() ? -k.scrollWidth : k.scrollWidth - pasDe();
          x.pret = true;
        }).catch(function () { if (cote === x) oublierCote(); });
      }, 250);
    }
    /* ce qui se passera si on tourne vers « phys » */
    function viser(phys) {
      var c = boiteDe(); if (!c || !rend.location) return null;
      var sens = phys * (droiteAGauche() ? -1 : 1), ici0 = book.spine.get(rend.location.start.index), t = { phys: phys, sens: sens, c: c, s0: c.scrollLeft, w: pasDe() };
      if (peut(c, phys)) t.mode = 'dedans';
      else if (!(sens > 0 ? ici0.next() : ici0.prev())) t.mode = 'bout';
      else if (cote.pret && cote.sens === sens) { t.mode = 'cote'; t.w = zone.clientWidth; }
      else t.mode = 'charge';
      return t;
    }
    function poseX(t, x) {
      if (t.mode === 'dedans') t.c.scrollLeft = t.s0 - x;
      else { var y = t.mode === 'cote' ? x : x / 4; boite.style.transform = y ? 'translate3d(' + y + 'px,0,0)' : ''; if (t.mode === 'cote') boite2.style.transform = 'translate3d(' + (x + t.phys * t.w) + 'px,0,0)'; }
    }
    function finTour(t) {
      if (t.mode === 'dedans') { bouge = true; rend.reportLocation(); setTimeout(Voix.page, 60); return Promise.resolve(); }
      var p = t.sens > 0 ? rend.next() : rend.prev(); nav(p);
      return Promise.resolve(p).then(function () { return attendre(t.mode === 'cote' ? 90 : 0); }).catch(function () {}).then(function () { boite.style.transform = ''; if (t.mode === 'cote') oublierCote(); });
    }
    function tourner(t, x) {
      if (t.mode === 'bout' || t.mode === 'charge') { anim = animer(x, 0, 180, function (v) { poseX(t, v); }); return anim.then(function () { anim = null; if (t.mode === 'charge') return finTour(t); message(t.sens > 0 ? 'C’est la fin du livre.' : 'C’est le début du livre.'); }); }
      anim = animer(x, -t.phys * t.w, 230, function (v) { poseX(t, v); });
      if (t.mode === 'cote') { var a = anim, z = a.then(function () { if (rend) return finTour(t); }); z.then(function () { anim = null; preparerCote(); }); z.finir = function () {}; anim = z; return z; }
      return anim.then(function () { anim = null; if (rend) finTour(t); });
    }
    function depuisBouton(sens) { if (anim) { anim.finir(); if (anim) return true; } var t = viser(sens * (droiteAGauche() ? -1 : 1)); if (!t || t.mode === 'charge') return false; tourner(t, 0); return true; }
    function reglerTaille(v) { v = Math.round(Math.max(70, Math.min(300, v)) / 5) * 5; if (v !== r.taille) api.changer('taille', v); }

    /* appui long : choisir un passage à copier */
    var choisi = null;
    function cadreLu() { var f = boite.querySelector('iframe'); return f && f.contentDocument ? f : null; }
    function pointe(X, Y) {
      var f = cadreLu(); if (!f) return null; var b = f.getBoundingClientRect(), d = f.contentDocument, x = X - b.left, y = Y - b.top;
      if (d.caretRangeFromPoint) return d.caretRangeFromPoint(x, y);
      var p = d.caretPositionFromPoint && d.caretPositionFromPoint(x, y); if (!p) return null; var g = d.createRange(); g.setStart(p.offsetNode, p.offset); return g;
    }
    function deselect() { if (!choisi) return; choisi = null; var f = cadreLu(); try { f.contentWindow.getSelection().removeAllRanges(); } catch (e) { /* rien */ } copier.hidden = true; }
    var copier = bouton('Copier', 'Copier le passage choisi', function () {
      var t = choisi ? String(choisi) : ''; deselect();
      (navigator.clipboard ? navigator.clipboard.writeText(t) : Promise.reject()).then(function () { message('Passage copié.'); }, function () { message('Ce passage n’a pas pu être copié.'); });
    }); copier.classList.add('lv-copier'); copier.hidden = true; if (tact) cal.append(copier);
    function etendre(X, Y) {
      var g = pointe(X, Y), f = cadreLu(); if (!g || !choisi || !f) return;
      var a = choisi.mot, n = f.contentDocument.createRange();
      if (a.comparePoint(g.startContainer, g.startOffset) < 0) { n.setStart(g.startContainer, g.startOffset); n.setEnd(a.endContainer, a.endOffset); } else { n.setStart(a.startContainer, a.startOffset); n.setEnd(g.startContainer, g.startOffset); if (n.compareBoundaryPoints(2, a) < 0) n.setEnd(a.endContainer, a.endOffset); }
      n.mot = a; choisi = n; var q = f.contentWindow.getSelection(); q.removeAllRanges(); q.addRange(n);
    }
    if (tact) gestes(doigt, {
      pose: function () { if (anim) anim.finir(); if (choisi) deselect(); },
      prend: function (phys) { if (anim || !rend) return false; pris = viser(phys); if (!pris) return false; barres(false); return true; },
      suit: function (dx) { if (dx * pris.phys > 0) dx = 0; poseX(pris, dx); },
      lache: function (dx, v) {
        var t = pris; if (!t || !rend) return; if (dx * t.phys > 0) dx = 0;
        if (-dx * t.phys > zone.clientWidth * 0.28 || -v * t.phys > 0.35) tourner(t, dx);
        else { anim = animer(dx, 0, 200, function (x) { poseX(t, x); }); anim.then(function () { anim = null; if (t.mode === 'cote') boite2.style.transform = 'translateX(-300vw)'; }); }
      },
      pinceDebut: function (p) { taille0 = r.taille; boite.style.transformOrigin = p.x + 'px ' + p.y + 'px'; barres(false); },
      pince: function (p) { p.k = Math.max(70 / taille0, Math.min(300 / taille0, p.k)); boite.style.transform = 'scale(' + p.k + ')'; bulle(Math.round(taille0 * p.k / 5) * 5 + ' %'); },
      pinceFin: function (p) { boite.style.transform = boite.style.transformOrigin = ''; bulle(''); reglerTaille(taille0 * p.k); },
      double: function () { if (r.tailleAvant) { var v = r.tailleAvant; r.tailleAvant = 0; reglerTaille(v); } else { var a = r.taille; reglerTaille(a * 1.5); r.tailleAvant = a; o.regle(); } bulle(r.taille + ' %'); setTimeout(function () { bulle(''); }, 700); },
      touche: function (X, Y, f) {
        var c = cadreLu(); if (!c || !rend) return true;
        var b = c.getBoundingClientRect(), e = c.contentDocument.elementFromPoint(X - b.left, Y - b.top), a = e && e.closest && e.closest('a[href]');
        if (a) { var u = a.getAttribute('href') || ''; if (/^(https?|mailto):/i.test(u)) window.open(u, '_blank', 'noopener'); else if (a.onclick) { bouge = true; a.onclick(); } return true; }
        if (f > 0.16 && f < 0.84) return false;
        if (f > 0.5 !== droiteAGauche()) suivant(); else precedent(); return true;
      },
      long: function (X, Y) {
        var g = pointe(X, Y), f = cadreLu(); if (!g || !f || g.startContainer.nodeType !== 3) return false;
        var n = g.startContainer, t = n.data, a = g.startOffset, z = a; while (a > 0 && !/\s/.test(t[a - 1])) a--; while (z < t.length && !/\s/.test(t[z])) z++; if (z <= a) return false;
        var m = f.contentDocument.createRange(); m.setStart(n, a); m.setEnd(n, z); choisi = m.cloneRange(); choisi.mot = m; var q = f.contentWindow.getSelection(); q.removeAllRanges(); q.addRange(choisi); return true;
      },
      etend: etendre, longFin: function () { copier.hidden = !choisi; }
    });

    /* ----- table des matières ----- */
    var plan = null;
    function chapitres() {
      if (plan) return Promise.resolve(plan);
      return pret.then(function () { return book.loaded.navigation; }).then(function (t) {
        var l = [];
        (function plate(it, n) { it.forEach(function (c) { var s = null; try { s = book.spine.get(c.href) || book.spine.get(c.href.split('#')[0]); } catch (e) { /* rien */ } l.push({ href: c.href, label: c.label.trim() || '…', n: n, i: s ? s.index : -1 }); if (c.subitems) plate(c.subitems, n + 1); }); })(t.toc || [], 0);
        plan = l; return l;
      }).catch(function () { return []; });
    }
    function chapitreDe(l, i) { var k = -1; for (var x = 0; x < l.length; x++) { if (l[x].i >= 0 && l[x].i <= i && (k < 0 || l[x].i > l[k].i)) k = x; } return k; }
    var ici = 0;

    var pret = chargerEpub().then(function () { return o.blob.arrayBuffer(); }).then(function (b) {
      if (!cal) throw new Error('ferme');
      book = window.ePub(b, { replacements: 'none' });
      /* beaucoup de livres arabes oublient de dire qu'ils se lisent de droite à gauche */
      book.opened.then(function () { var m = book.package && book.package.metadata; if (m && !m.direction && /^(ar|he|fa|ur)\b/i.test(m.language || '')) m.direction = 'rtl'; });
      var d = placer(); derniere = d.w + 'x' + d.h;
      rend = book.renderTo(boite, { width: d.w, height: d.h, flow: 'paginated', spread: 'none', allowScriptedContent: false });
      var ro = window.ResizeObserver && new ResizeObserver(function () { clearTimeout(ro.t); ro.t = setTimeout(retailler, 120); });
      ferme = (function (f) { return function () {
        fini = true; if (ro) { ro.disconnect(); clearTimeout(ro.t); }
        var bl = book, ls = liens, fs = feuilles; oublierCote(); rend = null; docs = {};
        [ls, fs].forEach(function (x) { Object.keys(x).forEach(function (k) { x[k].then(function (u) { if (u) URL.revokeObjectURL(u); }); }); });
        try { bl.destroy(); } catch (e) { /* rien */ } f();
      }; })(ferme);
      habiller();
      rend.on('relocated', function (loc) {
        if (fini || !rend) return;
        cfiNow = loc.start.cfi; if (bouge) { ancre = cfiNow; bouge = false; }
        ici = loc.start.index; var p = loc.start.displayed || { page: 1, total: 1 }; ouPage = 'Page ' + p.page + ' sur ' + p.total;
        pctNow = loc.atEnd ? 100 : pctDe(ici, (p.page - 1) / Math.max(1, p.total));
        o.suivi(cfiNow, pctNow); K.montrer(chapNow, pctNow, ouPage); preparerCote();
        chapitres().then(function (l) { var k = chapitreDe(l, ici); chapNow = k < 0 ? '' : l[k].label.slice(0, 60); if (!fini) K.montrer(chapNow, pctNow, ouPage); });
      });
      /* glisser, ou toucher le bord de la page, pour tourner */
      var tx = null, glisse = 0;
      if (!tact) rend.on('touchstart', function (e) { tx = e.changedTouches && e.touches.length === 1 ? { x: e.changedTouches[0].screenX, y: e.changedTouches[0].screenY } : null; });
      if (!tact) rend.on('touchend', function (e) { if (!tx || !e.changedTouches) return; var dx = e.changedTouches[0].screenX - tx.x, dy = e.changedTouches[0].screenY - tx.y; tx = null; if (Math.abs(dx) > 50 && Math.abs(dx) > Math.abs(dy) * 1.5) { glisse = Date.now(); if (dx < 0) suivant(); else precedent(); } });
      if (!tact) rend.on('click', function (e) {
        if (Date.now() - glisse < 500 || !e.view || !e.view.frameElement || (e.target.closest && e.target.closest('a,button,input,audio,video')) || String(e.view.getSelection() || '')) return;
        var x = e.view.frameElement.getBoundingClientRect().left + e.clientX, w = zone.clientWidth;
        if (x < w * 0.2) precedent(); else if (x > w * 0.8) suivant();
      });
      rend.on('keyup', function (e) { if (e.key === 'ArrowRight') suivant(); if (e.key === 'ArrowLeft') precedent(); if (e.key === 'Escape') { if (cal.classList.contains('lv-plein')) plein(false); } });
      return epubPret(book).then(function () {
        if (fini) throw new Error('ferme');
        book.spine.hooks.content.register(habits); peser();
        return rend.display(cfiNow || undefined).catch(function () { return rend.display(); });
      }).then(function () { if (ro) ro.observe(zone); if (o.livre.pos && pctNow > 0) message('Repris là où tu t’étais arrêté.'); });
    }).catch(function () { if (cal && !fini) zone.innerHTML = '<p class="lv-err">Cet EPUB n’a pas pu être ouvert (fichier abîmé ou protégé par un vendeur).</p>'; throw new Error('ouverture'); });
    pret.catch(function () { /* dit à l'écran */ });

    function mot(k, v) { return k === 'taille' ? v + ' %' : k === 'marge' ? MARGES[v][0] : String(v).replace('.', ','); }
    var api = { pret: pret.catch(function () {}), lecture: lecture, suivant: suivant, precedent: precedent,
      fraction: function (f) {
        if (!rend) return; var but = f * lourd, i = 0; while (i + 1 < cumul.length && cumul[i + 1] <= but) i++;
        var part = Math.min(0.999, (but - cumul[i]) / poids[i]);
        texteDe(i).then(function (d) {
          var bl = blocs(d), t = bl.reduce(function (a, b) { return a + b.t.length; }, 0) * part, k = 0;
          while (k + 1 < bl.length && t > bl[k].t.length) { t -= bl[k].t.length; k++; }
          var g = bl[k] && portee(d, bl[k], Math.min(bl[k].t.length - 1, Math.floor(t)), bl[k].t.length); if (g) g.collapse(true);
          bouge = true; nav(rend.display(g ? cfiDe(i, g) : book.spine.get(i).href));
        }).catch(function () { nav(rend.display(book.spine.get(i).href)); });
      },
      affichage: function () {
        return curseur('taille', 'Taille', 70, 300, 5, r.taille, mot('taille', r.taille)) + curseur('interligne', 'Interligne', 1.1, 2.4, 0.1, r.interligne, mot('interligne', r.interligne)) + curseur('marge', 'Marges', 0, 4, 1, r.marge, mot('marge', r.marge)) +
          couleurs(K) + choix('police', [['serif', 'Serif'], ['sans', 'Sans']], r.police || 'serif') + (tactile() ? '' : PLEIN);
      },
      texteReglage: mot,
      changer: function (k, v) {
        r[k] = v; if (k === 'taille') r.tailleAvant = 0; o.regle(); if (!rend) return; oublierCote();
        if (k === 'marge') return retailler();
        habiller();
        setTimeout(function () { if (rend) { bouge = false; rend.display(ancre || cfiNow || undefined).catch(function () {}); } }, 60);
      },
      chapitres: chapitres, chapitreIci: function (l) { return chapitreDe(l, ici); }, allerChapitre: function (c) { nav(rend.display(c.href)); },
      allerMarque: function (p) { nav(rend.display(p)); }, endroit: function () { return cfiNow && { pos: cfiNow, label: (chapNow || 'Passage') + ' · ' + pctNow + ' %' }; },
      rien: 'Rien trouvé dans ce livre.',
      allerResultat: function (x) {
        var c; try { c = cfiDe(x.i, x.g); } catch (e) { return nav(rend.display(book.spine.get(x.i).href)); }
        bouge = true; var p = rend.display(c).then(function () { surbrillance(c, 'lv-trouve', '#2f7de1'); setTimeout(function () { if (rend) try { rend.annotations.remove(c, 'highlight'); } catch (e) { /* rien */ } }, 6000); }); nav(p);
      },
      chercher: function (q, trouve, encore, avance) {
        return Promise.all([pret, chapitres()]).then(function (z) {
          var s = book.spine.first();
          return (function suite() {
            if (!encore() || fini) return false;
            if (!s) return true;
            var i = s.index;
            return texteDe(i).then(function (d) {
              var c = chapitreDe(z[1], i), ou = c < 0 ? 'Partie ' + (i + 1) : z[1][c].label.slice(0, 40), stop = false;
              blocs(d).forEach(function (b) { var t = plat(b.t), k = -1; while (!stop && (k = t.indexOf(q, k + 1)) >= 0) { var g = portee(d, b, k, k + q.length); if (g && !trouve({ ou: ou, ex: extrait(b.t, k, q.length), i: i, g: g })) stop = true; k += q.length; } });
              return stop;
            }).catch(function () { return false; }).then(function (stop) {
              avance(Math.round((i + 1) / cumul.length * 100)); if (stop) return true;
              s = s.next(); return attendre(0).then(suite);
            });
          })();
        });
      } };
    return api;
  }

  return { type: type, infos: infos, ouvrir: ouvrir, fermer: fermer, revenir: revenir, ouvert: function () { return !!cal; }, cache: function () { return !!cal && cache; } };
})();
