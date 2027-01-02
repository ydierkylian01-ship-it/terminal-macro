"""Prévisions de change publiées gratuitement par les banques sur leurs propres sites.
Une lecture par jour et par document, robots.txt respecté, chaque valeur garde sa date et le lien de la source."""
import html, json, os, re, subprocess, sys, urllib.error, urllib.parse, urllib.request, urllib.robotparser
from datetime import date, datetime, timedelta

UA = 'terminal-macro (+https://github.com/ydierkylian01-ship-it/terminal-macro)'
PAIRES = ('EURUSD', 'GBPUSD', 'USDJPY', 'USDCHF', 'USDCAD', 'AUDUSD', 'NZDUSD')
BORNES = {'EURUSD': (.8, 1.6), 'GBPUSD': (.9, 2), 'USDJPY': (80, 250), 'USDCHF': (.5, 1.4), 'USDCAD': (1, 1.9), 'AUDUSD': (.4, 1.1), 'NZDUSD': (.35, 1), 'GOLD': (1500, 12000)}
MOIS = {m: i + 1 for i, m in enumerate('January February March April May June July August September October November December'.split())}
NB = r'\d[\d,]*\.?\d*'
robots = {}


def lire(u):
    return urllib.request.urlopen(urllib.request.Request(u, headers={'User-Agent': UA}), timeout=60).read()


def permis(u):
    b = urllib.parse.urlsplit(u)
    if b.netloc not in robots:
        rp = urllib.robotparser.RobotFileParser()
        try:
            rp.parse(lire(f'{b.scheme}://{b.netloc}/robots.txt').decode('utf8', 'replace').splitlines())
        except urllib.error.HTTPError as e:
            if e.code != 404:
                raise
            rp.allow_all = True
        robots[b.netloc] = rp
    return robots[b.netloc].can_fetch(UA, u)


def doc(u):
    if not permis(u):
        raise PermissionError('robots.txt')
    return lire(u)


def pdf(u):
    d = doc(u)
    if d[:4] != b'%PDF':
        raise ValueError('pas un PDF')
    t = subprocess.run(['pdftotext', '-layout', '-', '-'], input=d, capture_output=True, check=True).stdout.decode('utf8', 'replace')
    return [x.strip() for x in t.splitlines() if x.strip()]


def page(u):
    return re.sub(r'<(script|style)\b.*?</\1>', '', doc(u).decode('utf8', 'replace'), flags=re.S)


def txt(h):
    return re.sub(r'\s+', ' ', html.unescape(re.sub(r'<[^>]+>', ' ', h))).strip()


def nums(s):
    return [float(x.replace(',', '')) for x in re.findall(NB, s)]


def jour(s):
    m = re.search(r'(\d{1,2}) (\w+) (\d{4})', s) or None
    if m and m[2] in MOIS:
        return date(int(m[3]), MOIS[m[2]], int(m[1]))
    m = re.search(r'(\w+) (\d{1,2}), (\d{4})', s)
    return date(int(m[3]), MOIS[m[1]], int(m[2]))


def trim(d, n=0):
    """Trimestre qui contient d, décalé de n."""
    k = d.year * 4 + (d.month - 1) // 3 + n
    return f'{k // 4 % 100:02d}Q{k % 4 + 1}'


def nbc():
    u = 'https://www.nbc.ca/content/dam/bnc/taux-analyses/analyse-eco/mensuel/forex.pdf'
    L, q = pdf(u), {}
    i = next(i for i, x in enumerate(L) if x.startswith('Currency') and re.search(r'Q\d 20\d\d', x))
    cols = [f'{y[2:]}Q{n}' for n, y in re.findall(r'Q(\d) (20\d\d)', L[i])]
    for x in L[i + 1:i + 12]:
        m = re.search(r'\((\w{3}) ?/ ?(\w{3})\)(.*)', x)
        if m and m[1] + m[2] in PAIRES:
            v = nums(m[3])
            if len(v) == len(cols) + 1:
                q[m[1] + m[2]] = dict(zip(cols, v[1:]))
    return {'b': 'Banque Nationale du Canada', 'at': str(jour(L[i])), 'u': u, 'q': q}


def td():
    u = 'https://economics.td.com/ca-forecast-tables'
    h, q, ans = page(u), {}, []
    for m in re.finditer(r'<tr.*?</tr>', h, re.S):
        c = [txt(z) for z in re.findall(r'<t[dh].*?</t[dh]>', m[0], re.S)]
        y = [x for x in c if re.fullmatch(r'20\d\d', x)]
        if len(y) == 3:
            ans = y
        if len(ans) != 3 or len(c) < 13:
            continue
        cols = [f'{a[2:]}Q{n}' for a in ans for n in (1, 2, 3, 4)]
        v = [nums(x)[0] if nums(x) else None for x in c[-12:]]
        k = c[1] if len(c) == 14 else c[0]
        p = {'USD per EUR': 'EURUSD', 'USD per GBP': 'GBPUSD', 'JPY per USD': 'USDJPY', 'USD per AUD': 'AUDUSD', 'USD per NZD': 'NZDUSD', 'CHF per USD': 'USDCHF', 'CAD per USD': 'USDCAD'}.get(k) or ('GOLD' if k.startswith('Gold') else None)
        if p and p not in q and None not in v:
            q[p] = dict(zip(cols, v))
        if k == 'USD per CAD' and 'USDCAD' not in q:
            q['USDCAD'] = {a: round(1 / b, 2) for a, b in zip(cols, v)}
    m = re.search(r'Forecast by TD Economics, (\w+) (20\d\d)', h)
    return {'b': 'TD', 'at': f'{m[2]}-{MOIS[m[1]]:02d}-15', 'mois': 1, 'u': u, 'q': q}


def mufg():
    u = 'https://www.mufgresearch.com/forecasts/'
    t, q = txt(page(u)), {}
    a = re.search(r'Latest FX forecast update: (\d+ \w+ \d{4})', t)
    b = re.search(r'FX Rates ((?:Q\d 20\d\d ?){4})', t)
    cols = [f'{y[2:]}Q{n}' for n, y in re.findall(r'Q(\d) (20\d\d)', b[1])]
    for p in PAIRES:
        m = re.search(rf'{p[:3]}/{p[3:]}((?: {NB}){{4}})', t[b.start():])
        if m:
            q[p] = dict(zip(cols, nums(m[1])))
    return {'b': 'MUFG', 'at': str(jour(a[1])), 'u': u, 'q': q}


def jpm():
    u = 'https://www.jpmorgan.com/insights/global-research/currencies/currency-volatility-dollar-strength'
    h, q, cols = page(u), {}, []
    for m in re.finditer(r'<tr.*?</tr>', h, re.S):
        s = txt(m[0])
        c = re.findall(r'(March|June|September|December) (20\d\d)', s)
        if len(c) >= 3:
            cols = [f'{y[2:]}Q{MOIS[n] // 3}' for n, y in c]
        m2 = re.match(r'(\w{3})/(\w{3})(.*)', s)
        if m2 and cols and m2[1] + m2[2] in PAIRES and len(nums(m2[3])) == len(cols):
            q[m2[1] + m2[2]] = dict(zip(cols, nums(m2[3])))
    d = re.search(r'publishDate"[^>]*content="([^"]+)"|content="([^"]+)"[^>]*publishDate"', h)
    at = None
    if d:
        s = d[1] or d[2]
        at = s[:10] if re.match(r'\d{4}-\d\d-\d\d', s) else None
    return {'b': 'JP Morgan', 'at': at or str(jour(re.search(r'(?:January|February|March|April|May|June|July|August|September|October|November|December) \d{1,2}, 20\d\d', txt(h))[0])), 'u': u, 'q': q}


def danske(cfg):
    """Mise à jour mensuelle, nom de fichier daté : on regarde aujourd'hui et hier, sinon la dernière connue."""
    for j in (0, 1):
        d = date.today() - timedelta(days=j)
        if d.weekday() < 5 and str(d) > cfg['at']:
            try:
                u = f'https://research.danskebank.com/link/FXForecastUpdate{d:%d%m%y}/$file/FX_Forecast_Update_{d:%d%m%y}.pdf'
                L, cfg = pdf(u), {'u': u, 'at': str(d)}
                break
            except (urllib.error.HTTPError, ValueError):
                pass
    else:
        L = pdf(cfg['u'])
    q, a = {}, date.fromisoformat(cfg['at'])
    cols = [trim(a + timedelta(days=x)) for x in (91, 182, 365)]
    for x in L:
        m = re.match(r'(\w{3})/(\w{3})((?:\s+' + NB + r'){5})$', x)
        if m and m[1] + m[2] in PAIRES and m[1] + m[2] not in q:
            q[m[1] + m[2]] = dict(zip(cols, nums(m[3])[2:]))
    return {'b': 'Danske Bank', **cfg, 'note': 'à 3, 6 et 12 mois', 'q': q}


def westpac(cfg):
    """Hebdomadaire du lundi."""
    L, lundi = None, date.today() - timedelta(days=date.today().weekday())
    for s in (1, 0, -1):
        d = lundi + timedelta(days=7 * s)
        if str(d) > cfg['at'] and d - timedelta(days=3) <= date.today() and (d - date.fromisoformat(cfg['at'])).days > 5:
            try:
                u = f'https://library.westpaciq.com.au/content/dam/public/westpaciq/secure/economics/documents/aus/{d:%Y/%m}/WestpacWeekly{d:%Y%m%d}.pdf'
                L, cfg = pdf(u), {'u': u, 'at': str(d - timedelta(days=3))}
                break
            except (urllib.error.HTTPError, ValueError):
                pass
    L, q, cols = L or pdf(cfg['u']), {}, []
    for x in L:
        c = re.findall(r'(Mar|Jun|Sep|Dec)[–-](\d\d)', x)
        if len(c) >= 4:
            cols = [f'{y}Q{("Mar", "Jun", "Sep", "Dec").index(m) + 1}' for m, y in c]
        m = re.match(r'(\w{3})/(\w{3})(.*)', x)
        if m and cols and m[1] + m[2] in PAIRES and len(nums(m[3])) == len(cols) + 1:
            q[m[1] + m[2]] = dict(zip(cols, nums(m[3])[1:]))
    return {'b': 'Westpac', **cfg, 'q': q}


def scotia(cfg):
    L, q, fin = pdf(cfg['u']), {}, int(cfg['at'][:4]) + 2
    cols = [f'{(fin * 4 + 3 - i) // 4 % 100}Q{(fin * 4 + 3 - i) % 4 + 1}' for i in range(12, -1, -1)]
    for x in L:
        m = re.search(r'\((\w{6})\)(.*)', x)
        if m and m[1] in PAIRES and len(nums(m[2])) == 13:
            q[m[1]] = dict(zip(cols, nums(m[2])))
    return {'b': 'Scotiabank', **cfg, 'q': q}


def bmo(cfg):
    L, q = pdf(cfg['u']), {}
    i = next(i for i, x in enumerate(L) if 'Foreign Exchange Forecasts' in x)
    e = next(j for j in range(i, i + 12) if re.match(r'(Jan|Feb|Mar|Apr|May|Jun|Jul|Aug|Sep|Oct|Nov|Dec)\s', L[j]))
    c, an, prec, cols = L[e].split(), int(cfg['at'][:4]), 0, []
    for m in c:
        if m[0] == 'Q' and m[1:].isdigit():
            cols.append(f'{an % 100}{m}')
            continue
        n = 'Jan Feb Mar Apr May Jun Jul Aug Sep Oct Nov Dec'.split().index(m) + 1
        an, prec = an + (n < prec), n
        cols.append(f'{an % 100}Q{n // 3}' if n % 3 == 0 else None)
    for x in L[e:e + 45]:
        for p, r in {'USDCAD': r'C\$/US\$|C\$ per US\$|^\(?C\$\)?\s', 'USDJPY': r'¥/US\$|^Japanese Yen', 'EURUSD': r'^Euro¹', 'GBPUSD': r'^U\.K\. Pound¹', 'USDCHF': r'^Swiss Franc', 'AUDUSD': r'^Australian Dollar¹', 'NZDUSD': r'^New Zealand Dollar¹'}.items():
            if p not in q and re.search(r, x):
                v = nums(re.sub(r'^.*?¹|US\$¹?', '', x))
                if len(v) == len(cols):
                    q[p] = {k: n for k, n in zip(cols, v) if k}
    print('BMO', cols, [x[:120] for x in L[e:e + 9]])
    return {'b': 'BMO', **cfg, 'note': 'moyennes de période', 'q': q}


def cibc(cfg):
    L, q = pdf(cfg['u']), {}
    for i, x in enumerate(L):
        if x.startswith('Exchange rate'):
            m = re.findall(r'\b(Mar|Jun|Sep|Dec)\b', x)
            y = re.findall(r'20\d\d', L[i - 1])[-len(m):]
            cols = [f'{a[2:]}Q{("Mar", "Jun", "Sep", "Dec").index(b) + 1}' for a, b in zip(y, m)]
            for z in L[i + 1:i + 14]:
                k = re.match(r'(\w{3})-(\w{3})(.*)', z)
                if k and k[1] + k[2] in PAIRES and len(nums(k[3])) == len(cols) + 1:
                    q[k[1] + k[2]] = dict(zip(cols, nums(k[3])[1:]))
            break
    return {'b': 'CIBC', **cfg, 'q': q}


def banques(ancien):
    """ancien = dernier fichier publié : il garde l'historique et sert de secours quand un document ne répond pas."""
    C = json.load(open(os.path.join(os.path.dirname(__file__), 'banques.json')))
    D, out, panne = C['docs'], {x['b']: x for x in ancien.get('banks', [])}, []
    for b in D:
        # une adresse trouvée automatiquement est gardée d'un jour à l'autre
        if out.get(b, {}).get('at', '') > D[b]['at']:
            D[b] = {'u': out[b]['u'], 'at': out[b]['at']}
    hist = ancien.get('hist') or {x['b']: [{'at': x['at'], 'q': x['q']}] for x in C['avant']}
    for b, f in {'Banque Nationale du Canada': nbc, 'TD': td, 'MUFG': mufg, 'JP Morgan': jpm, 'Danske Bank': lambda: danske(D['Danske Bank']), 'Westpac': lambda: westpac(D['Westpac']),
                 'Scotiabank': lambda: scotia(D['Scotiabank']), 'BMO': lambda: bmo(D['BMO']), 'CIBC': lambda: cibc(D['CIBC'])}.items():
        try:
            x = f()
            x['q'] = {p: v for p, v in ((p, {k: n for k, n in v.items() if BORNES[p][0] < n < BORNES[p][1]}) for p, v in x['q'].items()) if v}
            if not x['q']:
                raise ValueError('tableau introuvable')
            out[b] = x
        except Exception as e:
            print('BANQUE EN PANNE', b, repr(e))
            panne.append(b)
            continue
        h = hist.setdefault(b, [])
        if not h or h[-1]['q'] != x['q'] and h[-1]['at'] <= x['at']:
            h.append({'at': x['at'], 'q': x['q']})
            del h[:-8]
    if len(out) < 4:
        raise ValueError('trop peu de banques')
    return {'source': 'Sites des banques', 'banks': sorted(out.values(), key=lambda x: x['b']), 'presse': C['presse'], 'hist': hist, 'panne': panne}


if __name__ == '__main__':
    r = banques({})
    for x in r['banks']:
        print(x['b'], x['at'], x.get('note', ''), x['u'][:70])
        for p, v in x['q'].items():
            print('   ', p, v)
    print('JSON' + json.dumps(r, separators=(',', ':'), ensure_ascii=False))
