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
t('BMO, janvier 2026', lambda: B.bmo('https://nesbittburns.bmo.com/delegate/services/file/786903/content')); t('BMO', B.bmo)
t('CIBC', B.cibc)
print('\n===== CIBC FX Outlook')
import json, re, urllib.parse
L = json.loads(B.doc('https://economics.cibccm.com/api/search?title=' + urllib.parse.quote('Monthly FX Outlook'))); L = [x for y in L for x in (y if isinstance(y, list) else [y])]
L = sorted((x for x in L if 'FX' in (x.get('ReportType') or '')), key=lambda x: x['PublishedDate'])[::-1]
print([(x['PublishedDate'][:10], x['ReportType'], x['Title']) for x in L][:8])
T = B.pdf(f"https://economics.cibccm.com/cds?id={L[0]['PublicationId']}&flag=E")
print('\n'.join(f'{i}| {re.sub(" {3,}", "   ", z)[:190]}' for i, z in enumerate(T) if re.search(r'[A-Z]{3} ?[/-]? ?[A-Z]{3}.*\d\.?\d* .*\d|Q[1-4]|Spot|Mar.*Jun', z))[:4500])
