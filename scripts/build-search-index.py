#!/usr/bin/env python3
"""Génère data/search-index.json, l'index du moteur de recherche du site.

À relancer après chaque ajout ou modification de page :
    python3 scripts/build-search-index.py

Sources : toutes les pages HTML publiques (racine et guides/), les cartes de
parrainage.html, les vidéos intégrées, et les réglages de data/search-curated.json.
"""
import glob, html, json, os, re, sys

RACINE = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
os.chdir(RACINE)

EXCLUS = {'404.html', 'dernier.html', 'merci.html', 'recherche.html'}
OUTILS = re.compile(r'^(calculateur|calculateur-frais|simulateur-.*|comparateur-.*|comparatif-.*|outil-.*|bilan-fiscal|audit|diagnostic|quiz|outils|fiscalite-expatrie)\.html$')

def texte(s):
    return re.sub(r'\s+', ' ', html.unescape(re.sub(r'<[^>]+>', ' ', s))).strip()

def court(s, n):
    s = s.strip()
    return s if len(s) <= n else s[:n].rsplit(' ', 1)[0] + '…'

def type_de(f):
    base = os.path.basename(f)
    if f.startswith('guides/'): return 'guide'
    if base.startswith('article-'): return 'article'
    if base.startswith('avis-') and base != 'avis-plateformes.html': return 'avis'
    if OUTILS.match(base): return 'outil'
    return 'page'

# Catégories des articles, lues sur les cartes du blog
blog = open('blog.html', encoding='utf-8').read()
categories = {}
for m in re.finditer(r'<article class="blog-card" data-category="([^"]+)"[\s\S]*?href="(article-[^"]+\.html)"', blog):
    categories.setdefault(m.group(2), html.unescape(m.group(1)))

items = []
pages = sorted(glob.glob('*.html') + glob.glob('guides/*.html'))
for f in pages:
    if os.path.basename(f) in EXCLUS or f.startswith('google'): continue
    s = open(f, encoding='utf-8').read()
    if re.search(r'<meta name="robots" content="[^"]*noindex', s) and f != 'mentions-legales.html': continue
    m = re.search(r'<title>(.*?)</title>', s, re.S)
    if not m: continue
    titre = texte(m.group(1)).replace(' | Julien Invest', '').strip()
    h1 = re.search(r'<h1[^>]*>([\s\S]*?)</h1>', s)
    if h1 and type_de(f) in ('article', 'guide', 'avis'):
        t1 = texte(h1.group(1).replace('<br>', ' '))
        if 15 < len(t1) < 110: titre = t1
    d = re.search(r'<meta name="description" content="(.*?)"', s, re.S)
    desc = court(html.unescape(d.group(1)) if d else '', 170)
    corps = s[s.find('<body'):]
    corps = re.sub(r'<(script|style|svg|nav|footer)[\s\S]*?</\1>', ' ', corps)
    h2 = ' · '.join(texte(x) for x in re.findall(r'<h[23][^>]*>([\s\S]*?)</h[23]>', corps))
    items.append({'t': titre, 'd': desc, 'u': f, 'y': type_de(f), 'c': categories.get(f, ''), 'k': court(h2, 600)})

    # Vidéo intégrée : une entrée dédiée
    v = re.search(r'ytimg\.com/vi/([A-Za-z0-9_-]{11})/', s)
    if v and 'id="article-video"' in s:
        items.append({'t': 'Vidéo : ' + titre, 'd': 'La vidéo qui accompagne cette page, à regarder directement sur le site.', 'u': f + '#article-video', 'y': 'video', 'c': categories.get(f, ''), 'k': ''})

# Codes de parrainage, carte par carte
p = open('parrainage.html', encoding='utf-8').read()
for m in re.finditer(r'<div class="p-card" id="(p-[a-z0-9-]+)">', p):
    bloc = p[m.end():m.end() + 2500]
    nom = re.search(r'<div class="p-card-name">\s*([^<\n]+?)\s*(?:<|\n)', bloc)
    if not nom: continue
    desc = re.search(r'<p class="p-card-desc">([\s\S]*?)</p>', bloc)
    bonus = re.search(r'<div class="p-card-bonus">([\s\S]*?)</div>', bloc)
    code = re.search(r'<span class="p-card-code">([^<]+)</span>', bloc)
    morceaux = [texte(bonus.group(1)) if bonus else '', ('Code : ' + code.group(1).strip()) if code else '']
    d = ' · '.join(x for x in morceaux if x) or (texte(desc.group(1)) if desc else '')
    items.append({'t': 'Code parrainage ' + nom.group(1).strip(), 'd': court(d, 170), 'u': 'parrainage.html#' + m.group(1), 'y': 'parrainage', 'c': '', 'k': court(texte(desc.group(1)) if desc else '', 300)})

cur = json.load(open('data/search-curated.json', encoding='utf-8'))
items += cur['extras']

# Contrôle : chaque lien des accès rapides doit exister
connus = {i['u'] for i in items}
erreurs = []
for th in cur['themes']:
    for l in th['liens']:
        if l not in connus and not os.path.exists(l.split('#')[0]):
            erreurs.append(l)
if erreurs:
    print('Liens introuvables dans search-curated.json :', erreurs)
    sys.exit(1)

sortie = {'maj': __import__('datetime').date.today().isoformat(), 'themes': cur['themes'], 'synonymes': cur['synonymes'], 'items': items}
with open('data/search-index.json', 'w', encoding='utf-8') as fh:
    json.dump(sortie, fh, ensure_ascii=False, separators=(',', ':'))
compte = {}
for i in items: compte[i['y']] = compte.get(i['y'], 0) + 1
print('Index écrit :', len(items), 'entrées', compte, round(os.path.getsize('data/search-index.json') / 1024), 'Ko')
