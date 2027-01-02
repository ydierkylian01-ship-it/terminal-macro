"""Essai : trouver la dernière édition depuis les pages publiques des banques."""
import re, sys, os
sys.path.insert(0, os.path.dirname(__file__))
import banques as B
print('\n===== cibc')
h = B.doc('https://economics.cibccm.com/').decode('utf8', 'replace')
m = re.search(r'src="(main\.[^"]+\.js)"', h)[1]
j = B.doc('https://economics.cibccm.com/' + m).decode('utf8', 'replace'); print(len(j))
print('urls', sorted(set(re.findall(r'["`\'](https?://[^"`\'\s]{5,150})["`\']', j)))[:40])
for x in sorted(set(re.findall(r'.{90}(?:\.get\(|\.post\(|apiUrl|baseUrl|/cds|/api/|Url:).{160}', j)))[:45]: print('  >', x)
for u in ('https://nesbittburns.bmo.com/publications', 'https://nesbittburns.bmo.com/', 'https://nesbittburns.bmo.com/Prabhjit.Boparai/publications'):
    print('\n===== ', u)
    try: h = B.doc(u).decode('utf8', 'replace')
    except Exception as e: print('ERREUR', repr(e)); continue
    print(len(h), B.txt((re.findall(r'<title.*?</title>', h, re.S) or [''])[0])[:100])
    for m in re.finditer(r'Rates Scenario', h): print('  ..', re.sub(r'\s+', ' ', h[max(0, m.start() - 420):m.end() + 60]))
    print([x for x in re.findall(r'href="([^"]+)"', h) if 'ublication' in x or 'delegate' in x][:20])
