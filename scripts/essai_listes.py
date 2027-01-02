"""Essai : les éditions sont trouvées toutes seules, y compris à des dates passées."""
import os, sys
from datetime import date
sys.path.insert(0, os.path.dirname(__file__))
import banques as B
W = {'u': 'x', 'at': '2026-11-27'}; K = {'u': 'x', 'at': '2026-11-19'}
def t(n, f):
    print('\n=====', n)
    try:
        x = f(); print(x['b'], x['at'], x['u'][-70:])
        for p, v in x['q'].items(): print('   ', p, v)
    except Exception as e: print('ERREUR', repr(e))
t('Scotia, dernière', B.scotia); t('Scotia, janvier 2026', lambda: B.scotia('https://www.scotiabank.com/content/dam/scotiabank/sub-brands/scotiabank-economics/english/documents/forecast-tables/forecast20260115.pdf'))
t('BMO, dernière', B.bmo); t('BMO, janvier 2026', lambda: B.bmo('https://nesbittburns.bmo.com/delegate/services/file/786903/content'))
t('CIBC', B.cibc)
t('Westpac vu le 9/12', lambda: B.westpac(W, date(2026, 12, 9))); t('Westpac vu le 16/12', lambda: B.westpac(W, date(2026, 12, 16)))
t('Danske vu le 21/12', lambda: B.danske(K, date(2026, 12, 21)))
