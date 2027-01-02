# Terminal Macro

Site : https://ydierkylian01-ship-it.github.io/terminal-macro/

Terminal macro forex : news en direct, calendrier, sentiment, banques centrales, macro par pays, COT, saisonnalité.

- `site/` : la page (HTML, CSS, JavaScript, sans dépendance)
- `scripts/fetch.py` : récupère les données publiques et écrit `site/data/*.json`
- `sauvegarde/ff_history.json` : 36 derniers écarts publié/consensus par statistique (archives Forex Factory, extraites par `scripts/history.py`)
- `sauvegarde/surprises.json` : les écarts ajoutés depuis
- `scripts/decisions.json` : décisions de taux annoncées mais pas encore présentes dans les séries officielles
- `scripts/odds.json` : premiers relevés de probabilités de taux (investingLive), complétés ensuite par le flux RSS
- `.github/workflows/site.yml` : mise à jour demandée toutes les 10 minutes en semaine et 30 minutes le week-end (GitHub en saute souvent) ; chaque source garde sa propre fréquence de lecture

Sources : BCE, BRI, OCDE, Eurostat, CFTC, Trésor américain, Fed (FRED), Banque du Canada, Banque d'Angleterre, Fed d'Atlanta (Market Probability Tracker, usage personnel et éducatif), Forex Factory, biquote, investingLive, Bluesky, TradingView, CNN.

Les dates de réunion 2027 sont dans `site/app.js` (`MEET`) : à renouveler fin 2027.

Information seulement, pas un conseil d'investissement. Projet indépendant.

## Avis des banques
`scripts/banques.py` cherche une fois par jour la dernière édition des prévisions de change publiées par les banques sur leurs sites et la lit. Rien à faire à la main : chaque banque a sa propre recherche (page de liste, liste publique ou nom de fichier daté). Si une banque change son site, la page affiche son nom en orange et garde la dernière version connue.
