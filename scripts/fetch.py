"""Récupère les données publiques du terminal et écrit site/data/*.json.
Chaque bloc est indépendant : si une source tombe, la dernière version en ligne est gardée."""
import csv, io, json, os, re, sys, time, urllib.parse, urllib.request, zipfile
from collections import defaultdict
from datetime import date, datetime, timedelta, timezone

OUT = 'site/data'
SITE = os.environ.get('SITE_URL', '')
UA = {'User-Agent': 'terminal-macro/1.0 (+https://github.com/ydierkylian01-ship-it/terminal-macro)', 'Accept': '*/*'}
CCY = {'USD': ('US', 'USA'), 'EUR': ('XM', 'EA20'), 'GBP': ('GB', 'GBR'), 'JPY': ('JP', 'JPN'), 'CHF': ('CH', 'CHE'),
       'CAD': ('CA', 'CAN'), 'AUD': ('AU', 'AUS'), 'NZD': ('NZ', 'NZL')}
BIS = {v[0]: k for k, v in CCY.items()}
OECD = {v[1]: k for k, v in CCY.items()} | {'EA': 'EUR', 'EA21': 'EUR'}
TODAY = datetime.now(timezone.utc).date()


def get(url, timeout=90, tries=3):
    for i in range(tries):
        try:
            return urllib.request.urlopen(urllib.request.Request(url, headers=UA), timeout=timeout).read()
        except Exception:
            if i == tries - 1:
                raise
            time.sleep(4 * (i + 1))


def rows(b):
    return csv.DictReader(io.StringIO(b.decode('utf-8-sig')))


def bis(flow):
    z = zipfile.ZipFile(io.BytesIO(get(f'https://data.bis.org/static/bulk/{flow}_csv_flat.zip', 180)))
    r = csv.reader(io.TextIOWrapper(z.open(z.namelist()[0]), 'utf-8'))
    head = [h.split(':')[0] for h in next(r)]
    ix = {h: i for i, h in enumerate(head)}
    for x in r:
        yield {k: x[ix[k]].split(':')[0] for k in ('FREQ', 'REF_AREA', 'TIME_PERIOD', 'OBS_VALUE', 'UNIT_MEASURE')}


def fx():
    since = TODAY - timedelta(days=400)
    d = json.loads(get(f'https://api.frankfurter.dev/v1/{since}..?base=USD&symbols=' + ','.join(c for c in CCY if c != 'USD')))
    days = sorted(d['rates'])
    return {'source': 'BCE (taux de référence quotidiens)', 'days': days,
            'usd': {c: ([1] * len(days) if c == 'USD' else [d['rates'][t].get(c) for t in days]) for c in CCY}}


def season():
    out = {}
    for y in range(TODAY.year - 21, TODAY.year + 1, 3):
        a, b = f'{y}-01-01', min(date(y + 2, 12, 31), TODAY)
        d = json.loads(get(f'https://api.frankfurter.dev/v1/{a}..{b}?base=USD&symbols=' + ','.join(c for c in CCY if c != 'USD')))
        for t in sorted(d['rates']):
            out[t[:7]] = d['rates'][t]
    m = [k for k in sorted(out) if k < f'{TODAY:%Y-%m}']
    return {'source': 'BCE, fins de mois', 'months': m, 'usd': {c: ([1] * len(m) if c == 'USD' else [out[k].get(c) for k in m]) for c in CCY}}


def rates():
    h = defaultdict(list)
    for r in bis('WS_CBPOL'):
        c = BIS.get(r['REF_AREA'])
        if c and r['FREQ'] == 'D' and r['TIME_PERIOD'] >= '2015-01-01' and r['OBS_VALUE'] not in ('', 'NaN'):
            h[c].append((r['TIME_PERIOD'], float(r['OBS_VALUE'])))
    if len(h) < len(CCY):
        raise ValueError('BRI incomplète')
    extra = defaultdict(list)

    def national(c, fn):
        try:
            extra[c] = fn()
        except Exception as e:
            print('  taux', c, 'source nationale indisponible :', e)
    s = TODAY - timedelta(days=60)
    national('USD', lambda: [(r['observation_date'], float(r['DFEDTARU']) - .125) for r in rows(get(f'https://fred.stlouisfed.org/graph/fredgraph.csv?id=DFEDTARU&cosd={s}', 40, 2)) if r['DFEDTARU'] not in ('', '.')])
    national('CAD', lambda: [(o['d'], float(o['V39079']['v'])) for o in json.loads(get('https://www.bankofcanada.ca/valet/observations/V39079/json?recent=40', 40, 2))['observations']])
    national('GBP', lambda: [(f"{datetime.strptime(r['DATE'], '%d %b %Y'):%Y-%m-%d}", float(r['IUDBEDR'])) for r in rows(get(f'https://www.bankofengland.co.uk/boeapps/database/_iadb-fromshowcolumns.asp?csv.x=yes&Datefrom={s:%d/%b/%Y}&Dateto=now&SeriesCodes=IUDBEDR&CSVF=TN&UsingCodes=Y&VPD=Y&VFD=N', 40, 2))])
    national('EUR', lambda: [(r['TIME_PERIOD'], float(r['OBS_VALUE'])) for r in rows(get('https://data-api.ecb.europa.eu/service/data/FM/D.U2.EUR.4F.KR.DFR.LEV?lastNObservations=30&format=csvdata', 90, 1))])
    ann = json.load(open('scripts/decisions.json'))
    out = {}
    for c, v in h.items():
        last = max(t for t, _ in v)
        v = dict(v) | {t: x for t, x in extra[c] if t > last}
        for a in ann.get(c, []):                       # décision annoncée, pas encore dans les séries
            if a['date'] > max(v) or all(x != a['rate'] for t, x in v.items() if t >= a['date']):
                for t in [t for t in v if t >= a['date']]:
                    del v[t]
                v[a['date']] = a['rate']
        ch, prev = [], None
        for t in sorted(v):
            if v[t] != prev:
                ch.append([t, v[t]])
                prev = v[t]
        out[c] = {'rate': ch[-1][1], 'since': ch[-1][0], 'prev': ch[-2][1] if len(ch) > 1 else None, 'asof': max(v), 'hist': ch}
    return {'source': 'BRI et banques centrales', 'cb': out}


def macro():
    d = defaultdict(lambda: defaultdict(dict))           # devise -> indicateur -> période -> valeur
    areas = '+'.join(OECD)
    for r in bis('WS_LONG_CPI'):
        c = BIS.get(r['REF_AREA'])
        if c and r['FREQ'] == ('Q' if c == 'NZD' and False else 'M') and r['UNIT_MEASURE'] == '771' and r['TIME_PERIOD'] >= '2021-01' and r['OBS_VALUE'] not in ('', 'NaN'):
            d[c]['cpi'][r['TIME_PERIOD']] = float(r['OBS_VALUE'])
    base = 'https://sdmx.oecd.org/public/rest/data/OECD.SDD.'
    tail = '&dimensionAtObservation=AllDimensions&format=csvfile'
    for flow in ('DSD_PRICES@DF_PRICES_ALL', 'DSD_PRICES_COICOP2018@DF_PRICES_C2018_ALL'):
        try:
            for r in rows(get(f'{base}TPS,{flow},1.0/{areas}.M.N.CPI.PA._T.N.GY?startPeriod=2021-01{tail}')):
                if r['OBS_VALUE'] and OECD[r['REF_AREA']] != 'EUR':
                    d[OECD[r['REF_AREA']]]['cpi'][r['TIME_PERIOD']] = float(r['OBS_VALUE'])
        except Exception as e:
            print('  inflation OCDE', flow, e)
    try:
        j = json.loads(get('https://ec.europa.eu/eurostat/api/dissemination/statistics/1.0/data/prc_hicp_minr?format=JSON&geo=EA&coicop18=TOTAL&unit=RCH_A&sinceTimePeriod=2021-01'))
        for t, i in j['dimension']['time']['category']['index'].items():
            if str(i) in j['value']:
                d['EUR']['cpi'][t] = j['value'][str(i)]
    except Exception as e:
        print('  inflation Eurostat', e)
    want = {('M', 'UNEMP'): 'une', ('Q', 'UNEMP'): 'uneq', ('Q', 'B1GQ_Q', 'GY'): 'gdpy', ('Q', 'B1GQ_Q', 'G1'): 'gdpq', ('M', 'IRLT'): 'y10', ('M', 'IR3TIB'): 'm3'}
    for r in rows(get(f'{base}STES,DSD_KEI@DF_KEI,4.0/{areas}.M+Q.UNEMP+B1GQ_Q+IRLT+IR3TIB....?startPeriod=2021-01{tail}')):
        k = want.get((r['FREQ'], r['MEASURE'])) or want.get((r['FREQ'], r['MEASURE'], r['TRANSFORMATION']))
        if k and r['OBS_VALUE']:
            d[OECD[r['REF_AREA']]][k][r['TIME_PERIOD']] = float(r['OBS_VALUE'])
    out = {}
    for c in CCY:
        x = d[c]
        if not x['une']:
            x['une'] = x['uneq']
        out[c] = {k: [[t, round(v, 2)] for t, v in sorted(x[k].items())][-24:] for k in ('cpi', 'une', 'gdpy', 'gdpq', 'y10', 'm3')}
    if sum(1 for c in out if out[c]['cpi'] and out[c]['gdpy']) < 7:
        raise ValueError('données macro incomplètes')
    return {'source': 'OCDE, Eurostat, BRI', 'data': out}


COT = {'099741': 'EUR', '096742': 'GBP', '097741': 'JPY', '092741': 'CHF', '090741': 'CAD', '232741': 'AUD', '112741': 'NZD', '098662': 'USD',
       '088691': 'GOLD', '084691': 'SILVER', '085692': 'COPPER', '067651': 'WTI', '13874A': 'SP500', '209742': 'NASDAQ', '133741': 'BTC'}


def cot():
    q = urllib.parse.urlencode({'$select': 'cftc_contract_market_code as c,report_date_as_yyyy_mm_dd as d,noncomm_positions_long_all as l,noncomm_positions_short_all as s,open_interest_all as o',
                                '$where': 'cftc_contract_market_code in(' + ','.join(f"'{k}'" for k in COT) + f") and report_date_as_yyyy_mm_dd>'{TODAY - timedelta(days=1096)}'",
                                '$order': 'd', '$limit': '9000'})
    o = defaultdict(list)
    for r in json.loads(get('https://publicreporting.cftc.gov/resource/6dca-aqww.json?' + q)):
        o[COT[r['c']]].append([r['d'][:10], int(r['l']), int(r['s']), int(r['o'])])
    if len(o) < 8:
        raise ValueError('COT incomplet')
    return {'source': 'CFTC, rapport Legacy, futures seuls', 'data': o, **acteurs()}


def acteurs():
    """Rapports détaillés : fonds à effet de levier et gestionnaires d'actifs (devises, indices, bitcoin), fonds spéculatifs (matières premières)."""
    lev, am, lim = defaultdict(list), defaultdict(list), TODAY - timedelta(days=1096)
    for ds, ch, mp in (('gpe5-46if', 'lev_money_positions_long as l,lev_money_positions_short as s,asset_mgr_positions_long as al,asset_mgr_positions_short as as_', ('EUR', 'GBP', 'JPY', 'CHF', 'CAD', 'AUD', 'NZD', 'USD', 'SP500', 'NASDAQ', 'BTC')),
                       ('72hh-3qpy', 'm_money_positions_long_all as l,m_money_positions_short_all as s', ('GOLD', 'SILVER', 'COPPER', 'WTI'))):
        q = urllib.parse.urlencode({'$select': 'cftc_contract_market_code as c,report_date_as_yyyy_mm_dd as d,open_interest_all as o,' + ch,
                                    '$where': 'cftc_contract_market_code in(' + ','.join(f"'{k}'" for k, v in COT.items() if v in mp) + f") and report_date_as_yyyy_mm_dd>'{lim}'", '$order': 'd', '$limit': '9000'})
        try:
            for x in json.loads(get(f'https://publicreporting.cftc.gov/resource/{ds}.json?' + q)):
                k = COT[x['c']]
                if 'l' in x and 's' in x:
                    lev[k].append([x['d'][:10], int(x['l']), int(x['s']), int(x['o'])])
                if 'al' in x and 'as_' in x:
                    am[k].append([x['d'][:10], int(x['al']), int(x['as_']), int(x['o'])])
        except Exception as e:
            print('COT détaillé', ds, repr(e))
    return {'lev': lev, 'am': am}


def banks():
    import hashlib
    import banques as B
    here = os.path.dirname(os.path.abspath(__file__))
    v = hashlib.md5(b''.join(open(f'{here}/{n}', 'rb').read() for n in ('banques.py', 'banques.json'))).hexdigest()[:10]
    try:
        old = json.loads(get(f'{SITE}/data/banks.json?x={int(time.time())}', 30, 1))
    except Exception:
        old = {}
    # une lecture par jour, sauf si la liste des documents vient de changer
    if old.get('v') == v and datetime.now(timezone.utc) - datetime.fromisoformat(old['lu'].replace('Z', '+00:00')) < timedelta(hours=20):
        return old
    return B.banques(old) | {'v': v, 'lu': f'{datetime.now(timezone.utc):%Y-%m-%dT%H:%M:%SZ}'}


def cal():
    j = json.loads(get('https://nfs.faireconomy.media/ff_calendar_thisweek.json'))
    return {'source': 'Forex Factory', 'events': [[e['date'], e['country'], e['title'], e['impact'], e.get('forecast', ''), e.get('previous', '')] for e in j]}


def us():
    o = {}
    for y in (TODAY.year - 1, TODAY.year):
        try:
            for r in rows(get(f'https://home.treasury.gov/resource-center/data-chart-center/interest-rates/daily-treasury-rates.csv/{y}/all?type=daily_treasury_yield_curve&field_tdr_date_value={y}&_format=csv')):
                o[f"{datetime.strptime(r['Date'], '%m/%d/%Y'):%Y-%m-%d}"] = [float(r[k]) if r.get(k) else None for k in ('3 Mo', '2 Yr', '5 Yr', '10 Yr', '30 Yr')]
        except Exception as e:
            print('  Trésor', y, e)
    if not o:
        raise ValueError('vide')
    return {'source': 'Trésor américain', 'cols': ['3 mois', '2 ans', '5 ans', '10 ans', '30 ans'], 'rows': [[t, *v] for t, v in sorted(o.items())][-260:]}


def vix():
    v = []
    for r in rows(get('https://cdn.cboe.com/api/global/us_indices/daily_prices/VIX_History.csv')):
        v.append([f"{datetime.strptime(r['DATE'], '%m/%d/%Y'):%Y-%m-%d}", round(float(r['CLOSE']), 2)])
    return {'source': 'Cboe', 'rows': v[-260:]}


SYN = [(r'unemployment claims', 'initial jobless claims'), (r'non-?farm employment change', 'nonfarm payrolls'), (r'non-farm', 'nonfarm'), (r'crude oil inventories', 'crude oil stocks'), (r'uom', 'michigan'), (r'core retail sales', 'retail sales excl autos'), (r'claimant count change', 'claimant count')]
DROP = set('final prelim preliminary flash revised advance second estimate index s&p global change the of eia au jibun bank hcob german french us s.a n.s.a'.split())


def nrm(t):
    return re.sub(r'\b([mqy])o\1\b', r'\1/\1', t.lower())


def sfx(t):
    m = re.search(r'([mqy])/\1', nrm(t))
    return m.group(0) if m else ''


def toks(t):
    t = re.sub(r'[(),]', ' ', nrm(t))
    for a, b in SYN:
        t = re.sub(a, b, t)
    return {x for x in re.sub(r'[mqy]/[mqy]', '', t).split() if x not in DROP}


def simil(a, b):
    x, y = sfx(a), sfx(b)
    A, B = toks(a), toks(b)
    return 0 if (x and y and x != y) or not A or not B else 2 * len(A & B) / (len(A) + len(B)) - (.05 if x != y else 0)


def val(t):
    m = re.match(r'<?(-?[\d.]+)([%KMBT]?)$', (t or '').replace(',', '').strip())
    return float(m[1]) * {'K': 1e3, 'M': 1e6, 'B': 1e9, 'T': 1e12}.get(m[2], 1) if m else None


def surp():
    """Écart |publié - consensus| qui contient 8 publications sur 10.
    Base : 36 derniers écarts des archives Forex Factory, complétés chaque semaine par les nouvelles publications."""
    hist = json.load(open('sauvegarde/ff_history.json'))
    path = 'sauvegarde/surprises.json'
    arch = json.load(open(path)) if os.path.exists(path) else {}
    arch = {k: v for k, v in arch.items() if '|' in k}
    a, b = TODAY - timedelta(days=8), TODAY + timedelta(days=1)
    ev = json.loads(get(f'https://biquote.io/api/calendar?from={a}T00:00:00Z&to={b}T00:00:00Z&countries=US,EU,DE,FR,GB,JP,CH,CA,AU,NZ&type=indicator&limit=500'))
    mul = {'thousands': 1e3, 'millions': 1e6, 'billions': 1e9, 'trillions': 1e12}
    for f in json.loads(get('https://nfs.faireconomy.media/ff_calendar_thisweek.json')):
        v, pr = val(f.get('forecast')), val(f.get('previous'))
        if v is None:
            continue
        t, z = datetime.fromisoformat(f['date']), {'German': 'DE', 'French': 'FR'}.get(f['title'].split()[0], '')
        best, bs = None, .6
        for e in ev:
            if e.get('actual') is None or e['currency'] != f['country'] or (e['countryCode'] != z if z else e['countryCode'] in ('DE', 'FR')):
                continue
            h = abs((datetime.fromisoformat(e['time'].replace('Z', '+00:00')) - t).total_seconds()) / 3600
            x = simil(f['title'], e['name']) - h * .003
            if h < 40 and x > bs:
                best, bs = e, x
        if best:
            k = mul.get(best.get('multiplier'), 1)
            if pr is not None and best.get('previous') and abs(pr + best['previous'] * k) < abs(best['previous'] * k) * .06:
                v = -v                                           # conventions de signe opposées entre les deux sources
            arch.setdefault(f"{f['country']}|{f['title']}", {})[f['date'][:10]] = float(f"{abs(best['actual'] * k - v):.6g}")
    out = {}
    for k in sorted(set(hist) | set(arch)):
        v = sorted((hist.get(k, []) + [x for _, x in sorted(arch.get(k, {}).items())])[-36:])
        if len(v) >= 12:
            out[k] = [v[-(-len(v) * 8 // 10) - 1], len(v)]
    json.dump(arch, open(path, 'w'), separators=(',', ':'), sort_keys=True)
    return {'source': 'archives Forex Factory, biquote', 'data': out}


HEAD = [(r'core cpi|cpi exclud\w+ food and energy', 'Core CPI'), (r'core pce', 'Core PCE Price Index'), (r'core ppi', 'Core PPI'), (r'\bcpi\b', 'CPI'), (r'\bpce\b', 'PCE Price Index'), (r'\bppi\b', 'PPI'),
        (r'non-?farm payrolls|headline nfp', 'Non-Farm Employment Change'), (r'unemployment rate', 'Unemployment Rate'), (r'average hourly earnings', 'Average Hourly Earnings'), (r'core retail sales|retail sales ex', 'Core Retail Sales'), (r'retail sales', 'Retail Sales'), (r'employment change', 'Employment Change'), (r'\bgdp\b', 'GDP')]
LAND = [(r'\b(US|U\.S\.)\b', 'USD'), (r'\bUK\b', 'GBP'), (r'canad', 'CAD'), (r'austral', 'AUD'), (r'euro ?zone|euro area', 'EUR'), (r'japan|tokyo', 'JPY'), (r'swiss|switzerland', 'CHF'), (r'new zealand', 'NZD')]
NB = r'([+-]?\d+(?:\.\d+)?)\s*([%K]?)'


def parse_ranges(title, text):
    """Lit « 4.2% (60%) » (distribution) et « 50K-210K range of estimates » (fourchette)."""
    ccy = next((c for r, c in LAND if re.search(r, title, 0 if 'US' in r or 'UK' in r else re.I)), None)
    out, cur = {}, None
    for ln in (re.sub(r'^[\s\u00a0•*]*(?:[-–] )?', '', x).rstrip(' \t\u00a0:') for x in text.split('\n')):
        d = re.match(NB + r'\s*\((\d+(?:\.\d+)?)%\)', ln)
        g = re.match(NB + r'\s*(?:-|–|to)\s*' + NB + r'(?:\s|$)', ln)
        if d and cur:
            out.setdefault(cur, []).append([float(d[1]) * (1e3 if d[2] == 'K' else 1), float(d[3])])
        elif g and cur and not re.search('cluster', ln, re.I):
            k = 1e3 if 'K' in (g[2], g[4]) else 1
            out.setdefault(cur, [])[:0] = [[float(g[1]) * k, 0], [float(g[3]) * k, 0]]
        elif len(ln) < 110:
            h = next((n for r, n in HEAD if re.search(r, ln, re.I)), None)
            q = re.search(r'\b([mqy])/([mqy])\b', ln, re.I)
            if h and not re.search(r'[.?!]$|\bis\b|\bwill\b', ln):
                cur = h + (' ' + q[0].lower() if q else '')
            elif ln:
                cur = None
    return ccy, {k: {'lo': min(x[0] for x in v), 'hi': max(x[0] for x in v), 'd': [x for x in sorted(v, reverse=True) if x[1]]} for k, v in out.items() if len(v) > 1}


def ilive():
    """Flux RSS public d'investingLive : titres, et fourchettes d'analystes publiées avant les grosses statistiques."""
    import html
    import xml.etree.ElementTree as ET
    from email.utils import parsedate_to_datetime
    try:
        old = json.loads(get(f'{SITE}/data/ilive.json', 30, 1))
    except Exception:
        old = {'ranges': [], 'news': []}
    news, rng = {x[2]: x for x in old.get('news', [])}, {(x['c'], x['n'], x['u']): x for x in old.get('ranges', [])}
    for it in ET.fromstring(get('https://investinglive.com/feed/')).iter('item'):
        t, u = (it.findtext('title') or '').strip(), (it.findtext('link') or '').strip()
        at = f"{parsedate_to_datetime(it.findtext('pubDate')).astimezone(timezone.utc):%Y-%m-%dT%H:%M:%SZ}"
        if not u.startswith('https://investinglive.com/'):
            continue
        news[u] = [at, t, u]
        if re.search(r'distribution of .*forecasts|ranges? (of|for) .*estimates|estimates.*range', t, re.I):
            body = (it.findtext('{http://purl.org/rss/1.0/modules/content/}encoded') or '') + (it.findtext('description') or '')
            c, r = parse_ranges(t, html.unescape(re.sub(r'<[^>]+>', '\n', body)))
            for n, x in r.items():
                if c:
                    rng[(c, n, u)] = {'c': c, 'n': n, 'at': at, 'u': u, **x}
    lim, lim2 = f'{TODAY - timedelta(days=60)}', f'{TODAY - timedelta(days=12)}'
    return {'source': 'investingLive (RSS)', 'news': sorted((x for x in news.values() if x[0] > lim), reverse=True)[:2000], 'ranges': [x for x in rng.values() if x['at'] > lim2]}


CB = {'Fed': 'USD', 'ECB': 'EUR', 'BoE': 'GBP', 'BoJ': 'JPY', 'SNB': 'CHF', 'BoC': 'CAD', 'RBA': 'AUD', 'RBNZ': 'NZD'}


def parse_odds(text, year):
    """Lit « Fed: 55 bps (85% probability of rate hike at the next meeting) » et « 2027: 70 bps ». Baisses en négatif."""
    out, sec, cur = {}, 1, None
    pat = (r'Rate (?P<sec>hikes|cuts) by year-end(?: \((?P<sy>20\d\d)\))?|\b(?P<cb>Fed|ECB|BoE|BoJ|SNB|BoC|RBA|RBNZ)\s*(?P<y>20\d\d)?\s*:\s*(?P<v>\d+) bps(?P<vc> of rate cuts)?\s*'
           r'\((?P<p>\d+)% probability of (?:\d+ bps )?(?P<d>rate hike|rate cut|no change)|\b(?P<y2>20\d\d)\s*:\s*(?P<v2>\d+) bps(?: of rate (?P<k2>cuts|hikes))?')
    for m in re.finditer(pat, re.sub(r'\s+', ' ', text)):
        if m['sec']:
            sec, year = 1 if m['sec'] == 'hikes' else -1, m['sy'] or year
        elif m['cb']:
            cur = CB[m['cb']]
            if cur in out:
                break
            out[cur] = {'p': int(m['p']), 'd': {'rate hike': 'hike', 'rate cut': 'cut', 'no change': 'hold'}[m['d']], 'y': {m['y'] or str(year): int(m['v']) * (-1 if m['vc'] else sec)}}
        elif cur:
            out[cur]['y'].setdefault(m['y2'], int(m['v2']) * ({'cuts': -1, 'hikes': 1}.get(m['k2'], sec)))
    return out


def xlsx(b, want):
    """Lecture minimale d'une feuille Excel : liste de lignes {colonne: valeur}."""
    import xml.etree.ElementTree as ET
    z, N = zipfile.ZipFile(io.BytesIO(b)), '{http://schemas.openxmlformats.org/spreadsheetml/2006/main}'
    names = [x.get('name') for x in ET.fromstring(z.read('xl/workbook.xml')).iter(N + 'sheet')]
    ids = [x.get('{http://schemas.openxmlformats.org/officeDocument/2006/relationships}id') for x in ET.fromstring(z.read('xl/workbook.xml')).iter(N + 'sheet')]
    rel = {x.get('Id'): x.get('Target') for x in ET.fromstring(z.read('xl/_rels/workbook.xml.rels'))}
    i = next(i for i, n in enumerate(names) if re.search(want, n, re.I))
    out = []
    for r in ET.fromstring(z.read('xl/' + rel[ids[i]].lstrip('/').removeprefix('xl/'))).iter(N + 'row'):
        d = {}
        for c in r.iter(N + 'c'):
            v = c.find(N + 'v')
            if v is not None and c.get('t') != 's':
                try:
                    d[re.match('[A-Z]+', c.get('r'))[0]] = float(v.text)
                except ValueError:
                    pass
        out.append(d)
    return out


def keep(old, new):
    """Fusionne deux historiques [date, valeurs] et garde 50 jours."""
    d = {x[0]: x for x in (old or {}).get('h', [])} | {x[0]: x for x in new}
    return [d[k] for k in sorted(d) if k > f'{TODAY - timedelta(days=50)}']


def boe(old):
    """Courbe OIS officielle de la Banque d'Angleterre : taux à terme par mois, plus SONIA pour l'écart avec le Bank Rate."""
    z = zipfile.ZipFile(io.BytesIO(get('https://www.bankofengland.co.uk/-/media/boe/files/statistics/yield-curves/latest-yield-curve-data.zip', 90, 2)))
    name = next(n for n in z.namelist() if re.search(r'OIS.*\.xlsx$', n, re.I))
    t = xlsx(z.read(name), r'fwd.*short')
    head = next(r for r in t if len(r) > 20 and [round(v, 3) for v in r.values()][:3] == [1, 2, 3])
    ks = [k for k, m in sorted(head.items(), key=lambda x: x[1]) if m < 24.5]
    new = [[f"{date(1899, 12, 30) + timedelta(days=int(r['A']))}", [round(r[k], 4) for k in ks]] for r in t if r.get('A', 0) > 40000 and all(k in r for k in ks)]
    s = TODAY - timedelta(days=45)
    son = [float(r['IUDSOIA']) for r in rows(get(f'https://www.bankofengland.co.uk/boeapps/database/_iadb-fromshowcolumns.asp?csv.x=yes&Datefrom={s:%d/%b/%Y}&Dateto=now&SeriesCodes=IUDSOIA&CSVF=TN&UsingCodes=Y&VPD=Y&VFD=N', 40, 2))]
    return {'h': keep(old, new), 'on': son[-1]}


def fed(old):
    """Trajectoire du SOFR déduite des options par la Fed d'Atlanta (Market Probability Tracker), usage personnel. Fichier lourd : une lecture par jour."""
    now = datetime.now(timezone.utc)
    if old and now - datetime.fromisoformat(old['got']) < timedelta(hours=20):
        return old
    z = zipfile.ZipFile(io.BytesIO(get('https://www.atlantafed.org/-/media/Project/Atlanta/FRBA/Documents/research-and-data/data/market-probability-tracker/mpt_histdata.xlsx', 180, 2)))
    st = [re.sub(r'<[^>]+>', '', x) for x in re.findall(r'<si>(.*?)</si>', z.read('xl/sharedStrings.xml').decode(), re.S)]
    d = defaultdict(list)
    for r in re.findall(r'<row [^>]*>(.*?)</row>', z.read('xl/worksheets/sheet3.xml').decode()[-7_000_000:], re.S):
        c = [st[int(v)] if 't="s"' in a else v for a, v in re.findall(r'<c ([^>]*)>.*?<v>(.*?)</v>', r)]
        if len(c) == 5 and c[3] == 'Rate: mean' and c[0] > f'{TODAY - timedelta(days=50)}':
            d[c[0]].append([f'{date(1899, 12, 30) + timedelta(days=int(float(c[1])))}', round(float(c[4]) / 100, 4)])
    if not d:
        raise ValueError('aucune donnée récente')
    q = lambda k: {r['observation_date']: float(r[k]) for r in rows(get(f'https://fred.stlouisfed.org/graph/fredgraph.csv?id={k}&cosd={TODAY - timedelta(days=45)}', 40, 2)) if r[k] not in ('', '.')}
    so, up = q('SOFR'), q('DFEDTARU')
    sp = sorted(v - up[t] + .125 for t, v in so.items() if t in up)
    return {'h': keep(old, [[k, sorted(v)[:5]] for k, v in d.items()]), 'sp': round(sp[len(sp) // 2], 4), 'got': f'{now:%Y-%m-%dT%H:%M:%S+00:00}'}


def odds():
    """Probabilités de taux : relevé hebdomadaire d'investingLive pour les 8 banques, courbe officielle pour la Banque d'Angleterre."""
    import html
    import xml.etree.ElementTree as ET
    from email.utils import parsedate_to_datetime
    try:
        old = json.loads(get(f'{SITE}/data/odds.json', 30, 1))
    except Exception:
        old = {}
    wk = {x['u']: x for x in json.load(open('scripts/odds.json')) + old.get('weeks', [])}
    for it in ET.fromstring(get('https://investinglive.com/feed/')).iter('item'):
        t, u = (it.findtext('title') or ''), (it.findtext('link') or '').strip()
        if re.search(r'rate expectations', t, re.I) and u.startswith('https://investinglive.com/'):
            at = parsedate_to_datetime(it.findtext('pubDate')).astimezone(timezone.utc)
            body = (it.findtext('{http://purl.org/rss/1.0/modules/content/}encoded') or '') + ' ' + (it.findtext('description') or '')
            b = parse_odds(html.unescape(re.sub(r'<[^>]+>', ' ', body)), at.year)
            print('  relevé des taux :', t, len(b), 'banques')
            if len(b) >= 5:
                wk[u] = {'at': f'{at:%Y-%m-%dT%H:%M:%SZ}', 'u': u, 'b': b}
    cv = {}
    for c, fn in (('GBP', boe), ('USD', fed)):
        cv[c] = o = (old.get('curves') or {}).get(c)
        try:
            cv[c] = fn(o)
            print('  courbe', c, len(cv[c]['h']), 'jours, dernier', cv[c]['h'][-1], {k: v for k, v in cv[c].items() if k != 'h'})
        except Exception as e:
            print('  courbe', c, 'indisponible :', repr(e))
    return {'source': "investingLive, Banque d'Angleterre, Fed d'Atlanta", 'weeks': sorted(wk.values(), key=lambda x: x['at'])[-26:], 'curves': cv}


def eco():
    """Indicateurs officiels par devise : dernier chiffre, historique et lien vers l'institut. Le calendrier complète ce qui manque ou vient de sortir."""
    import concurrent.futures as cf
    try:
        old = json.loads(get(f'{SITE}/data/eco.json', 30, 1))['data']
    except Exception:
        old = {}
    base = json.load(open(f'{OUT}/macro.json'))['data'] if os.path.exists(f'{OUT}/macro.json') else {}
    Q = lambda t: f'{t[:4]}-Q{(int(t[5:7]) + 2) // 3}'
    back = lambda t, n: (lambda k: f'{k // 4}-Q{k % 4 + 1}')(int(t[:4]) * 4 + int(t[-1]) - 1 - n) if 'Q' in t else (lambda k: f'{k // 12}-{k % 12 + 1:02d}')(int(t[:4]) * 12 + int(t[5:7]) - 1 - n)
    pct = lambda d, n: {t: (v / d[back(t, n)] - 1) * 100 for t, v in d.items() if d.get(back(t, n))}
    dif = lambda d, n=1: {t: v - d[back(t, n)] for t, v in d.items() if back(t, n) in d}
    yy, mm = (lambda d: pct(d, 4 if 'Q' in next(iter(d)) else 12)), (lambda d: pct(d, 1))
    since = f'{TODAY.year - 4}'

    def fred(i, q=False):
        return {(Q(r['observation_date']) if q else r['observation_date'][:7]): float(r[i]) for r in rows(get(f'https://fred.stlouisfed.org/graph/fredgraph.csv?id={i}&cosd={since}-01-01', 60, 2)) if r[i] not in ('', '.')}

    def es(ds, **k):
        q = urllib.parse.urlencode({'format': 'JSON', 'sinceTimePeriod': since + ('-Q1' if ds.startswith('namq') else '-01'), **k})
        j = json.loads(get(f'https://ec.europa.eu/eurostat/api/dissemination/statistics/1.0/data/{ds}?{q}', 60, 2))
        if any(n > 1 for i, n in zip(j['id'], j['size']) if i != 'time'):
            raise ValueError('plusieurs séries ' + str(dict(zip(j['id'], j['size']))))
        return {t: j['value'][str(i)] for t, i in j['dimension']['time']['category']['index'].items() if str(i) in j['value']}

    def ons(path):
        j = json.loads(get(f'https://www.ons.gov.uk/{path}/data', 60, 2))
        M = {m: i + 1 for i, m in enumerate('JAN FEB MAR APR MAY JUN JUL AUG SEP OCT NOV DEC'.split())}
        a = j.get('months') or j['quarters']
        return {(f"{x['date'][:4]}-{x['date'][5:]}" if 'Q' in x['date'] else f"{x['date'][:4]}-{M[x['date'][5:8].upper()]:02d}"): float(x['value']) for x in a if x['date'][:4] >= since and x['value']}

    fin = lambda d: {back(t, -1): v for t, v in d.items()}   # l'ONS date un trimestre glissant par son mois central

    def can(v, q=False):
        r = urllib.request.Request('https://www150.statcan.gc.ca/t1/wds/rest/getDataFromVectorsAndLatestNPeriods', json.dumps([{'vectorId': v, 'latestN': 50}]).encode(), {**UA, 'Content-Type': 'application/json'})
        j = json.loads(urllib.request.urlopen(r, timeout=60).read())[0]['object']['vectorDataPoint']
        return {(Q(x['refPer']) if q else x['refPer'][:7]): float(x['value']) for x in j if x['value'] is not None}

    def snb(cube, **k):
        L = get(f'https://data.snb.ch/api/cube/{cube}/data/csv/en', 60, 2).decode('utf-8-sig').splitlines()
        r = csv.DictReader(L[next(i for i, x in enumerate(L) if x.startswith('"Date"')):], delimiter=';')
        return {x['Date']: float(x['Value']) for x in r if x['Value'] and x['Date'] >= since and all(x[a] == b for a, b in k.items())}

    def aus(key):
        r = list(rows(get(f'https://data.api.abs.gov.au/rest/data/{key}?startPeriod={since}&format=csvfile', 60, 1)))
        if len({tuple(v for k, v in x.items() if k not in ('TIME_PERIOD', 'OBS_VALUE', 'OBS_STATUS', 'OBS_COMMENT')) for x in r}) != 1:
            raise ValueError('plusieurs séries')
        return {x['TIME_PERIOD']: float(x['OBS_VALUE']) for x in r if x['OBS_VALUE']}

    def core(a, fq='M'):
        o = {}
        for fl in ('DSD_PRICES@DF_PRICES_ALL', 'DSD_PRICES_COICOP2018@DF_PRICES_C2018_ALL'):
            try:
                o |= {r['TIME_PERIOD']: float(r['OBS_VALUE']) for r in rows(get(f'https://sdmx.oecd.org/public/rest/data/OECD.SDD.TPS,{fl},1.0/{a}.{fq}.N.CPI.PA._TXCP01_NRG.N.GY?startPeriod={since}&dimensionAtObservation=AllDimensions&format=csvfile', 60, 1)) if r['OBS_VALUE']}
            except Exception:
                pass
        return o

    H, EL, EP = 'inflationandpriceindices/timeseries', 'employmentandlabourmarket/peopleinwork', 'employmentandlabourmarket'
    B, EU, CE = 'https://www.', 'https://ec.europa.eu/eurostat/web/', 'https://economy-finance.ec.europa.eu/economic-forecast-and-surveys/business-and-consumer-surveys_en'
    ST, OF, SN, AB = 'https://www150.statcan.gc.ca/t1/tbl1/fr/tv.action?pid=', 'https://statistik.admin.ch/fr/', 'https://data.snb.ch/fr/topics/uvo/cube/', 'https://www.abs.gov.au/statistics/'
    NZ, ME = 'https://www.stats.govt.nz/', 'https://www.meti.go.jp/english/statistics/tyo/'
    hi = lambda c: (lambda: es('prc_hicp_minr', geo='EA', coicop18=c, unit='RCH_A'))
    # clé, nom, unité, décimales, institut, lien, lecture directe, nom dans le calendrier, historique OCDE (clé de macro.json)
    T = {
        'USD': [('cpi', 'Inflation CPI, 1 an', '%', 1, 'BLS', B + 'bls.gov/cpi/', lambda: yy(fred('CPIAUCNS')), 'CPI y/y', 'cpi'),
                ('core', 'Inflation sous-jacente, 1 an', '%', 1, 'BLS', B + 'bls.gov/cpi/', lambda: yy(fred('CPILFENS')), 'Core CPI y/y', 0),
                ('pce', 'Inflation PCE, 1 an', '%', 1, 'BEA', B + 'bea.gov/data/personal-consumption-expenditures-price-index', lambda: yy(fred('PCEPI')), 'PCE Price Index y/y', 0),
                ('pcec', 'PCE sous-jacent, 1 an', '%', 1, 'BEA', B + 'bea.gov/data/personal-consumption-expenditures-price-index-excluding-food-and-energy', lambda: yy(fred('PCEPILFE')), 'Core PCE Price Index y/y', 0),
                ('une', 'Chômage', '%', 1, 'BLS', B + 'bls.gov/cps/', lambda: fred('UNRATE'), 'Unemployment Rate', 'une'),
                ('emp', 'Créations d\'emplois (NFP)', 'k', 0, 'BLS', B + 'bls.gov/ces/', lambda: dif(fred('PAYEMS')), 'Nonfarm Payrolls', 0),
                ('wage', 'Salaire horaire, 1 an', '%', 1, 'BLS', B + 'bls.gov/ces/', lambda: yy(fred('CES0500000003')), 'Average Hourly Earnings y/y', 0),
                ('gdpq', 'PIB trimestriel annualisé', '%', 1, 'BEA', B + 'bea.gov/data/gdp/gross-domestic-product', lambda: fred('A191RL1Q225SBEA', 1), 'GDP q/q', 0),
                ('gdpy', 'PIB sur 1 an', '%', 1, 'BEA', B + 'bea.gov/data/gdp/gross-domestic-product', lambda: yy(fred('GDPC1', 1)), '', 'gdpy'),
                ('ret', 'Ventes au détail, 1 mois', '%', 1, 'Census Bureau', B + 'census.gov/retail/index.html', lambda: mm(fred('RSAFS')), 'Retail Sales m/m', 0),
                ('ind', 'Production industrielle, 1 mois', '%', 1, 'Fed', B + 'federalreserve.gov/releases/g17/current/default.htm', lambda: mm(fred('INDPRO')), 'Fed Industrial Production m/m', 0)],
        'EUR': [('cpi', 'Inflation HICP, 1 an', '%', 1, 'Eurostat', EU + 'hicp', hi('TOTAL'), '', 'cpi'),
                ('core', 'Inflation sous-jacente, 1 an', '%', 1, 'Eurostat', EU + 'hicp', hi('TOT_X_NRG_FOOD'), '', 0),
                ('serv', 'Inflation des services, 1 an', '%', 1, 'Eurostat', EU + 'hicp', hi('SERV'), '', 0),
                ('une', 'Chômage', '%', 1, 'Eurostat', EU + 'lfs', lambda: es('une_rt_m', geo='EA21', s_adj='SA', age='TOTAL', unit='PC_ACT', sex='T'), 'Unemployment Rate', 'une'),
                ('emp', 'Emploi, 1 trimestre', '%', 1, 'Eurostat', EU + 'national-accounts', lambda: es('namq_10_pe', geo='EA21', na_item='EMP_DC', s_adj='SCA', unit='PCH_PRE_PER'), '', 0),
                ('gdpq', 'PIB trimestriel', '%', 1, 'Eurostat', EU + 'national-accounts', lambda: es('namq_10_gdp', geo='EA21', na_item='B1GQ', s_adj='SCA', unit='CLV_PCH_PRE'), '', 'gdpq'),
                ('gdpy', 'PIB sur 1 an', '%', 1, 'Eurostat', EU + 'national-accounts', lambda: es('namq_10_gdp', geo='EA21', na_item='B1GQ', s_adj='SCA', unit='CLV_PCH_SM'), '', 'gdpy'),
                ('ret', 'Ventes au détail, 1 mois', '%', 1, 'Eurostat', EU + 'short-term-business-statistics', lambda: es('sts_trtu_m', geo='EA21', indic_bt='VOL_SLS', nace_r2='G47', s_adj='SCA', unit='PCH_PRE'), 'Retail Sales m/m', 0),
                ('ind', 'Production industrielle, 1 mois', '%', 1, 'Eurostat', EU + 'short-term-business-statistics', lambda: es('sts_inpr_m', geo='EA21', indic_bt='PRD', nace_r2='B-D', s_adj='SCA', unit='PCH_PRE'), 'Industrial Production m/m', 0),
                ('conf', 'Confiance des consommateurs', 'solde', 1, 'Commission européenne', CE, lambda: es('ei_bsco_m', geo='EA21', indic='BS-CSMCI', s_adj='SA', unit='BAL'), 'Consumer Confidence Index', 0),
                ('esi', 'Sentiment économique', 'indice', 1, 'Commission européenne', CE, lambda: es('ei_bssi_m_r2', geo='EA21', indic='BS-ESI-I', s_adj='SA'), 'Economic Sentiment Indicator', 0)],
        'GBP': [('cpi', 'Inflation CPI, 1 an', '%', 1, 'ONS', B + 'ons.gov.uk/economy/inflationandpriceindices', lambda: ons(f'economy/{H}/d7g7/mm23'), 'Inflation Rate YoY', 'cpi'),
                ('core', 'Inflation sous-jacente, 1 an', '%', 1, 'ONS', B + 'ons.gov.uk/economy/inflationandpriceindices', lambda: ons(f'economy/{H}/dko8/mm23'), 'Core Inflation Rate YoY', 0),
                ('serv', 'Inflation des services, 1 an', '%', 1, 'ONS', B + 'ons.gov.uk/economy/inflationandpriceindices', lambda: ons(f'economy/{H}/d7nn/mm23'), '', 0),
                ('une', 'Chômage (3 mois)', '%', 1, 'ONS', B + 'ons.gov.uk/employmentandlabourmarket', lambda: fin(ons(f'{EP}/peoplenotinwork/unemployment/timeseries/mgsx/lms')), 'Unemployment Rate', 0),
                ('emp', 'Emploi, variation sur 3 mois', 'k', 0, 'ONS', B + 'ons.gov.uk/employmentandlabourmarket', lambda: fin(dif(ons(f'{EL}/employmentandemployeetypes/timeseries/mgrz/lms'), 3)), 'Employment Change', 0),
                ('wage', 'Salaires hors primes, 1 an', '%', 1, 'ONS', B + 'ons.gov.uk/employmentandlabourmarket/peopleinwork/earningsandworkinghours', lambda: ons(f'{EL}/earningsandworkinghours/timeseries/kai9/lms'), 'Average Earnings excl. Bonus (3Mo/Yr)', 0),
                ('gdpm', 'PIB mensuel', '%', 1, 'ONS', B + 'ons.gov.uk/economy/grossdomesticproductgdp', lambda: ons('economy/grossdomesticproductgdp/timeseries/ecyx/mgdp'), 'GDP MoM', 0),
                ('gdpq', 'PIB trimestriel', '%', 1, 'ONS', B + 'ons.gov.uk/economy/grossdomesticproductgdp', lambda: ons('economy/grossdomesticproductgdp/timeseries/ihyq/pn2'), '', 'gdpq'),
                ('gdpy', 'PIB sur 1 an', '%', 1, 'ONS', B + 'ons.gov.uk/economy/grossdomesticproductgdp', lambda: ons('economy/grossdomesticproductgdp/timeseries/ihyr/pn2'), '', 'gdpy'),
                ('ret', 'Ventes au détail, 1 mois', '%', 1, 'ONS', B + 'ons.gov.uk/businessindustryandtrade/retailindustry', lambda: mm(ons('businessindustryandtrade/retailindustry/timeseries/j5ek/drsi')), 'Retail Sales MoM', 0),
                ('ind', 'Production industrielle, 1 mois', '%', 1, 'ONS', B + 'ons.gov.uk/economy/economicoutputandproductivity/output', lambda: mm(ons('economy/economicoutputandproductivity/output/timeseries/k222/diop')), 'Industrial Production MoM', 0)],
        'JPY': [('cpi', 'Inflation CPI, 1 an', '%', 1, 'Bureau de la statistique', 'https://www.e-stat.go.jp/dbview?sid=0004052037', None, 'CPI y/y', 'cpi'),
                ('core', 'Hors produits frais, 1 an', '%', 1, 'Bureau de la statistique', 'https://www.e-stat.go.jp/dbview?sid=0004052037', None, 'Core CPI y/y', 0),
                ('cc', 'Hors produits frais et énergie, 1 an', '%', 1, 'Bureau de la statistique', 'https://www.e-stat.go.jp/dbview?sid=0004052037', None, 'CPI excl. Food and Energy y/y', 0),
                ('une', 'Chômage', '%', 1, 'Bureau de la statistique', 'https://www.stat.go.jp/data/roudou/longtime/03roudou.html', None, 'Unemployment Rate', 'une'),
                ('wage', 'Salaires, 1 an', '%', 1, 'Ministère du Travail', 'https://www.mhlw.go.jp/toukei/list/30-1.html', None, 'Labor Cash Earnings y/y', 0),
                ('gdpq', 'PIB trimestriel', '%', 1, 'Cabinet Office', 'https://www.esri.cao.go.jp/en/sna/sokuhou/sokuhou_top.html', None, 'GDP q/q', 'gdpq'),
                ('gdpy', 'PIB sur 1 an', '%', 1, 'Cabinet Office', 'https://www.esri.cao.go.jp/en/sna/sokuhou/sokuhou_top.html', None, '', 'gdpy'),
                ('ret', 'Ventes au détail, 1 an', '%', 1, 'METI', ME + 'syoudou/index.html', None, 'Retail Sales y/y', 0),
                ('ind', 'Production industrielle, 1 mois', '%', 1, 'METI', ME + 'iip/index.html', None, 'Industrial Production m/m', 0)],
        'CHF': [('cpi', 'Inflation CPI, 1 an', '%', 1, 'OFS, via la BNS', OF + 'prix-consommation', lambda: snb('plkopr', D0='VVP'), 'CPI y/y', 'cpi'),
                ('core', 'Hors alimentation et énergie, 1 an', '%', 1, 'OFS, via l\'OCDE', OF + 'prix-consommation', lambda: core('CHE'), '', 0),
                ('une', 'Chômage enregistré', '%', 1, 'SECO, via la BNS', SN + 'amarbma', lambda: snb('amarbma', D0='S1'), '', 0),
                ('gdpq', 'PIB trimestriel, hors sport', '%', 1, 'SECO, via la BNS', 'https://www.seco.admin.ch/fr/apercu-produit-interieur-brut', lambda: snb('gdpap', D0='VVP', D1='BBIPS'), '', 0),
                ('gdpy', 'PIB sur 1 an, hors sport', '%', 1, 'SECO, via la BNS', 'https://www.seco.admin.ch/fr/apercu-produit-interieur-brut', lambda: yy(snb('gdprpq', D0='WMF', D1='BBIPS')), '', 0),
                ('ret', 'Ventes au détail réelles, 1 an', '%', 1, 'OFS, via la BNS', OF + 'redirect/bfs/fr/home/statistiques/industrie-services/commerce-detail.html', lambda: snb('conretail', D0='VVP2'), 'Retail Sales y/y', 0)],
        'CAD': [('cpi', 'Inflation CPI, 1 an', '%', 1, 'Statistique Canada', ST + '1810000401', lambda: yy(can(41690973)), 'CPI y/y', 'cpi'),
                ('med', 'CPI médian, 1 an', '%', 1, 'Statistique Canada', ST + '1810025601', lambda: can(108785714), '', 0),
                ('trim', 'CPI tronqué, 1 an', '%', 1, 'Statistique Canada', ST + '1810025601', lambda: can(108785715), '', 0),
                ('une', 'Chômage', '%', 1, 'Statistique Canada', ST + '1410028701', lambda: can(2062815), 'Unemployment Rate', 'une'),
                ('emp', 'Emploi, variation 1 mois', 'k', 1, 'Statistique Canada', ST + '1410028701', lambda: dif(can(2062811)), 'Employment Change', 0),
                ('gdpm', 'PIB mensuel', '%', 1, 'Statistique Canada', ST + '3610043401', lambda: mm(can(65201210)), 'GDP m/m', 0),
                ('gdpq', 'PIB trimestriel', '%', 1, 'Statistique Canada', ST + '3610010401', lambda: pct(can(62305752, 1), 1), '', 'gdpq'),
                ('gdpy', 'PIB sur 1 an', '%', 1, 'Statistique Canada', ST + '3610010401', lambda: yy(can(62305752, 1)), '', 'gdpy'),
                ('ret', 'Ventes au détail, 1 mois', '%', 1, 'Statistique Canada', ST + '2010005601', lambda: mm(can(1446859483)), 'Retail Sales m/m', 0)],
        'AUD': [('cpi', 'Inflation CPI, 1 an', '%', 1, 'ABS', AB + 'economy/price-indexes-and-inflation', lambda: aus('ABS,CPI/3.10001.10.50.M'), '', 'cpi'),
                ('core', 'CPI tronqué, 1 an', '%', 1, 'ABS', AB + 'economy/price-indexes-and-inflation', lambda: aus('ABS,CPI/3.999902.20.50.M'), 'RBA Trimmed Mean CPI y/y', 0),
                ('une', 'Chômage', '%', 1, 'ABS', AB + 'labour/employment-and-unemployment', lambda: aus('ABS,LF/M13.3.1599.20.AUS.M'), 'Unemployment Rate', 'une'),
                ('emp', 'Emploi, variation 1 mois', 'k', 1, 'ABS', AB + 'labour/employment-and-unemployment', lambda: dif(aus('ABS,LF/M3.3.1599.20.AUS.M')), 'Employment Change', 0),
                ('wage', 'Salaires, 1 trimestre', '%', 1, 'ABS', AB + 'economy/price-indexes-and-inflation/wage-price-index-australia', None, 'Wage Price Index q/q', 0),
                ('gdpq', 'PIB trimestriel', '%', 1, 'ABS', AB + 'economy/national-accounts', None, 'GDP q/q', 'gdpq'),
                ('gdpy', 'PIB sur 1 an', '%', 1, 'ABS', AB + 'economy/national-accounts', None, 'GDP y/y', 'gdpy'),
                ('ret', 'Dépenses des ménages, 1 mois', '%', 1, 'ABS', AB + 'economy/finance/monthly-household-spending-indicator', None, 'Household Spending m/m', 0)],
        'NZD': [('cpi', 'Inflation CPI, 1 an', '%', 1, 'Stats NZ', NZ + 'indicators/consumers-price-index-cpi/', None, 'CPI y/y', 'cpi'),
                ('cpiq', 'Inflation, 1 trimestre', '%', 1, 'Stats NZ', NZ + 'indicators/consumers-price-index-cpi/', None, 'CPI q/q', 0),
                ('core', 'Hors alimentation et énergie, 1 an', '%', 1, 'Stats NZ, via l\'OCDE', NZ + 'indicators/consumers-price-index-cpi/', lambda: core('NZL', 'Q'), '', 0),
                ('une', 'Chômage', '%', 1, 'Stats NZ', NZ + 'indicators/unemployment-rate/', None, 'Unemployment Rate', 'une'),
                ('emp', 'Emploi, 1 trimestre', '%', 1, 'Stats NZ', NZ + 'indicators/employment-rate/', None, 'Employment Change q/q', 0),
                ('gdpq', 'PIB trimestriel', '%', 1, 'Stats NZ', NZ + 'topics/gross-domestic-product', None, 'GDP q/q', 0),
                ('gdpy', 'PIB sur 1 an', '%', 1, 'Stats NZ', NZ + 'topics/gross-domestic-product', None, '', 'gdpy'),
                ('ret', 'Ventes au détail, 1 trimestre', '%', 1, 'Stats NZ', NZ + 'topics/retail-and-wholesale-trade/', None, 'Retail Sales q/q', 0)]}
    # calendrier : résultats récents
    CN = {'US': 'USD', 'EU': 'EUR', 'GB': 'GBP', 'JP': 'JPY', 'CH': 'CHF', 'CA': 'CAD', 'AU': 'AUD', 'NZ': 'NZD'}
    ev, n = [], 40 if old else 90
    for k in range(0, n, 10):
        a, b = TODAY - timedelta(days=n - k), TODAY - timedelta(days=n - k - 10) + timedelta(days=k + 10 >= n)
        try:
            ev += json.loads(get(f"https://biquote.io/api/calendar?from={a}T00:00:00Z&to={b}T00:00:00Z&countries={','.join(CN)}&type=indicator&limit=500", 40, 2))
        except Exception as e:
            print('  calendrier', a, repr(e))
    seen = defaultdict(list)
    for e in sorted(ev, key=lambda e: e['time']):
        if e.get('actual') is not None and e.get('period'):
            seen[CN[e['countryCode']], e['name']].append(e)

    def one(c, x):
        k, name, u, d, src, link, fn, cn, b = x
        h, via = {t: v for t, v in (base.get(c, {}).get(b, []) if b else [])}, 'OCDE' if b else ''
        for o in old.get(c, []):
            if o['k'] == k:
                h |= dict(o['h'])
        if fn:
            try:
                z = fn()
                if not z:
                    raise ValueError('vide')
                h, via = z, 'direct'
            except Exception as e:
                print('  ', c, k, 'lecture directe impossible :', repr(e)[:160])
        q = any('Q' in t for t in h) or 'q/q' in cn
        for e in seen.get((c, cn), []):
            t = Q(e['period']) if q else e['period'][:7]
            if via != 'direct' or t > max(h):
                h[t] = e['actual']
                if e.get('previous') is not None and via != 'direct':
                    h.setdefault(back(t, 1), e['revisedPrevious'] if e.get('revisedPrevious') is not None else e['previous'])
        h = sorted(h.items())[-37:]
        return {'k': k, 'n': name, 'u': u, 'd': d, 's': src, 'l': link, 'h': [[t, round(v, 3)] for t, v in h]} if h else print('  ', c, k, 'AUCUNE DONNÉE')

    out = {}
    with cf.ThreadPoolExecutor(6) as ex:
        for c, L in T.items():
            out[c] = [r for r in ex.map(lambda x: one(c, x), L) if r]
            print('  ', c, '; '.join(f"{r['k']} {r['h'][-1][0]} {r['h'][-1][1]} ({len(r['h'])})" for r in out[c]))
    if sum(map(len, out.values())) < 45:
        raise ValueError('trop peu de séries')
    return {'source': 'instituts officiels', 'data': out}


os.makedirs(OUT, exist_ok=True)
status = {}
TTL = dict(fx=170, season=170, rates=170, macro=170, cot=170, surp=170, us=110, vix=50, cal=50, odds=50, eco=50, banks=170)
for name, fn in dict(fx=fx, season=season, rates=rates, macro=macro, cot=cot, cal=cal, us=us, vix=vix, surp=surp, ilive=ilive, odds=odds, eco=eco, banks=banks).items():
    p = f'{OUT}/{name}.json'
    # passages rapprochés : on ne redemande une source que si sa dernière lecture est assez ancienne
    if TTL.get(name) and os.environ.get('GITHUB_EVENT_NAME') == 'schedule':
        try:
            d = json.loads(get(f'{SITE}/data/{name}.json?x={int(time.time())}', 30, 1))
            if datetime.now(timezone.utc) - datetime.fromisoformat(d['at'].replace('Z', '+00:00')) < timedelta(minutes=TTL[name]):
                json.dump(d, open(p, 'w'), separators=(',', ':'), ensure_ascii=False)
                status[name] = 'ok'
                continue
        except Exception:
            pass
    try:
        d = fn() | {'at': f'{datetime.now(timezone.utc):%Y-%m-%dT%H:%M:%SZ}'}
        status[name] = 'ok'
    except Exception as e:
        print('ÉCHEC', name, repr(e))
        status[name] = 'ancienne version'
        try:
            d = json.loads(get(f'{SITE}/data/{name}.json', 30, 2))
        except Exception:
            status[name] = 'indisponible'
            continue
    json.dump(d, open(p, 'w'), separators=(',', ':'), ensure_ascii=False)
    print(name, status[name], os.path.getsize(p))
json.dump({'at': f'{datetime.now(timezone.utc):%Y-%m-%dT%H:%M:%SZ}', 'status': status}, open(f'{OUT}/status.json', 'w'), ensure_ascii=False)
if sum(v == 'indisponible' for v in status.values()) > 3:
    sys.exit('trop de sources en panne')
