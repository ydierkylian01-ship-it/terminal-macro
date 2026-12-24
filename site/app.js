'use strict';
const $ = s => document.querySelector(s), esc = s => String(s ?? '').replace(/[&<>"']/g, c => '&#' + c.charCodeAt(0) + ';');
const f = (v, d = 2) => Number.isFinite(v) ? v.toLocaleString('fr-FR', {minimumFractionDigits: d, maximumFractionDigits: d}) : '–';
const sg = (v, d = 2) => Number.isFinite(v) ? (v > 0 ? '+' : '') + f(v, d) : '–', cl = v => !Number.isFinite(v) || !v ? '' : v > 0 ? 'up' : 'dn';
const jm = t => { const [y, m, d] = t.slice(0, 10).split('-'); return `${d}/${m}/${y.slice(2)}` };
const MO = ['janv.', 'févr.', 'mars', 'avr.', 'mai', 'juin', 'juil.', 'août', 'sept.', 'oct.', 'nov.', 'déc.'];
const per = t => t.includes('Q') ? `T${t.slice(-1)} ${t.slice(2, 4)}` : `${MO[+t.slice(5, 7) - 1]} ${t.slice(2, 4)}`;
const store = (k, v) => { try { if (v === undefined) return JSON.parse(localStorage.getItem('macro-' + k)); localStorage.setItem('macro-' + k, JSON.stringify(v)) } catch (e) { return null } };
const lastOf = a => a?.length ? a[a.length - 1] : null, prevOf = a => a?.length > 1 ? a[a.length - 2] : null;

/* ---------- référentiels ---------- */
const CCY = ['USD', 'EUR', 'GBP', 'JPY', 'CHF', 'CAD', 'AUD', 'NZD', 'SEK', 'NOK'], G8 = CCY.slice(0, 8);
const ZONE = {USD: 'États-Unis', EUR: 'Zone euro', GBP: 'Royaume-Uni', JPY: 'Japon', CHF: 'Suisse', CAD: 'Canada', AUD: 'Australie', NZD: 'Nouvelle-Zélande', SEK: 'Suède', NOK: 'Norvège'};
const BANK = {USD: 'Fed', EUR: 'BCE', GBP: 'BoE', JPY: 'BoJ', CHF: 'BNS', CAD: 'BoC', AUD: 'RBA', NZD: 'RBNZ', SEK: 'Riksbank', NOK: 'Norges Bank'};
/* dates de décision 2027, format MMJJ */
const MEET = {USD: '0127 0317 0428 0609 0728 0915 1027 1208', EUR: '0204 0318 0429 0610 0722 0909 1028 1216', GBP: '0204 0318 0429 0617 0729 0916 1104 1216', JPY: '0122 0318 0428 0611 0722 0922 1029 1217', CHF: '0318 0624 0923 1216', CAD: '0127 0303 0428 0602 0721 0908 1027 1208', AUD: '0209 0323 0504 0622 0810 0928 1102 1214', NZD: '0210 0317 0505 0616 0804 0915 1027 1208', SEK: '0203 0324 0505 0622 0818 0922 1103 1215', NOK: '0121 0318 0505 0617 0819 0923 1104 1216'};
const today = () => { const d = new Date(); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}` };
const meets = c => MEET[c].split(' ').map(x => `2027-${x.slice(0, 2)}-${x.slice(2)}`), nextMeet = c => meets(c).find(d => d >= today());
const inDays = d => Math.round((Date.parse(d) - Date.parse(today())) / 864e5);
const MK = [['xyz:EUR', 'EUR/USD', 4, 'EURUSD'], ['xyz:GBP', 'GBP/USD', 4, 'GBPUSD'], ['xyz:JPY', 'USD/JPY', 2, 'USDJPY'], ['xyz:GOLD', 'Or', 1, 'GOLD'], ['xyz:SILVER', 'Argent', 2, 'SILVER'], ['xyz:COPPER', 'Cuivre', 3, 'COPPER'], ['xyz:CL', 'Pétrole WTI', 2, 'WTI'], ['xyz:BRENTOIL', 'Brent', 2, 'BRENT'], ['xyz:NATGAS', 'Gaz naturel', 3, 'NATGAS'], ['xyz:SP500', 'S&P 500', 1, 'SPX'], ['xyz:XYZ100', 'US Tech 100', 1, 'NAS100'], ['xyz:JP225', 'Japon 225', 0, 'NIKKEI'], ['BTC', 'Bitcoin', 0, 'BTCUSD'], ['ETH', 'Ethereum', 1, 'ETHUSD']];
const TV = {GOLD: 'OANDA:XAUUSD', XAUUSD: 'OANDA:XAUUSD', OR: 'OANDA:XAUUSD', SILVER: 'OANDA:XAGUSD', XAGUSD: 'OANDA:XAGUSD', COPPER: 'OANDA:XCUUSD', WTI: 'TVC:USOIL', BRENT: 'TVC:UKOIL', NATGAS: 'OANDA:NATGASUSD', SPX: 'OANDA:SPX500USD', SP500: 'OANDA:SPX500USD', NAS100: 'OANDA:NAS100USD', US30: 'OANDA:US30USD', DAX: 'OANDA:DE30EUR', NIKKEI: 'OANDA:JP225USD', DXY: 'TVC:DXY', VIX: 'TVC:VIX', BTCUSD: 'COINBASE:BTCUSD', BTC: 'COINBASE:BTCUSD', ETHUSD: 'COINBASE:ETHUSD', US10Y: 'TVC:US10Y', US02Y: 'TVC:US02Y'};
const ORDER = ['EUR', 'GBP', 'AUD', 'NZD', 'USD', 'CAD', 'CHF', 'NOK', 'SEK', 'JPY'], pairOf = (a, b) => ORDER.indexOf(a) < ORDER.indexOf(b) ? [a, b] : [b, a];
const PAIRS = G8.flatMap((a, i) => G8.slice(i + 1).map(b => pairOf(a, b).join(''))).sort();
const tvSym = s => TV[s] || (/^[A-Z]{6}$/.test(s) && CCY.includes(s.slice(0, 3)) && CCY.includes(s.slice(3)) ? 'OANDA:' + s : null);

const PAGES = {VUE: "Vue d'ensemble", GRAPH: 'Graphiques', HEAT: 'Heatmap', BC: 'Banques centrales', MACRO: 'Macro', COT: 'COT', CAL: 'Calendrier', NEWS: 'News', SAISON: 'Saisonnalité', LOTS: 'Calcul de lots'};
const S = {page: 'VUE', per: '1J', chart: store('chart') || 'EURUSD', cb: 'USD', mac: 'cpi', macC: 'USD', cot: 'EUR', sea: 'EURUSD', hi: store('hi') ?? true, nf: true, news: [], lv: {}, D: {}};

/* ---------- données ---------- */
const json = async u => { const r = await fetch(u); if (!r.ok) throw Error(r.status); return r.json() };
async function loadAll() {
  await Promise.all(['fx', 'season', 'rates', 'macro', 'cot', 'cal', 'us', 'status'].map(async n => { try { S.D[n] = await json(`data/${n}.json?v=${Math.floor(Date.now() / 3e5)}`) } catch (e) { S.D[n] ??= {err: 1} } }));
  render(); foot();
}
const has = n => S.D[n] && !S.D[n].err;
const wait = n => `<div class="pad dim">${S.D[n]?.err ? 'Source indisponible pour le moment. Elle sera retentée à la prochaine mise à jour.' : 'Chargement…'}</div>`;
const back = {'1J': 1, '1S': 5, '1M': 21, '3M': 63};
function fxAt(p) { const d = S.D.fx, n = d.days.length - 1; if (p === 'AN') { const y = d.days[n].slice(0, 4), i = d.days.findIndex(t => t >= y); return Math.max(0, i - 1) } return Math.max(0, n - back[p]) }
const cross = (a, b, i) => { const u = S.D.fx.usd; return u[b][i] / u[a][i] };
const chg = (a, b, p) => { const n = S.D.fx.days.length - 1; return (cross(a, b, n) / cross(a, b, fxAt(p)) - 1) * 100 };
const strength = p => CCY.map(c => [c, CCY.filter(x => x !== c).reduce((s, x) => s + chg(c, x, p), 0) / 9]).sort((a, b) => b[1] - a[1]);
const mac = (c, k) => S.D.macro.data[c]?.[k];

/* ---------- flux en direct ---------- */
let ws, wt = 1000, last = 0, dirty = false;
function connect() {
  ws = new WebSocket('wss://api.hyperliquid.xyz/ws');
  ws.onopen = () => { wt = 1000; last = Date.now(); for (const [c] of MK) ws.send(JSON.stringify({method: 'subscribe', subscription: {type: 'activeAssetCtx', coin: c}})) };
  ws.onmessage = e => { last = Date.now(); let m; try { m = JSON.parse(e.data) } catch (x) { return } if (m.channel !== 'activeAssetCtx') return; const {coin, ctx} = m.data, o = S.lv[coin] || {}, p = +(ctx.midPx || ctx.markPx); if (p !== o.p) { S.lv[coin] = {p, o: +ctx.prevDayPx, f: o.p ? (p > o.p ? 'fu' : 'fd') : ''}; dirty = true } };
  ws.onclose = () => { setTimeout(connect, wt); wt = Math.min(2e4, wt * 2) }; ws.onerror = () => ws.close();
}
const lc = c => { const x = S.lv[c]; return x && x.o ? (x.p / x.o - 1) * 100 : NaN };

/* ---------- briques ---------- */
const pn = (cls, t, sub, body) => `<section class="pn ${cls}"><div class="h"><b>${t}</b><span>${sub || ''}</span></div>${body}</section>`;
const tabs = (k, list, cur) => `<div class="tb">${list.map(([v, t]) => `<button data-k="${k}" data-v="${esc(v)}" class="${v === cur ? 'on' : ''}">${esc(t)}</button>`).join('')}</div>`;
function bars(p) { if (!has('fx')) return wait('fx'); const l = strength(p), m = Math.max(...l.map(x => Math.abs(x[1]))) || 1; return l.map(([c, v]) => `<div class="br"><b class="am">${c}</b><div><i style="background:var(--${v >= 0 ? 'up' : 'dn'});width:${Math.abs(v) / m * 50}%;${v >= 0 ? 'left' : 'right'}:50%"></i></div><span class="${cl(v)}">${sg(v)} %</span></div>`).join('') }
function live() { return `<table><thead><tr><th>Marché<th>Dernier<th>Var. 24 h</thead><tbody>${MK.map(([c, n, d, s]) => { const x = S.lv[c]; return `<tr data-c="${s}"><td class="am">${esc(n)}<td class="${x?.f || ''}">${x ? f(x.p, d) : '…'}<td class="${cl(lc(c))}">${sg(lc(c))} %` }).join('')}</table>` }
function risk() {
  const L = [['S&P 500', 'xyz:SP500', 1], ['US Tech 100', 'xyz:XYZ100', 1], ['Japon 225', 'xyz:JP225', 1], ['Bitcoin', 'BTC', 1], ['Cuivre', 'xyz:COPPER', 1], ['USD/JPY', 'xyz:JPY', 1], ['Or', 'xyz:GOLD', -1]].map(([n, c, s]) => [n, lc(c), lc(c) * s]).filter(x => Number.isFinite(x[1]));
  if (!L.length) return '<div class="pad dim">En attente du flux de prix…</div>'; const on = L.filter(x => x[2] > 0).length;
  return `<div class="pad"><span class="big">${on} / ${L.length}</span> marchés du côté « appétit pour le risque » sur 24 h</div><table>${L.map(([n, v, r]) => `<tr><td>${esc(n)}<td class="${cl(v)}">${sg(v)} %<td class="${cl(r)}">${r > 0 ? 'risk-on' : 'risk-off'}`).join('')}</table><div class="pad dim">Actions, bitcoin, cuivre et USD/JPY en hausse comptent comme risk-on. L'or en hausse compte comme risk-off.</div>`;
}
const rateTxt = (c, r) => c === 'USD' ? `${f(r - .125)}–${f(r + .125)}` : f(r);
function cbTable(full) {
  if (!has('rates')) return wait('rates');
  const L = Object.entries(S.D.rates.cb).map(([c, r]) => ({c, r, n: nextMeet(c)})).sort((a, b) => full ? b.r.rate - a.r.rate : (a.n || '9') < (b.n || '9') ? -1 : 1);
  return `<table><thead><tr><th>Banque<th>Taux %<th>Dernier mouvement${full ? '<th>Inflation<th>Taux réel' : ''}<th>Prochaine réunion</thead>${L.map(({c, r, n}) => { const b = Math.round((r.rate - r.prev) * 100), i = has('macro') ? lastOf(mac(c, 'cpi')) : null; return `<tr data-y="cb" data-v="${c}" class="${full && c === S.cb ? 'on' : ''}"><td><b class="am">${c}</b> ${BANK[c]}<td>${rateTxt(c, r.rate)}<td><span class="${cl(b)}">${sg(b, 0)} pb</span> <span class="dim">${jm(r.since)}</span>${full ? `<td>${i ? f(i[1], 1) : '–'}<td class="${i ? cl(r.rate - i[1]) : ''}">${i ? sg(r.rate - i[1], 1) : '–'}` : ''}<td>${n ? `${jm(n)} <span class="dim">J-${inDays(n)}</span>` : '–'}` }).join('')}</table>`;
}
const TR = [[/Core CPI/i, 'Inflation sous-jacente'], [/CPI/i, 'Inflation'], [/Core PCE/i, 'PCE sous-jacent'], [/Unemployment Rate/i, 'Taux de chômage'], [/Non-Farm/i, 'Emplois NFP'], [/Bank Holiday/i, 'Jour férié']];
const tr = t => { const x = TR.find(([r]) => r.test(t)); return x ? `${t} <span class="dim">(${x[1]})</span>` : t };
function events(only) {
  if (!has('cal')) return wait('cal'); const now = Date.now();
  let L = S.D.cal.events.filter(e => (!S.hi && !only) || /High|Medium|Holiday/.test(e[3])); if (only) L = L.filter(e => Date.parse(e[0]) > now - 36e5).slice(0, 9);
  if (!L.length) return '<div class="pad dim">Plus rien d\'important dans le calendrier de cette semaine. La semaine suivante arrive pendant le week-end.</div>';
  let day = ''; return L.map(e => { const d = new Date(e[0]), k = d.toLocaleDateString('fr-FR', {weekday: 'long', day: 'numeric', month: 'long'}), h = k !== day ? `<tr><td colspan="6" class="day">${k}` : ''; day = k; return `${h}<tr class="${+d < now ? 'past' : ''}"><td>${e[3] === 'Holiday' ? '–' : d.toLocaleTimeString('fr-FR', {hour: '2-digit', minute: '2-digit'})}<td class="g am">${esc(e[1])}<td class="g w"><i class="im ${esc(e[3])}"></i>${tr(esc(e[2]))}<td>${esc(e[4]) || '–'}<td>${esc(e[5]) || '–'}` }).join('').replace(/^/, '<table><thead><tr><th>Heure<th class="g">Zone<th class="g">Événement<th>Prévu<th>Précédent</thead>') + '</table>';
}
function newsList(n) { const l = (S.nf ? S.news.filter(x => KW.test(x.m)) : S.news).slice(0, n); return l.length ? l.map(x => `<a class="nw" target="_blank" rel="noopener" href="${esc(x.u)}"><span class="dim">${Date.now() - x.t > 864e5 ? new Date(x.t).toLocaleDateString('fr-FR', {day: '2-digit', month: '2-digit'}) : new Date(x.t).toLocaleTimeString('fr-FR', {hour: '2-digit', minute: '2-digit'})}</span><span class="am">${x.s}</span><span>${esc(x.m)}</span></a>`).join('') : `<div class="pad dim">${S.ne ? 'Fil de news indisponible pour le moment.' : 'Chargement…'}</div>` }

/* ---------- courbes ---------- */
let plots = [];
const chart = (id, h) => `<div class="ch" ${h ? `style="height:${h}px"` : ''}><canvas id="${id}"></canvas></div>`;
function draw(id, pts, o = {}) { plots.push([id, pts, o]); paint(id, pts, o) }
function paint(id, pts, o) {
  const c = $('#' + id); if (!c || pts.length < 2) return; const r = c.parentElement.getBoundingClientRect(), k = devicePixelRatio || 1, w = r.width, h = r.height; c.width = w * k; c.height = h * k;
  const x = c.getContext('2d'); x.scale(k, k); x.font = '11px Verdana,sans-serif'; x.textBaseline = 'middle'; const V = pts.map(p => p[1]); let lo = Math.min(...V), hi = Math.max(...V); if (o.zero) { lo = Math.min(0, lo); hi = Math.max(0, hi) } const pad = (hi - lo) * .07 || .5; if (!o.zero || lo < 0) lo -= pad; hi += pad;
  const R = 82, X1 = w - R, Y = v => 10 + (h - 36) * (hi - v) / (hi - lo), X = o.time ? (a => i => 6 + (X1 - 12) * (Date.parse(pts[i][0]) - a) / (Date.parse(pts[pts.length - 1][0]) - a))(Date.parse(pts[0][0])) : i => o.bars ? X1 * (i + .5) / pts.length : 6 + (X1 - 12) * i / (pts.length - 1);
  const st = (v => { const p = 10 ** Math.floor(Math.log10(v)); return [1, 2, 5, 10].map(m => m * p).find(m => m >= v) })((hi - lo) / 4), dg = o.d ?? 1;
  for (let v = Math.ceil(lo / st) * st; v <= hi; v += st) { x.fillStyle = Math.abs(v) < 1e-9 ? '#4a545e' : '#1c2228'; x.fillRect(0, Y(v), X1, 1); x.fillStyle = '#b9c0c7'; x.fillText(f(Math.abs(v) < 1e-9 ? 0 : v, dg), X1 + 8, Y(v)) }
  if (o.bars) { const bw = Math.max(1, X1 / pts.length * .72); pts.forEach((p, i) => { x.fillStyle = p[1] >= 0 ? '#2fd46c' : '#ff5447'; const a = Y(Math.max(0, p[1])), b = Y(Math.min(0, p[1])); x.fillRect((o.time ? X(i) : X(i)) - bw / 2, a, bw, Math.max(1, b - a)) }) }
  else { x.beginPath(); pts.forEach((p, i) => { if (o.step && i) x.lineTo(X(i), Y(pts[i - 1][1])); x.lineTo(X(i), Y(p[1])) }); x.strokeStyle = '#fff'; x.lineWidth = 1.6; x.stroke(); x.lineTo(X(pts.length - 1), h - 26); x.lineTo(X(0), h - 26); x.fillStyle = 'rgba(28,66,170,.5)'; x.fill() }
  const z = lastOf(pts)[1]; x.fillStyle = '#ffa028'; x.fillRect(X1, Y(z) - 9, R, 18); x.fillStyle = '#000'; x.fillText(f(z, dg), X1 + 8, Y(z));
  x.fillStyle = '#98a1ab'; const n = o.all ? pts.length : Math.min(pts.length, Math.max(2, Math.floor(X1 / 110))); for (let i = 0; i < n; i++) { const j = o.all ? i : Math.round((pts.length - 1) * i / (n - 1)); x.textAlign = o.all ? 'center' : i === 0 ? 'left' : i === n - 1 ? 'right' : 'center'; x.fillText(o.lab ? o.lab(pts[j][0]) : per(pts[j][0]), X(j), h - 11) } x.textAlign = 'left';
}
addEventListener('resize', () => { clearTimeout(paint.t); paint.t = setTimeout(() => plots.forEach(p => paint(...p)), 120) });

/* ---------- pages ---------- */
const P = {
  VUE() {
    return pn('c4', 'MARCHÉS', 'en direct', `<div class="sc" id="live">${live()}</div>`)
      + pn('c4', 'FORCE DES DEVISES', has('fx') ? 'fixing BCE du ' + jm(lastOf(S.D.fx.days)) : '', tabs('per', Object.keys(back).concat('AN').map(x => [x, x === 'AN' ? 'Année' : x]), S.per) + `<div class="pad" style="padding-inline:0">${bars(S.per)}</div>`)
      + pn('c4', 'RISQUE', '24 h', `<div id="risk">${risk()}</div>`)
      + pn('c5', 'BANQUES CENTRALES', 'par date de réunion', `<div class="sc">${cbTable()}</div>`)
      + pn('c7', 'À VENIR', 'heure de ton appareil', `<div class="sc">${events(1)}</div>`)
      + pn('', 'NEWS', 'marchés', `<div id="nl">${newsList(10)}</div>`);
  },
  GRAPH() {
    const L = ['EURUSD', 'GBPUSD', 'USDJPY', 'USDCHF', 'USDCAD', 'AUDUSD', 'NZDUSD', 'EURJPY', 'GBPJPY', 'CHFJPY', 'DXY', 'GOLD', 'SILVER', 'WTI', 'NAS100', 'SPX', 'US10Y', 'BTCUSD'];
    return pn('', esc(S.chart), 'graphique TradingView', tabs('chart', (L.includes(S.chart) ? L : [S.chart, ...L]).map(x => [x, x]), S.chart) + '<div class="tv" id="tv"></div>');
  },
  HEAT() {
    if (!has('fx')) return pn('', 'HEATMAP', '', wait('fx')); const m = Math.max(...CCY.flatMap(a => CCY.map(b => a === b ? 0 : Math.abs(chg(a, b, S.per))))) || 1, T = Object.keys(back).concat('AN').map(x => [x, x === 'AN' ? 'Année' : x]);
    return pn('c8', 'HEATMAP', 'fixing BCE du ' + jm(lastOf(S.D.fx.days)), tabs('per', T, S.per) + `<div class="sc"><table class="hm"><thead><tr><th>%${CCY.map(c => `<th>${c}`).join('')}</thead>${CCY.map(a => `<tr><td class="am">${a}${CCY.map(b => { if (a === b) return '<td class="dim">·'; const v = chg(a, b, S.per); return `<td style="background:rgba(${v >= 0 ? '18,140,66' : '184,40,30'},${Math.min(1, .12 + Math.abs(v) / m)})">${sg(v)}` }).join('')}`).join('')}</table></div><div class="pad dim">Lecture : devise de la ligne contre devise de la colonne. Vert = la devise de la ligne monte.</div>`)
      + pn('c4', 'FORCE', S.per === 'AN' ? 'Année' : S.per, `<div class="pad" style="padding-inline:0">${bars(S.per)}</div><div class="pad dim">Variation moyenne contre les 9 autres devises.</div>`)
      + pn('', 'COURS EN DIRECT', 'TradingView', '<div class="tv" id="tvx" style="height:420px"></div>');
  },
  BC() {
    if (!has('rates')) return pn('', 'BANQUES CENTRALES', '', wait('rates')); const r = S.D.rates.cb[S.cb], u = has('us') ? S.D.us : null, R = u && lastOf(u.rows), Q = u && u.rows[Math.max(0, u.rows.length - 22)];
    return pn('c7', 'TAUX DIRECTEURS', 'clique une banque', `<div class="sc">${cbTable(1)}</div><div class="pad dim">Taux réel = taux directeur moins inflation sur un an. Les dates de mouvement sont celles d\'entrée en vigueur, parfois quelques jours après l\'annonce.</div>`)
      + pn('c5', BANK[S.cb], `${rateTxt(S.cb, r.rate)} %`, chart('g1') + `<div class="pad"><p class="am">Réunions 2027</p><p>${meets(S.cb).map(d => `<span class="${d < today() ? 'dim' : ''}">${jm(d).slice(0, 5)}</span>`).join(' · ')}</p></div>`)
      + pn('c7', 'TAUX AMÉRICAINS', u ? 'Trésor, ' + jm(R[0]) : '', u ? `<table><thead><tr><th>Échéance<th>Rendement %<th>Sur 1 mois, pb</thead>${u.cols.map((n, i) => { const d = (R[i + 1] - Q[i + 1]) * 100; return `<tr><td>${n}<td>${f(R[i + 1])}<td class="${cl(d)}">${sg(d, 0)}` }).join('')}</table><div class="pad">Écart 10 ans − 2 ans : <b class="am">${sg((R[4] - R[2]) * 100, 0)} pb</b></div>` : wait('us'))
      + pn('c5', '2 ANS US', 'un an', chart('g2'))
      + pn('', 'PROBABILITÉS DE TAUX', '', '<div class="pad">Pas de source gratuite réutilisable ici pour l\'instant. À consulter directement : <a href="https://centralbank.watch/tools/economic-calendar/" target="_blank" rel="noopener">centralbank.watch</a> ou <a href="https://www.cmegroup.com/markets/interest-rates/cme-fedwatch-tool.html" target="_blank" rel="noopener">CME FedWatch</a> pour la Fed.</div>');
  },
  MACRO() {
    if (!has('macro')) return pn('', 'MACRO', '', wait('macro')); const K = {cpi: ['Inflation', 1], une: ['Chômage', 1], gdpy: ['PIB sur 1 an', 1], gdpq: ['PIB trimestriel', 1], y10: ['Taux 10 ans', 2]}, cell = (c, k) => { const a = mac(c, k), z = lastOf(a), y = prevOf(a); if (!z) return '<td>–'; const d = y ? z[1] - y[1] : 0; return `<td><b>${f(z[1], K[k][1])}</b> <span class="${Math.abs(d) < .05 ? 'dim' : 'am'}">${Math.abs(d) < .05 ? '=' : d > 0 ? '▲' : '▼'}</span><br><span class="dim">${per(z[0])}</span>` };
    const a = mac(S.macC, S.mac) || [];
    return pn('', 'MACRO PAR PAYS', 'en %, flèche = contre la publication précédente', `<div class="sc"><table><thead><tr><th>Zone<th>Taux directeur${Object.values(K).map(x => `<th>${x[0]}`).join('')}</thead>${CCY.map(c => `<tr data-y="macC" data-v="${c}" class="${c === S.macC ? 'on' : ''}"><td><b class="am">${c}</b> <span class="x">${ZONE[c]}</span><td>${has('rates') ? rateTxt(c, S.D.rates.cb[c].rate) : '–'}${Object.keys(K).map(k => cell(c, k)).join('')}`).join('')}</table></div>`)
      + pn('c7', ZONE[S.macC].toUpperCase(), K[S.mac][0] + ', %', tabs('mac', Object.entries(K).map(([k, v]) => [k, v[0]]), S.mac) + (a.length > 1 ? chart('g1') : '<div class="pad dim">Pas de série pour cet indicateur.</div>'))
      + pn('c5', 'COMPARAISON', K[S.mac][0] + ', dernière valeur', (() => { const l = CCY.map(c => [c, lastOf(mac(c, S.mac))]).filter(x => x[1]).sort((x, y) => y[1][1] - x[1][1]), m = Math.max(...l.map(x => Math.abs(x[1][1]))) || 1; return `<div class="pad" style="padding-inline:0">${l.map(([c, z]) => `<div class="br"><b class="am">${c}</b><div style="background:none"><i style="left:0;background:${z[1] >= 0 ? '#2f62d6' : 'var(--dn)'};width:${Math.abs(z[1]) / m * 100}%"></i></div><span>${f(z[1], K[S.mac][1])}</span></div>`).join('')}</div>` })());
  },
  COT() {
    if (!has('cot')) return pn('', 'COT', '', wait('cot')); const N = {GOLD: 'Or', SILVER: 'Argent', COPPER: 'Cuivre', WTI: 'Pétrole WTI', SP500: 'S&P 500', NASDAQ: 'Nasdaq 100', BTC: 'Bitcoin'}, C = S.D.cot.data;
    const R = Object.entries(C).map(([k, h]) => { const z = lastOf(h), t = Date.parse(z[0]) - 6 * 864e5, y = [...h].reverse().find(x => Date.parse(x[0]) <= t) || h[0], n = h.map(x => x[1] - x[2]), a = Math.min(...n), b = Math.max(...n), v = z[1] - z[2]; return {k, z, v, d: v - (y[1] - y[2]), oi: v / z[3] * 100, lp: z[1] / (z[1] + z[2]) * 100, i: b > a ? (v - a) / (b - a) * 100 : 50} });
    const T = (l, t) => `<table><thead><tr><th>${t}<th class="x">Longs<th class="x">Shorts<th>Net<th>Sur 1 sem.<th class="x">% longs<th>Indice<th class="g x">Position 3 ans</thead>${l.sort((a, b) => b.i - a.i).map(r => `<tr data-y="cot" data-v="${r.k}" class="${r.k === S.cot ? 'on' : ''}"><td class="am">${N[r.k] || r.k}<td class="x">${f(r.z[1], 0)}<td class="x">${f(r.z[2], 0)}<td class="${cl(r.v)}">${sg(r.v, 0)}<td class="${cl(r.d)}">${sg(r.d, 0)}<td class="x">${f(r.lp, 0)}<td>${f(r.i, 0)}<td class="x"><div class="ix"><i style="left:calc(${r.i}% - 2px)"></i></div>`).join('')}</table>`;
    return pn('c7', 'COT', 'spéculateurs, relevé du ' + jm(lastOf(C.EUR)[0]), `<div class="sc">${T(R.filter(r => CCY.includes(r.k)), 'Devise')}${T(R.filter(r => !CCY.includes(r.k)), 'Marché')}</div>`)
      + pn('c5', esc(N[S.cot] || S.cot), 'position nette, 3 ans', chart('g1', 300) + '<div class="pad dim"><p>Indice 100 = net le plus acheteur des 3 dernières années, 0 = le plus vendeur.</p><p>Contrats futures seuls, positions des non-commerciaux. « Sur 1 sem. » compare au dernier relevé vieux d\'au moins 6 jours. SEK et NOK ne sont pas couverts ici.</p></div>');
  },
  CAL() { return pn('c8', 'CALENDRIER', 'cette semaine, heure de ton appareil', tabs('hi', [['1', 'Importants'], ['0', 'Tout']], S.hi ? '1' : '0') + `<div class="sc">${events()}</div>`) + pn('c4', 'SESSIONS', 'heure de ton appareil', `<div id="ses">${sessions()}</div>`) + pn('', 'RÉUNIONS 2027', '', `<div class="sc"><table><thead><tr><th>Banque<th class="g">Dates de décision</thead>${CCY.map(c => `<tr><td><b class="am">${c}</b> ${BANK[c]}<td class="g w">${meets(c).map(d => `<span class="${d < today() ? 'dim' : ''}">${jm(d).slice(0, 5)}</span>`).join(' · ')}`).join('')}</table></div>`) },
  NEWS() { return pn('', 'NEWS', 'Reuters, CNBC, Bloomberg, FT, MarketWatch', tabs('nf', [['1', 'Marchés et macro'], ['0', 'Tout']], S.nf ? '1' : '0') + `<div id="nl">${newsList(80)}</div>`) },
  SAISON() {
    if (!has('season')) return pn('', 'SAISONNALITÉ', '', wait('season')); const a = S.sea.slice(0, 3), b = S.sea.slice(3), d = S.D.season, v = d.months.map((m, i) => [m, d.usd[b][i] / d.usd[a][i]]), B = MO.map(() => []);
    for (let i = 1; i < v.length; i++) B[+v[i][0].slice(5) - 1].push((v[i][1] / v[i - 1][1] - 1) * 100); const A = B.map(x => x.slice(-20)), M = A.map(x => x.reduce((s, y) => s + y, 0) / x.length), now = new Date().getMonth(); S.seaM = M.map((x, i) => [i, x]);
    return pn('', 'SAISONNALITÉ', `${a}/${b}, 20 dernières années`, tabs('sea', PAIRS.map(x => [x, x.slice(0, 3) + '/' + x.slice(3)]), S.sea) + chart('g1', 280))
      + pn('', 'DÉTAIL PAR MOIS', '', `<div class="sc"><table><thead><tr><th>Mois<th>Moyenne %<th>Mois en hausse<th>Meilleur %<th>Pire %</thead>${A.map((x, i) => `<tr class="${i === now ? 'on' : ''}"><td>${MO[i]}<td class="${cl(M[i])}">${sg(M[i])}<td>${x.filter(y => y > 0).length} sur ${x.length}<td class="up">${sg(Math.max(...x))}<td class="dn">${sg(Math.min(...x))}`).join('')}</table></div><div class="pad dim">Le mois en cours est surligné. Vingt observations par mois, c'est peu : une moyenne peut venir d'une ou deux années extrêmes.</div>`);
  },
  LOTS() { const v = {cap: 1000, dev: 'EUR', risk: 1, stop: 30, pair: 'EURUSD', ...store('lots')}; return pn('c7', 'CALCUL DE LOTS', 'forex', `<div class="f" id="lf"><label>Capital<input id="l-cap" type="number" min="0" value="${esc(v.cap)}"></label><label>Devise du compte<select id="l-dev">${G8.map(c => `<option ${c === v.dev ? 'selected' : ''}>${c}`).join('')}</select></label><label>Risque, %<input id="l-risk" type="number" min="0" step="0.1" value="${esc(v.risk)}"></label><label>Stop, pips<input id="l-stop" type="number" min="0" step="0.1" value="${esc(v.stop)}"></label><label>Paire<select id="l-pair">${PAIRS.map(p => `<option ${p === v.pair ? 'selected' : ''}>${p}`).join('')}</select></label></div>`) + pn('c5', 'RÉSULTAT', '', '<div class="pad" id="lr"></div>') }
};
const SES = [['Sydney', 'Australia/Sydney', 7, 16], ['Tokyo', 'Asia/Tokyo', 9, 18], ['Londres', 'Europe/London', 8, 17], ['New York', 'America/New_York', 8, 17]];
const local = z => { const p = Object.fromEntries(new Intl.DateTimeFormat('en-GB', {timeZone: z, weekday: 'short', hour: '2-digit', minute: '2-digit', second: '2-digit', hourCycle: 'h23'}).formatToParts(new Date()).map(a => [a.type, a.value])); return {...p, h: +p.hour + p.minute / 60} };
function sessions() { const n = new Date(), H = n.getHours() + n.getMinutes() / 60; return SES.map(([c, z, o, e]) => { const l = local(z), sh = ((l.h - H) % 24 + 24) % 24, a = ((o - sh) % 24 + 24) % 24, w = e - o, on = !/S(at|un)/.test(l.weekday) && l.h >= o && l.h < e, seg = (x, y) => `<i class="${on ? 'on' : ''}" style="left:${x / 24 * 100}%;width:${y / 24 * 100}%"></i>`, hm = x => { x = (x % 24 + 24) % 24; return String(Math.floor(x + .001)).padStart(2, '0') + 'h' + String(Math.round((x % 1) * 60) % 60).padStart(2, '0') }; return `<div class="tl"><span>${c} ${hm(a)}–${hm(a + w)} ${on ? '· ouvert' : ''}</span>${a + w > 24 ? seg(a, 24 - a) + seg(0, a + w - 24) : seg(a, w)}<u style="left:${H / 24 * 100}%"></u></div>` }).join('') + '<div class="pad dim">Trait orange : maintenant. Horaires habituels, hors jours fériés.</div>' }
function lots() {
  const g = i => $('#l-' + i).value, cap = +g('cap'), risk = +g('risk'), stop = +g('stop'), dev = g('dev'), pair = g('pair'); store('lots', {cap, risk, stop, dev, pair}); if (!has('fx')) return $('#lr').innerHTML = wait('fx');
  const q = pair.slice(3), pip = q === 'JPY' ? .01 : .0001, n = S.D.fx.days.length - 1, val = 1e5 * pip * cross(q, dev, n), m = cap * risk / 100, l = stop > 0 ? Math.floor(m / (stop * val) * 100 + 1e-9) / 100 : NaN;
  $('#lr').innerHTML = `<div class="big am">${f(l)} lot</div><p>Risque visé : <b>${f(m)} ${dev}</b>, risque réel : <b>${f(l * stop * val)} ${dev}</b></p><p>Valeur du pip pour 1 lot : <b>${f(val)} ${dev}</b></p><p>Taille : <b>${f(l * 1e5, 0)} unités</b> de ${pair.slice(0, 3)}</p>${l < .01 ? '<p class="dn">Sous 0,01 lot : la plupart des courtiers n\'acceptent pas cette taille. Il faudrait un stop plus court ou un risque plus grand.</p>' : ''}<p class="dim">Arrondi au 0,01 lot inférieur pour ne pas dépasser le risque visé. 1 lot = 100 000 unités. Conversion au fixing BCE du ${jm(lastOf(S.D.fx.days))}, hors spread et commissions.</p>`;
}
function widget(sel, name, cfg) { const b = $(sel); if (!b) return; b.innerHTML = '<div class="tradingview-widget-container" style="height:100%"><div class="tradingview-widget-container__widget" style="height:100%"></div></div>'; const s = document.createElement('script'); s.src = `https://s3.tradingview.com/external-embedding/embed-widget-${name}.js`; s.async = true; s.textContent = JSON.stringify(cfg); s.onerror = () => { b.innerHTML = '<div class="pad dim">TradingView ne se charge pas. Vérifie ton bloqueur de publicités.</div>' }; b.firstChild.append(s) }
const AFTER = {
  GRAPH() { widget('#tv', 'advanced-chart', {autosize: true, symbol: tvSym(S.chart) || S.chart, interval: 'D', timezone: Intl.DateTimeFormat().resolvedOptions().timeZone, theme: 'dark', style: '1', locale: 'fr', backgroundColor: '#000000', gridColor: 'rgba(40,46,54,.6)', allow_symbol_change: true, support_host: 'https://www.tradingview.com'}) },
  HEAT() { widget('#tvx', 'forex-cross-rates', {width: '100%', height: '100%', currencies: G8, isTransparent: true, colorTheme: 'dark', locale: 'fr', backgroundColor: '#000000'}) },
  BC() { if (!has('rates')) return; const r = S.D.rates.cb[S.cb]; draw('g1', [...r.hist, [today(), r.rate]], {time: 1, step: 1, d: 2, lab: t => t.slice(0, 4)}); if (has('us')) draw('g2', S.D.us.rows.filter(x => x[2]).map(x => [x[0], x[2]]), {d: 2}) },
  MACRO() { if (has('macro')) { const a = mac(S.macC, S.mac) || []; if (a.length > 1) draw('g1', a, {bars: S.mac.startsWith('gdp'), zero: S.mac.startsWith('gdp'), d: S.mac === 'y10' ? 2 : 1}) } },
  COT() { if (has('cot')) draw('g1', S.D.cot.data[S.cot].map(x => [x[0], x[1] - x[2]]), {bars: 1, zero: 1, d: 0, time: 1}) },
  SAISON() { if (has('season')) draw('g1', S.seaM, {bars: 1, zero: 1, d: 1, all: 1, lab: i => innerWidth < 600 ? MO[i][0].toUpperCase() : MO[i]}) },
  LOTS() { $('#lf').oninput = lots; lots() }
};
function render() { plots = []; $('#nav').innerHTML = Object.entries(PAGES).map(([k, v]) => `<button data-p="${k}" class="${k === S.page ? 'on' : ''}">${v.toUpperCase() === k ? v : `<i>${k}</i>${v}`}</button>`).join(''); $('#nav .on')?.scrollIntoView({block: 'nearest', inline: 'center'}); $('#pg').innerHTML = P[S.page](); AFTER[S.page]?.() }
function go(p) { if (location.hash.slice(1) !== p) location.hash = p; else { S.page = p; render() } }
addEventListener('hashchange', () => { const p = location.hash.slice(1); if (PAGES[p]) { S.page = p; render(); scrollTo(0, 0) } });
const openChart = s => { S.chart = s; store('chart', s); go('GRAPH') };
document.addEventListener('click', e => {
  const b = e.target.closest('[data-p],[data-k],[data-c],[data-y]'); if (!b) return; const d = b.dataset;
  if (d.p) return go(d.p); if (d.c) return openChart(d.c);
  const k = d.k || d.y; if (k === 'hi' || k === 'nf') { S[k] = d.v === '1'; if (k === 'hi') store('hi', S.hi) } else S[k] = d.v; if (k === 'chart') store('chart', d.v);
  if (d.y === 'cb' && S.page === 'VUE') return go('BC'); render();
});

/* ---------- commande ---------- */
const AL = {ACCUEIL: 'VUE', HOME: 'VUE', MENU: 'VUE', BANQUES: 'BC', TAUX: 'BC', CALENDRIER: 'CAL', AGENDA: 'CAL', SAISONNALITE: 'SAISON', SAISONNALITÉ: 'SAISON', LOT: 'LOTS', RISQUE: 'LOTS', HEATMAP: 'HEAT', INFO: 'NEWS', GRAPHIQUE: 'GRAPH'};
const say = m => { $('#q').value = ''; $('#q').placeholder = m; clearTimeout(say.t); say.t = setTimeout(() => $('#q').placeholder = 'Tape COT, MACRO, EURUSD, AIDE…', 6000) };
$('#cmd').onsubmit = e => {
  e.preventDefault(); const v = $('#q').value.trim().toUpperCase().replace(/[/\s.]/g, ''); $('#q').value = ''; if (!v) return;
  if (v === 'AIDE' || v === 'HELP') return say(Object.keys(PAGES).join(' ') + ' ou une paire'); const p = PAGES[v] ? v : AL[v]; if (p) return go(p);
  if (CCY.includes(v)) { S.macC = v; return go('MACRO') } if (tvSym(v)) return openChart(v);
  if (/^[A-Z]{6}$/.test(v)) return say(`« ${v} » n'est pas une paire connue`); if (/^[A-Z0-9:]{1,12}$/.test(v)) return openChart(v); say('Commande inconnue')
};
addEventListener('keydown', e => { if (!/INPUT|SELECT/.test(document.activeElement.tagName) && /^[a-z0-9]$/i.test(e.key) && !e.metaKey && !e.ctrlKey && !e.altKey) $('#q').focus() });

/* ---------- news ---------- */
const SRC = {'reuters.com': 'Reuters', 'cnbc.com': 'CNBC', 'bloomberg.com': 'Bloomberg', 'marketwatch.com': 'MarketW.', 'financialtimes.com': 'FT'};
const KW = /\b(fed|fomc|ecb|boj|boe|snb|rba|rbnz|central banks?|interest rates?|rate (cut|hike)s?|inflation|cpi|pce|payrolls?|unemployment|jobless|gdp|economy|recession|tariffs?|trade (deal|truce|war)|oil|opec|crude|gold|dollar|yen|euro|sterling|franc|bitcoin|stocks?|bonds?|treasur\w+|yields?|nasdaq|s&p|dow|markets?|hormuz)\b/i;
async function loadNews() {
  const r = await Promise.allSettled(Object.keys(SRC).map(h => json(`https://public.api.bsky.app/xrpc/app.bsky.feed.getAuthorFeed?actor=${h}&limit=40&filter=posts_no_replies`).then(j => j.feed.filter(x => !x.reason).map(({post: o}) => { const e = o.record.embed?.external || o.embed?.external, u = e?.uri || ''; return {t: +new Date(o.record.createdAt), s: SRC[h], m: e?.title || o.record.text || '', u: /^https:\/\//.test(u) ? u : `https://bsky.app/profile/${h}/post/${o.uri.split('/').pop()}`} }))));
  const seen = new Set(), l = r.flatMap(x => x.status === 'fulfilled' ? x.value : []).filter(x => x.m).sort((a, b) => b.t - a.t).filter(x => !seen.has(x.m) && seen.add(x.m)); S.ne = !l.length; if (l.length) S.news = l; if ($('#nl')) $('#nl').innerHTML = newsList(S.page === 'NEWS' ? 80 : 10);
}

/* ---------- horloge ---------- */
function clock() {
  $('#clk').innerHTML = SES.map(([c, z, o, e]) => { const l = local(z), on = !/S(at|un)/.test(l.weekday) && l.h >= o && l.h < e; return `<span><span class="am">${c}</span> ${l.hour}:${l.minute}:${l.second} <span class="${on ? 'up' : 'dn'}">${on ? 'ouvert' : 'fermé'}</span></span>` }).join('') + `<span id="net" class="${ws?.readyState === 1 ? 'up' : 'dn'}">${ws?.readyState === 1 ? 'prix en direct' : 'connexion aux prix…'}</span>`;
  if (ws?.readyState === 1) { const q = Date.now() - last; if (q > 45e3) ws.close(); else if (q > 15e3) ws.send('{"method":"ping"}') }
}
let tp = 0; function tape() { if (Date.now() - tp < 15e3 && tp) return; const l = MK.filter(([c]) => S.lv[c]); if (l.length < 12) return; tp = Date.now(); $('#tape div').innerHTML = l.map(([c, n, d, s]) => `<span data-c="${s}" style="cursor:pointer">${esc(n)} ${f(S.lv[c].p, d)} <b class="${cl(lc(c))}">${sg(lc(c))} %</b></span>`).join('').repeat(2) }
function foot() { const s = S.D.status; $('#ft').innerHTML = `${s && !s.err ? `Données mises à jour le ${new Date(s.at).toLocaleString('fr-FR', {dateStyle: 'short', timeStyle: 'short'})}. ` : ''}Sources : BCE, BRI, OCDE, Eurostat, CFTC, Trésor américain, Forex Factory, Bluesky, TradingView. Prix en direct : contrats perpétuels Hyperliquid, qui peuvent s'écarter du cours de ton courtier. Information seulement, pas un conseil d'investissement.` }
setInterval(() => { if (!dirty || document.hidden) return; dirty = false; if ($('#live')) { $('#live').innerHTML = live(); $('#risk').innerHTML = risk(); for (const k in S.lv) S.lv[k].f = '' } tape() }, 1000);
setInterval(clock, 1000); setInterval(loadNews, 12e4); setInterval(() => { if (S.page !== 'GRAPH' && S.page !== 'LOTS') loadAll() }, 9e5); setInterval(() => { if ($('#ses')) $('#ses').innerHTML = sessions() }, 6e4);
if (PAGES[location.hash.slice(1)]) S.page = location.hash.slice(1);
clock(); render(); connect(); loadNews(); loadAll();
