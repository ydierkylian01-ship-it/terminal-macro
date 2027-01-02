"""Essai : lit les tableaux de prévisions publics des banques, une demande par document, robots.txt respecté."""
import re, subprocess, urllib.request, urllib.robotparser, urllib.parse, html, datetime as D
UA = 'terminal-macro (+https://github.com/ydierkylian01-ship-it/terminal-macro)'
M = D.date.today().replace(day=1); P = M - D.timedelta(days=1)
U = {'nbc': 'https://www.nbc.ca/content/dam/bnc/taux-analyses/analyse-eco/mensuel/forex.pdf',
 'unicredit': 'https://www.the-investment-institute.unicredit.eu/fileadmin/TheInstitute/MonthlyCompass/Forecasts_FX_e.pdf',
 'commerz': f'https://www.commerzbank.de/group/research/forecast/{P:%Y%m}-forecast-e.pdf',
 'td': 'https://economics.td.com/ca-forecast-tables', 'mufg': 'https://www.mufgresearch.com/forecasts/',
 'scotia': 'https://scotiaequityresearch.com/FX/Monthly_Outlook.pdf',
 'westpac': 'https://library.westpaciq.com.au/content/dam/public/westpaciq/secure/economics/documents/aus/2026/12/WestpacWeekly20261221-20270111.pdf',
 'cibc': 'https://economics.cibccm.com/cds?flag=E&id=e6d4b438-ad3b-431e-8f5e-8c357a0bfd2d',
 'jpm': 'https://www.jpmorgan.com/insights/global-research/currencies/currency-volatility-dollar-strength'}
def go(u):
    return urllib.request.urlopen(urllib.request.Request(u, headers={'User-Agent': UA}), timeout=60)
for k, u in U.items():
    if k not in ('scotia', 'cibc', 'mufg', 'td'): continue
    print('\n=====', k, u)
    try:
        b = urllib.parse.urlsplit(u); rp = urllib.robotparser.RobotFileParser()
        try:
            rp.parse(go(f'{b.scheme}://{b.netloc}/robots.txt').read().decode('utf8', 'replace').splitlines()); ok = rp.can_fetch(UA, u)
        except Exception as e:
            ok = f'robots: {e}'
        print('robots', ok)
        if ok is False:
            continue
        r = go(u); d = r.read(); print(r.status, r.headers.get('content-type'), len(d), 'modifié', r.headers.get('last-modified'))
        if d[:4] == b'%PDF':
            t = subprocess.run(['pdftotext', '-layout', '-', '-'], input=d, capture_output=True).stdout.decode('utf8', 'replace')
        else:
            t = re.sub(r'<(script|style).*?</\1>', '', d.decode('utf8', 'replace'), flags=re.S); t = html.unescape(re.sub(r'<[^>]+>', ' ', re.sub(r'</tr>|<br ?/?>|</p>|</h\d>', '\n', t)))
        L = [re.sub(r' {3,}', '  ', x).strip() for x in t.splitlines()]; L = [x for x in L if x]
        if k == 'scotia':
            for i, x in enumerate(L):
                if re.search(r'(EUR|USD|GBP|AUD|NZD|CAD|JPY|CHF)[A-Z]{3}\b.*\d|FX Rate|Q[1-4]', x): print(i, '|', x[:230])
            continue
        if k == 'cibc':
            print('\n'.join(L[20:44])); continue
        if k == 'mufg':
            print(' ~ '.join(L[14:130])); continue
        if k == 'td':
            h = d.decode('utf8', 'replace')
            for m in re.finditer(r'<tr.*?</tr>', h, re.S):
                c = [re.sub(r'\s+', ' ', html.unescape(re.sub(r'<[^>]+>', ' ', z))).strip() for z in re.findall(r'<t[dh].*?</t[dh]>', m[0], re.S)]
                if re.search(r'per (EUR|USD|GBP|CAD|CHF|AUD|NZD)|USD per|gold|crude|Foreign Ex|Q1', ' '.join(c), re.I): print(c)
            print(re.findall(r'F: Forecast by TD[^<]{0,140}', h)[:8]); continue
        n = 0
        for i, x in enumerate(L):
            if re.search(r'(USD|EUR|GBP|JPY|CHF|CAD|AUD|NZD|Euro|Yen|Pound|Franc|Dollar).*\d\.?\d.*\d\.\d|\b[1-4]Q2[678]|Q[1-4][ -]*(20)?2[678]|(Mar|Jun|Sep|Dec)[–-]2[678]|26Q4f|forecast.*202[67]|^(December|January|November) \d+, 202', x) and n < 75:
                print(i, '|', x[:210]); n += 1
    except Exception as e:
        print('ERREUR', type(e).__name__, e)
