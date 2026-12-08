#!/usr/bin/env python3
"""Change le numéro de version des fichiers CSS et JavaScript du site (?v=AAAAMMJJ).

À lancer après toute modification d'un fichier de css/ ou de js/ :
    python3 scripts/bump-version.py
Les navigateurs des visiteurs rechargent alors les nouveaux fichiers au lieu
de garder une ancienne version en cache (GitHub Pages les garde 10 minutes).
"""
import datetime, glob, os, re
os.chdir(os.path.dirname(os.path.dirname(os.path.abspath(__file__))))
v = datetime.date.today().strftime('%Y%m%d')
n = 0
for f in glob.glob('*.html') + glob.glob('guides/*.html') + glob.glob('brouillons/*.html'):
    s = open(f, encoding='utf-8').read()
    s2 = re.sub(r'((?:href|src)="(?:\.\./)?(?:css|js)/[a-z-]+\.(?:css|js))(?:\?v=\d+)?"', r'\1?v=' + v + '"', s)
    if s2 != s:
        open(f, 'w', encoding='utf-8').write(s2); n += 1
js = open('js/search.js', encoding='utf-8').read()
js = re.sub(r"var VERSION = '\d+';", "var VERSION = '" + v + "';", js)
open('js/search.js', 'w', encoding='utf-8').write(js)
print('Version', v, ':', n, 'pages mises à jour')
