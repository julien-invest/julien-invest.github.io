/* Test de résidence fiscale (fiscalite-expatrie.html). Logique : JIFisc.testResidence, testée. */
(function () {
  'use strict';
  var $ = function (id) { return document.getElementById(id); };
  function val(n) { var i = document.querySelector('input[name="' + n + '"]:checked'); return i ? i.value : null; }

  var TEXTES = {
    resident: function (r) {
      return '<div class="fx-box fx-box--neutral" style="margin-top:22px;"><h3>Tu es probablement résident fiscal français</h3>' +
        '<p>Tu remplis ' + (r.criteres > 1 ? r.criteres + ' des 3 critères' : 'au moins un des 3 critères') + ' du droit français, et un seul suffit. Tu continues donc en principe à déclarer l\'ensemble de tes revenus en France, y compris ceux perçus à l\'étranger, et à signaler les comptes que tu y ouvres.</p>' +
        (r.conventionDecisive ? '<p>Si ton pays d\'accueil te considère lui aussi comme résident, c\'est la convention fiscale entre les deux pays qui tranche, avec ses propres critères (logement permanent, centre des intérêts vitaux, nationalité). Dans ce cas, fais confirmer ta situation par l\'administration.</p>' : '') +
        '<p><a href="outil-declaration-comptes-etrangers.html">Vérifie quels comptes déclarer avec l\'outil Mes déclarations</a>.</p></div>';
    },
    non_resident: function () {
      return '<div class="fx-box fx-box--ok" style="margin-top:22px;"><h3>Tu es probablement non résident fiscal</h3>' +
        '<p>Aucun des trois critères ne te rattache à la France. Tu ne déclares alors en France que tes revenus de source française, comme les loyers d\'un bien situé en France, et ton pays d\'accueil impose le reste selon ses règles.</p>' +
        '<p>Signale ton départ à ton centre des finances publiques et garde les preuves de ta date d\'installation. Pour les questions pratiques, consulte <a href="https://www.impots.gouv.fr/international-particulier/je-pars-letranger" target="_blank" rel="noopener">la rubrique international d\'impots.gouv.fr</a>.</p></div>';
    },
    a_verifier: function () {
      return '<div class="fx-box fx-box--risk" style="margin-top:22px;"><h3>Ta situation est à faire vérifier</h3>' +
        '<p>Tes attaches sont partagées entre la France et l\'étranger. Ta résidence fiscale dépend alors de l\'appréciation précise de ton foyer et de tes intérêts, puis de la convention fiscale entre les deux pays.</p>' +
        '<p>Avant de changer quoi que ce soit à ta déclaration, fais confirmer ta situation par le service des impôts des particuliers non résidents, via <a href="https://www.impots.gouv.fr/international-particulier/je-pars-letranger" target="_blank" rel="noopener">impots.gouv.fr</a>, ou par un professionnel.</p></div>';
    }
  };

  document.addEventListener('DOMContentLoaded', function () {
    if (!$('rx-test') || !window.JIFisc) return;
    JIFisc.chargerParams('data/fiscalite-params.json').then(function (P) {
      document.querySelectorAll('[data-p]').forEach(function (el) { var v = el.getAttribute('data-p').split('.').reduce(function (o, k) { return o && o[k]; }, P); if (v != null) el.textContent = v; });
    }).catch(function () {});
    $('rx-go').addEventListener('click', function () {
      var r = { foyer: val('foyer'), activite: val('activite'), interets: val('interets'), convention: val('convention') };
      if (!r.foyer || !r.activite || !r.interets || !r.convention) { $('rx-err').textContent = 'Réponds aux quatre questions pour voir ton résultat.'; return; }
      $('rx-err').textContent = '';
      var res = JIFisc.testResidence(r);
      $('rx-result').innerHTML = TEXTES[res.verdict](res);
      var h = $('rx-result').querySelector('h3'); if (h) { h.setAttribute('tabindex', '-1'); h.focus(); }
    });
  });
})();
