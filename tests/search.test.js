/* Tests du moteur de recherche. Lancer : node tests/search.test.js
   (régénérer l'index avant si des pages ont changé : python3 scripts/build-search-index.py) */
const path = require('path');
const S = require(path.join(__dirname, '..', 'js', 'search.js'));
const index = require(path.join(__dirname, '..', 'data', 'search-index.json'));

const urls = q => { const r = S.chercher(index, q); return r.rapides.concat(r.resultats).map(i => i.u); };
const rapides = q => S.chercher(index, q).rapides.map(i => i.u);
const top = (q, n) => urls(q).slice(0, n);

const cas = [
  ['« fortuneo » trouve l\'avis et le code', () => ['avis-fortuneo.html', 'parrainage.html#p-fortuneo'].every(u => top('fortuneo', 4).includes(u))],
  ['« fortunéo » avec accent', () => top('fortunéo', 4).includes('avis-fortuneo.html')],
  ['« Fortuneo Vie » met l\'avis Fortuneo Vie en premier', () => top('Fortuneo Vie', 1)[0] === 'avis-fortuneo-vie.html'],
  ['« PEA » : accès rapides dans l\'ordre choisi', () => rapides('PEA')[0] === 'guides/guide-pea.html' && rapides('PEA').includes('calculateur.html#fiscalite')],
  ['« fiscalité » : la page fiscalité en premier', () => rapides('fiscalité')[0] === 'fiscalite.html'],
  ['« flat tax » renvoie vers la fiscalité', () => rapides('flat tax').includes('fiscalite.html')],
  ['« pfu » (synonyme de flat tax)', () => urls('pfu').includes('article-fiscalite-investissement.html')],
  ['« assurance-vie » et « assurance vie » donnent la même chose', () => JSON.stringify(top('assurance-vie', 5)) === JSON.stringify(top('assurance vie', 5))],
  ['« trade republic » : avis et code', () => ['avis-trade-republic.html', 'parrainage.html#p-trade-republic'].every(u => top('trade republic', 5).includes(u))],
  ['« boursorama » trouve BoursoBank', () => top('boursorama', 6).includes('avis-boursobank.html')],
  ['faute de frappe « fiscalitee » : la page fiscalité en premier', () => rapides('fiscalitee')[0] === 'fiscalite.html'],
  ['« livret a » : accès rapides livrets', () => rapides('livret a')[0] === 'article-livret-a-lep-ldds.html'],
  ['« 3916 » : l\'outil des déclarations', () => rapides('3916')[0] === 'outil-declaration-comptes-etrangers.html'],
  ['« bitcoin » : guide crypto et article', () => urls('bitcoin').includes('article-bitcoin-2026.html')],
  ['« vidéo pea » trouve une vidéo', () => S.chercher(index, 'vidéo pea').resultats.some(i => i.y === 'video')],
  ['« comment investir 100 euros par mois »', () => top('comment investir 100 euros par mois', 3).includes('article-investir-100-euros-mois.html')],
  ['« simulateur crédit immobilier »', () => top('simulateur crédit immobilier', 3).includes('simulateur-credit-immobilier.html')],
  ['requête vide', () => S.chercher(index, '   ').total === 0],
  ['mot inconnu « xyzqwk »', () => S.chercher(index, 'xyzqwk').total === 0]
];

let ok = 0;
cas.forEach(([nom, fn]) => {
  let r; try { r = fn(); } catch (e) { r = false; console.log(e); }
  if (r) ok++;
  console.log((r ? 'OK   ' : 'ÉCHEC') + ' | ' + nom);
});
console.log(`\n${ok}/${cas.length} cas réussis`);
process.exit(ok === cas.length ? 0 : 1);
