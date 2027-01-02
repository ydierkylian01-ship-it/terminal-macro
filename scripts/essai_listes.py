"""Essai : liste publique de la CIBC."""
import re, sys, os
sys.path.insert(0, os.path.dirname(__file__))
import banques as B
print('\n===== cibc')
h = B.doc('https://economics.cibccm.com/').decode('utf8', 'replace')
J = {n: B.doc('https://economics.cibccm.com/' + n).decode('utf8', 'replace') for n in re.findall(r'src="((?:main|runtime)\.[^"]+\.js)"', h)}
r = next(v for k, v in J.items() if k.startswith('runtime')); print(r[:1500])
for n, j in J.items():
    for m in re.finditer(r'api_Url|report_Url|apiUrl', j): print(n[:8], '>', re.sub(r'\s+', ' ', j[max(0, m.start() - 160):m.end() + 260]))
    print('routes', re.findall(r'path:"([^"]{2,60})"', j)[:40])
