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
      return book.ready.then(function () {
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
  var cal = null, ferme = null, cache = false, reduit = null;
  function el(tag, cls, html) { var e = document.createElement(tag); if (cls) e.className = cls; if (html != null) e.innerHTML = html; return e; }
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
  function plein() {
    cal.classList.toggle('lv-plein');
    if (document.documentElement.requestFullscreen && !document.fullscreenElement && cal.classList.contains('lv-plein')) document.documentElement.requestFullscreen().catch(function () {});
    else if (document.fullscreenElement) document.exitFullscreen().catch(function () {});
  }
  function esc(s) { return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); }
  function message(t) { var m = cal && cal.querySelector('.lv-msg'); if (!m) return; m.textContent = t; m.hidden = !t; clearTimeout(m._t); if (t) m._t = setTimeout(function () { m.hidden = true; }, 3500); }

  /* o = { livre, blob, reglages, suivi(pos, pct, total), marque(pos, label), marques() -> [{pos,label}], fermer() } */
  function ouvrir(o) {
    fermer();
    cal = el('div', 'lv-calque'); cal.id = 'livre-calque'; cal.setAttribute('role', 'dialog'); cal.setAttribute('aria-label', o.livre.titre);
    document.body.appendChild(cal); document.documentElement.classList.add('lv-ouvert');
    ferme = o.fermer; reduit = o.reduit || null;
    var haut = el('div', 'lv-haut'), titre = el('span', 'lv-titre'), zone = el('div', 'lv-zone'), bas = el('div', 'lv-bas'), pan = el('div', 'lv-panneau'), msg = el('div', 'lv-msg');
    pan.hidden = true; msg.hidden = true;
    var sortie = bouton('✕', 'Quitter le plein écran', plein); sortie.classList.add('lv-sortie');
    cal.append(haut, pan, zone, bas, msg, sortie);
    haut.append(bouton('‹', 'Fermer le livre', quitter));
    titre.textContent = o.livre.titre;
    document.addEventListener('keydown', clavier);
    ferme = (function (f) { return function () { document.removeEventListener('keydown', clavier); f(); }; })(ferme);
    var x = o.livre.type === 'pdf' ? lecteurPdf(o, haut, titre, zone, bas, pan) : lecteurEpub(o, haut, titre, zone, bas, pan);
    function clavier(ev) {
      if (!cal) { document.removeEventListener('keydown', clavier); return; }
      if (cache) return;
      if (/INPUT|SELECT/.test((ev.target || {}).tagName || '')) return;
      if (ev.key === 'ArrowRight' || ev.key === 'PageDown') x.suivant();
      else if (ev.key === 'ArrowLeft' || ev.key === 'PageUp') x.precedent();
      else if (ev.key === 'Escape') quitter();
    }
    return x.pret;
  }
  function panneau(pan, html) { pan.classList.remove('lv-grand'); pan.onchange = null; if (!pan.hidden && pan._html === html) { pan.hidden = true; return; } pan.innerHTML = html; pan._html = html; pan.hidden = false; }
  /* Lecture à voix haute (voix.js) : BLESS lit à partir de la page affichée. */
  var OREILLE = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4 9v6h4l5 4V5L8 9zM16 8.5a5 5 0 0 1 0 7M18.5 6a8.5 8.5 0 0 1 0 12"/></svg>';
  function ecouter(o, lec, zone, pan) { var b = bouton(OREILLE, 'Écouter le livre', function () { Voix.ouvrir(o, lec, zone, pan); }); b.classList.add('lv-ecouter'); return b; }
  function listeMarques(o, aller) {
    var l = o.marques();
    return '<b>Marque-pages</b>' + (l.length ? l.map(function (m, i) { return '<button class="lv-l" data-m="' + i + '">🔖 ' + esc(m.label) + '</button>'; }).join('') : '<small>Aucun. Appuie sur 🔖 pour garder l’endroit où tu es.</small>');
  }

  function lecteurPdf(o, haut, titre, zone, bas, pan) {
    var doc = null, page = 1, zoom = 1, total = 0, rendu = null, attente = null;
    var info = el('span', 'lv-info'), barre = el('span', 'lv-barre', '<b></b>'), pct = el('span', 'lv-pct');
    var cadre = el('div', 'lv-pdf'), toile = el('canvas'), feuille = el('div', 'lv-feuille'), calqueLu = el('div', 'lv-lu-c'), vue = null, lu = null, saute = {}; feuille.append(toile, calqueLu); cadre.append(feuille); zone.append(cadre);
    /* ce que la voix demande au lecteur PDF : les phrases de la page, la page suivante, montrer la phrase lue */
    var textes = {};
    function textePage(n) {
      if (!textes[n]) textes[n] = Promise.resolve().then(function () { return doc.getPage(n); }).then(function (pg) { return pg.getTextContent(); }).then(function (tc) {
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
      }).catch(function () { return { t: '', m: [] }; });
      return textes[n];
    }
    function phrasesDe(n, lg) {
      return textePage(n).then(function (p) {
        var l = [], base = 0;
        p.t.split('\n\n').forEach(function (bloc) {
          if (!/^\s*[\d\s./–-]*\s*$/.test(bloc)) Voix.decouper(bloc, lg).forEach(function (x) { l.push({ texte: bloc.slice(x[0], x[1]).replace(/\s+/g, ' '), ref: { p: n, d: base + x[0], f: base + x[1] } }); });
          base += bloc.length + 2;
        });
        return l;
      });
    }
    function surligner() {
      calqueLu.innerHTML = '';
      if (!lu || lu.p !== page || !vue) return;
      var r = lu;
      textePage(page).then(function (p) {
        if (lu !== r || page !== r.p) return;
        var haut0 = null;
        p.m.forEach(function (m) {
          var d = Math.max(m.d, r.d), f = Math.min(m.f, r.f); if (d >= f || !m.it.str.trim()) return;
          var n = m.f - m.d, w = m.it.width, h = m.it.height || Math.abs(m.it.transform[3]), x0 = m.it.transform[4], y0 = m.it.transform[5], a = (d - m.d) / n, b = (f - m.d) / n;
          if (m.it.dir === 'rtl') { var z = a; a = 1 - b; b = 1 - z; }
          var T = vue.transform, pt = function (X, Y) { return [T[0] * X + T[2] * Y + T[4], T[1] * X + T[3] * Y + T[5]]; }, q = pt(x0 + w * a, y0 - h * 0.22).concat(pt(x0 + w * b, y0 + h * 0.9));
          var e = el('i'), x = Math.min(q[0], q[2]), y = Math.min(q[1], q[3]);
          e.style.cssText = 'left:' + x + 'px;top:' + y + 'px;width:' + Math.abs(q[2] - q[0]) + 'px;height:' + Math.abs(q[3] - q[1]) + 'px'; calqueLu.append(e);
          if (haut0 === null || y < haut0) haut0 = y;
        });
        if (haut0 !== null && (haut0 < cadre.scrollTop + 10 || haut0 > cadre.scrollTop + cadre.clientHeight - 90)) cadre.scrollTop = Math.max(0, haut0 - 60);
      });
    }
    var lecture = {
      phrases: function (depuis, lg) {
        var n; if (depuis) saute = {};
        return pret.then(function () { n = page; return Promise.all([phrasesDe(n, lg), n < total ? phrasesDe(n + 1, lg) : []]); }).then(function (r) {
          var l = r[0], s = r[1][0], der = l[l.length - 1];
          if (saute[n] && l.length) l = l.slice(1);
          /* phrase coupée par le changement de page : on la dit en entier, puis on saute son morceau sur la page suivante */
          if (der && s && l.length && !/[.!?…:;؟۔»”")\]]$/.test(der.texte) && !/^[\p{Lu}\d«“"–—-]/u.test(s.texte)) { der.texte += ' ' + s.texte; saute[n + 1] = true; }
          return { liste: l, debut: 0 };
        });
      },
      suite: function (sens) { var n = page + sens; if (n < 1 || n > total) return Promise.resolve(false); if (sens < 0) saute = {}; aller(n); return Promise.resolve(true); },
      montrer: function (ref) { lu = ref; if (ref.p !== page) aller(ref.p); else surligner(); },
      effacer: function () { lu = null; calqueLu.innerHTML = ''; },
      texte: function () { return pret.then(function () { var l = []; for (var n = page; n <= Math.min(total, page + 3); n++) l.push(textePage(n)); return Promise.all(l); }).then(function (r) { return r.map(function (x) { return x.t; }).join(' '); }); },
      langue: function () { return doc.getMetadata().then(function (m) { return (m && m.info && m.info.Language) || ''; }).catch(function () { return ''; }); }
    };
    function tourner(n) { var a = page; aller(n); if (page !== a) Voix.page(); }
    haut.append(titre, ecouter(o, lecture, zone, pan),
      bouton('🔍', 'Chercher dans le livre', function () {
        panneau(pan, '<form class="lv-cherche"><input type="search" placeholder="Mot à chercher" aria-label="Mot à chercher"><button class="lv-b" type="submit">OK</button></form><div class="lv-res"></div>');
        var f = pan.querySelector('form'); if (!f) return; f.querySelector('input').focus();
        f.addEventListener('submit', function (ev) { ev.preventDefault(); chercher(f.querySelector('input').value.trim(), pan.querySelector('.lv-res')); });
      }),
      bouton('−', 'Réduire', function () { zoom = Math.max(0.5, zoom / 1.25); dessiner(); }),
      bouton('＋', 'Agrandir', function () { zoom = Math.min(5, zoom * 1.25); dessiner(); }),
      bouton('⛶', 'Plein écran', plein),
      bouton('🔖', 'Marque-pages', function () {
        panneau(pan, '<button class="lv-b large" data-ajout>＋ Garder la page ' + page + '</button>' + listeMarques(o));
        pan.onclick = function (ev) {
          var a = ev.target.closest('[data-ajout]'), m = ev.target.closest('[data-m]');
          if (a) { o.marque(page, 'Page ' + page); pan.hidden = true; message('Page ' + page + ' gardée.'); }
          if (m) { tourner(Number(o.marques()[+m.dataset.m].pos)); pan.hidden = true; }
        };
      }));
    bas.append(bouton('‹', 'Page précédente', function () { tourner(page - 1); }), info, barre, pct, bouton('›', 'Page suivante', function () { tourner(page + 1); }));
    /* glisser à gauche / à droite pour tourner la page (si on n'a pas zoomé) */
    var tx = null;
    cadre.addEventListener('touchstart', function (e) { tx = e.touches.length === 1 ? { x: e.touches[0].clientX, y: e.touches[0].clientY } : null; }, { passive: true });
    cadre.addEventListener('touchend', function (e) {
      if (!tx || zoom > 1.01) return; var t = e.changedTouches[0], dx = t.clientX - tx.x, dy = t.clientY - tx.y; tx = null;
      if (Math.abs(dx) > 60 && Math.abs(dx) > Math.abs(dy) * 1.5) tourner(page + (dx < 0 ? 1 : -1));
    });
    function aller(n) { if (!doc) return; n = Math.max(1, Math.min(total, n)); if (n === page && rendu) return; page = n; cadre.scrollTop = 0; dessiner(); }
    function dessiner() {
      if (!doc) return;
      if (rendu) { attente = true; return; }
      info.textContent = 'p. ' + page + ' / ' + total;
      var p = Math.round(page / total * 100); pct.textContent = p + ' %'; barre.firstChild.style.width = p + '%';
      o.suivi(page, p, total);
      rendu = doc.getPage(page).then(function (pg) {
        var v0 = pg.getViewport({ scale: 1 }), largeur = Math.max(200, zone.clientWidth - 16), ech = largeur / v0.width * zoom, dpr = Math.min(window.devicePixelRatio || 1, 2.5);
        var v = pg.getViewport({ scale: ech * dpr });
        vue = pg.getViewport({ scale: ech }); calqueLu.innerHTML = '';
        toile.width = Math.floor(v.width); toile.height = Math.floor(v.height);
        toile.style.width = Math.floor(v.width / dpr) + 'px'; toile.style.height = Math.floor(v.height / dpr) + 'px';
        return pg.render({ canvasContext: toile.getContext('2d'), viewport: v }).promise;
      }).then(surligner).catch(function () { message('Cette page n’a pas pu être affichée.'); }).then(function () { rendu = null; if (attente) { attente = false; dessiner(); } });
    }
    function chercher(q, res) {
      if (!q || !doc) return;
      res.innerHTML = '<small>Recherche…</small>';
      var trouves = [], n = 1, mot = q.toLocaleLowerCase('fr');
      (function suite() {
        if (n > total || trouves.length >= 60) {
          res.innerHTML = trouves.length ? '<small>' + trouves.length + (trouves.length >= 60 ? '+' : '') + ' page(s)</small>' + trouves.map(function (t) { return '<button class="lv-l" data-p="' + t.p + '"><b>p. ' + t.p + '</b> ' + esc(t.ex) + '</button>'; }).join('') : '<small>Rien trouvé (un PDF scanné en image ne contient pas de texte).</small>';
          res.onclick = function (ev) { var b = ev.target.closest('[data-p]'); if (b) { tourner(+b.dataset.p); pan.hidden = true; } };
          return;
        }
        doc.getPage(n).then(function (pg) { return pg.getTextContent(); }).then(function (tc) {
          var txt = tc.items.map(function (i) { return i.str; }).join(' '), i = txt.toLocaleLowerCase('fr').indexOf(mot);
          if (i >= 0) trouves.push({ p: n, ex: '…' + txt.slice(Math.max(0, i - 30), i + mot.length + 40) + '…' });
        }).catch(function () {}).then(function () { n++; if (n % 20 === 0) res.innerHTML = '<small>Recherche… page ' + n + ' / ' + total + '</small>'; suite(); });
      })();
    }
    var pret = chargerPdf().then(function (p) { return o.blob.arrayBuffer().then(function (b) { return p.getDocument({ data: b }).promise; }); }).then(function (d) {
      doc = d; total = d.numPages; page = Math.max(1, Math.min(total, Number(o.livre.pos) || 1));
      ferme = (function (f) { return function () { finPdf(doc); f(); }; })(ferme);
      dessiner();
      if (page > 1) message('Repris à la page ' + page + '. « ‹ » en bas pour revenir.');
    }).catch(function () { zone.innerHTML = '<p class="lv-err">Ce PDF n’a pas pu être ouvert (fichier abîmé ou protégé).</p>'; });
    return { pret: pret, suivant: function () { tourner(page + 1); }, precedent: function () { tourner(page - 1); } };
  }

  function lecteurEpub(o, haut, titre, zone, bas, pan) {
    var book = null, rend = null, r = o.reglages, pctNow = 0, cfiNow = o.livre.pos || null;
    var info = el('span', 'lv-info'), barre = el('span', 'lv-barre', '<b></b>'), pct = el('span', 'lv-pct');
    var page = el('div', 'lv-epub'); zone.append(page);
    var THEMES = { clair: { fond: '#fbf8ef', txt: '#222' }, sepia: { fond: '#f1e4c8', txt: '#3b2f1e' }, sombre: { fond: '#17170f', txt: '#e8e2cc' } };
    function appliquer() {
      if (!rend) return;
      var t = THEMES[r.theme] || THEMES.clair;
      cal.dataset.theme = r.theme;
      rend.themes.override('color', t.txt); rend.themes.override('background', t.fond);
      rend.themes.fontSize(r.taille + '%');
      rend.themes.override('font-family', r.police === 'sans' ? '-apple-system, "Segoe UI", Roboto, sans-serif' : 'Georgia, "Times New Roman", serif');
      rend.themes.override('line-height', String(r.interligne));
      o.regle(r);
    }
    /* ce que la voix demande au lecteur EPUB */
    var luCfi = null, BLOC = 'p,li,h1,h2,h3,h4,h5,h6,blockquote,td,th,dd,dt,figcaption,pre,div,section,article,body';
    function contenu() { var c = rend.getContents(); return c && (c[0] || c); }
    function phrasesDoc(lg) {
      var c = contenu(), d = c.document, l = [], w = d.createTreeWalker(d.body, 4), bloc = null, t = '', m = [], n;
      function fin() {
        if (t.trim()) Voix.decouper(t, lg).forEach(function (x) {
          var a = null, b = null;
          m.forEach(function (k) { if (a === null && x[0] < k.f) a = [k.n, Math.max(0, x[0] - k.d)]; if (x[1] > k.d) b = [k.n, Math.min(k.f, x[1]) - k.d]; });
          if (!a || !b) return;
          var r = d.createRange(); r.setStart(a[0], a[1]); r.setEnd(b[0], b[1]);
          l.push({ texte: t.slice(x[0], x[1]).replace(/\s+/g, ' '), ref: { r: r, c: c } });
        });
        t = ''; m = [];
      }
      while ((n = w.nextNode())) {
        var p = n.parentElement; if (!p || p.closest('script,style,rt,rp,[hidden],[aria-hidden=true]')) continue;
        var bl = p.closest(BLOC); if (bl !== bloc) { fin(); bloc = bl; }
        m.push({ n: n, d: t.length, f: t.length + n.data.length }); t += n.data.replace(/[\n\r\t]/g, ' ');
      }
      fin(); return l;
    }
    var lecture = {
      phrases: function (depuis, lg) {
        return pret.then(function () {
          var l = phrasesDoc(lg), debut = 0, loc = depuis && rend.currentLocation();
          if (loc && loc.start) {
            var g = null; try { g = contenu().range(loc.start.cfi); } catch (e) { /* début du chapitre */ }
            if (g) { debut = l.findIndex(function (x) { var k = x.ref.r.comparePoint(g.startContainer, g.startOffset); return k < 0 || (k === 0 && (x.ref.r.startContainer === g.startContainer ? x.ref.r.startOffset >= g.startOffset : !x.ref.r.startOffset)); }); if (debut < 0) debut = l.length; }
          }
          return { liste: l, debut: debut };
        });
      },
      suite: function (sens) {
        var loc = rend.currentLocation(), s = loc && loc.start && book.spine.get(loc.start.href), t = s && (sens > 0 ? s.next() : s.prev());
        if (!t) return Promise.resolve(false);
        lecture.effacer(); return rend.display(t.href).then(function () { return true; });
      },
      montrer: function (ref) {
        lecture.effacer();
        var cfi, g = ref.r.cloneRange(), deb;
        try { cfi = ref.c.cfiFromRange(ref.r); g.collapse(true); deb = ref.c.cfiFromRange(g); } catch (e) { return; }
        luCfi = cfi;
        var pose = function () { if (luCfi === cfi) try { rend.annotations.highlight(cfi, {}, null, 'lv-lu', { fill: '#c9a227', 'fill-opacity': '0.38', 'mix-blend-mode': 'normal' }); } catch (e) { /* rien */ } };
        var loc = rend.currentLocation(), E = new window.ePub.CFI();
        if (loc && loc.start && E.compare(deb, loc.start.cfi) >= 0 && E.compare(deb, loc.end.cfi) <= 0) pose(); else rend.display(deb).then(pose, pose);
      },
      effacer: function () { if (luCfi) { try { rend.annotations.remove(luCfi, 'highlight'); } catch (e) { /* rien */ } luCfi = null; } },
      texte: function () { return pret.then(function () { return contenu().document.body.textContent; }); },
      langue: function () { return book.loaded.metadata.then(function (m) { return m.language || ''; }); }
    };
    function nav(p) { Promise.resolve(p).then(function () { setTimeout(Voix.page, 60); }); }
    haut.append(titre, ecouter(o, lecture, zone, pan),
      bouton('☰', 'Chapitres', function () {
        if (!book) return;
        book.loaded.navigation.then(function (table) {
          var l = [], plat = function (it, n) { it.forEach(function (c) { l.push({ href: c.href, label: c.label.trim(), n: n }); if (c.subitems) plat(c.subitems, n + 1); }); };
          plat(table.toc || [], 0);
          panneau(pan, '<b>Chapitres</b>' + (l.length ? l.map(function (c, i) { return '<button class="lv-l" style="padding-left:' + (10 + c.n * 14) + 'px" data-c="' + i + '">' + esc(c.label) + '</button>'; }).join('') : '<small>Ce livre n’a pas de table des matières.</small>') + listeMarques(o));
          pan.onclick = function (ev) {
            var c = ev.target.closest('[data-c]'), m = ev.target.closest('[data-m]');
            if (c) { nav(rend.display(l[+c.dataset.c].href)); pan.hidden = true; }
            if (m) { nav(rend.display(o.marques()[+m.dataset.m].pos)); pan.hidden = true; }
          };
        });
      }),
      bouton('Aa', 'Taille, police, couleurs', function () {
        panneau(pan, '<b>Lecture</b><div class="lv-rang"><span>Taille</span><button class="lv-b" data-t="-">A−</button><button class="lv-b" data-t="+">A＋</button></div>' +
          '<div class="lv-rang"><span>Police</span><button class="lv-b" data-p="serif">Serif</button><button class="lv-b" data-p="sans">Sans</button></div>' +
          '<div class="lv-rang"><span>Interligne</span><button class="lv-b" data-i="-">−</button><button class="lv-b" data-i="+">＋</button></div>' +
          '<div class="lv-rang"><span>Couleurs</span><button class="lv-b" data-h="clair">Clair</button><button class="lv-b" data-h="sepia">Sépia</button><button class="lv-b" data-h="sombre">Sombre</button></div>');
        pan.onclick = function (ev) {
          var b = ev.target.closest('button'); if (!b) return;
          if (b.dataset.t) r.taille = Math.max(70, Math.min(220, r.taille + (b.dataset.t === '+' ? 10 : -10)));
          if (b.dataset.p) r.police = b.dataset.p;
          if (b.dataset.i) r.interligne = Math.round(Math.max(1.1, Math.min(2.4, r.interligne + (b.dataset.i === '+' ? 0.1 : -0.1))) * 10) / 10;
          if (b.dataset.h) r.theme = b.dataset.h;
          appliquer();
        };
      }),
      bouton('⛶', 'Plein écran', plein),
      bouton('🔖', 'Garder cet endroit', function () { if (cfiNow) { o.marque(cfiNow, (info.textContent || 'Passage') + ' · ' + pctNow + ' %'); message('Endroit gardé.'); } }));
    bas.append(bouton('‹', 'Page précédente', function () { if (rend) nav(rend.prev()); }), info, barre, pct, bouton('›', 'Page suivante', function () { if (rend) nav(rend.next()); }));
    var pret = chargerEpub().then(function () { return o.blob.arrayBuffer(); }).then(function (b) {
      book = window.ePub(b);
      rend = book.renderTo(page, { width: '100%', height: '100%', flow: 'paginated', spread: 'none', allowScriptedContent: false });
      ferme = (function (f) { return function () { try { book.destroy(); } catch (e) { /* rien */ } f(); }; })(ferme);
      appliquer();
      rend.on('relocated', function (loc) {
        cfiNow = loc.start.cfi;
        var p = book.locations.length() ? Math.round(book.locations.percentageFromCfi(cfiNow) * 100) : (o.livre.pct || 0);
        pctNow = p; pct.textContent = p + ' %'; barre.firstChild.style.width = p + '%';
        var it = book.navigation && book.navigation.get(loc.start.href);
        info.textContent = it ? it.label.trim().slice(0, 40) : '';
        o.suivi(cfiNow, p);
      });
      /* glisser pour tourner la page, dans le texte du livre */
      var tx = null;
      rend.on('touchstart', function (e) { tx = e.changedTouches ? { x: e.changedTouches[0].screenX, y: e.changedTouches[0].screenY } : null; });
      rend.on('touchend', function (e) { if (!tx || !e.changedTouches) return; var dx = e.changedTouches[0].screenX - tx.x, dy = e.changedTouches[0].screenY - tx.y; tx = null; if (Math.abs(dx) > 50 && Math.abs(dx) > Math.abs(dy) * 1.5) { if (dx < 0) nav(rend.next()); else nav(rend.prev()); } });
      rend.on('keyup', function (e) { if (e.key === 'ArrowRight') nav(rend.next()); if (e.key === 'ArrowLeft') nav(rend.prev()); });
      return rend.display(cfiNow || undefined).catch(function () { return rend.display(); }).then(function () {
        if (cfiNow) message('Repris là où tu t’étais arrêté.');
        /* positions pour le pourcentage : calculées après l'affichage, sans bloquer la lecture */
        book.ready.then(function () { return book.locations.generate(1200); }).then(function () { if (cfiNow && rend) rend.reportLocation(); }).catch(function () {});
      });
    }).catch(function () { zone.innerHTML = '<p class="lv-err">Cet EPUB n’a pas pu être ouvert (fichier abîmé ou protégé par un vendeur).</p>'; });
    return { pret: pret, suivant: function () { if (rend) nav(rend.next()); }, precedent: function () { if (rend) nav(rend.prev()); } };
  }

  return { type: type, infos: infos, ouvrir: ouvrir, fermer: fermer, revenir: revenir, ouvert: function () { return !!cal; }, cache: function () { return !!cal && cache; } };
})();
