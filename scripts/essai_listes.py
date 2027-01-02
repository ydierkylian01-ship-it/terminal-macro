import sys; sys.path.insert(0, 'scripts')
import banques as B
print('\n===== final'); r = B.banques({}); print(r['panne'])
for x in r['banks']: print(x['b'], x['at'], len(x['q']), {p: v.get('27Q4') or v.get('27Q1') for p, v in x['q'].items()})
print({b: [h['at'] for h in H] for b, H in r['hist'].items()})
