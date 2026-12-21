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
  var cal = null, ferme = null;
  function el(tag, cls, html) { var e = document.createElement(tag); if (cls) e.className = cls; if (html != null) e.innerHTML = html; return e; }
  function bouton(txt, aria, f) { var b = el('button', 'lv-b', txt); b.type = 'button'; b.setAttribute('aria-label', aria); b.title = aria; b.addEventListener('click', f); return b; }
  function fermer() {
    if (!cal) return;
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
    ferme = o.fermer;
    var haut = el('div', 'lv-haut'), titre = el('span', 'lv-titre'), zone = el('div', 'lv-zone'), bas = el('div', 'lv-bas'), pan = el('div', 'lv-panneau'), msg = el('div', 'lv-msg');
    pan.hidden = true; msg.hidden = true;
    var sortie = bouton('✕', 'Quitter le plein écran', plein); sortie.classList.add('lv-sortie');
    cal.append(haut, pan, zone, bas, msg, sortie);
    haut.append(bouton('‹', 'Fermer le livre', fermer));
    titre.textContent = o.livre.titre;
    document.addEventListener('keydown', clavier);
    var x = o.livre.type === 'pdf' ? lecteurPdf(o, haut, titre, zone, bas, pan) : lecteurEpub(o, haut, titre, zone, bas, pan);
    function clavier(ev) {
      if (!cal) { document.removeEventListener('keydown', clavier); return; }
      if (/INPUT|SELECT/.test((ev.target || {}).tagName || '')) return;
      if (ev.key === 'ArrowRight' || ev.key === 'PageDown') x.suivant();
      else if (ev.key === 'ArrowLeft' || ev.key === 'PageUp') x.precedent();
      else if (ev.key === 'Escape') fermer();
    }
    return x.pret;
  }
  function panneau(pan, html) { if (!pan.hidden && pan._html === html) { pan.hidden = true; return; } pan.innerHTML = html; pan._html = html; pan.hidden = false; }
  function listeMarques(o, aller) {
    var l = o.marques();
    return '<b>Marque-pages</b>' + (l.length ? l.map(function (m, i) { return '<button class="lv-l" data-m="' + i + '">🔖 ' + esc(m.label) + '</button>'; }).join('') : '<small>Aucun. Appuie sur 🔖 pour garder l’endroit où tu es.</small>');
  }

  function lecteurPdf(o, haut, titre, zone, bas, pan) {
    var doc = null, page = 1, zoom = 1, total = 0, rendu = null, attente = null;
    var info = el('span', 'lv-info'), barre = el('span', 'lv-barre', '<b></b>'), pct = el('span', 'lv-pct');
    var cadre = el('div', 'lv-pdf'), toile = el('canvas'); cadre.append(toile); zone.append(cadre);
    haut.append(titre,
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
          if (m) { aller(Number(o.marques()[+m.dataset.m].pos)); pan.hidden = true; }
        };
      }));
    bas.append(bouton('‹', 'Page précédente', function () { aller(page - 1); }), info, barre, pct, bouton('›', 'Page suivante', function () { aller(page + 1); }));
    /* glisser à gauche / à droite pour tourner la page (si on n'a pas zoomé) */
    var tx = null;
    cadre.addEventListener('touchstart', function (e) { tx = e.touches.length === 1 ? { x: e.touches[0].clientX, y: e.touches[0].clientY } : null; }, { passive: true });
    cadre.addEventListener('touchend', function (e) {
      if (!tx || zoom > 1.01) return; var t = e.changedTouches[0], dx = t.clientX - tx.x, dy = t.clientY - tx.y; tx = null;
      if (Math.abs(dx) > 60 && Math.abs(dx) > Math.abs(dy) * 1.5) aller(page + (dx < 0 ? 1 : -1));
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
        toile.width = Math.floor(v.width); toile.height = Math.floor(v.height);
        toile.style.width = Math.floor(v.width / dpr) + 'px'; toile.style.height = Math.floor(v.height / dpr) + 'px';
        return pg.render({ canvasContext: toile.getContext('2d'), viewport: v }).promise;
      }).catch(function () { message('Cette page n’a pas pu être affichée.'); }).then(function () { rendu = null; if (attente) { attente = false; dessiner(); } });
    }
    function chercher(q, res) {
      if (!q || !doc) return;
      res.innerHTML = '<small>Recherche…</small>';
      var trouves = [], n = 1, mot = q.toLocaleLowerCase('fr');
      (function suite() {
        if (n > total || trouves.length >= 60) {
          res.innerHTML = trouves.length ? '<small>' + trouves.length + (trouves.length >= 60 ? '+' : '') + ' page(s)</small>' + trouves.map(function (t) { return '<button class="lv-l" data-p="' + t.p + '"><b>p. ' + t.p + '</b> ' + esc(t.ex) + '</button>'; }).join('') : '<small>Rien trouvé (un PDF scanné en image ne contient pas de texte).</small>';
          res.onclick = function (ev) { var b = ev.target.closest('[data-p]'); if (b) { aller(+b.dataset.p); pan.hidden = true; } };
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
    return { pret: pret, suivant: function () { aller(page + 1); }, precedent: function () { aller(page - 1); } };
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
    haut.append(titre,
      bouton('☰', 'Chapitres', function () {
        if (!book) return;
        book.loaded.navigation.then(function (nav) {
          var l = [], plat = function (it, n) { it.forEach(function (c) { l.push({ href: c.href, label: c.label.trim(), n: n }); if (c.subitems) plat(c.subitems, n + 1); }); };
          plat(nav.toc || [], 0);
          panneau(pan, '<b>Chapitres</b>' + (l.length ? l.map(function (c, i) { return '<button class="lv-l" style="padding-left:' + (10 + c.n * 14) + 'px" data-c="' + i + '">' + esc(c.label) + '</button>'; }).join('') : '<small>Ce livre n’a pas de table des matières.</small>') + listeMarques(o));
          pan.onclick = function (ev) {
            var c = ev.target.closest('[data-c]'), m = ev.target.closest('[data-m]');
            if (c) { rend.display(l[+c.dataset.c].href); pan.hidden = true; }
            if (m) { rend.display(o.marques()[+m.dataset.m].pos); pan.hidden = true; }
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
    bas.append(bouton('‹', 'Page précédente', function () { if (rend) rend.prev(); }), info, barre, pct, bouton('›', 'Page suivante', function () { if (rend) rend.next(); }));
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
      rend.on('touchend', function (e) { if (!tx || !e.changedTouches) return; var dx = e.changedTouches[0].screenX - tx.x, dy = e.changedTouches[0].screenY - tx.y; tx = null; if (Math.abs(dx) > 50 && Math.abs(dx) > Math.abs(dy) * 1.5) { if (dx < 0) rend.next(); else rend.prev(); } });
      rend.on('keyup', function (e) { if (e.key === 'ArrowRight') rend.next(); if (e.key === 'ArrowLeft') rend.prev(); });
      return rend.display(cfiNow || undefined).catch(function () { return rend.display(); }).then(function () {
        if (cfiNow) message('Repris là où tu t’étais arrêté.');
        /* positions pour le pourcentage : calculées après l'affichage, sans bloquer la lecture */
        book.ready.then(function () { return book.locations.generate(1200); }).then(function () { if (cfiNow && rend) rend.reportLocation(); }).catch(function () {});
      });
    }).catch(function () { zone.innerHTML = '<p class="lv-err">Cet EPUB n’a pas pu être ouvert (fichier abîmé ou protégé par un vendeur).</p>'; });
    return { pret: pret, suivant: function () { if (rend) rend.next(); }, precedent: function () { if (rend) rend.prev(); } };
  }

  return { type: type, infos: infos, ouvrir: ouvrir, fermer: fermer, ouvert: function () { return !!cal; } };
})();
