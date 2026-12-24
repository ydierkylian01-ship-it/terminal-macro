"""Lancé une seule fois : extrait des archives Forex Factory (jeu de données public Hugging Face, licence MIT)
les 36 derniers écarts |publié - attendu| de chaque statistique."""
import csv, io, json, re, urllib.request
from collections import defaultdict
URL = 'https://huggingface.co/datasets/Ehsanrs2/Forex_Factory_Calendar/resolve/main/forex_factory_cache.csv'
K = {'K': 1e3, 'M': 1e6, 'B': 1e9, 'T': 1e12}


def num(t):
    m = re.match(r'<?(-?[\d.]+)([%KMBT]?)$', (t or '').replace(',', '').strip())
    return float(m[1]) * K.get(m[2], 1) if m else None


d = defaultdict(list)
b = urllib.request.urlopen(urllib.request.Request(URL, headers={'User-Agent': 'terminal-macro/1.0'}), timeout=180).read()
for r in csv.DictReader(io.StringIO(b.decode('utf-8-sig'))):
    a, f = num(r['Actual']), num(r['Forecast'])
    if r['Currency'] in ('USD', 'EUR', 'GBP', 'JPY', 'CHF', 'CAD', 'AUD', 'NZD') and r['DateTime'] >= '2021-06' and a is not None and f is not None:
        d[r['Currency'] + '|' + r['Event']].append((r['DateTime'][:10], float(f'{abs(a - f):.6g}')))
out = {k: [x for _, x in sorted(v)[-36:]] for k, v in sorted(d.items()) if len(v) >= 6}
json.dump(out, open('sauvegarde/ff_history.json', 'w'), separators=(',', ':'), ensure_ascii=False)
print(len(out))
