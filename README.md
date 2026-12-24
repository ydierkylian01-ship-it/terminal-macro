# Terminal Macro

Site : https://ydierkylian01-ship-it.github.io/terminal-macro/

Terminal macro forex : force des devises, heatmap, banques centrales, macro par pays, COT, calendrier, news, saisonnalité.

- `site/` : la page (HTML, CSS, JavaScript, sans dépendance)
- `scripts/fetch.py` : récupère les données publiques et écrit `site/data/*.json`
- `sauvegarde/ff_history.json` : 36 derniers écarts publié/consensus par statistique (archives Forex Factory, extraites par `scripts/history.py`)
- `sauvegarde/surprises.json` : les écarts ajoutés depuis
- `scripts/decisions.json` : décisions de taux annoncées mais pas encore présentes dans les séries officielles
- `.github/workflows/site.yml` : mise à jour toutes les 30 minutes en semaine, toutes les 4 heures le week-end

Sources : BCE, BRI, OCDE, Eurostat, CFTC, Trésor américain, Fed (FRED), Banque du Canada, Banque d'Angleterre, Forex Factory, biquote, investingLive, Bluesky, TradingView, Hyperliquid.

Les dates de réunion 2027 sont dans `site/app.js` (`MEET`) : à renouveler fin 2027.

Information seulement, pas un conseil d'investissement. Projet indépendant.
