"""Essai : trouver la dernière édition depuis les pages publiques des banques."""
import re, urllib.parse, sys, os
sys.path.insert(0, os.path.dirname(__file__))
import banques as B
for u in ('https://www.scotiabank.com/ca/en/about/economics/economics-publications.global-outlook-and-forecast-tables.html',
          'https://www.scotiabank.com/ca/en/about/economics/forecast-snapshot.html',
          'https://economics.bmo.com/', 'https://economics.bmo.com/en/publications/',
          'https://economics.bmo.com/publications/detail/d730831e-53ea-43a5-80ed-c536d458d773/',
          'https://economics.cibccm.com/', 'https://economics.cibccm.com/economicsweb/',
          'https://woodgundyadvisors.cibc.com/the-green-financial-group/latest-news-research'):
    print('\n=====', u)
    try:
        h = B.doc(u).decode('utf8', 'replace')
    except Exception as e:
        print('ERREUR', repr(e)); continue
    print(len(h), '| titre', B.txt((re.findall(r'<title.*?</title>', h, re.S) or [''])[0])[:100])
    n = 0
    for m in re.finditer(r'<a\b[^>]*href="([^"]+)"[^>]*>(.*?)</a>', h, re.S):
        t = B.txt(m[2])
        if re.search(r'forecast|rates? scenario|foreign ex|\bfx\b|perspectives|monthly|cds\?|delegate|media/pdf|publications', m[1] + ' ' + t, re.I) and n < 40:
            print('  ', m[1][:200], '|', t[:90]); n += 1
    print('  bruts', sorted(set(re.findall(r'[^"\'\s<>]*(?:forecast\d{8}\.pdf|delegate/services/file/\d+/content|cds\?[^"\'\s<>]{10,90}|media/pdf/[^"\'\s<>]+|/api/[^"\'\s<>]{3,80})', h)))[:25])
    print('  scripts', re.findall(r'<script[^>]+src="([^"]+)"', h)[:12])
