"""Essai : liste publique de la CIBC."""
import re, sys, os
sys.path.insert(0, os.path.dirname(__file__))
import banques as B
print('\n===== cibc')
S = 'https://economics.cibccm.com/'
h = B.doc(S).decode('utf8', 'replace'); rt = B.doc(S + re.search(r'runtime\.[^"]+\.js', h)[0]).decode(); mj = B.doc(S + re.search(r'main\.[^"]+\.js', h)[0]).decode('utf8', 'replace')
T = {'main': mj}
for a, b in re.findall(r'(\d{3}):"([0-9a-f]{16})"', rt)[:12]:
    T[a] = B.doc(f'{S}{a}.{b}.js').decode('utf8', 'replace')
for a, j in T.items():
    for m in re.finditer(r'(?:http|httpClient|_http)\.(?:get|post)\(', j): print(a, '>', j[max(0, m.start() - 130):m.end() + 190].replace('\n', ' '))
    print(a, 'chemins', sorted(set(re.findall(r'"(/[A-Za-z][A-Za-z/?=&]{2,50})"', j)))[:40])
