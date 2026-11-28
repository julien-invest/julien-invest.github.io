/* Outil « Le bilan fiscal de ton portefeuille » (bilan-fiscal.html)
   100 % côté navigateur. Calculs : JIFisc.bilanPortefeuille (js/fiscalite-engine.js, testé).
   Taux : data/fiscalite-params.json. */
(function () {
  'use strict';
  var KEY = 'ji-fisc-bilan';
  var P = null, chart = null, dernier = null, seq = 0;
  var state = { situation: 'seul', tmi: '30', revenu: '', parts: '2', etranger: false, envs: [] };
  var $ = function (id) { return document.getElementById(id); };

  var TYPES = {
    pea: { nom: 'PEA', champs: [['ouverture', 'Date d\'ouverture', 'date'], ['verse', 'Total versé (€)'], ['valeur', 'Valeur actuelle (€)']] },
    av: { nom: 'Assurance vie', champs: [['ouverture', 'Date d\'ouverture', 'date'], ['verse', 'Total versé (€)'], ['valeur', 'Valeur actuelle (€)']] },
    cto: { nom: 'Compte titres', champs: [['verse', 'Prix d\'achat total (€)'], ['valeur', 'Valeur actuelle (€)'], ['moinsValues', 'Moins values reportables (€)'], ['dividendes', 'Dividendes reçus par an (€)']] },
    per: { nom: 'PER', champs: [['versementAnnuel', 'Versement prévu par an (€)']] },
    crypto: { nom: 'Crypto', champs: [['verse', 'Prix d\'achat total (€)'], ['valeur', 'Valeur actuelle (€)']] },
    livret: { nom: 'Livret', champs: [['valeur', 'Montant (€)']] }
  };

  function esc(s) { return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); }
  function eur(n) { return new Intl.NumberFormat('fr-FR', { style: 'currency', currency: 'EUR', maximumFractionDigits: 0 }).format(Math.round(n || 0)); }
  function dateFr(s) { var p = s.split('-'); return new Date(Date.UTC(+p[0], +p[1] - 1, +p[2])).toLocaleDateString('fr-FR', { day: 'numeric', month: 'long', year: 'numeric', timeZone: 'UTC' }); }
  function aujourdhui() { var d = new Date(); return d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0'); }
  function sauver() { try { localStorage.setItem(KEY, JSON.stringify(state)); } catch (e) {} }
  function charger() { try { var s = JSON.parse(localStorage.getItem(KEY)); if (s && Array.isArray(s.envs)) state = Object.assign(state, s); } catch (e) {} }

  /* ── TMI ── */
  function tmiCourante() {
    if (state.tmi !== 'calcul') return Number(state.tmi);
    var r = Number(state.revenu); if (!(r > 0)) return null;
    return JIFisc.tmi(r, Number(state.parts) || 1, P);
  }
  function majTmi() {
    $('bf-calc-tmi').hidden = state.tmi !== 'calcul';
    var t = tmiCourante();
    $('bf-tmi-res').textContent = state.tmi === 'calcul' ? (t === null ? 'Indique ton revenu pour calculer ta tranche.' : 'Ta tranche marginale estimée : ' + t + ' % (barème des revenus ' + P.bareme_ir.revenus + ').') : '';
  }

  /* ── Enveloppes ── */
  function rendreEnvs() {
    var compte = {};
    $('bf-envs').innerHTML = state.envs.map(function (e) {
      var T = TYPES[e.type]; compte[e.type] = (compte[e.type] || 0) + 1;
      var titre = T.nom + (compte[e.type] > 1 ? ' ' + compte[e.type] : '');
      e.nom = titre;
      return '<div class="bf-env" data-id="' + e.id + '"><div class="bf-env-head"><span class="bf-env-type">' + esc(titre) + '</span>' +
        '<button type="button" class="bf-env-del" data-del="' + e.id + '">Retirer</button></div><div class="bf-env-fields">' +
        T.champs.map(function (c) {
          var id = 'bf-' + e.id + '-' + c[0];
          return '<div class="bf-field"><label for="' + id + '">' + c[1] + '</label><input id="' + id + '" data-env="' + e.id + '" data-champ="' + c[0] + '" type="' + (c[2] || 'number') + '"' +
            (c[2] === 'date' ? ' max="' + aujourdhui() + '"' : ' min="0" step="1" inputmode="decimal"') + ' value="' + esc(e[c[0]] == null ? '' : e[c[0]]) + '"></div>';
        }).join('') + '</div><p class="bf-env-gain" id="bf-gain-' + e.id + '">' + texteGain(e) + '</p></div>';
    }).join('');
    $('bf-vide').hidden = state.envs.length > 0;
  }
  function texteGain(e) {
    if (e.type === 'per' || e.type === 'livret') return '';
    var v = Number(e.valeur), a = Number(e.verse);
    if (!(v >= 0) || !(a >= 0) || e.valeur === '' || e.verse === '' || e.valeur == null || e.verse == null) return '';
    var g = v - a;
    return (g >= 0 ? 'Plus value latente : ' : 'Moins value latente : ') + eur(Math.abs(g));
  }
  function valider() {
    if (!state.envs.length) return 'Ajoute au moins une enveloppe.';
    if (tmiCourante() === null) return 'Indique ton revenu imposable, ou choisis directement ta tranche.';
    for (var i = 0; i < state.envs.length; i++) {
      var e = state.envs[i], T = TYPES[e.type];
      for (var j = 0; j < T.champs.length; j++) {
        var c = T.champs[j][0];
        if ((c === 'moinsValues' || c === 'dividendes')) continue;
        if (e[c] === '' || e[c] == null) return 'Complète le champ « ' + T.champs[j][1] + ' » de ton ' + e.nom + '.';
        if (c === 'ouverture' && e[c] > aujourdhui()) return 'La date d\'ouverture de ton ' + e.nom + ' est dans le futur.';
      }
    }
    return '';
  }

  /* ── Textes des alertes ── */
  function texteAlerte(a, tmi) {
    var id = a.id;
    if (id.indexOf('pea5-') === 0) return ['Ton ' + a.env + ' aura 5 ans le ' + dateFr(a.date),
      'Dans ' + a.mois + ' mois, tes gains ne supporteront plus que les prélèvements sociaux. Un retrait avant cette date te coûterait environ ' + eur(a.impact) + ' de plus et entraînerait en principe la clôture du plan.', 'à éviter'];
    if (id.indexOf('pea-ok-') === 0) return ['Ton ' + a.env + ' a passé le cap des 5 ans',
      'Sur tes gains, tu ne paies plus que les prélèvements sociaux de ' + String(P.prelevements_sociaux.taux_general).replace('.', ',') + ' %. Par rapport à un compte titres, ça représente environ ' + eur(a.impact) + ' d\'impôt en moins.', 'économisé'];
    if (id.indexOf('pea-plafond-') === 0) return ['Ton ' + a.env + ' approche du plafond',
      'Il te reste environ ' + eur(a.reste) + ' de versements possibles avant les ' + eur(P.pea.plafond_versements) + '. Au delà, une assurance vie ou un compte titres prennent le relais.', ''];
    if (id.indexOf('av8-') === 0) return ['Ton ' + a.env + ' aura 8 ans le ' + dateFr(a.date),
      'À partir de là, tu profiteras de l\'abattement annuel sur les gains. Pour un retrait de tes gains actuels, attendre cette date réduirait la facture d\'environ ' + eur(a.impact) + '.', 'à éviter'];
    if (id === 'av-abattement') return ['Tu peux retirer jusqu\'à ' + eur(a.abattement) + ' de gains par an sans impôt sur le revenu',
      'Tes contrats de plus de 8 ans contiennent ' + eur(a.gains) + ' de gains. Chaque année, les ' + eur(a.abattement) + ' premiers euros de gains retirés échappent à l\'impôt sur le revenu (les prélèvements sociaux restent dus). Étaler tes retraits sur plusieurs années permet d\'en profiter plusieurs fois.', 'économisé par an'];
    if (id === 'cto-mv') return ['Tes moins values réduisent ton impôt',
      'Tes ' + eur(a.mv) + ' de moins values reportables s\'imputent sur tes plus values de même nature pendant ' + P.cto.report_moins_values_ans + ' ans. Ici, elles t\'économisent environ ' + eur(a.impact) + '.' + (a.restantes > 0 ? ' Il t\'en restera ' + eur(a.restantes) + ' pour les années suivantes.' : ''), 'économisé'];
    if (id === 'option-bareme') return a.mieux === 'bareme'
      ? ['Le barème serait plus avantageux que la flat tax', 'Avec une tranche à ' + tmi + ' %, opter pour le barème (case ' + P.option_bareme.case + ') réduirait l\'impôt sur tes revenus de compte titres d\'environ ' + eur(a.impact) + '. Attention, l\'option s\'applique à tous tes revenus de placement de l\'année : vérifie le calcul global avant de cocher la case.', 'économisé']
      : ['La flat tax reste plus avantageuse pour toi', 'Avec une tranche à ' + tmi + ' %, le barème te coûterait environ ' + eur(a.impact) + ' de plus sur tes revenus de compte titres. Ne coche pas la case ' + P.option_bareme.case + '.', ''];
    if (id === 'pea-absent') return ['Un PEA aurait allégé la note',
      'Si ces plus values avaient été réalisées dans un PEA de plus de 5 ans, tu aurais payé environ ' + eur(a.impact) + ' d\'impôt en moins. Ça ne vaut que pour des titres éligibles au PEA (actions européennes et de nombreux ETF). <a href="comparateur-courtiers.html">Compare les courtiers qui proposent un PEA</a>.', ''];
    if (id === 'crypto-305') return ['Tes ventes de cryptos resteraient exonérées',
      'Le total de tes ventes ne dépasse pas ' + eur(P.crypto.seuil_cessions_exonerees) + ' : la plus value n\'est pas imposée. Au delà de ce seuil, c\'est toute la plus value qui l\'est.', ''];
    if (id.indexOf('per-') === 0 && id !== 'per-absent') return tmi > 0
      ? ['Ton PER réduit ton impôt', 'Avec une tranche à ' + tmi + ' %, ' + (a.exemple ? '1 000 € versés' : 'tes ' + eur(a.versement) + ' versés chaque année') + ' te font économiser environ ' + eur(a.impact) + ' d\'impôt, dans la limite de ton plafond épargne retraite. En contrepartie, l\'argent reste bloqué jusqu\'à la retraite, sauf cas de déblocage anticipé.', 'économisé par an']
      : ['Le PER ne t\'apporte pas d\'avantage fiscal aujourd\'hui', 'Avec une tranche à 0 %, les versements sur un PER ne réduisent pas ton impôt. Tant que c\'est le cas, une enveloppe disponible à tout moment est souvent plus adaptée.', ''];
    if (id === 'per-absent') return ['À ta tranche, un PER peut valoir le coup',
      'Avec une tranche à ' + tmi + ' %, 1 000 € versés sur un PER te feraient économiser environ ' + eur(a.impact) + ' d\'impôt, dans la limite de ton plafond. L\'argent reste bloqué jusqu\'à la retraite, sauf cas de déblocage anticipé. <a href="article-per-plan-epargne-retraite.html">Comprendre le PER</a>.', ''];
    if (id === 'comptes-etrangers') return ['Tes comptes à l\'étranger et tes cryptos',
      'Un compte ouvert hors de France se signale chaque année, même vide. <a href="outil-declaration-comptes-etrangers.html">Vérifie lesquels déclarer avec l\'outil Mes déclarations</a>.', ''];
    return null;
  }

  /* ── Résultat ── */
  function calculer() {
    var tmi = tmiCourante();
    var envs = state.envs.map(function (e) {
      var o = { id: e.id, type: e.type, nom: e.nom, ouverture: e.ouverture };
      ['verse', 'valeur', 'moinsValues', 'dividendes', 'versementAnnuel'].forEach(function (k) { o[k] = Number(e[k]) || 0; });
      if (e.type === 'livret') o.verse = o.valeur;
      return o;
    });
    var ref = aujourdhui();
    var r = JIFisc.bilanPortefeuille({ situation: state.situation, tmi: tmi, comptesEtrangers: state.etranger, enveloppes: envs }, P, ref);
    dernier = r;

    $('bf-k-brut').textContent = eur(r.totaux.brut);
    $('bf-k-impot').textContent = eur(r.totaux.total);
    $('bf-k-net').textContent = eur(r.totaux.net);

    $('bf-tbody').innerHTML = r.lignes.map(function (l) {
      return '<tr><td><strong>' + esc(l.nom) + '</strong>' + (l.note ? '<small>' + esc(l.note) + '</small>' : '') + '</td><td>' + (l.type === 'livret' ? '' : eur(l.gain)) + '</td><td class="' + (l.ir > 0 ? 'bf-cout' : '') + '">' + eur(l.ir) + '</td><td class="' + (l.ps > 0 ? 'bf-cout' : '') + '">' + eur(l.ps) + '</td><td><strong>' + eur(l.net) + '</strong></td></tr>';
    }).join('') + (state.envs.some(function (e) { return e.type === 'per'; }) ? '<tr><td colspan="5"><small>Le PER n\'est pas inclus : sa sortie se fait en principe à la retraite.</small></td></tr>' : '') +
      '<tr><td><strong>Total</strong></td><td></td><td class="bf-cout"><strong>' + eur(r.totaux.ir) + '</strong></td><td class="bf-cout"><strong>' + eur(r.totaux.ps) + '</strong></td><td><strong>' + eur(r.totaux.net) + '</strong></td></tr>';

    $('bf-alertes').innerHTML = r.alertes.map(function (a) {
      var t = texteAlerte(a, tmi); if (!t) return '';
      var ic = a.niveau === 'gain' ? '€' : (a.niveau === 'cout' ? '!' : 'i');
      var badge = a.impact > 0 && t[2] ? '<span class="bf-impact">≈ ' + eur(a.impact) + ' ' + t[2] + '</span>' : '';
      return '<div class="bf-alert bf-alert--' + a.niveau + '"><span class="bf-alert-ic" aria-hidden="true">' + ic + '</span><div><h4>' + esc(t[0]) + '</h4><p>' + t[1] + '</p>' + badge + '</div></div>';
    }).join('') || '<p class="fx-note">Rien de particulier à optimiser avec ces montants.</p>';

    var evts = r.echeances.slice();
    var an = Number(ref.slice(0, 4)) + (ref.slice(5) > '06-15' ? 1 : 0);
    evts.push({ date: an + '-04-01', titre: 'Déclaration de revenus : vérifie la date d\'ouverture sur impots.gouv.fr', generique: true });
    evts.sort(function (a, b) { return a.date < b.date ? -1 : 1; });
    $('bf-echeances').innerHTML = evts.map(function (e) {
      return '<div class="fx-tl-item"><div class="fx-tl-when">' + (e.generique ? 'Avril ' + e.date.slice(0, 4) : dateFr(e.date)) + '</div><div class="fx-tl-what">' + esc(e.titre) + '</div></div>';
    }).join('');
    $('bf-ics').onclick = function () {
      var blob = new Blob([JIFisc.genererICS(evts)], { type: 'text/calendar;charset=utf-8' });
      var a = document.createElement('a'); a.href = URL.createObjectURL(blob); a.download = 'julien-invest-calendrier-fiscal.ics';
      document.body.appendChild(a); a.click(); setTimeout(function () { URL.revokeObjectURL(a.href); a.remove(); }, 500);
    };

    var types = state.envs.map(function (e) { return e.type; });
    var complexe = r.totaux.brut > 300000 || state.envs.length >= 5 || state.etranger;
    var debutant = types.every(function (t) { return t === 'livret'; }) || state.envs.length === 1 && types[0] !== 'pea';
    $('bf-cta').innerHTML = complexe
      ? '<div class="fx-cta"><h3>Fais le point avec moi</h3><p>Plusieurs enveloppes, un patrimoine conséquent ou des comptes à l\'étranger : une session individuelle permet de bâtir une stratégie qui tient compte de ta fiscalité.</p><a href="coaching.html" class="btn btn-gradient">Découvrir le coaching</a></div>'
      : debutant
        ? '<div class="fx-cta"><h3>Choisis les bonnes enveloppes dès le départ</h3><p>PEA, assurance vie, compte titres : la formation t\'explique pas à pas comment les combiner pour payer moins d\'impôt à la sortie.</p><a href="formation.html" class="btn btn-gradient">Découvrir la formation</a></div>'
        : '<div class="fx-cta"><h3>Prépare ta déclaration sereinement</h3><p>Vérifie quels formulaires joindre cette année selon tes comptes et tes opérations.</p><a href="outil-declaration-comptes-etrangers.html" class="btn btn-gradient">Ouvrir Mes déclarations</a></div>';

    graphique(r.lignes);
    $('bf-result').hidden = false;
    var t = $('bf-result-title'); t.focus(); t.scrollIntoView({ behavior: 'smooth', block: 'start' });
  }

  function graphique(lignes) {
    var canvas = $('bf-chart'); if (!canvas) return;
    var labels = lignes.map(function (l) { return l.nom; });
    var net = lignes.map(function (l) { return Math.round(l.net); }), fisc = lignes.map(function (l) { return Math.round(l.total); });
    function creer() {
      if (chart) { chart.destroy(); }
      chart = new Chart(canvas.getContext('2d'), {
        type: 'bar',
        data: { labels: labels, datasets: [
          { label: 'Net en poche', data: net, backgroundColor: 'rgba(147,197,253,0.9)', borderRadius: 4 },
          { label: 'Impôt et prélèvements', data: fisc, backgroundColor: 'rgba(229,72,77,0.85)', borderRadius: 4 }
        ] },
        options: { responsive: true, maintainAspectRatio: false,
          scales: { x: { stacked: true, grid: { display: false } }, y: { stacked: true, ticks: { callback: function (v) { return eur(v); } } } },
          plugins: { legend: { position: 'bottom' }, tooltip: { callbacks: { label: function (i) { return ' ' + i.dataset.label + ' : ' + eur(i.raw); } } } } }
      });
    }
    if (typeof Chart !== 'undefined') creer();
    else { var s = document.createElement('script'); s.src = 'https://cdnjs.cloudflare.com/ajax/libs/Chart.js/4.4.1/chart.umd.min.js'; s.onload = creer; document.head.appendChild(s); }
  }

  /* ── Événements ── */
  function brancher() {
    document.querySelectorAll('input[name="bf-situation"]').forEach(function (i) {
      i.checked = i.value === state.situation;
      i.addEventListener('change', function () { state.situation = i.value; sauver(); });
    });
    $('bf-tmi').value = state.tmi; $('bf-revenu').value = state.revenu; $('bf-parts').value = state.parts;
    $('bf-tmi').addEventListener('change', function () { state.tmi = this.value; majTmi(); sauver(); });
    $('bf-revenu').addEventListener('input', function () { state.revenu = this.value; majTmi(); sauver(); });
    $('bf-parts').addEventListener('change', function () { state.parts = this.value; majTmi(); sauver(); });
    $('bf-etranger').checked = !!state.etranger;
    $('bf-etranger').addEventListener('change', function () { state.etranger = this.checked; sauver(); });

    document.querySelector('.bf-add').addEventListener('click', function (e) {
      var b = e.target.closest('[data-add]'); if (!b) return;
      state.envs.push({ id: 'e' + Date.now().toString(36) + (seq++), type: b.dataset.add });
      rendreEnvs(); sauver();
      var champs = document.querySelectorAll('.bf-env:last-child input'); if (champs[0]) champs[0].focus();
    });
    $('bf-envs').addEventListener('input', function (e) {
      var id = e.target.getAttribute('data-env'); if (!id) return;
      var env = state.envs.find(function (x) { return x.id === id; }); if (!env) return;
      env[e.target.getAttribute('data-champ')] = e.target.value;
      var g = $('bf-gain-' + id); if (g) g.textContent = texteGain(env);
      sauver();
    });
    $('bf-envs').addEventListener('click', function (e) {
      var id = e.target.getAttribute('data-del'); if (!id) return;
      state.envs = state.envs.filter(function (x) { return x.id !== id; }); rendreEnvs(); sauver();
    });
    $('bf-go').addEventListener('click', function () {
      var err = valider(); $('bf-err').textContent = err; if (err) return;
      calculer();
    });
    $('bf-edit').addEventListener('click', function () { $('bf-saisie').scrollIntoView({ behavior: 'smooth', block: 'start' }); });
    $('bf-clear').addEventListener('click', function () {
      try { localStorage.removeItem(KEY); } catch (e) {}
      state = { situation: 'seul', tmi: '30', revenu: '', parts: '2', etranger: false, envs: [] };
      document.querySelectorAll('input[name="bf-situation"]').forEach(function (i) { i.checked = i.value === 'seul'; });
      $('bf-tmi').value = '30'; $('bf-revenu').value = ''; $('bf-parts').value = '2'; $('bf-etranger').checked = false;
      rendreEnvs(); majTmi(); $('bf-result').hidden = true; $('bf-err').textContent = '';
    });
    $('bf-print').addEventListener('click', function () {
      var d = document.querySelector('[data-print-date]'); if (d) d.textContent = new Date().toLocaleDateString('fr-FR', { day: 'numeric', month: 'long', year: 'numeric' });
      window.print();
    });
  }

  document.addEventListener('DOMContentLoaded', function () {
    if (!$('bf-saisie') || !window.JIFisc) return;
    JIFisc.chargerParams('data/fiscalite-params.json').then(function (params) {
      P = params; charger();
      document.querySelectorAll('[data-p]').forEach(function (el) { var v = el.getAttribute('data-p').split('.').reduce(function (o, k) { return o && o[k]; }, P); if (v != null) el.textContent = v; });
      rendreEnvs(); brancher(); majTmi();
    }).catch(function () { $('bf-err').textContent = 'Les données de l\'outil n\'ont pas pu être chargées. Recharge la page.'; });
  });
})();
