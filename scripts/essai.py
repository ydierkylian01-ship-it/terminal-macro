import sys, io, re, json, zipfile, urllib.parse; sys.path.insert(0, 'scripts')
import fetch as F
from datetime import date, timedelta
print('===== boe')
z = zipfile.ZipFile(io.BytesIO(F.get('https://www.bankofengland.co.uk/-/media/boe/files/statistics/yield-curves/latest-yield-curve-data.zip', 90, 2)))
for i in z.infolist(): print(i.filename, i.date_time, i.file_size)
n = next(n for n in z.namelist() if re.search(r'OIS.*\.xlsx$', n, re.I)); t = F.xlsx(z.read(n), r'fwd.*short')
print([(str(date(1899, 12, 30) + timedelta(days=int(r['A']))), len(r)) for r in t if r.get('A', 0) > 40000])
print('===== abs')
for u in ('https://data.api.abs.gov.au/rest/data/ABS,LF,1.0.0/M13.3.1599.20.AUS.M?startPeriod=2026-09&format=csvfile', 'https://api.data.abs.gov.au/'):
    try: print(u[:60], F.get(u, 40, 1)[:300])
    except Exception as e: print(u[:60], repr(e))
print('===== cal JPY')
ev = []
for a, b in (('2026-12-20', '2026-12-28'), ('2026-12-28', '2027-01-03')):
    ev += json.loads(F.get(f'https://biquote.io/api/calendar?from={a}T00:00:00Z&to={b}T00:00:00Z&countries=JP,AU,GB,EU&type=indicator&limit=500', 40, 2))
for x in ev: print(json.dumps(x)[:330]) if re.search('nemploy|CPI|Inflation', json.dumps(x)) else None
