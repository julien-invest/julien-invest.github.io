/* =============================================================
   JULIEN INVEST — Moteur de recherche du site
   Index : data/search-index.json (généré par scripts/build-search-index.py)
   Tout se passe dans le navigateur : rien n'est envoyé, sauf le mot
   recherché à Google Analytics si le visiteur a accepté les cookies.
   Le cœur (normaliser, chercher) est testé : tests/search.test.js
   ============================================================= */
(function (root, factory) {
  var core = factory();
  if (typeof module === 'object' && module.exports) module.exports = core;
  else { root.JISearch = core; core.monterInterface(); }
})(typeof self !== 'undefined' ? self : this, function () {
  'use strict';

  var MOTS_VIDES = ['de', 'du', 'des', 'la', 'le', 'les', 'l', 'un', 'une', 'd', 'et', 'en', 'a', 'au', 'aux', 'pour', 'sur', 'mon', 'ma', 'mes', 'ton', 'ta', 'tes', 'comment', 'quel', 'quelle', 'quels', 'quelles', 'est', 'ce', 'que', 'qui', 'avec', 'dans', 'par', 'ou'];
  var GROUPES = [
    ['rapide', 'Accès rapides'], ['outil', 'Outils et simulateurs'], ['parrainage', 'Codes de parrainage'],
    ['avis', 'Avis sur les plateformes'], ['guide', 'Guides'], ['article', 'Articles'], ['video', 'Vidéos'], ['page', 'Pages']
  ];

  function normaliser(s) {
    return String(s || '').toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '')
      .replace(/&/g, ' et ').replace(/[^a-z0-9]+/g, ' ').replace(/\s+/g, ' ').trim()
      .replace(/\bs et p\b/g, 'sp').replace(/\bsp 500\b/g, 'sp500');
  }
  function mots(s) { return normaliser(s).split(' ').filter(function (m) { return m && MOTS_VIDES.indexOf(m) < 0; }); }

  function distance1(a, b) {
    if (a === b) return true;
    var la = a.length, lb = b.length;
    if (Math.abs(la - lb) > 1) return false;
    var i = 0, j = 0, ecarts = 0;
    while (i < la && j < lb) {
      if (a[i] === b[j]) { i++; j++; continue; }
      if (++ecarts > 1) return false;
      if (la > lb) i++; else if (lb > la) j++; else { i++; j++; }
    }
    return ecarts + (la - i) + (lb - j) <= 1;
  }

  /* Prépare l'index une fois (champs normalisés). */
  function preparer(index) {
    if (index._pret) return index;
    index.items.forEach(function (it) {
      it._t = ' ' + normaliser(it.t) + ' ';
      it._k = ' ' + normaliser(it.k + ' ' + it.c) + ' ';
      it._d = ' ' + normaliser(it.d) + ' ';
      it._mots = (it._t + it._k).split(' ').filter(Boolean);
    });
    index._syn = (index.synonymes || []).map(function (g) { return g.map(normaliser); });
    index._themes = (index.themes || []).map(function (th) { return { termes: th.termes.map(normaliser), liens: th.liens }; });
    index._parUrl = {};
    index.items.forEach(function (it) { if (!index._parUrl[it.u]) index._parUrl[it.u] = it; });
    index._pret = true;
    return index;
  }

  /* Variantes de la requête grâce aux synonymes (« pfu » cherche aussi « flat tax »). */
  function variantes(q, index) {
    var res = [q];
    index._syn.forEach(function (groupe) {
      groupe.forEach(function (terme) {
        var re = new RegExp('(^| )' + terme.replace(/ /g, ' ') + '( |$)');
        if (re.test(q)) groupe.forEach(function (autre) { if (autre !== terme) res.push(q.replace(re, '$1' + autre + '$2')); });
      });
    });
    return res.filter(function (v, i) { return res.indexOf(v) === i; });
  }

  function scoreMot(it, m) {
    var s = 0;
    if (it._t.indexOf(' ' + m + ' ') >= 0) s = 12;
    else if (it._t.indexOf(' ' + m) >= 0) s = 9;
    else if (it._k.indexOf(' ' + m) >= 0) s = 4;
    else if (it._d.indexOf(' ' + m) >= 0) s = 3;
    else if (m.length >= 3 && (it._t + it._k).indexOf(m) >= 0) s = 2;
    else if (m.length >= 5 && it._mots.some(function (w) { return w.length >= 4 && distance1(w, m); })) s = 5;
    return s;
  }

  function scoreItem(it, q, ms) {
    var total = 0, trouves = 0;
    ms.forEach(function (m) { var s = scoreMot(it, m); if (s) { trouves++; total += s; } });
    if (!trouves) return { score: 0, complet: false };
    if (q.length > 3 && it._t.indexOf(q) >= 0) total += 10;
    if (it.y === 'outil') total += 1;
    return { score: total, complet: trouves === ms.length };
  }

  /* Recherche. Renvoie { requete, rapides: [items], resultats: [items triés], total } */
  function chercher(index, requete, opts) {
    opts = opts || {};
    preparer(index);
    var q = normaliser(requete);
    if (!q) return { requete: requete, rapides: [], resultats: [], total: 0 };
    var vs = variantes(q, index);

    // Accès rapides : le thème dont un terme correspond à la requête
    var rapides = [];
    index._themes.forEach(function (th) {
      var ok = th.termes.some(function (t) {
        return vs.some(function (v) {
          return v === t || (t.length >= 3 && new RegExp('(^| )' + t + '( |$)').test(v)) || (v.length >= 4 && t.indexOf(v) === 0) ||
            (t.length >= 5 && t.indexOf(' ') < 0 && v.split(' ').some(function (w) { return w.length >= 5 && distance1(w, t); }));
        });
      });
      if (ok) th.liens.forEach(function (u) { var it = index._parUrl[u]; if (it && rapides.indexOf(it) < 0) rapides.push(it); });
    });

    var scores = new Map();
    vs.forEach(function (v, iv) {
      var ms = mots(v); if (!ms.length) return;
      index.items.forEach(function (it) {
        var r = scoreItem(it, v, ms);
        if (!r.score) return;
        var s = r.score * (r.complet ? 1 : 0.35) * (iv === 0 ? 1 : 0.9);
        if (!scores.has(it) || scores.get(it).s < s) scores.set(it, { s: s, complet: r.complet });
      });
    });
    var liste = Array.from(scores.entries());
    if (liste.some(function (e) { return e[1].complet; })) liste = liste.filter(function (e) { return e[1].complet || e[1].s >= 9; });
    liste.sort(function (a, b) { return b[1].s - a[1].s; });
    var resultats = liste.map(function (e) { return e[0]; }).filter(function (it) { return rapides.indexOf(it) < 0; });
    if (opts.limite) resultats = resultats.slice(0, opts.limite);
    return { requete: requete, rapides: rapides.slice(0, 6), resultats: resultats, total: rapides.length + resultats.length };
  }

  /* Regroupe les résultats par type, dans l'ordre d'affichage. */
  function grouper(r, parGroupe) {
    var g = [];
    GROUPES.slice(1).forEach(function (gr) {
      var items = r.resultats.filter(function (it) { return it.y === gr[0]; });
      if (items.length) g.push({ id: gr[0], titre: gr[1], items: parGroupe ? items.slice(0, parGroupe) : items, total: items.length, rang: r.resultats.indexOf(items[0]) });
    });
    // Le groupe qui contient le résultat le plus pertinent passe en premier
    g.sort(function (a, b) { return a.rang - b.rang; });
    if (r.rapides.length) g.unshift({ id: 'rapide', titre: 'Accès rapides', items: r.rapides });
    return g;
  }

  /* ───────────────────────── Interface ───────────────────────── */
  var VERSION = '20261208';
  var racine = '', index = null, chargement = null;
  var THEMES_SUGGERES = ['PEA', 'Fiscalité', 'ETF', 'Assurance vie', 'Crypto', 'Livret A', 'Parrainage', 'Débuter'];
  function svg(d) { return '<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">' + d + '</svg>'; }
  var ICONES = {
    outil: svg('<line x1="4" y1="21" x2="4" y2="14"/><line x1="4" y1="10" x2="4" y2="3"/><line x1="12" y1="21" x2="12" y2="12"/><line x1="12" y1="8" x2="12" y2="3"/><line x1="20" y1="21" x2="20" y2="16"/><line x1="20" y1="12" x2="20" y2="3"/><line x1="1" y1="14" x2="7" y2="14"/><line x1="9" y1="8" x2="15" y2="8"/><line x1="17" y1="16" x2="23" y2="16"/>'),
    parrainage: svg('<polyline points="20 12 20 22 4 22 4 12"/><rect x="2" y="7" width="20" height="5"/><line x1="12" y1="22" x2="12" y2="7"/><path d="M12 7H7.5a2.5 2.5 0 0 1 0-5C11 2 12 7 12 7z"/><path d="M12 7h4.5a2.5 2.5 0 0 0 0-5C13 2 12 7 12 7z"/>'),
    avis: svg('<polygon points="12 2 15.09 8.26 22 9.27 17 14.14 18.18 21.02 12 17.77 5.82 21.02 7 14.14 2 9.27 8.91 8.26 12 2"/>'),
    guide: svg('<path d="M4 19.5A2.5 2.5 0 0 1 6.5 17H20"/><path d="M6.5 2H20v20H6.5A2.5 2.5 0 0 1 4 19.5v-15A2.5 2.5 0 0 1 6.5 2z"/>'),
    article: svg('<path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z"/><polyline points="14 2 14 8 20 8"/><line x1="8" y1="13" x2="16" y2="13"/><line x1="8" y1="17" x2="13" y2="17"/>'),
    video: svg('<polygon points="6 4 20 12 6 20 6 4"/>'),
    page: svg('<rect x="3" y="3" width="18" height="18" rx="2"/><line x1="3" y1="9" x2="21" y2="9"/>')
  };
  var LIBELLES = { outil: 'Outil', parrainage: 'Code', avis: 'Avis', guide: 'Guide', article: 'Article', video: 'Vidéo', page: 'Page' };
  var LOUPE = '<svg class="srch-loupe" width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" aria-hidden="true"><circle cx="11" cy="11" r="7"/><line x1="21" y1="21" x2="16.65" y2="16.65"/></svg>';

  function esc(s) { return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); }
  function lien(u) { return racine + u; }
  function charger() {
    if (index) return Promise.resolve(index);
    if (!chargement) chargement = fetch(racine + 'data/search-index.json?v=' + VERSION).then(function (r) { if (!r.ok) throw new Error(); return r.json(); }).then(function (d) { index = preparer(d); return index; });
    return chargement;
  }
  var timerGA = null;
  function suivre(q, nb) {
    clearTimeout(timerGA);
    if (!window.gtag || normaliser(q).length < 3) return;
    timerGA = setTimeout(function () {
      window.gtag('event', 'search', { search_term: q });
      if (!nb) window.gtag('event', 'search_no_results', { search_term: q });
    }, 1200);
  }

  function rendreGroupes(groupes, q) {
    if (!groupes.length) return '<p class="srch-vide">Aucun résultat pour « ' + esc(q) + ' ». Essaie un autre mot, par exemple <button type="button" class="srch-chip" data-q="PEA">PEA</button> <button type="button" class="srch-chip" data-q="Fiscalité">Fiscalité</button> ou <button type="button" class="srch-chip" data-q="ETF">ETF</button>.</p>';
    return groupes.map(function (g) {
      return '<div class="srch-groupe"><div class="srch-groupe-titre">' + g.titre + (g.total > g.items.length ? ' <span>(' + g.total + ')</span>' : '') + '</div>' +
        g.items.map(function (it) {
          return '<a class="srch-res" href="' + esc(lien(it.u)) + '" data-type="' + it.y + '"><span class="srch-ic">' + (ICONES[it.y] || ICONES.page) + '</span><span class="srch-txt"><span class="srch-t">' + esc(it.t) + (g.id === 'rapide' ? ' <span class="srch-tag">' + (LIBELLES[it.y] || '') + '</span>' : '') + '</span><span class="srch-d">' + esc(it.d) + '</span></span></a>';
        }).join('') + '</div>';
    }).join('');
  }
  function suggestions() {
    return '<div class="srch-sugg"><div class="srch-groupe-titre">Thèmes populaires</div><div class="srch-chips">' +
      THEMES_SUGGERES.map(function (t) { return '<button type="button" class="srch-chip" data-q="' + esc(t) + '">' + esc(t) + '</button>'; }).join('') + '</div></div>';
  }

  /* Fenêtre de recherche (toutes les pages) */
  var fen = null, dernierFocus = null;
  function creerFenetre() {
    if (fen) return fen;
    fen = document.createElement('div');
    fen.className = 'srch-overlay';
    fen.hidden = true;
    fen.innerHTML = '<div class="srch-panel" role="dialog" aria-modal="true" aria-label="Rechercher sur le site">' +
      '<form class="srch-bar" role="search" action="' + esc(lien('recherche.html')) + '">' + LOUPE +
      '<label for="srch-input" class="srch-sr">Rechercher</label><input id="srch-input" name="q" type="search" autocomplete="off" placeholder="PEA, fiscalité, Fortuneo, ETF…" enterkeyhint="search">' +
      '<button type="button" class="srch-close" aria-label="Fermer la recherche">Échap</button></form>' +
      '<div class="srch-body" aria-live="polite"></div>' +
      '<div class="srch-foot"><a class="srch-all" href="' + esc(lien('recherche.html')) + '">Voir tous les résultats →</a></div></div>';
    document.body.appendChild(fen);
    var input = fen.querySelector('input'), body = fen.querySelector('.srch-body'), all = fen.querySelector('.srch-all');
    function maj() {
      var q = input.value;
      all.href = lien('recherche.html') + (q.trim() ? '?q=' + encodeURIComponent(q.trim()) : '');
      if (!q.trim()) { body.innerHTML = suggestions(); return; }
      charger().then(function (ix) {
        if (input.value !== q) return;
        var r = chercher(ix, q);
        body.innerHTML = rendreGroupes(grouper(r, 4), q);
        suivre(q, r.total);
      }).catch(function () { body.innerHTML = '<p class="srch-vide">La recherche n\'a pas pu se charger. Recharge la page.</p>'; });
    }
    var tSaisie = null;
    input.addEventListener('input', function () { clearTimeout(tSaisie); tSaisie = setTimeout(maj, index ? 60 : 0); });
    fen.addEventListener('click', function (e) {
      if (e.target === fen || e.target.closest('.srch-close')) return fermer();
      var c = e.target.closest('.srch-chip'); if (c) { input.value = c.dataset.q; maj(); input.focus(); }
    });
    fen.addEventListener('keydown', function (e) {
      if (e.key === 'Escape') { e.preventDefault(); fermer(); return; }
      if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
        var liens = Array.prototype.slice.call(fen.querySelectorAll('.srch-res'));
        if (!liens.length) return;
        e.preventDefault();
        var i = liens.indexOf(document.activeElement);
        i = e.key === 'ArrowDown' ? (i + 1) % liens.length : (i <= 0 ? -1 : i - 1);
        if (i < 0) input.focus(); else liens[i].focus();
      }
      if (e.key === 'Tab') {
        var f = Array.prototype.slice.call(fen.querySelectorAll('input, button, a[href]')).filter(function (x) { return x.offsetParent !== null; });
        if (e.shiftKey && document.activeElement === f[0]) { e.preventDefault(); f[f.length - 1].focus(); }
        else if (!e.shiftKey && document.activeElement === f[f.length - 1]) { e.preventDefault(); f[0].focus(); }
      }
    });
    fen.querySelector('form').addEventListener('submit', function (e) {
      if (!input.value.trim()) { e.preventDefault(); }
    });
    fen._maj = maj;
    return fen;
  }
  function ouvrir() {
    creerFenetre();
    dernierFocus = document.activeElement;
    fen.hidden = false;
    requestAnimationFrame(function () { fen.classList.add('is-visible'); });
    document.documentElement.classList.add('srch-ouvert');
    var input = fen.querySelector('input');
    fen._maj();
    setTimeout(function () { input.focus(); input.select(); }, 30);
    charger().catch(function () {});
  }
  function fermer() {
    if (!fen) return;
    fen.classList.remove('is-visible');
    fen.hidden = true;
    document.documentElement.classList.remove('srch-ouvert');
    if (dernierFocus && dernierFocus.focus) dernierFocus.focus();
  }

  /* Page recherche.html */
  function montrerPage() {
    var zone = document.getElementById('srch-page-res'), input = document.getElementById('srch-page-input');
    if (!zone || !input) return;
    var params = new URLSearchParams(location.search);
    input.value = params.get('q') || '';
    function maj(pousser) {
      var q = input.value.trim();
      if (pousser) history.replaceState(null, '', q ? '?q=' + encodeURIComponent(q) : location.pathname);
      document.title = (q ? 'Recherche : ' + q : 'Rechercher sur le site') + ' | Julien Invest';
      if (!q) { zone.innerHTML = suggestions(); return; }
      zone.innerHTML = '<p class="srch-vide">Recherche en cours…</p>';
      charger().then(function (ix) {
        var r = chercher(ix, q);
        zone.innerHTML = '<p class="srch-compte">' + (r.total ? r.total + ' résultat' + (r.total > 1 ? 's' : '') + ' pour « ' + esc(q) + ' »' : '') + '</p>' + rendreGroupes(grouper(r), q);
        suivre(q, r.total);
      }).catch(function () { zone.innerHTML = '<p class="srch-vide">La recherche n\'a pas pu se charger. Recharge la page.</p>'; });
    }
    var t = null;
    input.addEventListener('input', function () { clearTimeout(t); t = setTimeout(function () { maj(true); }, 150); });
    input.form && input.form.addEventListener('submit', function (e) { e.preventDefault(); maj(true); });
    zone.addEventListener('click', function (e) { var c = e.target.closest('.srch-chip'); if (c) { input.value = c.dataset.q; maj(true); } });
    maj(false);
  }

  function monterInterface() {
    if (typeof document === 'undefined') return;
    var s = document.currentScript || document.querySelector('script[src*="js/search.js"]');
    racine = s ? s.src.replace(/js\/search\.js.*$/, '') : '';
    if (!document.querySelector('link[data-search-css]')) {
      var l = document.createElement('link');
      l.rel = 'stylesheet'; l.href = racine + 'css/search.css?v=' + VERSION; l.setAttribute('data-search-css', '');
      document.head.appendChild(l);
    }
    function init() {
      document.addEventListener('click', function (e) {
        var b = e.target.closest && e.target.closest('[data-search-open]');
        if (b) { e.preventDefault(); ouvrir(); }
      });
      ['pointerenter', 'focusin', 'touchstart'].forEach(function (ev) {
        document.addEventListener(ev, function (e) { if (e.target.closest && e.target.closest('[data-search-open], #srch-page-input')) charger().catch(function () {}); }, { passive: true, capture: true });
      });
      document.addEventListener('keydown', function (e) {
        var champ = /^(INPUT|TEXTAREA|SELECT)$/.test((e.target && e.target.tagName) || '') || (e.target && e.target.isContentEditable);
        if ((e.key === 'k' || e.key === 'K') && (e.metaKey || e.ctrlKey)) { e.preventDefault(); ouvrir(); }
        else if (e.key === '/' && !champ && !document.getElementById('srch-page-input')) { e.preventDefault(); ouvrir(); }
      });
      montrerPage();
    }
    if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', init); else init();
  }

  return { normaliser: normaliser, chercher: chercher, grouper: grouper, preparer: preparer, monterInterface: monterInterface, ouvrir: ouvrir };
});
