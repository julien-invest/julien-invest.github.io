/* Outil « Mes déclarations d'investisseur » (outil-declaration-comptes-etrangers.html)
   100 % côté navigateur : rien n'est envoyé. Taux et plateformes lus dans data/.
   Calculs : js/fiscalite-engine.js (fonctions pures testées). */
(function () {
  'use strict';
  var KEY = 'ji-fisc-declarations';
  var P = null, PL = [];
  var etape = 1, NB = 4;
  var state = { residence: null, selection: {}, autres: [], activites: [], historique: null, cryptoEleve: false };

  var $ = function (id) { return document.getElementById(id); };
  function esc(s) { return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); }
  function eur(n) { return new Intl.NumberFormat('fr-FR', { style: 'currency', currency: 'EUR', maximumFractionDigits: 0 }).format(n); }
  function lire(chemin) { return chemin.split('.').reduce(function (o, k) { return o && o[k]; }, P); }

  /* ── Sauvegarde locale (facultative, enveloppée) ── */
  function sauver() { try { localStorage.setItem(KEY, JSON.stringify(state)); } catch (e) {} }
  function charger() {
    try { var s = JSON.parse(localStorage.getItem(KEY)); if (s && typeof s === 'object') state = Object.assign(state, s); } catch (e) {}
  }
  function effacer() { try { localStorage.removeItem(KEY); } catch (e) {} }

  /* ── Valeurs affichées depuis le fichier de taux ── */
  function remplirParams() {
    document.querySelectorAll('[data-p]').forEach(function (el) {
      var v = lire(el.getAttribute('data-p'));
      if (v == null) return;
      el.textContent = el.getAttribute('data-fmt') === 'eur' ? eur(v) : v;
    });
  }

  /* ── Grille des plateformes ── */
  var CATS = [
    ['courtier', 'Courtiers'], ['neobanque', 'Néobanques'], ['paiement', 'Paiement et transferts'],
    ['crypto', 'Plateformes crypto'], ['francais', 'Établissements français'], ['portefeuille', 'Portefeuilles crypto personnels']
  ];
  function rendrePlateformes() {
    var html = CATS.map(function (c) {
      var items = PL.filter(function (p) { return p.categorie === c[0]; });
      if (!items.length) return '';
      return '<div class="fx-cat" data-cat="' + c[0] + '"><div class="fx-cat-title">' + c[1] + '</div><div class="fx-chips">' +
        items.map(function (p) {
          var on = !!state.selection[p.id];
          return '<button type="button" class="fx-chip" data-id="' + esc(p.id) + '" data-nom="' + esc(p.nom.toLowerCase()) + '" aria-pressed="' + on + '">' + esc(p.nom) + '</button>';
        }).join('') + '</div><div class="fx-iban-zone"></div></div>';
    }).join('');
    $('fx-platforms').innerHTML = html;
    rendreIban();
  }
  function rendreIban() {
    document.querySelectorAll('.fx-cat').forEach(function (cat) {
      var zone = cat.querySelector('.fx-iban-zone');
      var ids = PL.filter(function (p) { return p.categorie === cat.dataset.cat && p.question_iban && state.selection[p.id]; });
      zone.innerHTML = ids.map(function (p) {
        var v = state.selection[p.id].iban || 'inconnu';
        var n = 'iban-' + p.id;
        return '<div class="fx-iban"><p>' + esc(p.nom) + ' : ton IBAN commence par…</p><div class="fx-iban-opts" role="radiogroup" aria-label="IBAN ' + esc(p.nom) + '">' +
          [['fr', 'FR'], ['autre', 'Un autre code pays'], ['inconnu', 'Je ne sais pas']].map(function (o) {
            return '<label><input type="radio" name="' + n + '" value="' + o[0] + '" data-iban="' + esc(p.id) + '"' + (v === o[0] ? ' checked' : '') + '> ' + o[1] + '</label>';
          }).join('') + '</div></div>';
      }).join('');
    });
  }
  function rendreAutres() {
    $('fx-other-list').innerHTML = state.autres.map(function (a, i) {
      return '<span class="fx-other-tag">' + esc(a.nom) + '<button type="button" data-suppr="' + i + '" aria-label="Retirer ' + esc(a.nom) + '">×</button></span>';
    }).join('');
  }

  /* ── Navigation entre les étapes ── */
  function afficherEtape(n, focus) {
    etape = n;
    document.querySelectorAll('.fx-step').forEach(function (s) { s.hidden = Number(s.dataset.step) !== n; });
    $('fx-progress-fill').style.width = (n / NB * 100) + '%';
    $('fx-progress-txt').textContent = 'Étape ' + n + ' sur ' + NB;
    $('fx-prev').hidden = n === 1;
    $('fx-next').textContent = n === NB ? 'Voir mon résultat →' : 'Continuer →';
    $('fx-err').textContent = '';
    if (focus) { var t = document.querySelector('.fx-step[data-step="' + n + '"] .fx-step-title'); if (t) t.focus(); }
  }
  function valider(n) {
    if (n === 1 && !state.residence) return 'Choisis une réponse pour continuer.';
    if (n === 2 && !Object.keys(state.selection).length && !state.autres.length) return 'Sélectionne au moins une plateforme, ou ajoute la tienne.';
    if (n === 3 && !state.activites.length) return 'Coche au moins une case, même « Rien de tout ça ».';
    if (n === 4 && !state.historique) return 'Choisis une réponse pour voir ton résultat.';
    return '';
  }

  function infoResidence() {
    var box = $('fx-res-info');
    if (state.residence === 'etranger') {
      box.innerHTML = 'Les formulaires de cet outil concernent les résidents fiscaux français. Si tu es non résident, tes obligations en France sont différentes : consulte la page <a href="https://www.impots.gouv.fr/international-particulier/je-pars-letranger" target="_blank" rel="noopener">particuliers à l\'international d\'impots.gouv.fr</a> et mon article <a href="article-expatriation-patrimoine.html">sur l\'expatriation</a>. Tu peux quand même continuer pour voir la liste.';
      box.hidden = false;
    } else if (state.residence === 'inconnu') {
      box.innerHTML = 'Ta résidence fiscale dépend de ton foyer, de ton activité principale et du centre de tes intérêts économiques. Mon article <a href="article-expatriation-patrimoine.html">sur l\'expatriation</a> t\'aide à y voir clair. L\'outil continue en supposant que tu es résident français.';
      box.hidden = false;
    } else { box.hidden = true; }
  }

  /* ── Résultat ── */
  function selectionMoteur() {
    var sel = Object.keys(state.selection).map(function (id) {
      var iban = state.selection[id].iban;
      return { id: id, ibanFR: iban === 'fr' ? true : (iban === 'autre' ? false : null) };
    });
    state.autres.forEach(function (a) { sel.push({ id: 'autre', nom: a.nom, type: a.type, etranger: a.pays === 'etranger' ? true : (a.pays === 'france' ? false : null) }); });
    return sel;
  }

  function blocEntite(p) {
    var e = p.entite || {};
    if (e.statut === 'verifie') {
      var txt = e.raison_sociale + ', ' + e.adresse + ', ' + e.pays;
      return '<div class="fx-entity"><span><strong>' + esc(e.raison_sociale) + '</strong><br>' + esc(e.adresse) + '<br>' + esc(e.pays) + '</span>' +
        '<button type="button" class="fx-copy" data-copy-code="' + esc(txt) + '">Copier</button></div>';
    }
    return '<p class="fx-account-note">Raison sociale et adresse : recopie celles qui figurent sur ton relevé annuel ou dans les mentions légales de la plateforme. Je ne les affiche ici que lorsque je les ai vérifiées sur le site officiel.</p>';
  }
  function ligneCompte(l, aVerifier) {
    var p = l.plateforme;
    var type = p.type_compte === 'actifs_numeriques' ? 'Compte d\'actifs numériques' : 'Compte bancaire ou titres';
    var note = '';
    if (aVerifier && p.question_iban && l.ibanFR) note = 'Ton IBAN commence par FR : selon la lecture la plus répandue, ce compte n\'est pas un compte à l\'étranger. Si tu as eu un IBAN étranger à un moment de l\'année, il faut le déclarer.';
    else if (p.id === 'autre') note = aVerifier ? 'Vérifie où la société est établie : si c\'est à l\'étranger, ce compte se déclare.' : '';
    else note = p.note || '';
    return '<div class="fx-account"><span class="fx-account-name">' + esc(p.nom) + '</span><span class="fx-account-type">' + type + '</span>' +
      (aVerifier ? '<span class="fx-tag-verif">À vérifier</span>' : '') +
      (p.id !== 'autre' && !aVerifier ? blocEntite(p) : '') +
      (note ? '<p class="fx-account-note">' + esc(note) + '</p>' : '') + '</div>';
  }

  function rendreResultat() {
    var r = JIFisc.analyserDeclarations({
      selection: selectionMoteur(),
      activites: {
        ventesTitres: state.activites.indexOf('ventesTitres') >= 0,
        revenusEtrangers: state.activites.indexOf('revenusEtrangers') >= 0,
        cryptoCessions: state.activites.indexOf('cryptoCessions') >= 0
      },
      dejaDeclare: state.historique === 'nouveau' ? 'oui' : state.historique,
      valeurCryptoElevee: state.cryptoEleve
    }, PL, P);

    var F = P.formulaires, nb = r.formulaires.length;
    $('fx-result-intro').textContent = nb
      ? 'D\'après tes réponses, voici ' + (nb > 1 ? 'les ' + nb + ' points' : 'le point') + ' à préparer pour ta prochaine déclaration de revenus. Tu peux garder cette page ou la télécharger en PDF.'
      : 'D\'après tes réponses, tu n\'as pas de formulaire annexe à ajouter cette année. Vérifie quand même les montants préremplis de ta déclaration.';

    $('fx-forms').innerHTML = r.formulaires.map(function (f) {
      var d = F[f.code];
      var corps = '<p>' + esc(d.role) + '</p><p class="fx-form-ou">' + esc(d.ou) + '</p>';
      if (f.code === '3916') {
        corps += '<p style="margin-top:10px;"><strong>' + (r.aDeclarer.length ? r.aDeclarer.length + ' compte' + (r.aDeclarer.length > 1 ? 's' : '') + ' à déclarer, une fiche par compte.' : 'Aucun compte à déclarer d\'office.') + '</strong></p>' +
          '<div class="fx-accounts">' + r.aDeclarer.map(function (l) { return ligneCompte(l, false); }).join('') +
          r.aVerifier.map(function (l) { return ligneCompte(l, true); }).join('') + '</div>';
      }
      var code = f.code === 'ifu' ? 'IFU' : f.code;
      return '<article class="fx-form"><div class="fx-form-top"><span class="fx-form-code">' + code + '</span><span class="fx-form-title">' + esc(d.titre) + '</span></div>' + corps + '</article>';
    }).join('');

    var boxes = '';
    if (r.formulaires.some(function (f) { return f.code === '3916'; })) {
      boxes += '<div class="fx-box fx-box--neutral"><h3>Le 3916 signale un compte, il ne déclare pas tes gains</h3><p>Ce formulaire dit seulement à l\'administration que le compte existe. Tes plus values se déclarent sur le 2074 (titres) ou le 2086 (cryptos), et tes dividendes ou intérêts étrangers sur le 2047. Un compte sans aucune opération se déclare quand même sur le 3916.</p></div>';
    }
    if (r.francais.length) {
      boxes += '<div class="fx-box fx-box--ok"><h3>Pas de formulaire 3916 pour ces comptes</h3><p>' + esc(r.francais.map(function (l) { return l.plateforme.nom; }).join(', ')) + ' : établissement' + (r.francais.length > 1 ? 's' : '') + ' en France. Leurs revenus sont en général préremplis grâce à l\'IFU, et tes ventes de cryptos sur une plateforme française restent à déclarer sur le 2086.</p></div>';
    }
    if (r.portefeuilles.length) {
      boxes += '<div class="fx-box fx-box--ok"><h3>Ton portefeuille personnel</h3><p>' + esc(r.portefeuilles[0].plateforme.note) + '</p></div>';
    }
    if (r.risque && r.risque.nbComptes) {
      boxes += '<div class="fx-box fx-box--risk"><h3>Ce que prévoit la loi pour un compte non déclaré</h3>' +
        '<p>Pour ' + (r.risque.partiel ? 'chaque compte oublié parmi les ' : 'les ') + r.risque.nbComptes + ' compte' + (r.risque.nbComptes > 1 ? 's' : '') + ' que tu as indiqué' + (r.risque.nbComptes > 1 ? 's' : '') + ', le plafond légal ' + (r.risque.partiel ? 'peut aller jusqu\'à' : 'est de') + ' :</p>' +
        '<span class="fx-risk-amount">' + eur(r.risque.parAn) + ' par année non déclarée</span>' +
        '<p>C\'est un maximum prévu par la loi, pas un montant certain. Il s\'ajoute à l\'impôt éventuellement dû sur des revenus oubliés.</p>' +
        '<p><strong>Comment régulariser :</strong> ajoute les formulaires manquants à ta prochaine déclaration, et pour les années passées, utilise la correction en ligne ou ta messagerie sécurisée sur impots.gouv.fr, ou contacte ton service des impôts. Une régularisation faite de ta propre initiative est toujours préférable à un contrôle. Si plusieurs années sont concernées, un professionnel peut t\'aider.</p></div>';
    }
    $('fx-boxes').innerHTML = boxes;

    // Appels à l'action selon le profil
    var complexe = state.residence !== 'france' || (r.aDeclarer.length + r.aVerifier.length) > 5 || (r.risque && r.risque.nbComptes > 2);
    $('fx-cta-zone').innerHTML = complexe
      ? '<div class="fx-cta fx-noprint"><h3>Ta situation mérite un regard personnalisé</h3><p>Plusieurs comptes à l\'étranger, une expatriation ou des années à régulariser : on peut faire le point ensemble pendant une session individuelle.</p><a href="coaching.html" class="btn btn-gradient">Découvrir le coaching</a></div>'
      : '<div class="fx-cta fx-noprint"><h3>Va plus loin sur ta fiscalité</h3><p>Estime l\'impôt sur tes propres enveloppes et repère tes dates clés : 5 ans du PEA, 8 ans de l\'assurance vie.</p><a href="bilan-fiscal.html" class="btn btn-gradient">Faire mon bilan fiscal</a></div>';

    $('fx-wizard').hidden = true;
    $('fx-result').hidden = false;
    var t = $('fx-result-title'); t.focus();
    t.scrollIntoView({ behavior: 'smooth', block: 'start' });
  }

  /* ── Événements ── */
  function brancher() {
    document.querySelectorAll('input[name="residence"]').forEach(function (i) {
      i.checked = i.value === state.residence;
      i.addEventListener('change', function () { state.residence = i.value; infoResidence(); sauver(); });
    });
    infoResidence();

    $('fx-platforms').addEventListener('click', function (e) {
      var b = e.target.closest('.fx-chip'); if (!b) return;
      var id = b.dataset.id;
      if (state.selection[id]) delete state.selection[id]; else state.selection[id] = {};
      b.setAttribute('aria-pressed', !!state.selection[id]);
      rendreIban(); sauver();
    });
    $('fx-platforms').addEventListener('change', function (e) {
      var id = e.target.getAttribute('data-iban'); if (!id || !state.selection[id]) return;
      state.selection[id].iban = e.target.value; sauver();
    });
    $('fx-search').addEventListener('input', function () {
      var q = this.value.trim().toLowerCase();
      document.querySelectorAll('.fx-chip').forEach(function (c) { c.hidden = q && c.dataset.nom.indexOf(q) < 0; });
      document.querySelectorAll('.fx-cat').forEach(function (cat) { cat.hidden = !cat.querySelector('.fx-chip:not([hidden])'); });
    });
    $('fx-other-add').addEventListener('click', function () {
      var nom = $('fx-other-name').value.trim();
      if (!nom) { $('fx-other-name').focus(); return; }
      state.autres.push({ nom: nom.slice(0, 60), type: $('fx-other-type').value, pays: $('fx-other-pays').value });
      $('fx-other-name').value = ''; rendreAutres(); sauver();
    });
    $('fx-other-list').addEventListener('click', function (e) {
      var i = e.target.getAttribute('data-suppr'); if (i === null) return;
      state.autres.splice(Number(i), 1); rendreAutres(); sauver();
    });

    document.querySelectorAll('input[name="activite"]').forEach(function (i) {
      i.checked = state.activites.indexOf(i.value) >= 0;
      i.addEventListener('change', function () {
        if (i.value === 'aucune' && i.checked) state.activites = ['aucune'];
        else {
          state.activites = state.activites.filter(function (v) { return v !== 'aucune' && v !== i.value; });
          if (i.checked) state.activites.push(i.value);
        }
        document.querySelectorAll('input[name="activite"]').forEach(function (j) { j.checked = state.activites.indexOf(j.value) >= 0; });
        sauver();
      });
    });
    document.querySelectorAll('input[name="historique"]').forEach(function (i) {
      i.checked = i.value === state.historique;
      i.addEventListener('change', function () { state.historique = i.value; sauver(); });
    });
    $('fx-crypto-eleve').checked = !!state.cryptoEleve;
    $('fx-crypto-eleve').addEventListener('change', function () { state.cryptoEleve = this.checked; sauver(); });

    $('fx-next').addEventListener('click', function () {
      var err = valider(etape);
      if (err) { $('fx-err').textContent = err; return; }
      if (etape < NB) afficherEtape(etape + 1, true); else rendreResultat();
    });
    $('fx-prev').addEventListener('click', function () { if (etape > 1) afficherEtape(etape - 1, true); });
    $('fx-restart').addEventListener('click', function () {
      $('fx-result').hidden = true; $('fx-wizard').hidden = false; afficherEtape(1, true);
      $('fx-wizard').scrollIntoView({ behavior: 'smooth', block: 'start' });
    });
    $('fx-clear').addEventListener('click', function () {
      effacer();
      state = { residence: null, selection: {}, autres: [], activites: [], historique: null, cryptoEleve: false };
      document.querySelectorAll('#fx-wizard input[type=radio], #fx-wizard input[type=checkbox]').forEach(function (i) { i.checked = false; });
      rendrePlateformes(); rendreAutres(); infoResidence();
      $('fx-result').hidden = true; $('fx-wizard').hidden = false; afficherEtape(1, true);
    });
    $('fx-print').addEventListener('click', function () {
      var d = document.querySelector('[data-print-date]');
      if (d) d.textContent = new Date().toLocaleDateString('fr-FR', { day: 'numeric', month: 'long', year: 'numeric' });
      window.print();
    });
  }

  document.addEventListener('DOMContentLoaded', function () {
    if (!$('fx-wizard') || !window.JIFisc) return;
    Promise.all([
      JIFisc.chargerParams('data/fiscalite-params.json'),
      fetch('data/plateformes-etrangeres.json', { cache: 'no-cache' }).then(function (r) { return r.json(); })
    ]).then(function (res) {
      P = res[0]; PL = res[1].plateformes;
      charger();
      // On ne garde que les plateformes encore présentes dans la liste
      Object.keys(state.selection).forEach(function (id) { if (!PL.some(function (p) { return p.id === id; })) delete state.selection[id]; });
      remplirParams(); rendrePlateformes(); rendreAutres(); brancher(); afficherEtape(1, false);
    }).catch(function () {
      $('fx-err').textContent = 'Les données de l\'outil n\'ont pas pu être chargées. Recharge la page.';
    });
  });
})();
