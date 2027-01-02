"""Essai : lit les tableaux de prévisions publics des banques, une demande par document, robots.txt respecté."""
import re, subprocess, urllib.request, urllib.robotparser, urllib.parse, html, datetime as D
UA = 'terminal-macro (+https://github.com/ydierkylian01-ship-it/terminal-macro)'
M = D.date.today().replace(day=1); P = M - D.timedelta(days=1)
U = {'scotia': 'https://scotiaequityresearch.com/FX/Monthly_Outlook.pdf',
 'ing12': 'https://think.ing.com/articles/g10-fx-talking-december-2026/',
 'ing11': 'https://think.ing.com/articles/g10-fx-talking-november-2026/',
 'danske': 'https://research.danskebank.com/link/FXForecastUpdate181226/$file/FX_Forecast_Update_181226.pdf',
 'cibcT': 'https://economics.cibccm.com/cds?flag=E&id=c57ac2f8-5413-4be7-ae21-ef36fec61ab7',
 'cibcM': 'https://economics.cibccm.com/cds?flag=E&id=0f632e26-0ff9-496c-86c8-6fc9f08175d6'}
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
        if k == 'scotia': print('\n'.join(L[:12])); print(len(L)); print('\n'.join(x for x in L if re.search(r'EURUSD|USDJPY|GBPUSD|USDCHF|AUDUSD|NZDUSD|26Q4', x.replace(' ', '')))[:3500])
        elif k.startswith('ing'):
            i = next((i for i, x in enumerate(L) if 'Main ING' in x), 0); print(' ~ '.join(L[i:i + 90])[:2600]); print([x for x in L if re.search(r'(EUR|USD|GBP|AUD|NZD)/[A-Z]{3}.*(Bull|Bear|Neutral)', x)][:12])
        elif k == 'danske': print('\n'.join(x for x in L if re.search(r'Forecast: |(EUR|USD|GBP)/[A-Z]{3} .*\d\.\d', x))[:4500])
        else: print('\n'.join(L[:10])); print('\n'.join(x for x in L if re.search(r'target|stop|entry|entered|long |short |[A-Z]{3} ?/ ?[A-Z]{3}.*\d', x, re.I))[:5000])
        continue
        n = 0
        for i, x in enumerate(L):
            if re.search(r'(USD|EUR|GBP|JPY|CHF|CAD|AUD|NZD|Euro|Yen|Pound|Franc|Dollar).*\d\.?\d.*\d\.\d|\b[1-4]Q2[678]|Q[1-4][ -]*(20)?2[678]|(Mar|Jun|Sep|Dec)[–-]2[678]|26Q4f|forecast.*202[67]|^(December|January|November) \d+, 202', x) and n < 75:
                print(i, '|', x[:210]); n += 1
    except Exception as e:
        print('ERREUR', type(e).__name__, e)
