"""Essai : lit les tableaux de prévisions publics des banques, une demande par document, robots.txt respecté."""
import re, subprocess, urllib.request, urllib.robotparser, urllib.parse, html, datetime as D
UA = 'terminal-macro (+https://github.com/ydierkylian01-ship-it/terminal-macro)'
M = D.date.today().replace(day=1); P = M - D.timedelta(days=1)
U = {'rbc': 'https://www.rbc.com/en/economics/wp-content/uploads/sites/23/2026/12/MFU-PDF-Dec11.pdf',
 'bmo': 'https://nesbittburns.bmo.com/delegate/services/file/912105/content',
 'scotia': 'https://www.scotiabank.com/content/dam/scotiabank/sub-brands/scotiabank-economics/english/documents/forecast-tables/forecast20261210.pdf',
 'jpm': 'https://www.jpmorgan.com/insights/global-research/currencies/currency-volatility-dollar-strength',
 'westpacpage': 'https://www.westpaciq.com.au/economics/economic-reports/weekly'}
def go(u):
    return urllib.request.urlopen(urllib.request.Request(u, headers={'User-Agent': UA}), timeout=60)
for k, u in U.items():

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
        print('\n'.join(f'{i}| {x}' for i, x in enumerate(L) if re.search(r'(EUR|USD|GBP|JPY|CHF|CAD|AUD|NZD)[ ]?[/-]?[ ]?[A-Z]{3}.*\d|Q1[- ]?27|27Q1|US\\$/|¥|Euro|Pound|Franc|Austral.*Dollar|Dec.*Jan.*Feb|^202[67]|WestpacWeekly', x))[:4200])
        if k == 'jpm': print([x for x in L if re.search('USD/JPY|June 2026|March 2027', x)][:8])
        continue
        n = 0
        for i, x in enumerate(L):
            if re.search(r'(USD|EUR|GBP|JPY|CHF|CAD|AUD|NZD|Euro|Yen|Pound|Franc|Dollar).*\d\.?\d.*\d\.\d|\b[1-4]Q2[678]|Q[1-4][ -]*(20)?2[678]|(Mar|Jun|Sep|Dec)[–-]2[678]|26Q4f|forecast.*202[67]|^(December|January|November) \d+, 202', x) and n < 75:
                print(i, '|', x[:210]); n += 1
    except Exception as e:
        print('ERREUR', type(e).__name__, e)

import json
for ds, c, w in (('gpe5-46if', 'lev_money_positions_long,lev_money_positions_short,asset_mgr_positions_long,asset_mgr_positions_short,open_interest_all', "'099741','092741','13874A','133741','098662'"), ('72hh-3qpy', 'm_money_positions_long_all,m_money_positions_short_all,open_interest_all', "'088691','067651'")):
    q = urllib.parse.urlencode({'$select': 'cftc_contract_market_code as c,futonly_or_combined as t,report_date_as_yyyy_mm_dd as d,' + c, '$where': f'cftc_contract_market_code in({w})', '$order': 'd DESC', '$limit': '6'})
    try: print(ds, json.loads(go(f'https://publicreporting.cftc.gov/resource/{ds}.json?' + q).read()))
    except Exception as e: print(ds, e, getattr(e, 'read', lambda: b'')()[:400])
