/* =============================================================
   JULIEN INVEST — Moteur de calcul fiscal (fonctions pures)
   Tous les taux viennent de data/fiscalite-params.json, passé en
   paramètre « P » à chaque fonction. Aucun taux n'est codé ici.
   Utilisable dans le navigateur (window.JIFisc) et sous Node
   (require) pour les tests : tests/fiscalite-engine.test.js
   ============================================================= */
(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory();
  else root.JIFisc = factory();
})(typeof self !== 'undefined' ? self : this, function () {
  'use strict';

  function arrondi(x) { return Math.round(x * 100) / 100; }
  function pos(x) { return Math.max(0, Number(x) || 0); }
  function resultat(ir, ps) {
    ir = arrondi(ir); ps = arrondi(ps);
    return { ir: ir, ps: ps, total: arrondi(ir + ps) };
  }

  /* Chargement des paramètres (navigateur). Le chemin est relatif à la page. */
  function chargerParams(url) {
    return fetch(url || 'data/fiscalite-params.json', { cache: 'no-cache' })
      .then(function (r) { if (!r.ok) throw new Error('params ' + r.status); return r.json(); });
  }

  /* ── Barème progressif ────────────────────────────────────── */
  function impotParPart(revenuParPart, P) {
    var impot = 0;
    P.bareme_ir.tranches.forEach(function (t) {
      var haut = t.a === null ? Infinity : t.a;
      if (revenuParPart > t.de) impot += (Math.min(revenuParPart, haut) - t.de) * t.taux / 100;
    });
    return impot;
  }
  /* Impôt brut au barème avec quotient familial (sans plafonnement ni décote). */
  function impotBareme(revenuImposable, parts, P) {
    parts = parts > 0 ? parts : 1;
    return arrondi(impotParPart(pos(revenuImposable) / parts, P) * parts);
  }
  /* Tranche marginale d'imposition, en %. */
  function tmi(revenuImposable, parts, P) {
    parts = parts > 0 ? parts : 1;
    var rpp = pos(revenuImposable) / parts, taux = 0;
    P.bareme_ir.tranches.forEach(function (t) { if (rpp > t.de) taux = t.taux; });
    return taux;
  }

  /* ── PEA ──────────────────────────────────────────────────── */
  /* gain : plus value comprise dans le retrait ; ageAns : âge du plan. */
  function fiscalitePEA(o, P) {
    var g = pos(o.gain);
    if (o.ageAns >= P.pea.duree_exoneration_ans) return resultat(0, g * P.prelevements_sociaux.taux_general / 100);
    return resultat(g * P.pfu.taux_ir / 100, g * P.pfu.taux_ps / 100);
  }

  /* ── Compte titres (CTO) ──────────────────────────────────── */
  /* o.nature : 'plus_value' | 'dividendes' ; o.option : 'pfu' | 'bareme' ; o.tmi en %. */
  function fiscaliteCTO(o, P) {
    var g = pos(o.gain);
    var ps = g * P.prelevements_sociaux.taux_general / 100;
    if (o.option !== 'bareme') return resultat(g * P.pfu.taux_ir / 100, ps);
    var base = o.nature === 'dividendes' ? g * (1 - P.cto.abattement_dividendes_bareme / 100) : g;
    return resultat(base * pos(o.tmi) / 100, ps);
  }

  /* Imputation des moins values reportables sur une plus value de l'année. */
  function imputerMoinsValues(plusValue, moinsValuesReportables) {
    var pv = pos(plusValue), mv = pos(moinsValuesReportables);
    var impute = Math.min(pv, mv);
    return { baseImposable: arrondi(pv - impute), moinsValuesRestantes: arrondi(mv - impute) };
  }

  /* ── Assurance vie (versements depuis le 27/09/2017) ──────── */
  /* o.situation : 'seul' | 'couple' ; o.versements : total versé sur les contrats. */
  function fiscaliteAV(o, P) {
    var A = P.assurance_vie, g = pos(o.gain);
    var ps = g * P.prelevements_sociaux.taux_assurance_vie / 100;
    if (o.ageAns < A.duree_avantage_ans) return resultat(g * A.taux_ir_avant_8_ans / 100, ps);
    var abattement = o.situation === 'couple' ? A.abattement_couple : A.abattement_seul;
    var base = Math.max(0, g - abattement);
    var v = pos(o.versements);
    var partSousSeuil = v > A.seuil_versements ? A.seuil_versements / v : 1;
    var taux = partSousSeuil * A.taux_ir_apres_8_ans_sous_seuil + (1 - partSousSeuil) * A.taux_ir_apres_8_ans_au_dela;
    return resultat(base * taux / 100, ps);
  }

  /* ── Crypto ───────────────────────────────────────────────── */
  /* o.totalCessions : total des prix de vente de l'année du foyer ; o.plusValue : résultat du 2086. */
  function fiscaliteCrypto(o, P) {
    if (pos(o.totalCessions) <= P.crypto.seuil_cessions_exonerees) return resultat(0, 0);
    var g = pos(o.plusValue);
    return resultat(g * P.pfu.taux_ir / 100, g * P.pfu.taux_ps / 100);
  }

  /* ── PER : économie d'impôt à l'entrée ────────────────────── */
  function economiePER(versement, tmiPct) { return arrondi(pos(versement) * pos(tmiPct) / 100); }

  /* ── Comptes à l'étranger : plafond théorique d'amende par an ─ */
  /* comptes : [{ type: 'bancaire' | 'actifs_numeriques', valeurElevee: bool, paysNonCooperatif: bool }] */
  function amendeComptes(comptes, P) {
    var C = P.comptes_etrangers;
    return comptes.reduce(function (s, c) {
      if (c.type === 'actifs_numeriques') return s + (c.valeurElevee ? C.amende_compte_actifs_numeriques_eleve : C.amende_compte_actifs_numeriques);
      return s + (c.paysNonCooperatif ? C.amende_compte_pays_non_cooperatif : C.amende_compte_bancaire);
    }, 0);
  }

  /* ── Outil « Mes déclarations » ───────────────────────────── */
  /* e.selection : [{ id, ibanFR: bool|null }] ou { id:'autre', nom, type, etranger }
     e.activites : { ventesTitres, revenusEtrangers, cryptoCessions, aucune }
     e.dejaDeclare : 'oui' | 'non' | 'certains' ; e.valeurCryptoElevee : bool
     plateformes : contenu de data/plateformes-etrangeres.json (tableau) */
  function analyserDeclarations(e, plateformes, P) {
    var index = {};
    plateformes.forEach(function (p) { index[p.id] = p; });
    var aDeclarer = [], aVerifier = [], francais = [], portefeuilles = [];

    (e.selection || []).forEach(function (s) {
      var p = s.id === 'autre'
        ? { id: 'autre', nom: s.nom || 'Autre plateforme', categorie: 'autre', type_compte: s.type || 'bancaire',
            etablissement_etranger: s.etranger === true ? true : (s.etranger === false ? false : 'a_verifier'),
            entite: { statut: 'a_verifier' }, note: '' }
        : index[s.id];
      if (!p) return;
      var ligne = { plateforme: p, ibanFR: s.ibanFR === true };
      if (p.categorie === 'portefeuille') return portefeuilles.push(ligne);
      var etranger = p.etablissement_etranger;
      if (p.question_iban && s.ibanFR === true) etranger = 'iban_fr';
      if (etranger === true) aDeclarer.push(ligne);
      else if (etranger === false) francais.push(ligne);
      else aVerifier.push(ligne);
    });

    var a = e.activites || {};
    var etrangersTitres = aDeclarer.concat(aVerifier).some(function (l) { return l.plateforme.type_compte === 'bancaire' && l.plateforme.categorie === 'courtier'; });
    var francaisTitres = francais.some(function (l) { return l.plateforme.type_compte === 'bancaire'; });

    var formulaires = [];
    if (aDeclarer.length || aVerifier.length) formulaires.push({ code: '3916', comptes: aDeclarer.length, aVerifier: aVerifier.length });
    if (a.ventesTitres && etrangersTitres) formulaires.push({ code: '2074' });
    if (a.revenusEtrangers && (aDeclarer.length || aVerifier.length)) formulaires.push({ code: '2047' });
    if (a.cryptoCessions) formulaires.push({ code: '2086' });
    if ((a.ventesTitres || a.revenusEtrangers) && francaisTitres) formulaires.push({ code: 'ifu' });

    var risque = null;
    if (e.dejaDeclare === 'non' || e.dejaDeclare === 'certains') {
      var comptes = aDeclarer.map(function (l) {
        return { type: l.plateforme.type_compte === 'actifs_numeriques' ? 'actifs_numeriques' : 'bancaire', valeurElevee: !!e.valeurCryptoElevee, paysNonCooperatif: false };
      });
      risque = { parAn: amendeComptes(comptes, P), nbComptes: comptes.length, partiel: e.dejaDeclare === 'certains' };
    }

    return { aDeclarer: aDeclarer, aVerifier: aVerifier, francais: francais, portefeuilles: portefeuilles, formulaires: formulaires, risque: risque };
  }

  /* ── Dates ────────────────────────────────────────────────── */
  function parseDate(s) { var p = String(s || '').split('-').map(Number); return p.length === 3 && p[0] ? new Date(Date.UTC(p[0], p[1] - 1, p[2])) : null; }
  function isoDate(d) { return d.toISOString().slice(0, 10); }
  /* Anniversaire à n ans ; un 29 février devient 28 février les années non bissextiles. */
  function ajouterAnnees(s, n) {
    var d = parseDate(s); if (!d) return null;
    var y = d.getUTCFullYear() + n, m = d.getUTCMonth(), j = d.getUTCDate();
    var r = new Date(Date.UTC(y, m, j));
    if (r.getUTCMonth() !== m) r = new Date(Date.UTC(y, m + 1, 0));
    return isoDate(r);
  }
  function ageAnnees(s, ref) {
    var d = parseDate(s), r = parseDate(ref); if (!d || !r) return 0;
    var a = r.getUTCFullYear() - d.getUTCFullYear();
    if (isoDate(r).slice(5) < isoDate(d).slice(5)) a--;
    return Math.max(0, a);
  }
  function moisEntre(ref, cible) {
    var a = parseDate(ref), b = parseDate(cible); if (!a || !b) return 0;
    var m = (b.getUTCFullYear() - a.getUTCFullYear()) * 12 + (b.getUTCMonth() - a.getUTCMonth());
    if (b.getUTCDate() < a.getUTCDate()) m--;
    return Math.max(0, m);
  }

  /* ── Bilan fiscal du portefeuille ─────────────────────────── */
  /* e = { situation: 'seul'|'couple', tmi: %, comptesEtrangers: bool,
           enveloppes: [{ id, type: 'pea'|'av'|'cto'|'per'|'crypto'|'livret', nom, ouverture: 'AAAA-MM-JJ',
                          verse, valeur, moinsValues (cto), dividendes (cto, par an), versementAnnuel (per) }] }
     ref = date du jour 'AAAA-MM-JJ'. Hypothèse « tout vendre aujourd'hui » : retrait total, en une fois. */
  function bilanPortefeuille(e, P, ref) {
    var envs = e.enveloppes || [], tmiPct = pos(e.tmi), lignes = [], alertes = [], echeances = [];
    var A = P.assurance_vie;
    function gainDe(x) { return (Number(x.valeur) || 0) - (Number(x.verse) || 0); }
    function ligne(x, r, note) {
      var brut = pos(x.valeur);
      lignes.push({ id: x.id, type: x.type, nom: x.nom, valeur: brut, gain: arrondi(gainDe(x)), ir: r.ir, ps: r.ps, total: r.total, net: arrondi(brut - r.total), note: note || '' });
    }

    // PEA
    envs.filter(function (x) { return x.type === 'pea'; }).forEach(function (x) {
      var g = pos(gainDe(x)), age = ageAnnees(x.ouverture, ref);
      ligne(x, fiscalitePEA({ gain: g, ageAns: age }, P));
      var cinq = ajouterAnnees(x.ouverture, P.pea.duree_exoneration_ans);
      if (age < P.pea.duree_exoneration_ans && cinq) {
        echeances.push({ date: cinq, titre: (x.nom || 'PEA') + ' : 5 ans, fin de l\'impôt sur le revenu sur les gains' });
        alertes.push({ id: 'pea5-' + x.id, niveau: 'cout', impact: arrondi(g * P.pfu.taux_ir / 100), date: cinq, mois: moisEntre(ref, cinq), env: x.nom || 'PEA' });
      } else if (g > 0) {
        alertes.push({ id: 'pea-ok-' + x.id, niveau: 'gain', impact: arrondi(g * P.pfu.taux_ir / 100), env: x.nom || 'PEA' });
      }
      if (pos(x.verse) >= P.pea.plafond_versements * 0.9) alertes.push({ id: 'pea-plafond-' + x.id, niveau: 'info', impact: 0, reste: arrondi(Math.max(0, P.pea.plafond_versements - pos(x.verse))), env: x.nom || 'PEA' });
    });

    // Assurance vie : abattement et seuil de 150 000 € communs à tous les contrats
    var av = envs.filter(function (x) { return x.type === 'av'; });
    var versAV = av.reduce(function (s, x) { return s + pos(x.verse); }, 0);
    var av8 = av.filter(function (x) { return ageAnnees(x.ouverture, ref) >= A.duree_avantage_ans; });
    var gains8 = av8.reduce(function (s, x) { return s + pos(gainDe(x)); }, 0);
    var r8 = fiscaliteAV({ gain: gains8, ageAns: A.duree_avantage_ans, situation: e.situation, versements: versAV }, P);
    av.forEach(function (x) {
      var g = pos(gainDe(x)), age = ageAnnees(x.ouverture, ref);
      if (age >= A.duree_avantage_ans) {
        var part = gains8 > 0 ? g / gains8 : 0;
        ligne(x, resultat(r8.ir * part, g * P.prelevements_sociaux.taux_assurance_vie / 100), 'Abattement annuel réparti entre tes contrats de plus de 8 ans.');
      } else {
        ligne(x, fiscaliteAV({ gain: g, ageAns: age, situation: e.situation, versements: versAV }, P));
        var huit = ajouterAnnees(x.ouverture, A.duree_avantage_ans);
        if (huit) {
          echeances.push({ date: huit, titre: (x.nom || 'Assurance vie') + ' : 8 ans, abattement annuel sur les gains' });
          var maintenant = fiscaliteAV({ gain: g, ageAns: age, situation: e.situation, versements: versAV }, P).total;
          var apres = fiscaliteAV({ gain: g, ageAns: A.duree_avantage_ans, situation: e.situation, versements: versAV }, P).total;
          if (g > 0) alertes.push({ id: 'av8-' + x.id, niveau: 'cout', impact: arrondi(maintenant - apres), date: huit, mois: moisEntre(ref, huit), env: x.nom || 'Assurance vie' });
        }
      }
    });
    if (av8.length) {
      var abatt = e.situation === 'couple' ? A.abattement_couple : A.abattement_seul;
      alertes.push({ id: 'av-abattement', niveau: 'gain', impact: arrondi(Math.min(gains8, abatt) * A.taux_ir_apres_8_ans_sous_seuil / 100), abattement: abatt, gains: arrondi(gains8) });
    }

    // Compte titres
    var cto = envs.filter(function (x) { return x.type === 'cto'; });
    var pvCto = 0, mvTotal = 0, divTotal = 0, pvAvantMv = 0;
    cto.forEach(function (x) {
      var g = gainDe(x), imp = imputerMoinsValues(pos(g), x.moinsValues);
      pvCto += imp.baseImposable; pvAvantMv += pos(g); mvTotal += pos(x.moinsValues); divTotal += pos(x.dividendes);
      ligne(x, fiscaliteCTO({ gain: imp.baseImposable, option: 'pfu', nature: 'plus_value' }, P), pos(x.moinsValues) ? 'Moins values reportables déduites de la plus value.' : '');
    });
    if (mvTotal > 0) {
      var imputees = Math.min(mvTotal, pvAvantMv);
      alertes.push({ id: 'cto-mv', niveau: 'gain', impact: arrondi(imputees * P.pfu.taux_total / 100), mv: arrondi(mvTotal), restantes: arrondi(mvTotal - imputees) });
    }
    if (pvCto > 0 || divTotal > 0) {
      var pfu = arrondi((pvCto + divTotal) * P.pfu.taux_ir / 100);
      var bareme = arrondi((pvCto + divTotal * (1 - P.cto.abattement_dividendes_bareme / 100)) * tmiPct / 100);
      alertes.push({ id: 'option-bareme', niveau: bareme < pfu ? 'gain' : 'info', impact: arrondi(Math.abs(pfu - bareme)), pfu: pfu, bareme: bareme, mieux: bareme < pfu ? 'bareme' : 'pfu' });
    }
    if (pvCto > 0 && !envs.some(function (x) { return x.type === 'pea'; })) {
      alertes.push({ id: 'pea-absent', niveau: 'info', impact: arrondi(pvCto * P.pfu.taux_ir / 100) });
    }

    // Crypto : seuil de 305 € sur le total des ventes du foyer
    var cr = envs.filter(function (x) { return x.type === 'crypto'; });
    var cessions = cr.reduce(function (s, x) { return s + pos(x.valeur); }, 0);
    var pvCrypto = cr.reduce(function (s, x) { return s + gainDe(x); }, 0);
    var rCrypto = fiscaliteCrypto({ totalCessions: cessions, plusValue: pvCrypto }, P);
    var gainsPositifs = cr.reduce(function (s, x) { return s + pos(gainDe(x)); }, 0);
    cr.forEach(function (x) {
      var part = gainsPositifs > 0 ? pos(gainDe(x)) / gainsPositifs : 0;
      ligne(x, resultat(rCrypto.ir * part, rCrypto.ps * part), cessions <= P.crypto.seuil_cessions_exonerees ? 'Ventes totales sous le seuil d\'exonération.' : '');
    });
    if (cr.length && cessions > 0 && cessions <= P.crypto.seuil_cessions_exonerees) alertes.push({ id: 'crypto-305', niveau: 'info', impact: 0 });

    // Livrets (exonérés) et PER (pas de sortie simulée)
    envs.filter(function (x) { return x.type === 'livret'; }).forEach(function (x) { ligne(x, resultat(0, 0), 'Intérêts exonérés d\'impôt et de prélèvements sociaux.'); });
    envs.filter(function (x) { return x.type === 'per'; }).forEach(function (x) {
      var v = pos(x.versementAnnuel);
      alertes.push({ id: 'per-' + x.id, niveau: tmiPct > 0 ? 'gain' : 'info', impact: economiePER(v || 1000, tmiPct), versement: v || 1000, exemple: !v });
    });
    if (!envs.some(function (x) { return x.type === 'per'; }) && tmiPct >= 30) {
      alertes.push({ id: 'per-absent', niveau: 'info', impact: economiePER(1000, tmiPct), versement: 1000, exemple: true });
    }

    if (e.comptesEtrangers || cr.length) alertes.push({ id: 'comptes-etrangers', niveau: 'info', impact: 0 });

    var horsPER = lignes;
    var totaux = horsPER.reduce(function (t, l) { t.brut += l.valeur; t.ir += l.ir; t.ps += l.ps; t.total += l.total; return t; }, { brut: 0, ir: 0, ps: 0, total: 0 });
    Object.keys(totaux).forEach(function (k) { totaux[k] = arrondi(totaux[k]); });
    totaux.net = arrondi(totaux.brut - totaux.total);

    var ordre = { gain: 0, cout: 0, info: 1 };
    alertes.sort(function (a, b) { return (ordre[a.niveau] - ordre[b.niveau]) || (b.impact - a.impact); });
    echeances = echeances.filter(function (x) { return x.date > ref; }).sort(function (a, b) { return a.date < b.date ? -1 : 1; });
    return { lignes: lignes, totaux: totaux, alertes: alertes, echeances: echeances };
  }

  /* Fichier calendrier .ics (événements sur une journée entière). */
  function genererICS(evenements) {
    function d(s) { return s.replace(/-/g, ''); }
    function lendemain(s) { var x = parseDate(s); x.setUTCDate(x.getUTCDate() + 1); return isoDate(x); }
    function txt(s) { return String(s).replace(/[\\;,]/g, function (c) { return '\\' + c; }); }
    var lignes = ['BEGIN:VCALENDAR', 'VERSION:2.0', 'PRODID:-//Julien Invest//Bilan fiscal//FR', 'CALSCALE:GREGORIAN'];
    evenements.forEach(function (ev, i) {
      lignes.push('BEGIN:VEVENT', 'UID:ji-fisc-' + d(ev.date) + '-' + i + '@julieninvest.com', 'DTSTAMP:' + d(ev.date) + 'T000000Z',
        'DTSTART;VALUE=DATE:' + d(ev.date), 'DTEND;VALUE=DATE:' + d(lendemain(ev.date)), 'SUMMARY:' + txt(ev.titre),
        'DESCRIPTION:' + txt(ev.description || 'Rappel ajouté depuis le bilan fiscal de julieninvest.com'), 'END:VEVENT');
    });
    lignes.push('END:VCALENDAR');
    return lignes.join('\r\n');
  }

  /* ── Test de résidence fiscale (critères de l'article 4 B du CGI) ── */
  /* r = { foyer: 'france'|'etranger'|'partage', activite: 'france'|'etranger'|'aucune', interets: 'france'|'etranger'|'partage', convention: 'oui'|'non'|'inconnu' } */
  function testResidence(r) {
    var criteresFrance = ['foyer', 'activite', 'interets'].filter(function (k) { return r[k] === 'france'; }).length;
    var partages = ['foyer', 'interets'].filter(function (k) { return r[k] === 'partage'; }).length;
    if (criteresFrance >= 1) return { verdict: 'resident', criteres: criteresFrance, conventionDecisive: criteresFrance < 3 && r.convention !== 'non' };
    if (partages >= 1) return { verdict: 'a_verifier', criteres: 0 };
    return { verdict: 'non_resident', criteres: 0 };
  }

  return {
    chargerParams: chargerParams,
    ajouterAnnees: ajouterAnnees, ageAnnees: ageAnnees, moisEntre: moisEntre,
    bilanPortefeuille: bilanPortefeuille, genererICS: genererICS, testResidence: testResidence,
    impotBareme: impotBareme, tmi: tmi,
    fiscalitePEA: fiscalitePEA, fiscaliteCTO: fiscaliteCTO, imputerMoinsValues: imputerMoinsValues,
    fiscaliteAV: fiscaliteAV, fiscaliteCrypto: fiscaliteCrypto, economiePER: economiePER,
    amendeComptes: amendeComptes, analyserDeclarations: analyserDeclarations,
    arrondi: arrondi
  };
});
