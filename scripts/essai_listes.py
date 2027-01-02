"""Essai : listes publiques de la CIBC."""
import re, sys, os, json
sys.path.insert(0, os.path.dirname(__file__))
import banques as B
S = 'https://economics.cibccm.com/api'
for p in ('/home/fx', '/ficc/publications', '/home/forecastReport?type=FX', '/search?title=forecast'):
    try: r = B.doc(S + p).decode('utf8', 'replace')
    except Exception as e: print('\n=====', p, repr(e)); continue
    print('\n=====', p, len(r)); 
    try: d = json.loads(r)
    except ValueError: print(r[:300]); continue
    L = d if isinstance(d, list) else [d]; L = [x for y in L for x in (y if isinstance(y, list) else [y])]
    print(len(L), json.dumps(L[:1])[:900])
    for x in L[:45]: print('  ', json.dumps({k: v for k, v in x.items() if v and len(str(v)) < 90} if isinstance(x, dict) else x)[:420])
