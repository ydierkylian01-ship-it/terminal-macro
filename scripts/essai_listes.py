"""Essai : liste publique de la CIBC."""
import re, sys, os
sys.path.insert(0, os.path.dirname(__file__))
import banques as B
print('\n===== cibc')
S = 'https://economics.cibccm.com/'
h = B.doc(S).decode('utf8', 'replace'); rt = B.doc(S + re.search(r'runtime\.[^"]+\.js', h)[0]).decode(); mj = B.doc(S + re.search(r'main\.[^"]+\.js', h)[0]).decode('utf8', 'replace')
print('env', B.doc(S + 'assets/config/env.json').decode()[:900])
for m in re.finditer(r'this\.api_url\s*\+\s*"[^"]+"', mj): print('main >', mj[max(0, m.start() - 200):m.end() + 160].replace('\n', ' '))
for a, b in re.findall(r'(\d{3}):"([0-9a-f]{16})"', rt)[:12]:
    try: j = B.doc(f'{S}{a}.{b}.js').decode('utf8', 'replace')
    except Exception as e: print(a, repr(e)); continue
    for m in re.finditer(r'api_url\s*\+\s*"[^"]+"|api_Url\s*\+\s*"[^"]+"', j): print(a, '>', j[max(0, m.start() - 170):m.end() + 130].replace('\n', ' '))
