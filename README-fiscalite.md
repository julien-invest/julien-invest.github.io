# Module Fiscalité : mise à jour annuelle

Tous les taux, plafonds et dates du module sont dans un seul fichier : `data/fiscalite-params.json`. Le simulateur fiscal (`calculateur.html#fiscalite`), l'outil « Mes déclarations » (`outil-declaration-comptes-etrangers.html`), le « Bilan fiscal » (`bilan-fiscal.html`), le test de résidence (`fiscalite-expatrie.html`) et le hub (`fiscalite.html`) le lisent tous, via le moteur `js/fiscalite-engine.js`.

## Procédure (chaque année, entre la loi de finances de décembre et l'ouverture de la déclaration en avril)

1. **Barème** : remplace `bareme_ir.tranches` par le barème publié dans la nouvelle loi de finances, et mets à jour `revenus` / `declaration`.
2. **Taux et plafonds** : vérifie `pfu`, `prelevements_sociaux`, `assurance_vie`, `pea`, `per` (plafond épargne retraite de l'année), `crypto` et `comptes_etrangers` sur les sources indiquées dans chaque bloc (champ `source`).
3. **Calendrier** : renseigne les dates de `calendrier` dès que impots.gouv.fr les publie (remplace les `a_confirmer`).
4. **Date** : mets à jour `regles_a_jour_le` et `regles_a_jour_le_texte` (affichées sur chaque outil) et les champs `verifie_le`.
5. **Tests** : lance `node tests/fiscalite-engine.test.js`. Si un taux a changé, recalcule à la main les résultats attendus concernés dans le fichier de test avant de le relancer. Tous les cas doivent passer.

## Plateformes

`data/plateformes-etrangeres.json` liste les plateformes de l'outil. Une raison sociale et une adresse ne s'affichent aux visiteurs que si `entite.statut` vaut `"verifie"`. Pour en valider une : lis les mentions légales sur le site officiel de la plateforme, corrige les champs si besoin, passe le statut à `"verifie"` et indique l'URL dans `source`.

## Capture d'email

Les formulaires du module (hub, Mes déclarations, Bilan fiscal, liste d'attente du guide) envoient l'email à Formspree, comme le quiz, avec un champ `source` (`fiscalite-hub`, `fiscalite-checklist`, `fiscalite-bilan`, `guide-fiscalite`). Le code est dans `js/fiscalite-email.js`. Pour passer à Systeme.io, remplace le bloc `.fx-email-form` par le script d'intégration du formulaire Systeme.io.

## Guide payant

Dans `guide-declaration-investisseur.html`, passe `GUIDE_DISPONIBLE` à `true` et renseigne `GUIDE_URL` (page de vente Systeme.io) le jour de la sortie : le bouton d'achat remplace la liste d'attente.

## Brouillons

`brouillons/` contient les articles à valider (balise `noindex`, absents du blog et du sitemap). Pour publier : déplacer le fichier à la racine, retirer les `../` des liens et le bandeau « Brouillon », passer la balise robots à `index, follow`, puis l'ajouter à `blog.html` et au sitemap.
