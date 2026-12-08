# Moteur de recherche du site

La loupe en haut à droite (raccourci ⌘K ou Ctrl+K, ou la touche /) ouvre la recherche sur toutes les pages. La page `recherche.html?q=…` affiche tous les résultats et peut se partager en lien (par exemple `recherche.html?q=fiscalité`).

## À faire après chaque nouvelle page ou nouvel article

```
python3 scripts/build-search-index.py
node tests/search.test.js
```

Le script relit toutes les pages, les cartes de `parrainage.html` et les vidéos intégrées, puis écrit `data/search-index.json`. Il s'arrête si un lien des accès rapides n'existe plus.

## Régler les résultats

Tout se règle dans `data/search-curated.json` :
- `themes` : pour un groupe de mots (« pea », « fiscalite »…), les pages affichées en premier dans « Accès rapides », dans l'ordre ;
- `synonymes` : mots équivalents (« pfu » = « flat tax ») ;
- `extras` : entrées ajoutées à la main (ancres des simulateurs, ebook).

Écris les mots sans accent ni majuscule. Relance ensuite le script.

## Statistiques

Si le visiteur a accepté les cookies, chaque recherche est envoyée à Google Analytics (événement `search`), et les recherches sans résultat à part (`search_no_results`) : une bonne source d'idées d'articles.

## Après une modification de CSS ou de JavaScript

```
python3 scripts/bump-version.py
```

Le script change le numéro de version (`?v=AAAAMMJJ`) des fichiers CSS et JavaScript dans toutes les pages. Sans lui, un visiteur peut garder l'ancienne feuille de style en cache pendant quelques minutes, ce qui donne une loupe géante ou une fenêtre de recherche sans mise en forme.
