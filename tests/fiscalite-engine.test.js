/* Tests chiffrés du moteur fiscal. Lancer : node tests/fiscalite-engine.test.js
   Chaque résultat attendu est calculé à la main (détail dans la colonne « calcul »).
   Les attendus supposent les taux 2026 de data/fiscalite-params.json : si les taux
   changent, recalculer les attendus avant de relancer. */
const path = require('path');
const F = require(path.join(__dirname, '..', 'js', 'fiscalite-engine.js'));
const P = require(path.join(__dirname, '..', 'data', 'fiscalite-params.json'));
const PL = require(path.join(__dirname, '..', 'data', 'plateformes-etrangeres.json')).plateformes;
const REF = '2026-11-23';
let n = 0;
const bilan = (envs, tmi = 30, situation = 'seul') => F.bilanPortefeuille({ situation, tmi, enveloppes: envs.map(e => Object.assign({ id: 'e' + (n++), nom: e.type }, e)) }, P, REF);

const cas = [
  ['PEA 3 ans, gain 10 000 €', () => F.fiscalitePEA({ gain: 10000, ageAns: 3 }, P).total, 3140, '10 000 × 31,4 %'],
  ['PEA 6 ans, gain 10 000 €', () => F.fiscalitePEA({ gain: 10000, ageAns: 6 }, P).total, 1860, '10 000 × 18,6 % (prélèvements sociaux seuls)'],
  ['PEA 6 ans, impôt sur le revenu', () => F.fiscalitePEA({ gain: 10000, ageAns: 6 }, P).ir, 0, 'exonéré après 5 ans'],
  ['CTO flat tax, plus value 10 000 €', () => F.fiscaliteCTO({ gain: 10000, option: 'pfu', nature: 'plus_value' }, P).total, 3140, '10 000 × 31,4 %'],
  ['CTO barème TMI 11 %, plus value 10 000 €', () => F.fiscaliteCTO({ gain: 10000, option: 'bareme', tmi: 11, nature: 'plus_value' }, P).total, 2960, '1 100 + 1 860'],
  ['CTO barème TMI 30 %, plus value 10 000 €', () => F.fiscaliteCTO({ gain: 10000, option: 'bareme', tmi: 30, nature: 'plus_value' }, P).total, 4860, '3 000 + 1 860'],
  ['CTO barème TMI 0 %, dividendes 1 000 €', () => F.fiscaliteCTO({ gain: 1000, option: 'bareme', tmi: 0, nature: 'dividendes' }, P).total, 186, '0 + 186'],
  ['CTO barème TMI 11 %, dividendes 1 000 €', () => F.fiscaliteCTO({ gain: 1000, option: 'bareme', tmi: 11, nature: 'dividendes' }, P).total, 252, '600 × 11 % = 66, + 186'],
  ['CTO barème TMI 30 %, dividendes 1 000 €', () => F.fiscaliteCTO({ gain: 1000, option: 'bareme', tmi: 30, nature: 'dividendes' }, P).total, 366, '600 × 30 % = 180, + 186'],
  ['CTO flat tax, dividendes 1 000 €', () => F.fiscaliteCTO({ gain: 1000, option: 'pfu', nature: 'dividendes' }, P).total, 314, '1 000 × 31,4 %'],
  ['CTO moins values : PV 5 000, MV 2 000', () => F.imputerMoinsValues(5000, 2000).baseImposable, 3000, '5 000 − 2 000'],
  ['CTO moins values : PV 5 000, MV 7 000, report restant', () => F.imputerMoinsValues(5000, 7000).moinsValuesRestantes, 2000, '7 000 − 5 000'],
  ['AV 5 ans, gain 10 000 €', () => F.fiscaliteAV({ gain: 10000, ageAns: 5, situation: 'seul', versements: 50000 }, P).total, 3000, '12,8 % + 17,2 %'],
  ['AV 10 ans seul, gain 3 000 €', () => F.fiscaliteAV({ gain: 3000, ageAns: 10, situation: 'seul', versements: 50000 }, P).total, 516, 'sous l\'abattement : 3 000 × 17,2 %'],
  ['AV 10 ans seul, gain 10 000 €', () => F.fiscaliteAV({ gain: 10000, ageAns: 10, situation: 'seul', versements: 100000 }, P).total, 2125, '5 400 × 7,5 % = 405, + 1 720'],
  ['AV 10 ans couple, gain 10 000 €', () => F.fiscaliteAV({ gain: 10000, ageAns: 10, situation: 'couple', versements: 100000 }, P).total, 1780, '800 × 7,5 % = 60, + 1 720'],
  ['AV 10 ans seul, gain 10 000 €, versements 300 000 €', () => F.fiscaliteAV({ gain: 10000, ageAns: 10, situation: 'seul', versements: 300000 }, P).total, 2268.1, '5 400 × (½ × 7,5 % + ½ × 12,8 %) = 548,10, + 1 720'],
  ['Crypto : cessions 300 €, plus value 100 €', () => F.fiscaliteCrypto({ totalCessions: 300, plusValue: 100 }, P).total, 0, 'cessions ≤ 305 €'],
  ['Crypto : cessions 2 000 €, plus value 500 €', () => F.fiscaliteCrypto({ totalCessions: 2000, plusValue: 500 }, P).total, 157, '500 × 31,4 %'],
  ['Crypto : cessions 2 000 €, moins value 300 €', () => F.fiscaliteCrypto({ totalCessions: 2000, plusValue: -300 }, P).total, 0, 'pas d\'impôt sur une moins value'],
  ['Barème : 30 000 €, 1 part', () => F.impotBareme(30000, 1, P), 2103.99, '17 979 × 11 % + 421 × 30 %'],
  ['TMI : 30 000 €, 1 part', () => F.tmi(30000, 1, P), 30, ''],
  ['Barème : 30 000 €, 2 parts', () => F.impotBareme(30000, 2, P), 748, '(15 000 − 11 600) × 11 % × 2'],
  ['TMI : 30 000 €, 2 parts', () => F.tmi(30000, 2, P), 11, ''],
  ['Barème : 10 000 €, 1 part', () => F.impotBareme(10000, 1, P), 0, 'sous la première tranche'],
  ['PER : 1 000 € à TMI 30 %', () => F.economiePER(1000, 30), 300, '1 000 × 30 %'],
  ['PER : 1 000 € à TMI 0 %', () => F.economiePER(1000, 0), 0, 'aucun avantage à l\'entrée'],
  ['Amende : 2 comptes bancaires + 1 crypto', () => F.amendeComptes([{ type: 'bancaire' }, { type: 'bancaire' }, { type: 'actifs_numeriques' }], P), 3750, '1 500 × 2 + 750'],
  ['Amende : 1 crypto au delà de 50 000 €', () => F.amendeComptes([{ type: 'actifs_numeriques', valeurElevee: true }], P), 1500, ''],
  ['Déclarations : TR (IBAN DE) + Coinbase + BoursoBank, ventes crypto', () => {
    const r = F.analyserDeclarations({ selection: [{ id: 'trade-republic', ibanFR: false }, { id: 'coinbase' }, { id: 'boursobank' }], activites: { cryptoCessions: true }, dejaDeclare: 'oui' }, PL, P);
    return r.formulaires.map(f => f.code).join(',') + '|' + r.aDeclarer.length + '|' + r.francais.length;
  }, '3916,2086|2|1', '2 comptes étrangers, 1 français'],
  ['Déclarations : TR avec IBAN FR seul', () => {
    const r = F.analyserDeclarations({ selection: [{ id: 'trade-republic', ibanFR: true }], activites: {}, dejaDeclare: 'oui' }, PL, P);
    return r.aDeclarer.length + '|' + r.aVerifier.length;
  }, '0|1', 'IBAN FR : à vérifier, pas déclaré d\'office'],
  ['Déclarations : DEGIRO + Binance jamais déclarés', () => {
    const r = F.analyserDeclarations({ selection: [{ id: 'degiro' }, { id: 'binance' }], activites: { ventesTitres: true, revenusEtrangers: true }, dejaDeclare: 'non' }, PL, P);
    return r.formulaires.map(f => f.code).join(',') + '|' + r.risque.parAn;
  }, '3916,2074,2047|2250', '1 500 + 750 par an'],
  ['Dates : 5 ans après un 29 février', () => F.ajouterAnnees('2024-02-29', 5), '2029-02-28', 'année non bissextile'],
  ['Dates : âge d\'un plan ouvert le 15/01/2023 au 23/11/2026', () => F.ageAnnees('2023-01-15', REF), 3, ''],
  ['Bilan : PEA de 3 ans, gain 5 000 €', () => bilan([{ type: 'pea', ouverture: '2023-01-15', verse: 10000, valeur: 15000 }]).totaux.total, 1570, '5 000 × 31,4 %'],
  ['Bilan : alerte PEA, date des 5 ans et surcoût', () => { const a = bilan([{ type: 'pea', ouverture: '2023-01-15', verse: 10000, valeur: 15000 }]).alertes[0]; return a.date + '|' + a.impact; }, '2028-01-15|640', '5 000 × 12,8 %'],
  ['Bilan : PEA de plus de 5 ans, gain 5 000 €', () => bilan([{ type: 'pea', ouverture: '2020-01-01', verse: 10000, valeur: 15000 }]).totaux.total, 930, '5 000 × 18,6 %'],
  ['Bilan : 2 assurances vie de plus de 8 ans, abattement commun', () => bilan([{ type: 'av', ouverture: '2015-01-01', verse: 50000, valeur: 53000 }, { type: 'av', ouverture: '2016-01-01', verse: 50000, valeur: 54000 }]).totaux.total, 1384, '(7 000 − 4 600) × 7,5 % = 180, + 7 000 × 17,2 % = 1 204'],
  ['Bilan : AV de 5 ans, gain évité en attendant 8 ans', () => bilan([{ id: 'a', type: 'av', ouverture: '2021-06-01', verse: 50000, valeur: 60000 }]).alertes.find(a => a.id === 'av8-a').impact, 875, '3 000 − 2 125'],
  ['Bilan : cryptos, ventes totales 270 €', () => bilan([{ type: 'crypto', verse: 100, valeur: 150 }, { type: 'crypto', verse: 100, valeur: 120 }]).totaux.total, 0, 'sous 305 €'],
  ['Bilan : crypto 1 000 € devenus 1 500 €', () => bilan([{ type: 'crypto', verse: 1000, valeur: 1500 }]).totaux.total, 157, '500 × 31,4 %'],
  ['Bilan : CTO, PV 2 000 € et MV reportables 500 €', () => bilan([{ type: 'cto', verse: 10000, valeur: 12000, moinsValues: 500 }]).totaux.total, 471, '1 500 × 31,4 %'],
  ['Bilan : barème à TMI 11 %, dividendes 1 000 €', () => { const a = bilan([{ type: 'cto', verse: 1000, valeur: 1000, dividendes: 1000 }], 11).alertes.find(a => a.id === 'option-bareme'); return a.mieux + '|' + a.impact; }, 'bareme|62', '128 − 66'],
  ['Bilan : barème à TMI 30 %, dividendes 1 000 €', () => { const a = bilan([{ type: 'cto', verse: 1000, valeur: 1000, dividendes: 1000 }], 30).alertes.find(a => a.id === 'option-bareme'); return a.mieux + '|' + a.impact; }, 'pfu|52', '180 − 128'],
  ['Bilan : PER 2 000 €/an à TMI 30 %', () => bilan([{ id: 'p', type: 'per', versementAnnuel: 2000 }], 30).alertes.find(a => a.id === 'per-p').impact, 600, '2 000 × 30 %'],
  ['Bilan : net = brut − fiscalité', () => { const t = bilan([{ type: 'pea', ouverture: '2020-01-01', verse: 10000, valeur: 15000 }, { type: 'cto', verse: 5000, valeur: 6000 }, { type: 'livret', verse: 3000, valeur: 3000 }]).totaux; return t.brut + '|' + t.total + '|' + t.net; }, '24000|1244|22756', '930 + 314'],
  ['Bilan : alertes triées par impact', () => { const a = bilan([{ type: 'pea', ouverture: '2023-01-15', verse: 10000, valeur: 15000 }, { type: 'cto', verse: 5000, valeur: 6000 }]).alertes; return a[0].id.slice(0, 4) + '|' + (a[0].impact >= a[1].impact); }, 'pea5|true', ''],
  ['Résidence : foyer en France', () => F.testResidence({ foyer: 'france', activite: 'etranger', interets: 'etranger', convention: 'oui' }).verdict, 'resident', 'un critère suffit'],
  ['Résidence : tout à l\'étranger', () => F.testResidence({ foyer: 'etranger', activite: 'etranger', interets: 'etranger', convention: 'oui' }).verdict, 'non_resident', ''],
  ['Résidence : intérêts partagés', () => F.testResidence({ foyer: 'etranger', activite: 'aucune', interets: 'partage', convention: 'inconnu' }).verdict, 'a_verifier', ''],
  ['Déclarations : Ledger seul', () => {
    const r = F.analyserDeclarations({ selection: [{ id: 'ledger' }], activites: {}, dejaDeclare: 'oui' }, PL, P);
    return r.formulaires.length + '|' + r.portefeuilles.length;
  }, '0|1', 'portefeuille personnel : pas de 3916']
];

let ok = 0;
const lignes = cas.map(([nom, fn, attendu, calcul]) => {
  let obtenu; try { obtenu = fn(); } catch (e) { obtenu = 'ERREUR ' + e.message; }
  const passe = typeof attendu === 'number' ? Math.abs(obtenu - attendu) < 0.01 : obtenu === attendu;
  if (passe) ok++;
  return { nom, attendu, obtenu, passe, calcul };
});
lignes.forEach(l => console.log(`${l.passe ? 'OK ' : 'ÉCHEC'} | ${l.nom} | attendu ${l.attendu} | obtenu ${l.obtenu}${l.calcul ? ' | ' + l.calcul : ''}`));
console.log(`\n${ok}/${cas.length} cas réussis`);
process.exit(ok === cas.length ? 0 : 1);
