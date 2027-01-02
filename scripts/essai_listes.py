"""Essai : trouver la dernière édition depuis les pages publiques des banques."""
import re, urllib.parse, sys, os
sys.path.insert(0, os.path.dirname(__file__))
import banques as B
h = B.doc('https://economics.cibccm.com/').decode('utf8', 'replace')
print('\n===== cibc'); print(B.txt(re.sub(r'<(script|style).*?</\1>', '', h, flags=re.S))[:600]); print(re.findall(r'<base[^>]*>', h))
print('ROBOTS', B.lire('https://economics.cibccm.com/robots.txt').decode('utf8', 'replace')[:500])
m = re.search(r'src="(main\.[^"]+\.js)"', h)[1]
j = B.doc('https://economics.cibccm.com/' + m).decode('utf8', 'replace'); print(len(j))
print('urls', sorted(set(re.findall(r'["`\'](https?://[^"`\'\s]{5,150})["`\']', j)))[:40])
for x in sorted(set(re.findall(r'.{90}(?:\.get\(|\.post\(|apiUrl|baseUrl|/cds|/api/|Url:).{160}', j)))[:45]: print('  >', x)
print('===== robots nesbitt'); print(B.lire('https://nesbittburns.bmo.com/robots.txt').decode('utf8', 'replace')[:600])
