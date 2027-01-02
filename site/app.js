'use strict';
const $ = s => document.querySelector(s), esc = s => String(s ?? '').replace(/[&<>"']/g, c => '&#' + c.charCodeAt(0) + ';');
const f = (v, d = 2) => Number.isFinite(v) ? v.toLocaleString('fr-FR', {minimumFractionDigits: d, maximumFractionDigits: d}) : '–';
const sg = (v, d = 2) => Number.isFinite(v) ? (v > 0 ? '+' : '') + f(v, d) : '–', cl = v => !Number.isFinite(v) || !v ? '' : v > 0 ? 'up' : 'dn';
const jm = t => { const [y, m, d] = t.slice(0, 10).split('-'); return `${d}/${m}/${y.slice(2)}` };
const MO = ['janv.', 'févr.', 'mars', 'avr.', 'mai', 'juin', 'juil.', 'août', 'sept.', 'oct.', 'nov.', 'déc.'];
const per = t => t.includes('Q') ? `T${t.slice(-1)} ${t.slice(0, 4)}` : `${MO[+t.slice(5, 7) - 1]} ${t.slice(0, 4)}`;
const lastOf = a => a?.length ? a[a.length - 1] : null, prevOf = a => a?.length > 1 ? a[a.length - 2] : null;

/* ---------- référentiels ---------- */
const CCY = ['USD', 'EUR', 'GBP', 'JPY', 'CHF', 'CAD', 'AUD', 'NZD'], G8 = CCY;
const ZONE = {USD: 'États-Unis', EUR: 'Zone euro', GBP: 'Royaume-Uni', JPY: 'Japon', CHF: 'Suisse', CAD: 'Canada', AUD: 'Australie', NZD: 'Nouvelle-Zélande'};
const BANK = {USD: 'Fed', EUR: 'BCE', GBP: 'BoE', JPY: 'BoJ', CHF: 'BNS', CAD: 'BoC', AUD: 'RBA', NZD: 'RBNZ'};
/* dates de décision 2027, format MMJJ */
const MEET = {USD: '0127 0317 0428 0609 0728 0915 1117', EUR: '0204 0318 0429 0610 0722 0909 1028 1216', GBP: '0204 0318 0429 0617 0729 0916 1104 1216', JPY: '0122 0318 0428 0611 0722 0922 1029 1217', CHF: '0318 0624 0923 1216', CAD: '0127 0303 0428 0602 0721 0908 1027 1208', AUD: '0209 0323 0504 0622 0810 0928 1102 1214', NZD: '0210 0317 0505 0616 0804 0915 1027 1208'};
const today = () => { const d = new Date(); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}` };
const meets = c => MEET[c].split(' ').map(x => `2027-${x.slice(0, 2)}-${x.slice(2)}`), nextMeet = c => meets(c).find(d => d >= today());
const inDays = d => Math.round((Date.parse(d) - Date.parse(today())) / 864e5);
const ORDER = ['EUR', 'GBP', 'AUD', 'NZD', 'USD', 'CAD', 'CHF', 'JPY'], pairOf = (a, b) => ORDER.indexOf(a) < ORDER.indexOf(b) ? [a, b] : [b, a];
const PAIRS = G8.flatMap((a, i) => G8.slice(i + 1).map(b => pairOf(a, b).join(''))).sort();

const PAGES = {VUE: 'Accueil', BC: 'Banques centrales', BQ: 'Avis des banques', MACRO: 'Macro', COT: 'COT', CAL: 'Calendrier', NEWS: 'News', SAISON: 'Saisonnalité'};
const S = {page: 'VUE', per: '1J', bc: '', os: 'date', om: 'rel', mac: 'cpi', macC: 'USD', cot: 'EUR', cq: 'lev', bp: 'USDJPY', bt: '', bv: 'paire', bb: '', sea: 'EURUSD', nf: true, nc: '', nt: 'live', ntv: 0, nn: 60, uh: [], ct: 'next', ei: true, ec: '', news: [], D: {}};

/* ---------- données ---------- */
const json = async u => { const r = await fetch(u); if (!r.ok) throw Error(r.status); return r.json() };
async function loadAll() {
  try { S.D.status = await json(`data/status.json?v=${Date.now()}`) } catch (e) { S.D.status ??= {err: 1} } const key = encodeURIComponent(S.D.status.at || Math.floor(Date.now() / 3e5));
  await Promise.all(['fx', 'season', 'rates', 'macro', 'cot', 'cal', 'us', 'vix', 'surp', 'ilive', 'odds', 'eco', 'banks'].map(async n => { try { S.D[n] = await json(`data/${n}.json?v=${key}`) } catch (e) { S.D[n] ??= {err: 1} } }));
  buildCal(); render(); foot();
}
const has = n => S.D[n] && !S.D[n].err;
const wait = n => `<div class="pad dim">${S.D[n]?.err ? 'Source indisponible pour le moment. Elle sera retentée à la prochaine mise à jour.' : 'Chargement…'}</div>`;
const back = {'1J': 1, '1S': 5, '1M': 21, '3M': 63};
function fxAt(p) { const d = S.D.fx, n = d.days.length - 1; if (p === 'AN') { const y = d.days[n].slice(0, 4), i = d.days.findIndex(t => t >= y); return Math.max(0, i - 1) } return Math.max(0, n - back[p]) }
const cross = (a, b, i) => { const u = S.D.fx.usd; return u[b][i] / u[a][i] };
const chg = (a, b, p) => { const n = S.D.fx.days.length - 1; return (cross(a, b, n) / cross(a, b, fxAt(p)) - 1) * 100 };
const strength = p => CCY.map(c => [c, CCY.filter(x => x !== c).reduce((s, x) => s + chg(c, x, p), 0) / 7]).sort((a, b) => b[1] - a[1]);
const mac = (c, k) => has('eco') && eco(c, k)?.h || S.D.macro?.data?.[c]?.[k];
/* indicateurs officiels ; le 10 ans vient de l'OCDE */
const eco = (c, k) => (S.D.eco?.data?.[c] || []).find(x => x.k === k);
const fiche = c => [...(S.D.eco?.data?.[c] || []), ...(has('macro') && S.D.macro.data[c]?.y10?.length ? [{k: 'y10', n: 'Taux d\'État à 10 ans, moyenne du mois', u: '%', d: 2, s: 'OCDE', l: 'https://data-explorer.oecd.org/', h: S.D.macro.data[c].y10}] : [])];
const evl = (x, v) => x.u === 'k' ? sg(v, x.d) + ' k' : f(v, x.d) + (x.u === '%' ? ' %' : '');

/* ---------- briques ---------- */
const pn = (cls, t, sub, body, keep) => `<section class="pn ${cls}"${keep ? ` data-keep="${esc(keep)}"` : ''}><div class="h"><b>${t}</b><span>${sub || ''}</span></div>${body}</section>`;
const tabs = (k, list, cur, one) => `<div class="tb ${one ? 'one' : ''}">${list.map(([v, t]) => `<button data-k="${k}" data-v="${esc(v)}" class="${v === cur ? 'on' : ''}">${esc(t)}</button>`).join('')}</div>`;
/* sentiment : indice Fear & Greed de CNN, lu directement par le navigateur du visiteur, rien n'est stocké */
const FGZ = [[0, 25, '#e5383b', 'Peur extrême'], [25, 45, '#ff8a5c', 'Peur'], [45, 55, '#6b645a', 'Neutre'], [55, 75, '#7fd6a0', 'Avidité'], [75, 100, '#21b46a', 'Avidité extrême']], zone = v => FGZ.find(z => v < z[1]) || FGZ[4];
const FGC = [['market_momentum_sp500', 'Momentum du S&P 500', 'S&P 500 contre sa moyenne mobile 125 jours'], ['stock_price_strength', 'Force des actions', 'Plus hauts contre plus bas sur 52 semaines, NYSE'], ['stock_price_breadth', 'Largeur du marché', 'Volume des hausses contre volume des baisses'], ['put_call_options', 'Options put/call', 'Ratio put/call sur 5 jours'], ['market_volatility_vix', 'Volatilité', 'VIX contre sa moyenne mobile 50 jours'], ['safe_haven_demand', 'Valeurs refuges', 'Actions contre obligations d\'État sur 20 jours'], ['junk_bond_demand', 'Obligations à risque', 'Écart de rendement junk bonds contre investment grade']];
const CNN = '<a href="https://edition.cnn.com/markets/fear-and-greed" target="_blank" rel="noopener">CNN Fear &amp; Greed</a>';
async function loadFG() { try { const j = await json('https://production.dataviz.cnn.io/index/fearandgreed/graphdata'); if (!Number.isFinite(j.fear_and_greed?.score)) throw 0; S.fg = j } catch (e) { S.fg ??= {err: 1} } patchSent() }
function sentiment() {
  if (!S.fg) return '<div class="pad dim">Chargement…</div>'; if (S.fg.err) return `<div class="pad dim">L'indice de CNN ne répond pas pour le moment. À consulter ici : ${CNN}.</div>`;
  const g = S.fg.fear_and_greed, v = g.score, z = zone(v), P = (q, R) => `${(110 + R * Math.cos(Math.PI * (1 - q / 100))).toFixed(1)} ${(106 - R * Math.sin(Math.PI * (1 - q / 100))).toFixed(1)}`, chip = x => `<span class="num" style="color:${zone(x)[2] === '#6b645a' ? 'var(--ink)' : zone(x)[2]}">${f(x, 0)}</span>`;
  return `<svg class="gg" viewBox="0 0 220 112" role="img" aria-label="Fear and Greed ${f(v, 0)} sur 100, ${z[3]}">${FGZ.map(([a, b, c]) => `<path d="M${P(a + .7, 90)}A90 90 0 0 1 ${P(b - .7, 90)}" stroke="${c}" stroke-width="${c === z[2] ? 17 : 10}" fill="none" opacity="${c === z[2] ? 1 : .5}"/>`).join('')}<path d="M${P(v, 58)}L${P(v, 78)}" stroke="#fff" stroke-width="4" stroke-linecap="round"/></svg><div class="gt"><div class="big">${f(v, 0)}</div><div>${z[3]}</div></div>`
    + `<div class="fg4">${[['Hier', g.previous_close], ['1 sem.', g.previous_1_week], ['1 mois', g.previous_1_month], ['1 an', g.previous_1_year]].map(([t, x]) => `<div><span class="dim">${t}</span>${chip(x)}</div>`).join('')}</div>`
    + '<div class="sub">Les 7 indicateurs</div>' + FGC.filter(([k]) => Number.isFinite(S.fg[k]?.score)).map(([k, n, h]) => { const x = S.fg[k].score, y = zone(x); return `<div class="fc" title="${esc(h)}"><span>${n}</span><span class="dim">${y[3]}</span><div><i style="width:${Math.max(2, x)}%;background:${y[2]}"></i></div></div>` }).join('')
    + `<div class="pad dim" style="font-size:12.5px">Source : ${CNN}, actions américaines, relevé de ${new Date(g.timestamp).toLocaleTimeString('fr-FR', {hour: '2-digit', minute: '2-digit'})}.</div>`;
}
function vixLine() { const a = S.fg?.market_volatility_vix?.data, b = has('vix') ? S.D.vix.rows : null, z = lastOf(a), y = b && lastOf(b); if (!z && !y) return ''; const v = z ? z.y : y[1], pv = b && (z ? [...b].reverse().find(x => x[0] < new Date(z.x).toISOString().slice(0, 10)) : prevOf(b)); return `<div class="kv"><span>VIX officiel <span class="dim">${z ? 'différé, via CNN' : 'clôture du ' + jm(y[0])}</span></span><span class="num">${f(v)}${pv ? ` <span class="dim">(${sg(v - pv[1])})</span>` : ''}</span></div>` }
function sent2() {
  let h = ''; if (has('fx')) { const l = strength('1J'); h += `<div class="sub">Devises, fixing BCE du ${jm(lastOf(S.D.fx.days))}</div>` + [l[0], l[1], l[6], l[7]].map(([c, v]) => `<div class="kv"><span>${c}</span><span class="num ${cl(v)}">${sg(v)} %</span></div>`).join('') }
  if (has('cot')) { const l = CCY.map(c => [c, cotIx(c)]).sort((a, b) => b[1] - a[1]); h += '<div class="sub">Spéculateurs, indice COT 3 ans</div>' + [l[0], l[1], l[6], l[7]].map(([c, v]) => `<div class="kv" title="100 = le plus acheteur, 0 = le plus vendeur"><span>${c}</span><span class="num">${f(v, 0)}</span></div>`).join('') }
  return h + '<div class="pad"></div>';
}
function patchSent() { if (!$('#fg')) return; $('#fg').innerHTML = sentiment(); $('#vx').innerHTML = vixLine(); $('#s2').innerHTML = sent2() }
const cotIx = c => { const n = S.D.cot.data[c].map(x => x[1] - x[2]), a = Math.min(...n), b = Math.max(...n); return b > a ? (lastOf(n) - a) / (b - a) * 100 : 50 };
const rateTxt = (c, r) => c === 'USD' ? `${f(r - .125)}–${f(r + .125)}` : f(r);
function cbTable(full) {
  if (!has('rates')) return wait('rates');
  const L = Object.entries(S.D.rates.cb).map(([c, r]) => ({c, r, n: nextMeet(c)})).sort((a, b) => full ? b.r.rate - a.r.rate : (a.n || '9') < (b.n || '9') ? -1 : 1);
  return `<table><thead><tr><th>Banque<th>Taux %<th class="${full ? 'x' : ''}">Dernier mouvement${full ? '<th>Inflation<th>Taux réel' : ''}<th>${innerWidth < 600 ? 'Réunion' : 'Prochaine réunion'}</thead>${L.map(({c, r, n}) => { const b = Math.round((r.rate - r.prev) * 100), i = has('macro') ? lastOf(mac(c, 'cpi')) : null; return `<tr data-y="bc" data-v="${c}"><td><b class="am">${c}</b> ${BANK[c]}<td>${rateTxt(c, r.rate)}<td class="${full ? 'x' : ''}"><span class="${cl(b)}">${sg(b, 0)} pb</span> <span class="dim">${jm(r.since)}</span>${full ? `<td>${i ? f(i[1], 1) : '–'}<td class="${i ? cl(r.rate - i[1]) : ''}">${i ? sg(r.rate - i[1], 1) : '–'}` : ''}<td>${n ? `${innerWidth < 600 ? jm(n).slice(0, 5) : jm(n) + ` <span class="dim">J-${inDays(n)}</span>`}` : '–'}` }).join('')}</table>`;
}
const TR = [[/construction pmi/i, 'activité dans la construction'], [/manufacturing (pmi|index)/i, 'activité dans l\'industrie'], [/services pmi/i, 'activité dans les services'], [/composite pmi/i, 'activité, industrie et services'], [/\bpmi\b|chicago business/i, 'activité des entreprises'], [/cushing/i, 'stocks de pétrole à Cushing'], [/crude oil imports/i, 'importations de pétrole'], [/refinery/i, 'activité des raffineries'], [/gasoline/i, 'essence'], [/distillate|heating oil/i, 'gazole et fioul'], [/natural gas/i, 'stocks de gaz'], [/jolts/i, 'offres d\'emploi'], [/u6/i, 'chômage élargi'], [/cash earnings|overtime/i, 'salaires'], [/corporate goods price/i, 'prix producteurs'], [/shop price/i, 'prix en magasin'], [/car (registrations|sales)/i, 'ventes de voitures'], [/mortgage|net lending/i, 'crédit immobilier'], [/consumer credit/i, 'crédit à la consommation'], [/money (stock|supply)|monetary base/i, 'masse monétaire'], [/house price/i, 'prix des logements'], [/building|house approvals/i, 'permis de construire'], [/construction spending/i, 'dépenses de construction'], [/factory orders|tool orders/i, 'commandes à l\'industrie'], [/household spending|consumer spending/i, 'dépenses des ménages'], [/inflation expectations|price expectations/i, 'anticipations d\'inflation'], [/wholesale/i, 'commerce de gros'], [/current account/i, 'balance courante'], [/reserves/i, 'réserves de change'], [/participation rate/i, 'taux d\'activité'], [/^(allemagne, |france, )?exports/i, 'exportations'], [/^(allemagne, |france, )?imports/i, 'importations'], [/^(allemagne, )?unemployment( change)?$/i, 'nombre de chômeurs'], [/beige book/i, 'rapport de conjoncture de la Fed'], [/bank lending/i, 'crédit bancaire'], [/core cpi|cpi excl/i, 'inflation sous-jacente'], [/\bcpi\b|hicp/i, 'inflation'], [/core pce/i, 'PCE sous-jacent'], [/\bpce price/i, 'inflation PCE'], [/\bppi\b/i, 'prix producteurs'], [/unemployment rate/i, 'chômage'], [/non-?farm (payrolls|employment)|payrolls/i, 'créations d\'emplois'], [/jobless|unemployment claims/i, 'inscriptions chômage'], [/hourly earnings|wage/i, 'salaires'], [/retail sales/i, 'ventes au détail'], [/\bgdp\b/i, 'PIB'], [/durable goods/i, 'biens durables'], [/consumer (confidence|sentiment)/i, 'confiance des ménages'], [/industrial production/i, 'production industrielle'], [/trade balance/i, 'balance commerciale'], [/crude oil/i, 'stocks de pétrole'], [/new home|home sales/i, 'ventes de logements'], [/interest rate|cash rate|bank rate|funds rate|policy rate/i, 'décision de taux'], [/minutes|summary of opinions|deliberations/i, 'compte rendu'], [/speaks|speech/i, 'discours']];
const gloss = t => TR.find(([x]) => x.test(t))?.[1] || '';
/* Fusion : Forex Factory (importance, horaire, consensus de la semaine) + biquote (résultats, semaines suivantes) */
const SYN = [[/unemployment claims/, 'initial jobless claims'], [/non-?farm employment change/, 'nonfarm payrolls'], [/non-farm/g, 'nonfarm'], [/crude oil inventories/, 'crude oil stocks'], [/uom/, 'michigan'], [/(official )?cash rate|federal funds rate|main refinancing rate|official bank rate|overnight rate|boj policy rate|snb policy rate/, 'interest rate decision'], [/core retail sales/, 'retail sales excl autos'], [/claimant count change/, 'claimant count']];
const DROP = new Set('final prelim preliminary flash revised advance second estimate index s&p global change the of eia au jibun bank hcob german french us s.a n.s.a'.split(' '));
const NRM = t => t.toLowerCase().replace(/\b([mqy])o\1\b/g, '$1/$1'), SFX = t => (NRM(t).match(/([mqy])\/\1/i) || [''])[0].toLowerCase();
const toks = t => { t = NRM(t).replace(/[(),]/g, ' '); for (const [a, b] of SYN) t = t.replace(a, b); return new Set(t.replace(/[mqy]\/[mqy]/g, '').split(/\s+/).filter(x => x && !DROP.has(x))) };
function simil(a, b) { const x = SFX(a), y = SFX(b); if (x && y && x !== y) return 0; const A = toks(a), B = toks(b); if (!A.size || !B.size) return 0; let n = 0; A.forEach(t => B.has(t) && n++); return 2 * n / (A.size + B.size) - (x !== y ? .05 : 0) }
const num = t => { const m = String(t ?? '').replace(/,/g, '').match(/^([<>]?)(-?\d*\.?\d+)\s*([%KMBT]?)/i); return m ? {v: +m[2], k: ({K: 1e3, M: 1e6, B: 1e9, T: 1e12})[m[3].toUpperCase()] || 1, d: (m[2].split('.')[1] || '').length, s: m[3].toUpperCase()} : null };
const MUL = {thousands: [1e3, ' K'], millions: [1e6, ' M'], billions: [1e9, ' Md'], trillions: [1e12, ' T']}, ctry = t => /^german/i.test(t) ? 'DE' : /^french/i.test(t) ? 'FR' : '';
function fromBQ(e) { const m = MUL[e.multiplier] || [1, '']; return {id: e.eventId, t: Date.parse(e.time), c: e.currency, z: e.countryCode, n: (e.countryCode === 'DE' ? 'Allemagne, ' : e.countryCode === 'FR' ? 'France, ' : '') + e.name, raw: e.name, per: e.period, day: e.timeMode && e.timeMode !== 'exact', hi: e.importance === 'high' ? 2 : e.importance === 'medium' ? 1 : 0, hol: e.type === 'holiday', a: e.actual, f: e.forecast, p: e.revisedPrevious ?? e.previous, d: Math.min(3, e.digits ?? 1), k: m[0], u: e.unit === 'percent' ? ' %' : m[1], src: 'flux'} }
const KEY = /\bcpi\b|pmi|\bgdp\b|retail sales|unemployment rate|payrolls|employment change|interest rate|hourly earnings|minutes|\bppi\b|\bpce\b/i;
/* statistiques voisines mais différentes : leur historique de surprises ne se prête pas */
const AUTRE = /cushing|private|\bu6\b/i;
function buildCal() {
  const Q = (S.bq || []).filter(e => CCY.includes(e.currency) && !/CFTC|Auction|Rig Count|n\.s\.a|^(Core )?(CPI|HICP)$/i.test(e.name)).map(fromBQ).map(o => { if (/(cpi|hicp|pce price|ppi).*m\/m/i.test(o.raw)) for (const k of ['a', 'f', 'p']) if (Math.abs(o[k]) > 2.5) o[k] = null; if (/rate decision/i.test(o.raw)) o.d = 2; return o }), F = has('cal') ? S.D.cal.events.filter(e => CCY.includes(e[1]) && e[3] !== 'Holiday') : [], used = new Set(), out = [];
  const end = F.length ? Math.max(...F.map(e => Date.parse(e[0]))) : 0, beg = F.length ? Math.min(...F.map(e => Date.parse(e[0]))) : 0;
  for (const e of F) {
    const t = Date.parse(e[0]), z = ctry(e[2]); let b = null, bs = .6;
    for (const q of Q) { if (q.c !== e[1] || used.has(q) || q.hol || (z ? q.z !== z : /DE|FR/.test(q.z)) || Math.abs(q.t - t) > 36e5 * 40) continue; const x = simil(e[2], q.raw) - Math.abs(q.t - t) / 36e5 * .003; if (x > bs) { bs = x; b = q } }
    const c = num(e[4]), pr = num(e[5]), I = {High: 2, Medium: 1}[e[3]] || 0;
    if (b) { used.add(b); const o = {...b, t, n: e[2], hi: I, ff: 1}; const sg = pr && b.p && Math.abs(pr.v * pr.k / b.k + b.p) < Math.abs(b.p) * .06 ? -1 : 1; if (c) { o.f = sg * c.v * c.k / b.k; o.d = Math.min(3, Math.max(b.k === c.k ? c.d : b.d, b.k === c.k ? 0 : 1)); o.src = 'consensus' } if (o.p == null && pr) o.p = pr.v * pr.k / b.k; out.push(o) }
    else { const x = c || pr; out.push({id: 'ff' + t + e[2], t, c: e[1], z: z || '', n: e[2], hi: I, a: null, f: c?.v ?? null, p: pr?.v ?? null, d: Math.max(c?.d || 0, pr?.d || 0), k: x?.k || 1, u: x?.s === '%' ? ' %' : x?.s ? ' ' + x.s.replace('B', 'Md') : '', src: 'consensus', ff: 1}) }
  }
  for (const q of Q) if (!used.has(q) && !q.hol) { const inFF = q.t >= beg - 36e5 && q.t <= end + 864e5; if (inFF && out.some(o => o.ff && o.c === q.c && simil(o.n, q.raw) > .6)) continue; out.push({...q, hi: inFF ? +(q.hi === 2) : q.hi === 2 ? 2 : +(q.hi === 1 && !/DE|FR/.test(q.z) && KEY.test(q.raw))}) }
  const R = has('surp') ? S.D.surp.data : {}, KR = Object.keys(R).map(k => [k.slice(0, 3), k.slice(4), R[k]]), A = has('ilive') ? S.D.ilive.ranges || [] : [];
  for (const o of out) {
    if (o.f == null || /rate decision/i.test(o.raw || '')) continue; const z = o.z === 'DE' ? 'German ' : o.z === 'FR' ? 'French ' : '', nm = o.ff ? o.n : z + o.raw, u = 10 ** -o.d;
    const an = A.filter(x => x.c === o.c && Date.parse(x.at) > o.t - 4 * 864e5 && Date.parse(x.at) < o.t).map(x => [simil(x.n, nm), x]).filter(x => x[0] >= .8).sort((a, b) => b[0] - a[0] || (a[1].at < b[1].at ? 1 : -1))[0];
    if (an) { o.lo = an[1].lo / o.k; o.up = an[1].hi / o.k; o.an = an[1]; continue }
    let x = o.ff && R[o.c + '|' + o.n]; if (!x) { const late = new Date(o.t).getUTCDate() > 14; let bs = .79; for (const [c, n, v] of KR) { if (c !== o.c || ctry(n) !== (z ? o.z : '') || SFX(n) !== SFX(nm) || AUTRE.test(n) !== AUTRE.test(nm)) continue; const m = simil(n, nm) + (/^(flash|prelim|advance)/i.test(n) === late ? .01 : 0); if (m > bs) { bs = m; x = v } } }
    if (x && x[0] > 0) { const h = Math.max(u, Math.round(x[0] / o.k / u) * u); o.lo = o.f - h; o.up = o.f + h; o.sn = x[1] }
  }
  out.forEach(o => o.n = nom(o.n));
  const old = new Map((S.ev || []).map(o => [o.id + o.t, o.a])); out.forEach(o => { if (S.ev && o.a != null && old.has(o.id + o.t) && old.get(o.id + o.t) == null) o.pop = 1 });
  S.ev = out.sort((a, b) => a.t - b.t || b.hi - a.hi);
}
async function loadBQ() { try { const d = x => new Date(Date.now() + x * 864e5).toISOString().slice(0, 10) + 'T00:00:00Z', g = (a, b) => json(`https://biquote.io/api/calendar?from=${d(a)}&to=${d(b)}&countries=US,EU,DE,FR,GB,JP,CH,CA,AU,NZ&limit=500`); S.bq = (await Promise.all([g(-7, 0), g(0, 7), g(7, 15)])).flat().filter((e, i, a) => a.findIndex(x => x.id === e.id) === i); S.bqe = 0 } catch (e) { S.bqe = 1 } patchCal() }
const val = (o, v) => v == null || !Number.isFinite(v) ? '–' : f(Math.abs(v) < 10 ** -o.d / 2 ? 0 : v, o.d) + o.u;
const HEBDO = /\bEIA (?!Short)|crude oil inventories|natural gas storage|claims|bond investment|investment in japan|mortgage applications/i, MOIS = ['janvier', 'février', 'mars', 'avril', 'mai', 'juin', 'juillet', 'août', 'septembre', 'octobre', 'novembre', 'décembre'];
/* période mesurée, en toutes lettres : « déc. 26 » se lisait comme un 26 décembre */
const perOf = o => HEBDO.test(o.n) ? `semaine au ${o.per.slice(8, 10)}/${o.per.slice(5, 7)}` : /q\/q/i.test(o.n) ? `T${Math.floor(+o.per.slice(5, 7) / 3 + .7)} ${o.per.slice(0, 4)}` : `chiffre de ${MOIS[+o.per.slice(5, 7) - 1]}`.replace(/de ([ao])/, "d'$1");
const nom = t => t.replace(/\b(S&P Global|au Jibun Bank|procure\.ch|HCOB) (?=.*PMI)/i, '');
const soon = t => { const d = t - Date.now(), H = Math.floor(d / 36e5), M = Math.floor(d % 36e5 / 6e4), z = Math.floor(d % 6e4 / 1e3); return H > 48 ? `${Math.floor(H / 24)} j` : H ? `${H} h ${String(M).padStart(2, '0')}` : `${M}:${String(z).padStart(2, '0')}` };
function nextEv() {
  const e = (S.ev || []).filter(o => o.hi && !o.day && o.t > Date.now()), x = e[0]; if (!x) return ''; const same = e.filter(o => o.t === x.t && o.c === x.c).sort((a, b) => b.hi - a.hi)[0];
  return `<div class="nx"><div><span class="dim">Prochaine data, ${same.c}</span><br><b>${esc(same.n)}</b> <span class="dim">${gloss(same.n)}</span></div><span class="num">${soon(same.t)}</span></div>`;
}
/* bande orange = fourchette, trait blanc = attendu, point = publié, trait gris = précédent */
function rng(o) {
  const V = [o.lo, o.up, o.f, o.a, o.p].filter(v => v != null && Number.isFinite(v)); if (o.f == null || V.length < 2) return ''; let a = Math.min(...V), b = Math.max(...V); if (a === b) return ''; const g = (b - a) * .08; a -= g; b += g; const X = v => ((v - a) / (b - a) * 100).toFixed(1);
  return `<div class="rg">${o.lo != null ? `<i style="left:${X(o.lo)}%;width:${(X(o.up) - X(o.lo)).toFixed(1)}%"></i>` : ''}${o.p != null ? `<u class="p" style="left:${X(o.p)}%" title="Précédent"></u>` : ''}<u style="left:${X(o.f)}%" title="Attendu"></u>${o.a != null ? `<em style="left:${X(o.a)}%" title="Publié"></em>` : ''}</div>`;
}
const verdict = o => { if (o.a == null || o.f == null) return ''; const e = 10 ** -o.d / 2, d = o.a - o.f; if (Math.abs(d) < e) return 'conforme'; const w = d > 0 ? 'au-dessus' : 'en dessous'; return o.lo != null && (o.a > o.up + 1e-9 || o.a < o.lo - 1e-9) ? `<b class="am">${w} de la fourchette</b>` : w + ' de l\'attendu' };
const evTime = o => o.day ? 'journée' : new Date(o.t).toLocaleTimeString('fr-FR', {hour: '2-digit', minute: '2-digit'});
function evCard(o) {
  const vals = o.f != null || o.p != null || o.a != null, late = o.a == null && o.t < Date.now() && Date.now() - o.t < 216e5, tip = o.an ? 'Prévisions d\'analystes relevées par investingLive' + (o.an.d.length ? ' : ' + o.an.d.map(([v, q]) => `${val(o, v / o.k)} (${f(q, 0)} %)`).join(', ') : '') : o.lo != null ? `Estimation : 8 publications sur 10 sont tombées dans cet écart (${o.sn} dernières)` : 'Pas d\'historique suffisant', es = o.an || o.lo == null ? '' : ' est.';
  return `<article class="ev ${o.pop ? 'pop' : ''}"><div class="et"><span class="num">${evTime(o)}</span><em>${o.c}<i class="im ${['', 'Medium', 'High'][o.hi]}"></i></em></div><div class="en">${esc(o.n)}${o.per || gloss(o.n) ? `<br><span class="dim">${[gloss(o.n), o.per && perOf(o)].filter(Boolean).join(', ')}</span>` : ''}</div>${vals ? `<div class="e5"><div><span>Bas${es}</span><b title="${esc(tip)}">${val(o, o.lo)}</b></div><div class="x5"><span>Attendu${o.f != null && o.src === 'flux' ? '*' : ''}</span><b>${val(o, o.f)}</b></div><div><span>Haut${es}</span><b title="${esc(tip)}">${val(o, o.up)}</b></div><div><span>Précédent</span><b>${val(o, o.p)}</b></div><div class="pu ${o.a != null ? 'ok' : ''}"><span>Publié</span><b>${o.a != null ? val(o, o.a) : late ? 'attente' : '–'}</b></div></div>${o.an ? `<div class="vd"><a href="${esc(o.an.u)}" target="_blank" rel="noopener">Vraies prévisions d'analystes</a> <span class="dim">${o.an.d.map(([v, q]) => `${val(o, v / o.k)} : ${f(q, 0)} %`).join(', ')}</span></div>` : ''}${rng(o)}${verdict(o) ? `<div class="vd dim">${verdict(o)}</div>` : ''}` : ''}</article>`;
}
function evList(all) {
  if (!S.ev || !S.ev.length && !S.bqe) return '<div class="pad dim">Chargement…</div>'; const now = Date.now(); let L = S.ev.filter(o => (S.ei ? o.hi : 1) && (!all || !S.ec || o.c === S.ec)); L = S.ct === 'pub' ? L.filter(o => o.t <= now && (o.a != null || o.f != null)).reverse() : L.filter(o => o.t > now - 12e4);
  if (!L.length) return '<div class="pad dim">Rien sur ce filtre.</div>'; const D = t => new Date(t).toDateString(), t0 = D(now), t1 = D(now + 864e5), ty = D(now - 864e5); let day = '';
  return L.slice(0, all ? 200 : 40).map(o => { const k = D(o.t), h = k !== day ? `<div class="day">${k === t0 ? 'Aujourd\'hui, ' : k === t1 ? 'Demain, ' : k === ty ? 'Hier, ' : ''}${new Date(o.t).toLocaleDateString('fr-FR', {weekday: 'long', day: 'numeric', month: 'long'})}</div>` : ''; day = k; return h + evCard(o) }).join('');
}
const evTabs = () => tabs('ct', [['next', 'À venir'], ['pub', 'Publiées']], S.ct) , evNote = '<div class="pad dim" style="font-size:12.5px">Sans mention : vraies prévisions d\'analystes, publiées par investingLive avant les grosses data. « est. » : estimation, l\'attendu plus ou moins l\'écart qui a contenu 8 publications sur 10 (jusqu\'à 36 publications, consensus Forex Factory). L\'astérisque signale un attendu provisoire de biquote, remplacé par Forex Factory la semaine de la publication.</div>';
function patchCal() { buildCal(); const c = $('#cal'); if (c) { const y = c.scrollTop; c.innerHTML = evList(S.page === 'CAL') + evNote; c.scrollTop = y; S.ev.forEach(o => o.pop = 0) } if ($('#nx')) $('#nx').innerHTML = nextEv(); if ($('#nl')) showNews() }

const dataNews = () => (S.ev || []).filter(o => o.a != null && o.t < Date.now() && o.t > Date.now() - 6048e5 && (o.hi || o.ff && o.f != null)).map(o => ({t: o.t, s: 'Data', data: 1, hi: o.hi, m: o.n, k: [o.c], o}));
/* FinancialJuice a fermé son RSS public le 31/12/2026. Leur nouveau widget officiel, gratuit et prévu pour les sites, a 10 s de retard : c'est l'onglet « Direct ». Il vient d'un autre site, donc on ne peut ni lire ni colorer ses titres. */
try { localStorage.removeItem('fj'); localStorage.removeItem('fjq') } catch (e) {}
const liveNews = () => (!has('ilive') ? [] : (S.D.ilive.news || []).map(x => ({t: Date.parse(x[0]), s: 'investingLive', m: x[1], u: x[2], k: Object.keys(TAG).filter(k => TAG[k].test(x[1]))})));
/* Un fil = des titres + un curseur par source. Une source bavarde remonte moins loin : on n'affiche que jusqu'à l'horizon où toutes sont chargées, sinon il y aurait des trous. */
const fil = top => ({L: [], cur: {}, top, vide: 0, busy: false}), LIVE = {...fil(0), L: S.news}; let ARCH = null;
const HUIT = () => { const d = new Date(); d.setHours(8, 0, 0, 0); return Math.min(Date.now(), +d) }, MINUIT = () => new Date().setHours(0, 0, 0, 0);
const debut = () => S.nt === 'nuit' ? HUIT() : S.nt === 'hier' ? MINUIT() : S.nt === 'date' ? S.ntv : 0;
function leFil() { const t = debut(); if (!t) return LIVE; if (!ARCH || ARCH.top !== t) { ARCH = fil(t); Object.keys(SRC).forEach(h => ARCH.cur[h] = new Date(t).toISOString()) } return ARCH }
const horizon = F => { const c = Object.values(F.cur).filter(Boolean).map(x => Date.parse(x)); return c.length ? Math.max(...c) : 0 };
const picked = (F = LIVE) => { const h = horizon(F), z = F.top || Infinity, L = F.L.concat(dataNews(), liveNews()).filter(x => x.t >= h && x.t <= z && (x.data ? x.hi || !S.nf : !S.nf || keepNews(x))).sort((a, b) => b.t - a.t); classer(L); return S.nc ? L.filter(x => S.nc === '!' ? x.i === 2 : x.k.includes(S.nc)) : L };
/* Importance d'un titre, calculée sur ses mots : 2 = rouge, 1 = orange, 0 = rien. r = effet probable sur l'appétit pour le risque, seulement quand le titre est sans ambiguïté. */
const MOU = /^(commentary|opinion|analysis|explainer|how|why|what|who|when|where|here'?s|inside|photos?|the first images|after|from .+ to|(two|three|four|five|six|seven|\d+) \w+ (things|charts|ways|factors|stocks)|three factors|comment|pourquoi|ce que)\b|\?$|\bcharts?\b|stocks? (making|to)|morning (juice|kickstart)|session prep|fjelite|week ahead|need to know|market wrap|matrix|implied vol|expected move|en images|^listen|^watch:|(under|out)performs?\b|favou?rite.{0,3} stocks|guide to\b|newsletter|\bcould now\b|^(should|can|is|are|do|does) (a|an|you|i|the|we)\b|one thing|dreams?\b/i;
const NIE = /\b(no|not|nobody|denies|denied|deny|rejects?|rejected|refuses?|without|collapses?|violat\w+|breach\w*|unlikely|doubts?|won't|didn.?t|doesn.?t|isn.?t|rules? out|ends? (the )?(ceasefire|truce)|pas|aucun)\b/i;
const PAIX = /\b(ceasefire|truce|peace|trade) (deal|agreement|accord|pact|agreed|reached|begins|takes effect|signed)\b|\bagree(s|d)? (to|on) (a |an |the )?([\w-]+ ){0,3}(ceasefire|truce|deal|peace)\b|\b(pauses?|suspends?|lifts?|delays?|scraps?|removes?|cuts?|lowers?) ([\w'’.%-]+ ){0,5}(tariffs?|sanctions)\b|\bde-?escalat\w+|\breopens? ([\w'’-]+ ){0,4}(strait|hormuz|canal)\b|accord de paix|cessez-le-feu conclu/i;
const ACTE = {diplo: /\b(severs?|severed|cuts?( off)?|breaks?( off)?|suspends?|rompt|rompent) ([\w'’-]+ ){0,3}(ties|relations)\b|expels? ([\w'’-]+ ){0,4}(ambassador|diplomats?)/i,
  guerre: /\b(declares? war|state of war|invades?|invaded|invasion|ground (operation|offensive)|troops (enter|cross|land)\w*|martial law|state of emergency|coup d|military coup|coup attempt|nuclear (test|strike|weapon)|blockades?|closes? ([\w'’-]+ ){0,4}(strait|hormuz|airspace))\b|déclare la guerre|envahi/i,
  detroit: /\b(hormuz|suez canal|bab.el.mandeb|ormuz)\b.*\b(suspend\w*|clos\w*|block\w*|halt\w*|shut\w*|mines?|mined|seiz\w*|disrupt\w*|ferm\w+|bloqu\w+)\b|\b(suspend\w*|clos\w*|block\w*|halt\w*|shut\w*|mines?|seiz\w*|disrupt\w*|ferm\w+|bloqu\w+)\b.*\b(hormuz|suez canal|bab.el.mandeb|ormuz)\b/i,
  riposte: /\bretaliat(es|ed|ion|ory|ing)\b|\brépliqué\b|\briposte\b/i,
  frappe: /\b(air ?strikes?|(precision|military|missile|drone|air|aerial|retaliatory) (strikes?|attacks?)|(new|fresh|renewed|massive|major|joint|further|sweeping|widespread|deadly|more) ([\w'’“‘.,-]+ ){0,3}(strikes?|attacks|combat operations)|strikes? (on|against|across|cuba|iran|in|inside)\b|(launch\w*|carr\w+ out|order\w*|resum\w+|conduct\w*) ([\w'’“‘.,-]+ ){0,5}(strikes?|attacks?|combat operations)|struck|bomb(s|ed|ing)?|attack(s|ed)? (on|against|targeting|targeted)|attacked|missiles? (hit|fired|launched|strikes?)|(israeli|iranian|russian|ukrainian|american|saudi|chinese) (strikes?|attacks?)|fires? missiles?|explosions?|blasts?|(hit|targeted|struck) (by|in) ([\w-]+ ){0,2}(drones?|missiles?|attacks?|strikes?|projectiles?)|shoots? down|shot down)\b|\b(us|u\.s\.|israel|russia|iran|china) (strikes|attacks|hits)\b|ont frappé|frappes? (sur|contre|américaines?|israélo\S*|massives?)|tirs? de missiles/i,
  sanctions: /\b(imposes?|announces?|new|fresh|slaps?|adds?|expands?|threatens?) ([\w'’.%-]+ ){0,4}(sanctions|export (ban|curb|control)s?)\b/i,
  droits: /\b(imposes?|announces?|raises?|new|threatens?|hikes?|slaps?|doubles?|will (put|place)) ([\w'’.%-]+ ){0,5}tariffs?\b|\btariffs? of \d|\d+% tariffs?/i,
  krach: /\b(bank (failure|collapse|run)|(sovereign|debt) default|defaults? on|credit rating (cut|downgrade)|downgrades? ([\w'’-]+ ){0,3}(rating|sovereign)|circuit breaker|trading halted)\b/i};
const POIDS = /\b(us|u\.s\.|american?|trump|pentagon|washington|états-unis|nato|otan|iran\w*|chin\w+|beijing|taiwan\w*|cub\w+|havana|havane|north korea\w*|hormuz|nuclear|oil|opec)\b/i, GREVE = /\b(union|workers?|walkout|rail|pilots?|teachers?|nurses?|dockworkers?|strike price|syndicat)\b/i;
const BANQ = /\b(fed|fomc|federal reserve|ecb|bce|boe|bank of england|boj|bank of japan|snb|boc|bank of canada|rba|rbnz|pboc)\b/i, CHEF = /\b(warsh|lagarde|ueda|bailey|schlegel|macklem|bullock|breman|fed chair|bessent)\b/i, MONET = /\b(rates?|hikes?|cuts?|inflation|policy|intervention|easing|tightening|yen|dollar|neutral|taux)\b/i;
const DECID = /\b(raises?|hikes?|cuts?|lowers?|holds?|keeps?|leaves?|maintains?|relève|abaisse|maintient) ([\w'’.%-]+ ){0,6}(rates?|taux)\b|\brate decision\b|\binterest rate actual\b|\bemergency (meeting|rate)\b/i, PEUTETRE = /\b(could|may|might|seen|expect\w*|likely|bets?|forecasts?|should|would|says?|to (cut|hike|raise|hold)|if|poll|traders|analysts?|economists?|goldman|jpmorgan|ubs|citi|bofa|ing)\b/i;
const CHIF = /\bactual\b/i, GROS = /\b(cpi|hicp|pce|non-?farm|payrolls?|unemployment rate|gdp|retail sales|ism|employment change|average (hourly )?earnings)\b/i, PAYS = /\b(french|german|italian|spanish|dutch|belgian|portuguese|austrian|irish|greek|finnish|swedish|norwegian|swiss kof)\b/i, INTERV = /\b(fx|currency|yen|forex) intervention\b|\binterven(es?|ed) ([\w'’-]+ ){0,4}(yen|currency|fx|forex|market)/i, OPEP = /\bopec\+? ([\w'’-]+ ){0,5}(cuts?|raises?|hikes?|output|agrees?|increase)/i;
const ZN = /\b(us|u\.s\.|euro ?zone|euro area|eurozone|uk|japan(ese)?|tokyo|swiss|switzerland|canad\w+|australia\w*|new zealand|nz|german (cpi|hicp))\b/i, REAC = /\b(voices?|condemns?|urges?|calls? (for|on)|reacts?|reactions?|concerns?|celebrat\w+|spokes(person|man|woman) on|justify|evidence|legality|supports|consult\w*|réagi\w+|condamne)\b/i;
/* FAIT = quelque chose vient de se passer ; FUTUR = craint ou attendu ; DEBAT = réaction, analyse, récit : ces deux-là ne sont jamais rouges */
const FAIT = /\b(launch(es|ed)?|resumes?|resumed|struck|strikes? iran|hits?|bombs|bombed|attacked|retaliates|retaliated|fires?|fired|shoots?|shot down|confirms?|confirmed|orders?|ordered|announces?|announced|declares?|declared|invades?|invaded|kills?|killed|targeted|severs?|severed|expels?|suspends?|suspended|closes?|closed|blocks?|blocked|halts?|halted|seizes?|seized|imposes?|imposed|raises?|raised|slaps?|doubles?|says|hikes?|defaults?|cuts?|downgrades?)\b|ont (lancé|frappé|répliqué)|a (lancé|frappé|répliqué)|\b(us|u\.s\.|israel|russia|iran|china) (strikes|attacks|hits)\b|(air)?strikes? (on|against) (?!.*\b(after|since)\b)/i;
const FUTUR = /\b(expected to|could|may|might|would|weighs?|considers?|plans?|fears?|threat(s|ens?|ened)?|looms?|potential|possible|if|prepar\w+|set to|likely|mulls?|warns?|seen|ahead of|wants?|vows?)\b/i;
const DEBAT = /\b(stirs?|tests?|deepens?|hopes?|a look at|visited|visits|aftermath|legacy|divided|justif\w+|rifts?|why|how|what|our (reporter|correspondent)|reporter|exiles?|politics|democrats?|congress|congressional|lawmakers?|analysts?|podcast|up-close|close-up|since|before|secretive|ambitions?|region face|disruptions?|residents|opinion|analysis|live (updates|blog)|follow|watch|happening now|decades?|battlefield|prévisibles|réagit|on en parle|comment|pourquoi|says? (experts?|economists?)|cast(s|ing)? doubt|power to|clear the|end game|takes an|in pictures|video|footage|images?|strikes? (deepen|test|stir|put|raise|lift|send|weigh))\b|[’']s ([\w-]+ )?(iran|cuban?|war) (strikes?|attacks?|war|gamble)|^(after|with|amid|as)\b/i;
function noter(x) {
  if (x.data) return {n: x.hi ? 2 : 1, r: '', a: ''}; const m = x.m, o = {n: 0, r: '', a: ''}, sp = SPORT.test(m) || SOFT.test(m); if (sp || MOU.test(m)) return o;
  const non = NIE.test(m), paix = PAIX.test(m), acte = paix || GREVE.test(m) && /strike/i.test(m) ? '' : Object.keys(ACTE).find(k => ACTE[k].test(m)) || '', lieu = Object.keys(LIEU).find(k => LIEU[k].test(m)) || '';
  if (paix && !non) { o.n = POIDS.test(m) || lieu ? 2 : 1; o.r = 'on'; o.a = 'paix ' + lieu }
  else if (paix) { o.n = 1 }
  else if (acte && (lieu || POIDS.test(m))) { const mou = non || REAC.test(m) || DEBAT.test(m), /* le fait doit être dans la proposition principale : « Oil climbs as US strikes Iran » parle du pétrole */ tete = m.split(/ (?:after|following|amid|as|since|après|alors que) /i)[0], fait = !mou && !FUTUR.test(tete) && FAIT.test(tete); o.n = fait && (acte === 'krach' || POIDS.test(m)) ? 2 : 1; o.r = mou ? '' : 'off'; o.a = acte + ' ' + lieu }
  else if (acte === 'krach' && !non) { o.n = 2; o.r = 'off'; o.a = acte }
  if (BANQ.test(m) && DECID.test(m) && !PEUTETRE.test(m) || INTERV.test(m) && !non || OPEP.test(m) && !/could|may|might|likely|expected|sources|poll/i.test(m) || CHIF.test(m) && GROS.test(m) && ZN.test(m) && !PAYS.test(m)) o.n = 2;
  else if (CHEF.test(m) && x.s === 'investingLive') o.n = Math.max(o.n, MONET.test(m) ? 2 : 1);
  else if (!o.n && (x.k.length || CHIF.test(m) || BANQ.test(m) || /\b(entity list|1260h)\b/i.test(m) || lieu && /\b(peace|talks|negotiat\w+|spoke with)\b/i.test(m) || /\b(trump|warsh|lagarde|ueda)\b/i.test(m) && /press conference|address the nation|to speak at/i.test(m) || x.ur && (KW.test(m) || GEO.test(m)))) o.n = 1;
  if (o.n === 1 && !o.a && !x.ur && x.s !== 'investingLive' && !MARCHE.test(m)) o.n = 0;
  return o;
}
const MARCHE = /\b(fed|fomc|ecb|boj|boe|central bank|inflation|cpi|pce|rates?|yields?|dollar|yen|euro|sterling|oil|crude|brent|opec|gold|payrolls?|jobless|unemployment|gdp|recession|tariffs?|sanctions|treasur(y|ies)|bonds?|dow|s&p|nasdaq|stocks? (market|futures|fall|rise|slide|drop|jump|rally|close)|stocks (fall|rise|slide|drop|jump|rally|close)|economy|hormuz|trump|warsh|lagarde|ueda|ceasefire|talks|peace|pétrole|bce|taux|inflation|dollar|entity list|1260h)\b/i;
/* le même événement repris par dix rédactions ne donne qu'une ligne rouge : les reprises passent en orange (3 h pour les « breaking », 12 h pour les articles) */
function classer(L) { const vu = {}; for (let j = L.length - 1; j >= 0; j--) { const x = L[j], o = x.o_ ??= noter(x); x.i = o.n; x.r = o.r; if (o.a && o.n === 2) { if (x.t - (vu[o.a] || 0) < (x.ur || x.s === 'investingLive' ? 108e5 : 432e5)) x.i = 1; else vu[o.a] = x.t } } }
/* Dernière minute : un même pays, sur un sujet grave, cité par 5 rédactions en 45 minutes, ou par 2 dont une qui écrit « urgent » ou « breaking » */
const assez = L => { const n = new Set(L.map(x => x.s)).size; return n >= 5 || n >= 2 && L.some(x => x.ur) };
const LIEU = {'Cuba': /\bcuban?s?\b|havana|la havane/i, 'Iran': /\biran(ian)?s?\b|tehran|téhéran/i, 'Israël': /\bisraeli?s?\b|israël|\bgaza\b|\bhamas\b/i, 'Russie': /\brussian?s?\b|russie|moscow|kremlin|putin/i, 'Ukraine': /ukrain|\bkyiv\b/i, 'Chine': /\bchin(a|ese|e)\b|beijing|pékin/i, 'Taïwan': /taiwan|taïwan/i, 'Corée du Nord': /north korea|pyongyang|corée du nord/i, 'Corée du Sud': /south korea|seoul|corée du sud/i, 'Venezuela': /venezuela|caracas/i, 'Liban': /lebanon|lebanese|hezbollah|\bliban\b/i, 'Syrie': /\bsyria|syrie|damascus/i, 'Irak': /\biraqi?\b|\birak\b/i, 'Yémen': /yemen|houthi|yémen/i, 'Arabie saoudite': /\bsaudi|arabie saoudite/i, 'Pakistan': /pakistan/i, 'Inde': /\bindian?\b|\binde\b/i, 'Japon': /\bjapan|\bjapon|tokyo/i, 'Mexique': /mexic|mexique/i, 'Canada': /\bcanad/i, 'Groenland': /greenland|groenland/i, 'Panama': /panama/i, 'Turquie': /turkey|turkish|turquie|türkiye/i, 'Pologne': /\bpoland|\bpolish|pologne/i, 'Europe': /\beuropean union\b|\beu\b|union européenne/i};
const GRAVE = /\b(strikes?|struck|airstrikes?|attack(s|ed)?|invasion|invades?|missiles?|war|coup|troops|explosions?|nuclear|blockade|ceasefire|tariffs?|martial law|assassinat\w+|earthquake|tsunami|frappes?|attaques?|guerre|cessez-le-feu|séisme|droits de douane)\b/i;
const propre = t => t.replace(/^[^\p{L}\d«"“'‘]+/u, '').replace(/^(breaking|urgent|live|just in|exclusive|live updates|this is a breaking news story|en direct)\s*[-:–.]\s*/i, '').replace(/^(\S+ en direct|en direct)\s*:\s*/i, '');
const foyer = (C, A) => C.findIndex(x => assez(C.filter(y => y.t >= x.t && y.t < x.t + 27e5)));
function alertes() {
  const lim = Date.now() - 432e5, N = S.news.concat(liveNews()).filter(x => x.t > lim && !SPORT.test(x.m)), out = [];
  for (const [n, re] of Object.entries(LIEU)) {
    const A = N.filter(x => re.test(x.m)).sort((a, b) => a.t - b.t), C = A.filter(x => GRAVE.test(x.m)), i = foyer(C, A); if (i < 0) continue;
    const t = C[i].t, L = A.filter(x => x.t >= t), fr = C.find(x => x.s === 'France 24' && x.t < t + 72e5 && x.m.length < 140 && !/journaliste|expliqu|décrypt|points? sur|analyse/i.test(x.m)); out.push({id: n + Math.floor(t / 36e5), n, re, A, t, L, h: fr || C[i], src: new Set(L.map(x => x.s)).size});
  }
  /* deux pays cités par les mêmes titres = une seule alerte */
  return out.sort((a, b) => b.L.length - a.L.length).filter((a, i, l) => { const A = a.A.filter(x => !l.slice(0, i).some(b => b.re.test(x.m))); return !i || foyer(A.filter(x => GRAVE.test(x.m)), A) >= 0 }).filter(a => !S.uh.includes(a.id)).sort((a, b) => b.t - a.t).slice(0, 2);
}
const hm = t => new Date(t).toLocaleTimeString('fr-FR', {hour: '2-digit', minute: '2-digit'}), lien = (x, h) => x.u ? `<a href="${esc(x.u)}" target="_blank" rel="noopener">${h}</a>` : h;
function urgent() {
  return alertes().map(a => { const U = a.L.filter(x => x !== a.h && noter(x).n).sort((x, y) => y.t - x.t).slice(0, 2), z = Math.max(...a.L.map(x => x.t)); return `<article><div class="ugh"><b>${Date.now() - a.t < 216e5 ? 'Dernière minute' : 'À la une'}</b><span>${a.n} · ${hm(a.t)} · mis à jour ${hm(z)}</span><button data-k="uh" data-v="${esc(a.id)}" aria-label="Fermer l'alerte">×</button></div><h2>${lien(a.h, esc(propre(a.h.m)))}</h2><ul>${U.map(x => `<li><span class="num">${hm(x.t)}</span> ${lien(x, esc(propre(x.m)))} <small>${x.s}</small></li>`).join('')}</ul><div class="rx" data-t="${a.t}">${rxHTML(a.t)}</div><small class="dim">${a.L.length} titres, ${a.src} rédactions. Marchés : de 15 min avant la première news à 1 h après, prix Hyperliquid.</small></article>` }).join('');
}
/* réaction des marchés autour de la première news */
const RX = {}, RXM = [['xyz:CL', 'Pétrole', 2, ' $'], ['xyz:SP500', 'S&P 500', 0, ' pts'], ['xyz:XYZ100', 'Nasdaq', 0, ' pts'], ['xyz:GOLD', 'Or', 1, ' $'], ['xyz:EUR', 'EUR/USD', 4, '']];
function rxHTML(t) {
  const R = RX[t]?.d; if (!R) return ''; const a = t - 9e5, b = t + 36e5; return R.map(([n, d, u, K]) => { if (K.length < 3) return ''; const V = K.map(x => x[1]), mi = Math.min(...V), ma = Math.max(...V), e = Math.max(0, 10 * 10 ** -d - ma + mi) / 2, lo = mi - e, hi = ma + e, X = v => (v - a) / (b - a) * 150, Y = v => 4 + 40 * (hi - v) / (hi - lo || 1), c = V[V.length - 1] - V[0], k = Math.abs(c) < 10 ** -d / 2 ? 'dim' : cl(c); return `<div><p><b>${n}</b><span class="num ${k}">${sg(c, d)}${u}</span></p><svg viewBox="0 0 150 48" preserveAspectRatio="none" role="img" aria-label="${n} après la news"><path d="M0 ${Y(V[0])}H150" stroke="#5a5048" stroke-dasharray="2 3" vector-effect="non-scaling-stroke"/><path d="M${X(t)} 0V48" stroke="#5aa2ff" vector-effect="non-scaling-stroke"/><path d="M${K.map(x => `${X(x[0]).toFixed(1)} ${Y(x[1]).toFixed(1)}`).join('L')}" fill="none" stroke="var(--${k === 'dim' ? 'dim' : k})" stroke-width="1.6" vector-effect="non-scaling-stroke"/></svg></div>` }).join('');
}
function react() {
  document.querySelectorAll('.rx[data-t]').forEach(async e => { const t = +e.dataset.t, c = RX[t] ??= {}; if (c.busy || c.at && (c.at > t + 372e4 || Date.now() - c.at < 5e4)) return; c.busy = 1; const end = Math.min(Date.now(), t + 36e5);
    try { c.d = await Promise.all(RXM.map(async ([coin, n, d, u]) => { const q = await fetch('https://api.hyperliquid.xyz/info', {method: 'POST', headers: {'Content-Type': 'application/json'}, body: JSON.stringify({type: 'candleSnapshot', req: {coin, interval: '1m', startTime: t - 9e5, endTime: end}})}); return [n, d, u, (await q.json()).map(x => [x.t, +x.c])] })); c.at = Date.now(); document.querySelectorAll(`.rx[data-t="${t}"]`).forEach(x => x.innerHTML = rxHTML(t)) } catch (x) { c.at = Date.now() } c.busy = 0 });
}
const cle = x => x.id || x.u || x.m + x.t;
const jour = t => { const k = new Date(t).toDateString(), n = Date.now(); return (k === new Date(n).toDateString() ? 'Aujourd\'hui, ' : k === new Date(n - 864e5).toDateString() ? 'Hier, ' : '') + new Date(t).toLocaleDateString('fr-FR', {weekday: 'long', day: 'numeric', month: 'long', year: new Date(t).getFullYear() === new Date().getFullYear() ? undefined : 'numeric'}) };
function newsList() {
  if (brut()) return '';
  const F = leFil(), P = picked(F), l = P.slice(0, S.nn), now = Date.now(), h = horizon(F); let day = '';
  if (!l.length && S.ne) return '<div class="pad dim">Fil de news indisponible pour le moment.</div>';
  const html = l.map(x => { const k = new Date(x.t).toDateString(), sep = k !== day ? `<div class="day">${jour(x.t)}</div>` : ''; day = k; return sep + (x.data ? `<div data-i="${esc(cle(x))}" class="nw dt i${x.i} ${now - x.t < 9e5 ? 'new' : ''}">${esc(x.m)} : <b class="num am">${val(x.o, x.o.a)}</b> <span class="dim">${x.o.f != null ? `attendu${x.o.src === 'flux' ? '*' : ''} ${val(x.o, x.o.f)}, ` : ''}précédent ${val(x.o, x.o.p)}${verdict(x.o) ? ' · ' + verdict(x.o).replace(/<[^>]+>/g, '') : ''}</span><small><span class="num">${evTime(x.o)}</span><b>Résultat</b><em>${x.k[0]}</em></small></div>` : `<${x.u ? 'a' : 'div'} data-i="${esc(cle(x))}" class="nw i${x.i} ${now - x.t < 9e5 ? 'new' : ''} ${x.pop ? 'pop' : ''}"${x.u ? ` target="_blank" rel="noopener" href="${esc(x.u)}"` : ''}>${esc(x.m)}<small><span class="num">${new Date(x.t).toLocaleTimeString('fr-FR', {hour: '2-digit', minute: '2-digit'})}</span>${x.s}${x.i && x.r ? `<i class="${x.r}">${x.r === 'off' ? 'Risque off' : 'Risque on'}</i>` : ''}${x.k.map(k => `<em>${k}</em>`).join('')}</small>${x.u ? '</a>' : '</div>'}`) }).join('');
  const fin = !Object.values(F.cur).some(Boolean) && F.L.length, stop = F.vide >= 5 && P.length <= S.nn;
  return html + `<div id="nmore" class="pad dim">${fin ? 'Début de l\'historique des sources.' : stop ? `Rien d'autre jusqu'au ${new Date(h).toLocaleDateString('fr-FR', {day: 'numeric', month: 'long'})}. <button class="lk" data-more="1">Continuer plus loin</button>` : 'Chargement des news plus anciennes…'}</div>`;
}
/* page suivante de chaque source en retard sur la cible */
async function older(F) {
  if (F.busy) return; const c0 = horizon(F); if (!c0) return; F.busy = true; const cible = c0 - 288e5, n0 = picked(F).length;
  for (let i = 0; i < 5; i++) { const H = Object.keys(F.cur).filter(h => F.cur[h] && Date.parse(F.cur[h]) > cible); if (!H.length) break;
    await Promise.all(H.map(async h => { try { const j = await page(h, F.cur[h]); j.feed.filter(x => !x.reason).forEach(({post: o}) => addPost(h, o.uri.split('/').pop(), o.record, o.embed, 0, F.L)); F.cur[h] = j.cursor && j.cursor < F.cur[h] ? j.cursor : null; F.err = 0 } catch (e) { F.err = (F.err || 0) + 1 } })); if (F.err > 20) break }
  F.busy = false; F.vide = picked(F).length > n0 + 5 ? 0 : F.vide + 1; if (F === leFil()) showNews();
}
function suite() {
  const e = $('#nmore'), n = $('#nl'); if (!e || !n) return; const bas = n.classList.contains('sc') ? n.getBoundingClientRect().bottom : innerHeight; if (e.getBoundingClientRect().top > bas + 500) return;
  const F = leFil(); if (picked(F).length > S.nn) { S.nn += 60; showNews() } else if (F.vide < 5 && !(F.err > 20)) older(F);
}
addEventListener('scroll', () => { clearTimeout(suite.t); suite.t = setTimeout(suite, 60) }, {capture: true, passive: true});
document.addEventListener('click', e => { if (e.target.closest('[data-more]')) { const F = leFil(); F.vide = 0; F.err = 0; showNews() } });
document.addEventListener('change', e => { if (e.target.id === 'seas') { S.sea = e.target.value; return render() } if (e.target.id !== 'ndt' || !e.target.value) return; const t = Date.parse(e.target.value); if (!t) return; S.nt = t > Date.now() ? 'tout' : 'date'; S.ntv = t; S.nn = 60; render(); haut(); suite() });
const haut = () => { const n = $('#nl'); if (n) n.scrollTop = 0 };
const dtl = t => { const d = new Date(t); return new Date(t - d.getTimezoneOffset() * 6e4).toISOString().slice(0, 16) };
const timeTabs = () => `<div class="tb tm">${[['live', 'Direct'], ['tout', 'Toutes les sources'], ['nuit', 'Cette nuit'], ['hier', 'Hier']].map(([v, t]) => `<button data-k="nt" data-v="${v}" class="${S.nt === v ? 'on' : ''}">${t}</button>`).join('')}<label class="${S.nt === 'date' ? 'on' : ''}">Remonter au <input type="datetime-local" id="ndt" max="${dtl(Date.now())}" value="${S.nt === 'date' ? dtl(S.ntv) : ''}"></label><a class="ext" href="https://www.financialjuice.com/home" target="_blank" rel="noopener">FinancialJuice ↗</a></div>`;
/* le widget écrit l'heure de la rédaction, à Londres, sans réglage possible : on affiche l'écart avec l'appareil */
function decal() {
  const e = $('#fjh'); if (!e) return; const n = new Date(), lo = new Date(n.toLocaleString('en-US', {timeZone: 'Europe/London'})), me = new Date(n.toLocaleString('en-US')), d = Math.round((me - lo) / 9e5) / 4, h = x => x.toLocaleTimeString('fr-FR', {hour: '2-digit', minute: '2-digit'});
  e.hidden = !d; e.innerHTML = `<b>${d > 0 ? '+' : '−'}${String(Math.abs(d)).replace('.', ',')} h</b> pour avoir ton heure : <span class="num">${h(lo)}</span> ici = <span class="num">${h(me)}</span> chez toi`;
}
setInterval(decal, 1e4);
const brut = () => S.nt === 'live', flash = () => { const f = $('#fj'); if (f && !f.src) f.src = `https://betafeed.financialjuice.com/widgets/headlines.aspx?wtype=NEWS&mode=Dark&container=fjw&width=100%25&height=${Math.max(300, f.clientHeight)}px&backC=121211&fontC=f2ede6&affurl=` };
/* Un seul bloc : « Direct » = FinancialJuice à 10 s ; les autres onglets = toutes les sources, filtrables et classées par importance. Le panneau est gardé d'un rendu à l'autre, sinon le widget se rechargerait. */
const newsCtl = () => timeTabs() + (brut() ? '' : newsTabs() + (S.page === 'NEWS' ? tabs('nf', [['1', 'Macro et géopolitique'], ['0', 'Tout']], S.nf ? '1' : '0') : ''));
const newsPn = cls => pn(cls, 'News en direct', newsSub(), `<div id="nctl">${newsCtl()}</div><div class="fj"><p id="fjh"></p><iframe id="fj" title="FinancialJuice, news en direct" scrolling="no"></iframe></div><div class="sc" id="nl"></div>`, 'news');
function newsMode() {
  if (!$('#nctl')) return; if (document.activeElement?.id !== 'ndt') $('#nctl').innerHTML = newsCtl(); const v = brut(); $('.fj').hidden = !v; $('#nl').hidden = v; $('#nst').textContent = v ? 'FinancialJuice' : S.nt === 'tout' ? 'en direct' : 'historique'; if (v) { decal(); flash() } showNews();
}
const ugBox = () => `<section id="ug">${urgent()}</section>`;
const newsTabs = () => tabs('nc', [['', 'Tout'], ['!', 'Importantes'], ...Object.keys(TAG).map(k => [k, k])], S.nc, 1), newsSub = () => '<span id="nst" class="live"></span>';

/* ---------- courbes ---------- */
let plots = [];
const chart = (id, h) => `<div class="ch" ${h ? `style="height:${h}px"` : ''}><canvas id="${id}"></canvas></div>`;
function draw(id, pts, o = {}) { plots.push([id, pts, o]); paint(id, pts, o) }
function paint(id, pts, o) {
  const c = $('#' + id); if (!c || pts.length < 2) return; const r = c.parentElement.getBoundingClientRect(), k = devicePixelRatio || 1, w = r.width, h = r.height; c.width = w * k; c.height = h * k;
  const x = c.getContext('2d'); x.scale(k, k); x.font = '11px Geist Mono,ui-monospace,Menlo,monospace'; x.textBaseline = 'middle'; const V = pts.map(p => p[1]); let lo = Math.min(...V), hi = Math.max(...V); if (o.zero) { lo = Math.min(0, lo); hi = Math.max(0, hi) } const pad = (hi - lo) * .07 || .5; if (!o.zero || lo < 0) lo -= pad; hi += pad;
  const R = 82, X1 = w - R, Y = v => 10 + (h - 36) * (hi - v) / (hi - lo), X = o.time ? (a => i => 6 + (X1 - 12) * (Date.parse(pts[i][0]) - a) / (Date.parse(pts[pts.length - 1][0]) - a))(Date.parse(pts[0][0])) : i => o.bars ? X1 * (i + .5) / pts.length : 6 + (X1 - 12) * i / (pts.length - 1);
  const st = (v => { const p = 10 ** Math.floor(Math.log10(v)); return [1, 2, 5, 10].map(m => m * p).find(m => m >= v) })((hi - lo) / 4), dg = o.d ?? 1;
  for (let v = Math.ceil(lo / st) * st; v <= hi; v += st) { x.fillStyle = Math.abs(v) < 1e-9 ? '#4b4640' : '#24221f'; x.fillRect(0, Y(v), X1, 1); x.fillStyle = '#c9c2b8'; if (o.notag || Math.abs(Y(v) - Y(lastOf(pts)[1])) > 15) x.fillText(f(Math.abs(v) < 1e-9 ? 0 : v, dg), X1 + 8, Y(v)) }
  if (o.bars) { const bw = Math.max(1, X1 / pts.length * .72); pts.forEach((p, i) => { x.fillStyle = p[1] >= 0 ? '#35d07f' : '#ff5c50'; const a = Y(Math.max(0, p[1])), b = Y(Math.min(0, p[1])); x.fillRect((o.time ? X(i) : X(i)) - bw / 2, a, bw, Math.max(1, b - a)) }) }
  else { x.beginPath(); pts.forEach((p, i) => { if (o.step && i) x.lineTo(X(i), Y(pts[i - 1][1])); x.lineTo(X(i), Y(p[1])) }); x.strokeStyle = '#ff9a2e'; x.lineWidth = 1.8; x.stroke(); x.lineTo(X(pts.length - 1), h - 26); x.lineTo(X(0), h - 26); x.fillStyle = 'rgba(255,154,46,.13)'; x.fill() }
  if (!o.notag) { const z = lastOf(pts)[1]; x.fillStyle = '#ff9a2e'; x.fillRect(X1, Y(z) - 9, R, 18); x.fillStyle = '#000'; x.fillText(f(z, dg), X1 + 8, Y(z)) }
  x.fillStyle = '#9c958b'; const n = o.all ? pts.length : Math.min(pts.length, Math.max(2, Math.floor(X1 / 110))); for (let i = 0; i < n; i++) { const j = o.all ? i : Math.round((pts.length - 1) * i / (n - 1)); x.textAlign = o.all ? 'center' : i === 0 ? 'left' : i === n - 1 ? 'right' : 'center'; x.fillText(o.lab ? o.lab(pts[j][0]) : per(pts[j][0]), X(j), h - 11) } x.textAlign = 'left';
}
addEventListener('resize', () => { clearTimeout(paint.t); paint.t = setTimeout(() => { plots.forEach(p => paint(...p)); pathDraw(); if (S.page === 'BQ') bqChart() }, 120) });

/* ---------- COT par type d'acteur ---------- */
const cotQ = () => S.D.cot[S.cq] && Object.keys(S.D.cot[S.cq]).length > 7 ? S.cq : 'gs', cotJeu = () => cotQ() === 'gs' ? S.D.cot.data : S.D.cot[cotQ()], cotSerie = k => (cotJeu()[k] || cotJeu().EUR).map(x => [x[0], x[1] - x[2]]);
function cotSig(h, i) { const N = h.slice(-5).map(x => x[1] - x[2]), z = lastOf(N), b = N.slice(0, -1).some(v => v * z < 0); return [i >= 90 ? '<span class="sgn up">Extrême achat</span>' : i <= 10 ? '<span class="sgn dn">Extrême vente</span>' : '', b ? `<span class="sgn am">Bascule ${z > 0 ? 'acheteur' : 'vendeur'}</span>` : ''].join('') }

/* ---------- avis des banques ---------- */
const BQP = ['EURUSD', 'GBPUSD', 'USDJPY', 'USDCHF', 'USDCAD', 'AUDUSD', 'NZDUSD', 'EURJPY', 'GBPJPY', 'AUDJPY', 'GOLD'], BQX = {EURJPY: 'EURUSD', GBPJPY: 'GBPUSD', AUDJPY: 'AUDUSD'}, OR = {h: null, at: 0};
const bqN = p => p === 'GOLD' ? 'Or' : p.slice(0, 3) + '/' + p.slice(3), bqD = p => p === 'GOLD' ? 0 : /JPY/.test(p) ? 1 : 4, qLab = q => `T${q[3]} 20${q.slice(0, 2)}`, qFin = q => Date.UTC(2000 + +q.slice(0, 2), q[3] * 3, 0);
const bqQ = () => { const d = new Date(), k = d.getFullYear() * 4 + Math.floor(d.getMonth() / 3); return [0, 1, 2, 3].map(i => `${String(Math.floor((k + i) / 4) % 100).padStart(2, '0')}Q${(k + i) % 4 + 1}`) };
const med = a => { const b = [...a].sort((x, y) => x - y), n = b.length; return n ? (b[n >> 1] + b[(n - 1) >> 1]) / 2 : NaN };
const bqFrais = x => Date.now() - Date.parse(x.at) < 80 * 864e5;
function bqHist(p) { if (p === 'GOLD') return OR.h || []; if (!has('fx')) return []; const F = S.D.fx, a = p.slice(0, 3), b = p.slice(3), n = F.days.length; return F.days.slice(Math.max(0, n - 260)).map((d, i) => [Date.parse(d), cross(a, b, Math.max(0, n - 260) + i)]) }
const bqVal = (x, p, q) => { const d = x.q[p]?.[q]; if (d != null || !BQX[p]) return d ?? NaN; const a = x.q[BQX[p]]?.[q], b = x.q.USDJPY?.[q]; return a && b ? a * b : NaN };
/* toutes les banques qui ont un avis sur cette paire ; l'or est complété par les objectifs repris dans la presse */
const bqL = p => [...S.D.banks.banks, ...(p === 'GOLD' ? S.D.banks.presse.map(x => ({...x, pr: 1})) : [])].filter(x => bqQ().some(q => Number.isFinite(bqVal(x, p, q)))).map(x => ({...x, fr: bqFrais(x)}));
function bqS(p, q) { const c = lastOf(bqHist(p))?.[1], V = bqL(p).filter(x => x.fr).map(x => bqVal(x, p, q)).filter(Number.isFinite), m = med(V), e = V.map(v => (v / c - 1) * 100); return {c, m, n: V.length, g: (m / c - 1) * 100, up: e.filter(x => x > .5).length, dn: e.filter(x => x < -.5).length, V} }
const bqBar = s => s.n ? `<div class="bqb" title="${s.up} à la hausse, ${s.n - s.up - s.dn} stable, ${s.dn} à la baisse"><i class="u" style="flex:${s.up}"></i><i style="flex:${s.n - s.up - s.dn}"></i><i class="d" style="flex:${s.dn}"></i></div>` : '';
function bqChg() {
  const o = [], Q = bqQ(); for (const [b, H] of Object.entries(S.D.banks.hist)) for (let i = 1; i < H.length; i++) for (const [p, v] of Object.entries(H[i].q)) { const a = H[i - 1].q[p]; if (!a) continue; const q = [...Q].reverse().find(q => a[q] != null && v[q] != null && Math.abs(v[q] / a[q] - 1) > 1e-4); if (q) o.push({b, p, q, de: a[q], a: v[q], at: H[i].at}) }
  return o.sort((x, y) => y.at < x.at ? -1 : y.at > x.at ? 1 : 0).slice(0, 14);
}
const BQRE = /\b(goldman( sachs)?|j\.?p\.? ?morgan|morgan stanley|citi(group|bank)?|bofa|bank of america|ubs|deutsche bank|barclays|hsbc|nomura|mufg|rabobank|commerzbank|soci[eé]t[eé] g[eé]n[eé]rale|socgen|cr[eé]dit agricole|cibc|scotiabank|rbc|td securities|westpac|nab|anz|danske|nordea|standard chartered|wells fargo|bnp( paribas)?|unicredit|natwest|mizuho|macquarie|jefferies)\b|\bING\b/i;
const BQA = /\b(sees?|expects?|forecasts?|targets?|raises?|cuts?|lowers?|upgrades?|downgrades?|recommends?|stays?|long|short|buy|sell|bullish|bearish|outlook|call|favou?rs?|likes|hikes?|view|average|averaging)\b/i;
const bqNews = () => liveNews().concat(S.news).filter(x => BQRE.test(x.m) && BQA.test(x.m) && !/fjelite|stocks? to|price target|job|profit|earnings|ceo|fined|lawsuit/i.test(x.m)).sort((a, b) => b.t - a.t).slice(0, 15);
function bqPhrase(p, q) {
  const s = bqS(p, q), L = bqL(p).filter(x => x.fr && Number.isFinite(bqVal(x, p, q))).sort((a, b) => bqVal(b, p, q) - bqVal(a, p, q)), d = bqD(p) === 4 ? 2 : 0; if (!s.n) return 'Aucune banque suivie ne donne de chiffre pour cette échéance.'; const [n, t] = s.dn >= s.up ? [s.dn, 'plus bas'] : [s.up, 'plus haut'];
  return `<b>${n} banque${n > 1 ? 's' : ''} sur ${s.n}</b> voi${n > 1 ? 'en' : ''}t ${p === 'GOLD' ? 'l\'or' : bqN(p)} ${t} qu'aujourd'hui à la fin du ${qLab(q)}. La médiane est à <b class="am num">${f(s.m, bqD(p) === 4 ? 3 : d)}</b>, soit ${sg(s.g, 1)} % par rapport au cours de ${f(s.c, bqD(p))}.${L.length > 1 ? ` La plus haute est ${esc(L[0].b)} (${f(bqVal(L[0], p, q), d)}), la plus basse ${esc(lastOf(L).b)} (${f(bqVal(lastOf(L), p, q), d)}).` : ''}`;
}
function bqChart() {
  const e = $('#bqc'); if (!e) return; const p = S.bp, H = bqHist(p), Q = bqQ(), L = bqL(p), w = Math.max(280, e.clientWidth), h = e.clientHeight || 300; if (H.length < 5) { e.innerHTML = '<div class="pad dim">Cours indisponible pour le moment.</div>'; return }
  const P = L.flatMap(x => Q.map(q => ({x, q, v: bqVal(x, p, q)})).filter(z => Number.isFinite(z.v))), M = Q.map(q => [qFin(q), bqS(p, q).m]).filter(z => Number.isFinite(z[1])), c = lastOf(H), V = [...H.map(x => x[1]), ...P.map(z => z.v)], lo0 = Math.min(...V), hi0 = Math.max(...V), pd = (hi0 - lo0) * .06, lo = lo0 - pd, hi = hi0 + pd, a = H[0][0], b = qFin(Q[3]) + 12 * 864e5, R = 54, X = t => 8 + (w - R - 8) * (t - a) / (b - a), Y = v => 8 + (h - 34) * (hi - v) / (hi - lo), d = bqD(p) === 4 ? 2 : 0;
  const st = (v => { const k = 10 ** Math.floor(Math.log10(v)); return [1, 2, 5, 10].map(m => m * k).find(m => m >= v) })((hi - lo) / 4), G = []; for (let v = Math.ceil(lo / st) * st; v <= hi; v += st) G.push(v);
  const sel = L.find(x => x.b === S.bb), ln = (Z, k, x = '') => `<path d="M${Z.map(z => X(z[0]).toFixed(1) + ' ' + Y(z[1]).toFixed(1)).join('L')}" fill="none" stroke="${k}" stroke-width="2" ${x}/>`;
  e.innerHTML = `<svg viewBox="0 0 ${w} ${h}" width="${w}" height="${h}" role="img" aria-label="${bqN(p)} : cours sur un an et prévisions des banques">${G.map(v => `<path d="M0 ${Y(v)}H${w - R}" stroke="#24221f"/><text x="${w - R + 6}" y="${Y(v) + 4}">${f(v, st < .01 ? 3 : d)}</text>`).join('')}<path d="M${X(c[0])} 8V${h - 26}" stroke="#5a5048" stroke-dasharray="3 3"/>${ln(H, '#d9d3ca')}${P.map(z => `<circle cx="${X(qFin(z.q))}" cy="${Y(z.v)}" r="${sel && z.x.b === S.bb ? 5 : 3.5}" fill="${sel && z.x.b === S.bb ? '#5aa2ff' : '#8a8279'}" opacity="${z.x.fr ? 1 : .35}"><title>${esc(z.x.b)}, ${qLab(z.q)} : ${f(z.v, bqD(p) === 4 ? 2 : 0)}</title></circle>`).join('')}${ln([c, ...M], '#ff9a2e')}${M.map(z => `<circle cx="${X(z[0])}" cy="${Y(z[1])}" r="4.5" fill="#ff9a2e"/>`).join('')}${sel ? ln([c, ...Q.map(q => [qFin(q), bqVal(sel, p, q)]).filter(z => Number.isFinite(z[1]))], '#5aa2ff', 'stroke-dasharray="5 4"') : ''}${Q.map(q => `<text x="${X(qFin(q))}" y="${h - 8}" text-anchor="middle">${w < 500 ? 'T' + q[3] : qLab(q)}</text>`).join('')}<text x="8" y="${h - 8}">${new Date(a).toLocaleDateString('fr-FR', {month: 'short', year: '2-digit'})}</text></svg>`;
}
async function loadOr() { if (Date.now() - OR.at < 36e5 || document.hidden) return; OR.at = Date.now(); try { const q = await fetch('https://api.hyperliquid.xyz/info', {method: 'POST', headers: {'Content-Type': 'application/json'}, body: JSON.stringify({type: 'candleSnapshot', req: {coin: 'xyz:GOLD', interval: '1d', startTime: Date.now() - 365 * 864e5, endTime: Date.now()}})}), h = (await q.json()).map(x => [x.t, +x.c]); if (h.length > 5) { OR.h = h; if (S.page === 'BQ') render() } } catch (e) { OR.at = Date.now() - 3e6 } }
const bqSrc = x => `<a href="${esc(x.u)}" target="_blank" rel="noopener">${x.pr ? 'presse, ' : ''}${bqAt(x)}</a>`, bqAt = x => x.mois ? new Date(x.at).toLocaleDateString('fr-FR', {month: 'short', year: '2-digit'}) : jm(x.at);
function bqPage() {
  if (!has('banks') || !has('fx')) return pn('', 'Avis des banques', '', wait('banks')); const Q = bqQ(); if (!Q.includes(S.bt)) S.bt = Q[3]; const q = S.bt, p = S.bp, d = bqD(p) === 4 ? 2 : 0, B = S.D.banks.banks, sb = B.find(x => x.b === S.bb) || B[0];
  const T = `<table><thead><tr><th>Paire<th>Cours<th>Médiane<th>Écart<th class="g"><span class="x">Hausse / baisse</span></thead>${BQP.map(k => [k, bqS(k, q)]).map(([k, s]) => `<tr data-y="bp" data-v="${k}" class="${k === p ? 'on' : ''}"><td class="am">${bqN(k)}<td>${f(s.c, bqD(k))}<td>${s.n ? f(s.m, bqD(k) === 4 ? 3 : bqD(k)) : '–'}<td class="${cl(s.g)}">${s.n ? sg(s.g, 1) + ' %' : '–'}<td><div class="bqr"><span class="up">${s.up}</span>${bqBar(s)}<span class="dn">${s.dn}</span></div>`).join('')}</table>`;
  const W = bqL(p).sort((a, b) => (bqVal(b, p, q) || -1) - (bqVal(a, p, q) || -1)), c = lastOf(bqHist(p))?.[1];
  const D = `<table class="bqt"><thead><tr><th>Banque${Q.map(k => `<th class="${k === q ? 'am' : ''}">${innerWidth < 600 ? 'T' + k[3] : qLab(k)}`).join('')}<th>Écart<th class="g x">Publié</thead>${W.map(x => { const v = bqVal(x, p, q); return `<tr data-y="bb" data-v="${esc(x.b)}" class="${x.b === S.bb ? 'on' : ''} ${x.fr ? '' : 'old'}"><td>${esc(x.b)}<small class="mo">${bqSrc(x)}</small>${Q.map(k => `<td class="${k === q ? 'num' : 'dim'}">${f(bqVal(x, p, k), d)}`).join('')}<td class="${cl(v - c)}">${Number.isFinite(v) ? sg((v / c - 1) * 100, 1) + ' %' : '–'}<td class="g x">${bqSrc(x)}` }).join('')}<tr class="med"><td><b>Médiane</b>${Q.map(k => `<td class="am">${f(bqS(p, k).m, bqD(p) === 4 ? 3 : d)}`).join('')}<td class="${cl(bqS(p, q).g)}">${sg(bqS(p, q).g, 1)} %<td class="x"></table>`;
  const E = `${tabs('bb', B.map(x => [x.b, x.b]), sb.b, 1)}<div class="pad dim">Document : ${bqSrc(sb)}${sb.note ? ', ' + sb.note : ''}.</div><table><thead><tr><th>Paire${Q.map(k => `<th>${innerWidth < 600 ? 'T' + k[3] : qLab(k)}`).join('')}<th>Écart<th class="x">Médiane</thead>${BQP.filter(k => Q.some(z => Number.isFinite(bqVal(sb, k, z)))).map(k => { const v = bqVal(sb, k, q), s = bqS(k, q), y = bqD(k) === 4 ? 2 : 0; return `<tr data-y="bp" data-v="${k}"><td class="am">${bqN(k)}${Q.map(z => `<td>${f(bqVal(sb, k, z), y)}`).join('')}<td class="${cl(v - s.c)}">${Number.isFinite(v) ? sg((v / s.c - 1) * 100, 1) + ' %' : '–'}<td class="x dim">${f(s.m, y || 0)}` }).join('')}</table>`;
  const C = bqChg(), N = bqNews();
  return pn('c5', 'Consensus par paire', `${new Set(B.map(x => x.b.split(',')[0])).size} banques`, tabs('bt', Q.map(k => [k, qLab(k)]), q, 1) + `<div class="sc">${T}</div>`)
    + pn('c7', bqN(p), 'cours sur un an et prévisions', `<div class="pad" style="padding-bottom:4px"><p>${bqPhrase(p, q)}</p></div><div id="bqc" class="bqc"></div><div class="lg"><span><i style="background:#d9d3ca"></i>Cours</span><span><i style="background:#ff9a2e"></i>Médiane</span><span><i style="background:#8a8279"></i>Une banque</span>${W.some(x => x.b === S.bb) ? `<span><i style="background:#5aa2ff"></i>${esc(S.bb)}</span>` : ''}</div>`)
    + pn('c7', S.bv === 'paire' ? 'Détail, ' + bqN(p) : 'Détail par banque', '', tabs('bv', [['paire', 'Par paire'], ['banque', 'Par banque']], S.bv) + (S.bv === 'paire' ? D : E) + `<div class="pad dim"><p>Prévisions de fin de trimestre lues chaque jour sur les sites des banques. « T1 » = fin mars, « T4 » = fin décembre.</p>${S.D.banks.panne?.length ? `<p class="am">Pas de réponse à la dernière lecture : ${esc(S.D.banks.panne.join(', '))}. La dernière version connue reste affichée.</p>` : ''}<p>Les nouvelles éditions sont cherchées automatiquement. Ce sont des objectifs publiés, pas les positions des banques. Un avis de plus de 80 jours est grisé et ne compte pas dans la médiane. Danske Bank publie à 3, 6 et 12 mois, BMO en moyennes de période, TD donne CAD/USD (converti). Les paires en yen sont calculées à partir des deux paires contre dollar.${p === 'GOLD' ? ' Or : objectifs repris par la presse, sauf TD.' : ''}</p></div>`)
    + pn('c5', 'Derniers changements', 'nouvelle prévision contre la précédente', (C.length ? `<table>${C.map(x => { const y = bqD(x.p) === 4 ? 2 : 0; return `<tr><td>${esc(x.b)}<small class="dim sb">${jm(x.at)}, ${qLab(x.q)}</small><td class="am">${bqN(x.p)}<td class="num"><span class="dim">${f(x.de, y)}</span> → <span class="${cl(x.a - x.de)}">${f(x.a, y)}</span><td class="x ${cl(x.a - x.de)}">${x.a > x.de ? 'Relevé' : 'Abaissé'}` }).join('')}</table>` : '<div class="pad dim">Aucun changement enregistré pour le moment.</div>') + `<div class="sub">Banques citées dans les news</div>${N.length ? N.map(x => `<a class="nw" target="_blank" rel="noopener" href="${esc(x.u || '#')}">${esc(x.m)}<small><span class="num">${jm(new Date(x.t).toISOString())}</span>${x.s}${x.k.map(k => `<em>${k}</em>`).join('')}</small></a>`).join('') : '<div class="pad dim">Rien de récent.</div>'}`);
}

/* ---------- probabilités de taux ---------- */
/* Fed : trajectoire du SOFR (Fed d'Atlanta). BoE : courbe OIS officielle. Autres : relevé hebdomadaire d'investingLive, prochaine réunion et fin d'année, réunions intermédiaires estimées. */
const COL = {USD: '#ff9a2e', EUR: '#5aa2ff', GBP: '#ff6b8b', JPY: '#f2e058', CHF: '#d9d3ca', CAD: '#b98cff', AUD: '#35d07f', NZD: '#3fd0d8'}, LAG = {EUR: 5, JPY: 4};
const RP = {USD: 'fed', EUR: 'ecb', GBP: 'boe', JPY: 'boj', CAD: 'boc', AUD: 'rba'}, plusD = (d, n) => new Date(Date.parse(d) + n * 864e5).toISOString().slice(0, 10), gap = (a, b) => Math.round((Date.parse(b) - Date.parse(a)) / 864e5);
const DEC26 = {USD: '09', EUR: '17', GBP: '17', JPY: '18', CHF: '10', CAD: '09', AUD: '08', NZD: '09'}, allMeets = c => ['2026-12-' + DEC26[c], ...meets(c)];
/* heure d'annonce locale ; la BoJ n'a pas d'heure fixe */
const HOUR = {USD: ['14:00', 'America/New_York'], EUR: ['14:15', 'Europe/Berlin'], GBP: ['12:00', 'Europe/London'], JPY: ['12:00', 'Asia/Tokyo'], CHF: ['09:30', 'Europe/Zurich'], CAD: ['09:45', 'America/Toronto'], AUD: ['14:30', 'Australia/Sydney'], NZD: ['14:00', 'Pacific/Auckland']};
function annAt(c, d) { const [h, z] = HOUR[c], u = Date.parse(`${d}T${h}:00Z`), p = Object.fromEntries(new Intl.DateTimeFormat('en-GB', {timeZone: z, hourCycle: 'h23', year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit'}).formatToParts(new Date(u)).map(x => [x.type, x.value])); return u - (Date.parse(`${p.year}-${p.month}-${p.day}T${p.hour}:${p.minute}:00Z`) - u) }
const rateAt = (c, d) => { let v = null; for (const [t, x] of S.D.rates.cb[c].hist) if (t <= d) v = x; return v };
function post(c, w) {
  const o = w.b[c]; if (!o) return null; const d = w.at.slice(0, 10), M = allMeets(c).filter(x => x > d), y = Object.keys(o.y).sort().pop(), T = o.y[y], s = o.d === 'hike' ? 1 : o.d === 'cut' ? -1 : T < 0 ? -1 : 1, mv = o.d === 'hold' ? 100 - o.p : o.p; return {c, d, M, r0: rateAt(c, plusD(d, LAG[c] || 1)), T, bp: s * mv / 4};
}
/* moindres carrés avec lissage : A x = b, plus pénalité sur les cassures de pente */
function solve(rows, n) {
  const G = [...Array(n)].map(() => Array(n + 1).fill(0)); for (const [a, b, w] of rows) for (let i = 0; i < n; i++) if (a[i]) { for (let j = 0; j < n; j++) G[i][j] += w * a[i] * a[j]; G[i][n] += w * a[i] * b }
  for (let i = 0; i < n; i++) { let p = i; for (let k = i; k < n; k++) if (Math.abs(G[k][i]) > Math.abs(G[p][i])) p = k; [G[i], G[p]] = [G[p], G[i]]; for (let k = 0; k < n; k++) if (k !== i) { const q = G[k][i] / G[i][i]; for (let j = i; j <= n; j++) G[k][j] -= q * G[i][j] } } return G.map((g, i) => g[n] / g[i]);
}
const CURVE = {
  GBP(d, f, cv) {
    const r0 = rateAt('GBP', d), h = cv.h[cv.h.length - 1][0], sp = cv.on - rateAt('GBP', h), F = t => { const x = Math.max(0, gap(d, t) / 30.4375 - 1), i = Math.min(f.length - 1, Math.floor(x)), k = Math.min(f.length - 1, i + 1); return f[i] + (f[k] - f[i]) * Math.min(1, x - i) }, M = allMeets('GBP').filter(x => x > d);
    return M.map((m, i) => { const n = gap(m, M[i + 1] || plusD(m, 42)); let a = 0; for (let k = 1; k <= n; k++) a += F(plusD(m, k)); return a / n - sp });
  },
  USD(d, W, cv) {
    const r0 = rateAt('USD', d), M = allMeets('USD').filter(x => x > d), N = [...M, '2028-01-26', '2028-03-15'], n = N.length, at = t => { let i = -1; N.forEach((m, k) => { if (m < t) i = k }); return i }, R = [];
    W.forEach(([a, v], k) => { const e = W[k + 1]?.[0] || plusD(a, 91), q = Array(n).fill(0), L = gap(a, e); let b = v - cv.sp; for (let j = 0; j < L; j++) { const i = at(plusD(a, j)); if (i < 0) b -= r0 / L; else q[i] += 1 / L } if (a < '2028') R.push([q, b, 400]) });
    const pw = S.D.odds.weeks.map(w => post('USD', w)).filter(x => x && x.M[0] === M[0]).sort((a, b) => Math.abs(gap(a.d, d)) - Math.abs(gap(b.d, d)))[0]; if (pw) R.push([N.map((_, i) => +!i), r0 + pw.bp / 100, 2000]);
    for (let i = 0; i < n - 1; i++) { const q = Array(n).fill(0); q[i + 1] += 1; q[i] -= 2; let b = 0; if (i) q[i - 1] += 1; else b = -r0; R.push([q, b, 1]) } return solve(R, n).slice(0, M.length);
  }
};
/* trajectoire d'une banque à une date : une ligne par réunion */
function build(c, d, r0, M, lv, est) { let p = r0; const P = M.map((m, i) => { const x = {d: m, r: lv[i], bp: (lv[i] - r0) * 100, inc: (lv[i] - p) * 100, est: est && i > 0 && i < M.length - 1}; p = lv[i]; return x }); return {c, d, r0, P, est} }
function snaps(c) {
  const cv = S.D.odds.curves?.[c], pw = S.D.odds.weeks.filter(w => w.b[c]), last = lastOf(pw)?.at.slice(0, 10);
  if (cv?.h?.length && CURVE[c] && gap(lastOf(cv.h)[0], last || '2000') < 12) return {src: c === 'GBP' ? 'courbe officielle de la Banque d\'Angleterre' : 'futures et options SOFR, Fed d\'Atlanta', l: cv.h.map(([d, v]) => ({d, go: () => build(c, d, rateAt(c, d), allMeets(c).filter(x => x > d), CURVE[c](d, v, cv))}))};
  return {src: 'relevé hebdomadaire d\'investingLive', l: pw.map(w => ({d: w.at.slice(0, 10), go: () => { const o = post(c, w), a = Date.parse(o.M[0]), z = Date.parse(lastOf(o.M)), e = o.T > o.bp ? 2 : 1; return build(c, o.d, o.r0, o.M, o.M.map(m => { const s = (Date.parse(m) - a) / (z - a || 1); return o.r0 + (o.bp + (o.T - o.bp) * (1 - (1 - s) ** e)) / 100 }), true) }}))};
}
function view(c) {
  if (view.k !== S.D.odds) { view.k = S.D.odds; view.m = {} } if (view.m[c]) return view.m[c]; const {src, l} = snaps(c); if (!l.length) return null; const z = lastOf(l), near = n => { const t = plusD(z.d, -n), x = [...l].sort((a, b) => Math.abs(gap(a.d, t)) - Math.abs(gap(b.d, t)))[0]; return x.d < z.d && Math.abs(gap(x.d, t)) <= n * .45 ? x.go() : null };
  const now = z.go(), w3 = near(21), w1 = near(7), t = today(), q = now.P.filter(x => x.d >= t), n = q[0], old = !n || now.P[0].d < t; return view.m[c] = {c, src, now, w1, w3: w3 && w1 && w3.d === w1.d ? null : w3, q, n, old, mv: n ? Math.min(100, Math.round(Math.abs(n.inc) * 4)) : 0, s: n && n.inc < 0 ? -1 : 1, T: lastOf(now.P)?.bp, end: lastOf(now.P)?.r};
}
const word = s => s > 0 ? 'hausse' : 'baisse', upd = s => s > 0 ? 'up' : 'dn';
const bcTabs = () => `<div class="bct">${tabs('bc', [['', 'Toutes'], ...CCY.map(c => [c, BANK[c]])], S.bc, 1)}</div>`;
function oddsAll() {
  const A = CCY.map(view).filter(Boolean), L = [...A].sort({date: (a, b) => (a.n?.d || '9') < (b.n?.d || '9') ? -1 : 1, prob: (a, b) => b.mv - a.mv, fin: (a, b) => b.T - a.T}[S.os]);
  let h = pn('', 'Probabilités de taux', 'touche une banque pour le détail', tabs('os', [['date', 'Par date'], ['prob', 'Par probabilité'], ['fin', 'Fin 2027']], S.os) + `<div class="sc"><table><thead><tr><th>Banque<th>Réunion<th class="x">Taux %<th class="g">Proba<span class="x"> d'un mouvement</span><th class="x y">Pb<th class="x y">Scénario<th>Fin 2027, pb<th class="x">Taux fin 2027<th class="x">Sur 1 sem.<th class="x">Relevé</thead>${L.map(o => { const d = o.w1 ? (o.end - lastOf(o.w1.P).r) * 100 : null; return `<tr data-y="bc" data-v="${o.c}"><td><b class="am">${o.c}</b> ${BANK[o.c]}<td>${o.n ? jm(o.n.d).slice(0, 5) : '–'}<td class="x">${rateTxt(o.c, S.D.rates.cb[o.c].rate)}${o.old ? '<td class="g dim">relevé à venir<td class="x y"><td class="x y">' : `<td class="g"><div class="ob"><i style="width:${o.mv}%;background:var(--${upd(o.s)})"></i></div><span class="num">${o.mv} %</span> <span class="${upd(o.s)}">${word(o.s)}</span><td class="x y ${cl(o.n.inc)}">${sg(o.n.inc, 0)}<td class="x y">${o.mv >= 50 ? `<b class="${upd(o.s)}">${o.s > 0 ? 'Hausse' : 'Baisse'}</b>` : 'Maintien'}`}<td class="${cl(o.T)}">${sg(o.T, 0)}<td class="x">${f(o.end)}<td class="x ${d === null || Math.abs(d) < .5 ? 'dim' : cl(d)}">${d === null ? '–' : Math.abs(d) < .5 ? '=' : sg(d, 0)}<td class="x dim">${jm(o.now.d).slice(0, 5)}` }).join('')}</table></div><div class="pad dim">Ce que le marché a déjà dans les prix, pour un mouvement de 25 pb. « Fin 2027 » = total attendu après la dernière réunion de l'année. Fed et BoE : courbes de marché. Autres banques : relevé hebdomadaire d'investingLive.</div>`);
  return h + pn('', 'Trajectoires comparées', 'touche une banque', tabs('om', [['rel', 'Écart avec aujourd\'hui'], ['lvl', 'Niveau du taux']], S.om) + '<div id="pth"></div><div class="pad"></div>');
}
const cd = t => { let s = Math.max(0, Math.floor((t - Date.now()) / 1e3)); const p = n => String(n).padStart(2, '0'); return `${Math.floor(s / 86400)}j ${p(Math.floor(s % 86400 / 3600))}:${p(Math.floor(s % 3600 / 60))}:${p(s % 60)}` };
setInterval(() => { const e = $('#cd'); if (e) e.textContent = cd(+e.dataset.t) }, 1000);
function bankView(c) {
  const o = view(c), r = S.D.rates.cb[c]; if (!o) return pn('', BANK[c], '', '<div class="pad dim">Pas de relevé pour cette banque.</div>'); const m = o.n?.d || nextMeet(c), t = m && annAt(c, m), loc = m && new Date(t), h2 = 100 - o.mv, cp = has('macro') && lastOf(mac(c, 'cpi') || []);
  let h = `<section class="oc"><div><span>Prochaine décision dans</span>${m ? `<b class="num" id="cd" data-t="${t}">${cd(t)}</b><em>${loc.toLocaleDateString('fr-FR', {weekday: 'short', day: 'numeric', month: 'short', year: 'numeric'})}, ${c === 'JPY' ? 'vers ' : ''}${loc.toLocaleTimeString('fr-FR', {hour: '2-digit', minute: '2-digit'})}</em>` : '<b>–</b>'}</div>`
    + `<div class="np"><span>Le marché attend</span>${o.old ? '<b>–</b><em>réunion passée, relevé à venir</em>' : `<p><b class="${o.mv >= 50 ? upd(o.s) : ''}">${o.mv >= 50 ? o.mv : h2} % ${o.mv >= 50 ? word(o.s) : 'maintien'}</b><em>${sg(o.n.inc, 1)} pb dans les prix</em></p><i class="bars">${[['Maintien', h2, 'var(--dim)'], [o.s > 0 ? 'Hausse' : 'Baisse', o.mv, `var(--${upd(o.s)})`]].map(([n, v, k]) => `<u><small>${v} %</small><s><q style="height:${v}%;background:${k}"></q></s><small>${n}</small></u>`).join('')}</i>`}</div>`
    + `<div><span>Taux actuel</span><b class="num">${rateTxt(c, r.rate)} %</b><em>${cp ? `inflation ${f(cp[1], 1)} %, taux réel ${sg(r.rate - cp[1], 1)}` : ''}</em></div></section>`;
  h += pn('c6', 'Réunion par réunion', `relevé du ${jm(o.now.d)}`, `<div class="sc"><table class="mt"><thead><tr><th>Réunion<th>Taux attendu<th>Proba<th class="x">Nb de mouv.<th>Cumul, pb</thead>${o.q.map(x => { const p = Math.min(100, Math.round(Math.abs(x.inc) * 4)), hid = x.est || (o.now.est && x !== o.n); return `<tr class="${x.est ? 'es' : ''}"><td>${new Date(x.d + 'T12:00').toLocaleDateString('fr-FR', {day: 'numeric', month: 'short'})}${x.est ? ' <small>est.</small>' : ''}<td>${f(x.r)} %<td class="${hid || p < 2 ? 'dim' : cl(x.inc)}">${hid ? '–' : `${p} % ${p < 2 ? '' : x.inc > 0 ? '▲' : '▼'}`}<td class="x">${f(Math.abs(x.bp) / 25)}<td class="${Math.abs(x.bp) < .5 ? 'dim' : cl(x.bp)}">${sg(x.bp, 1)}` }).join('')}</table></div><div class="pad dim">${c === 'USD' ? 'Octobre est une réunion de stratégie, absente du calcul. Probabilité de janvier : relevé hebdomadaire d\'investingLive. ' : ''}${o.now.est ? `Sûrs : la prochaine réunion et fin 2027 (${o.src}). « est. » = estimation du chemin entre les deux, sans probabilité car le marché peut placer le mouvement plus tôt ou plus tard.` : `Trajectoire : ${o.src}. ▲ hausse, ▼ baisse, mouvement de 25 pb.`}${RP[c] ? ` À comparer avec <a href="https://rateprobability.com/${RP[c]}" target="_blank" rel="noopener">rateprobability.com</a>.` : ''}</div>`);
  const L = [[o.now, 'var(--a)', 'Actuel'], [o.w1, '#5aa2ff'], [o.w3, '#a29a8f']].filter(x => x[0]);
  h += pn('c6', 'Trajectoire du taux', 'après chaque réunion', `<div class="lgd">${L.map(([x, k, n]) => `<span><i style="background:${k}"></i>${n || `Il y a ${Math.round(gap(x.d, o.now.d) / 7)} sem.`} <small>${jm(x.d).slice(0, 5)}</small></span>`).join('')}</div><div id="bp"></div>`);
  h += pn('c7', 'Historique ' + BANK[c], `${rateTxt(c, r.rate)} %`, chart('g1'));
  const ch = [...r.hist].slice(-7).map((x, i, a) => i ? [x[0], x[1], (x[1] - a[i - 1][1]) * 100] : null).filter(Boolean).reverse();
  return h + pn('c5', 'Derniers mouvements', 'date d\'entrée en vigueur', `<table><tbody>${ch.map(x => `<tr><td>${jm(x[0])}<td class="${cl(x[2])}">${sg(x[2], 0)} pb<td>${rateTxt(c, x[1])} %`).join('')}</table><div class="pad"></div>`);
}
function usRates() {
  const u = has('us') ? S.D.us : null, R = u && lastOf(u.rows), Q = u && u.rows[Math.max(0, u.rows.length - 22)];
  return pn('c7', 'Taux américains', u ? 'Trésor, ' + jm(R[0]) : '', u ? `<table><thead><tr><th>Échéance<th>Rendement %<th>Sur 1 mois, pb</thead>${u.cols.map((n, i) => { const d = (R[i + 1] - Q[i + 1]) * 100; return `<tr><td>${n}<td>${f(R[i + 1])}<td class="${cl(d)}">${sg(d, 0)}` }).join('')}</table><div class="pad">Écart 10 ans − 2 ans : <b class="am">${sg((R[4] - R[2]) * 100, 0)} pb</b></div>` : wait('us'))
      + pn('c5', '2 ans US', 'un an', chart('g2'));
}
/* courbe d'une banque : aujourd'hui, il y a 1 et 3 semaines */
function bankDraw() {
  const e = $('#bp'), o = e && view(S.bc); if (!o) return; const w = Math.max(280, e.clientWidth), H = 330, D = o.q.map(x => x.d), r = S.D.rates.cb[o.c].rate, get = v => v && D.map(d => v.P.find(x => x.d === d)).filter(Boolean), L = [[get(o.w3), '#a29a8f'], [get(o.w1), '#5aa2ff'], [get(o.now), '#ff9a2e', 1]].filter(x => x[0]?.length);
  const V = [r, ...L.flatMap(x => x[0].map(p => p.r))], sp = Math.max(...V) - Math.min(...V), st = sp > .8 ? .25 : sp > .35 ? .1 : .05, lo = Math.floor((Math.min(...V) - st * .3) / st) * st, hi = Math.ceil((Math.max(...V) + st * .3) / st) * st, X = d => 52 + (w - 70) * (d === 0 ? 0 : (D.indexOf(d) + 1) / D.length), Y = v => 12 + (H - 66) * (hi - v) / (hi - lo);
  let g = ''; for (let v = lo; v <= hi + 1e-9; v += st) g += `<path d="M52 ${Y(v).toFixed(1)}H${w - 12}" stroke="#24221f"/><text x="44" y="${Y(v) + 4}" text-anchor="end">${f(v)}</text>`;
  [0, ...D].forEach((d, i) => { const x = X(d); g += `<path d="M${x} 12V${H - 54}" stroke="#1c1a18"/><text transform="translate(${x + 4} ${H - 38}) rotate(-38)" text-anchor="end">${d ? jm(d).slice(0, 5) : 'Actuel'}</text>` });
  g += `<path d="M52 ${Y(r)}H${w - 12}" stroke="#6b645a" stroke-dasharray="4 4"/>`;
  for (const [P, k, main] of L) { const pts = [...(main ? [[X(0), Y(r)]] : []), ...P.map(p => [X(p.d), Y(p.r)])].map(p => p.map(v => v.toFixed(1)).join(' ')); if (main) g += `<path d="M${pts.join('L')}V${H - 54}H52Z" fill="rgba(255,154,46,.12)"/>`; g += `<path d="M${pts.join('L')}" fill="none" stroke="${k}" stroke-width="${main ? 2.4 : 1.6}"/>` + P.map(p => `<circle cx="${X(p.d).toFixed(1)}" cy="${Y(p.r).toFixed(1)}" r="${main ? 4 : 2.8}" fill="${p.est ? '#121211' : k}" stroke="${k}" stroke-width="1.6"><title>${jm(p.d)} : ${f(p.r)} %${p.est ? ' (estimé)' : ''}</title></circle>`).join('') }
  e.innerHTML = `<svg viewBox="0 0 ${w} ${H}" width="${w}" height="${H}" role="img" aria-label="Taux attendu après chaque réunion, ${BANK[o.c]}">${g}</svg>${o.now.est ? '<div class="pad dim">Point plein : valeur de marché. Point creux : estimation.</div>' : ''}`;
}
function pathDraw() {
  bankDraw(); const e = $('#pth'); if (!e || !has('odds')) return; const w = Math.max(280, e.clientWidth), H = 320, R = 58, rel = S.om === 'rel', t0 = Date.parse(today());
  const D = CCY.map(view).filter(Boolean).map(o => { const r = S.D.rates.cb[o.c].rate; return {c: o.c, P: [[t0, rel ? 0 : r], ...o.q.map(x => [Date.parse(x.d), rel ? (x.r - r) * 100 : x.r, x.est])]} });
  const V = D.flatMap(d => d.P.map(p => p[1])), t1 = Math.max(...D.flatMap(d => d.P.map(p => p[0]))), st = rel ? 25 : 1, lo = Math.floor(Math.min(...V) / st) * st, hi = Math.ceil(Math.max(...V) / st) * st, X = t => 44 + (w - R - 50) * (t - t0) / (t1 - t0), Y = v => 12 + (H - 44) * (hi - v) / (hi - lo);
  let g = ''; for (let v = lo; v <= hi + 1e-9; v += st) g += `<path d="M44 ${Y(v)}H${w - R}" stroke="${Math.abs(v) < 1e-9 ? '#4b4640' : '#24221f'}"/><text x="36" y="${Y(v) + 4}" text-anchor="end">${rel ? sg(v, 0).replace(/^\+0$/, '0') : f(v, 0)}</text>`;
  const m0 = new Date(t0); for (let i = 1; i < 24; i++) { const t = Date.UTC(m0.getFullYear(), m0.getMonth() + i, 1), m = new Date(t).getUTCMonth(); if (t < t1 && m % 3 === 0) g += `<text x="${X(t)}" y="${H - 8}" text-anchor="middle">${MO[m]}</text>` }
  const E = D.map(d => ({d, y: Y(lastOf(d.P)[1])})).sort((a, b) => a.y - b.y); E.forEach((x, i) => { if (i) x.y = Math.max(x.y, E[i - 1].y + 15) }); for (let i = E.length - 1, m = H - 34; i >= 0; i--, m -= 15) E[i].y = Math.min(E[i].y, m);
  e.innerHTML = `<svg viewBox="0 0 ${w} ${H}" width="${w}" height="${H}" role="img" aria-label="Trajectoire de taux attendue par banque centrale">${g}${D.map(d => `<path d="M${d.P.map(p => `${X(p[0]).toFixed(1)} ${Y(p[1]).toFixed(1)}`).join('L')}" fill="none" stroke="${COL[d.c]}" stroke-width="2"/>${d.P.slice(1).filter(p => !p[2]).map(p => `<circle cx="${X(p[0]).toFixed(1)}" cy="${Y(p[1]).toFixed(1)}" r="3" fill="${COL[d.c]}"/>`).join('')}`).join('')}${E.map(({d, y}) => `<text x="${w - R + 14}" y="${y + 4}" style="fill:${COL[d.c]}" data-y="bc" data-v="${d.c}">${BANK[d.c]}</text>`).join('')}</svg>`;
}

/* ---------- pages ---------- */
const P = {
  VUE() {
    return ugBox() + newsPn('c5 home')
      + pn('c4 home', 'Calendrier', 'heure de ton appareil', `<div id="nx">${nextEv()}</div>${evTabs()}<div class="sc" id="cal">${evList()}${evNote}</div>`)
      + pn('c3 home', 'Sentiment du marché', 'CNN', '<div class="sc"><div id="fg"></div><div class="sub">VIX</div><div id="vx"></div><div class="tv" id="tvv" style="height:150px"></div><div class="pad dim" style="font-size:12.5px">Courbe TradingView : CFD calé sur les futures, donc souvent au-dessus du VIX officiel.</div><div id="s2"></div></div>', 'sent');
  },
  BC() {
    if (!has('rates')) return pn('', 'Banques centrales', '', wait('rates')); if (S.bc && has('odds')) return bcTabs() + bankView(S.bc) + (S.bc === 'USD' ? usRates() : '');
    return bcTabs() + (has('odds') ? oddsAll() : pn('', 'Probabilités de taux', '', wait('odds'))) + pn('', 'Taux directeurs', 'touche une banque', `<div class="sc">${cbTable(1)}</div><div class="pad dim">Taux réel = taux directeur moins inflation sur un an. Les dates de mouvement sont celles d\'entrée en vigueur, parfois quelques jours après l\'annonce.</div>`);
  },
  MACRO() {
    if (!has('eco') || !has('macro')) return pn('', 'Macro', '', wait('eco')); const c = S.macC, L = fiche(c), x = L.find(y => y.k === S.mac) || L[0], C = {cpi: 'Inflation', core: 'Core', une: 'Chômage', gdpq: 'PIB trim.', gdpy: 'PIB 1 an'};
    const cell = (z, k) => { const a = k === 'gdpq' && z === 'USD' ? S.D.macro.data[z]?.gdpq : (eco(z, k) || (k === 'core' ? eco(z, 'med') : null))?.h, v = lastOf(a), y = prevOf(a); if (!v) return `<td class="${k === 'gdpq' ? 'x' : ''}">–`; const d = y ? (Math.round(v[1] * 10) - Math.round(y[1] * 10)) / 10 : 0; return `<td class="${k === 'gdpq' ? 'x' : ''}"><b>${f(v[1], 1)}</b><span class="x"> <span class="${Math.abs(d) < .05 ? 'dim' : 'am'}">${Math.abs(d) < .05 ? '=' : d > 0 ? '▲' : '▼'}</span></span><br><small class="dim">${per(v[0])}</small>` };
    const spark = h => { const V = h.slice(-24).map(p => p[1]), lo = Math.min(...V), hi = Math.max(...V); return V.length < 3 ? '' : `<svg class="spk" viewBox="0 0 90 24" preserveAspectRatio="none" aria-hidden="true"><path d="M${V.map((v, i) => `${(i / (V.length - 1) * 90).toFixed(1)} ${(2 + 20 * (hi - v) / (hi - lo || 1)).toFixed(1)}`).join('L')}" fill="none" stroke="var(--a)" stroke-width="1.5" vector-effect="non-scaling-stroke"/></svg>` };
    const cmp = CCY.map(z => [z, fiche(z).find(y => y.k === x.k)]).filter(y => y[1] && y[1].u === x.u && y[1].n === x.n), m = Math.max(...cmp.map(y => Math.abs(lastOf(y[1].h)[1]))) || 1;
    return pn('', 'Comparer les pays', 'en %, touche une ligne', `<div class="sc"><table class="cmp"><thead><tr><th>Zone<th>Taux${Object.entries(C).map(([k, n]) => `<th class="${k === 'gdpq' ? 'x' : ''}">${n}`).join('')}</thead>${CCY.map(z => `<tr data-y="macC" data-v="${z}" class="${z === c ? 'on' : ''}"><td><b class="am">${z}</b> <span class="x">${ZONE[z]}</span><td>${has('rates') ? `<span class="x">${rateTxt(z, S.D.rates.cb[z].rate)}</span><span class="mo">${f(S.D.rates.cb[z].rate)}</span>` : '–'}${Object.keys(C).map(k => cell(z, k)).join('')}`).join('')}</table></div>`)
      + `<div class="bct" id="fic">${tabs('macC', CCY.map(z => [z, z]), c, 1)}</div>`
      + pn('c7 haut', ZONE[c], 'source : clique le nom de l\'institut', `<table class="fic"><thead><tr><th>Indicateur<th>Dernier<th>Précédent<th class="x">24 derniers</thead>${L.map(y => { const v = lastOf(y.h), q = prevOf(y.h); return `<tr data-y="mac" data-v="${y.k}" class="${y.k === x.k ? 'on' : ''}"><td class="w">${y.n}<br><small class="dim">${per(v[0])} · <a href="${esc(y.l)}" target="_blank" rel="noopener">${esc(y.s)}</a></small><td><b>${evl(y, v[1])}</b><td class="dim">${q ? evl(y, q[1]) : '–'}<td class="x">${spark(y.h)}` }).join('')}</table>`)
      + pn('c5 haut', x.n, ZONE[c], (x.h.length > 3 ? chart('g1') : '<div class="pad dim">Historique encore trop court pour une courbe. Il se remplit à chaque publication.</div>') + (cmp.length > 1 ? `<div class="sub">Autres pays, dernier chiffre</div><div class="pad" style="padding-inline:0">${cmp.sort((a, b) => lastOf(b[1].h)[1] - lastOf(a[1].h)[1]).map(([z, y]) => { const v = lastOf(y.h)[1]; return `<div class="br"><b class="am">${z}</b><div style="background:none"><i style="left:0;background:${v >= 0 ? 'var(--a)' : 'var(--dn)'};width:${Math.abs(v) / m * 100}%"></i></div><span>${evl(y, v)}</span></div>` }).join('')}</div>` : ''));
  },
  BQ() { return bqPage() },
  COT() {
    if (!has('cot')) return pn('', 'COT', '', wait('cot')); const N = {GOLD: 'Or', SILVER: 'Argent', COPPER: 'Cuivre', WTI: 'Pétrole WTI', SP500: 'S&P 500', NASDAQ: 'Nasdaq 100', BTC: 'Bitcoin'}, C = cotJeu(), G = {lev: 'Hedge funds', am: 'Gestionnaires', gs: 'Gros spéculateurs'};
    const R = Object.entries(C).map(([k, h]) => { const z = lastOf(h), t = Date.parse(z[0]) - 6 * 864e5, y = [...h].reverse().find(x => Date.parse(x[0]) <= t) || h[0], n = h.map(x => x[1] - x[2]), a = Math.min(...n), b = Math.max(...n), v = z[1] - z[2]; return {k, z, v, d: v - (y[1] - y[2]), oi: v / z[3] * 100, lp: z[1] / (z[1] + z[2]) * 100, i: b > a ? (v - a) / (b - a) * 100 : 50, sig: cotSig(h, b > a ? (v - a) / (b - a) * 100 : 50)} });
    const T = (l, t) => `<table><thead><tr><th>${t}<th class="x">Longs<th class="x">Shorts<th>Net<th>Sur 1 sem.<th class="x">% longs<th>Indice<th class="g">Signal</thead>${l.sort((a, b) => b.i - a.i).map(r => `<tr data-y="cot" data-v="${r.k}" class="${r.k === S.cot ? 'on' : ''}"><td class="am">${N[r.k] || r.k}<td class="x">${f(r.z[1], 0)}<td class="x">${f(r.z[2], 0)}<td class="${cl(r.v)}">${sg(r.v, 0)}<td class="${cl(r.d)}">${sg(r.d, 0)}<td class="x">${f(r.lp, 0)}<td>${f(r.i, 0)}<td class="g sg">${r.sig}`).join('')}</table>`;
    return pn('c7', 'COT', 'relevé du ' + jm(lastOf(C.EUR)[0]), (S.D.cot.lev ? tabs('cq', Object.entries(G), cotQ()) : '') + `<div class="sc">${T(R.filter(r => CCY.includes(r.k)), 'Devise')}${T(R.filter(r => !CCY.includes(r.k)), 'Marché')}</div>`)
      + pn('c5', esc(N[S.cot] || S.cot), 'position nette, 3 ans', chart('g1', 300) + '<div class="pad dim"><p>Indice 100 = net le plus acheteur des 3 dernières années, 0 = le plus vendeur.</p><p><b>Hedge funds</b> : fonds à effet de levier, rapides, tendance courte (fonds spéculatifs pour les matières premières). <b>Gestionnaires</b> : fonds de pension et gérants, lents, tendance longue. <b>Gros spéculateurs</b> : non-commerciaux du rapport classique.</p><p>« Extrême » = indice au-dessus de 90 ou sous 10. « Bascule » = le net a changé de sens dans les 4 derniers relevés. Publié le vendredi pour les positions du mardi. Contrats futures seuls. « Sur 1 sem. » compare au dernier relevé vieux d\'au moins 6 jours.</p></div>');
  },
  CAL() { return pn('c8', 'Calendrier', '15 jours à venir, 7 jours passés', `<div id="nx">${nextEv()}</div><div class="fl">${evTabs()}${tabs('ei', [['1', 'Importantes'], ['0', 'Toutes']], S.ei ? '1' : '0')}</div>${tabs('ec', [['', 'Toutes devises'], ...CCY.map(c => [c, c])], S.ec, 1)}<div id="cal">${evList(1)}${evNote}</div>`) + pn('c4 haut', 'Sessions', 'heure de ton appareil', `<div id="ses">${sessions()}</div>`) + pn('', 'Réunions 2027', '', `<div class="sc"><table><thead><tr><th>Banque<th class="g">Dates de décision</thead>${CCY.map(c => `<tr><td><b class="am">${c}</b> ${BANK[c]}<td class="g w">${meets(c).map(d => `<span class="${d < today() ? 'dim' : ''}">${jm(d).slice(0, 5)}</span>`).join(' · ')}`).join('')}</table></div>`) },
  NEWS() { return ugBox() + newsPn('plein') },
  SAISON() {
    if (!has('season')) return pn('', 'Saisonnalité', '', wait('season')); const a = S.sea.slice(0, 3), b = S.sea.slice(3), d = S.D.season, v = d.months.map((m, i) => [m, d.usd[b][i] / d.usd[a][i]]), B = MO.map(() => []);
    for (let i = 1; i < v.length; i++) B[+v[i][0].slice(5) - 1].push((v[i][1] / v[i - 1][1] - 1) * 100); const A = B.map(x => x.slice(-20)), M = A.map(x => x.reduce((s, y) => s + y, 0) / x.length), now = new Date().getMonth(); S.seaM = M.map((x, i) => [i, x]);
    return pn('', 'Saisonnalité', `${a}/${b}, 20 dernières années`, `<div class="pad" style="padding-top:0"><select id="seas" aria-label="Paire">${PAIRS.map(x => `<option value="${x}"${x === S.sea ? ' selected' : ''}>${x.slice(0, 3)}/${x.slice(3)}</option>`).join('')}</select></div>` + tabs('sea', PAIRS.map(x => [x, x.slice(0, 3) + '/' + x.slice(3)]), S.sea).replace('class="tb ', 'class="tb seat ') + chart('g1', 280))
      + pn('', 'Détail par mois', '', `<div class="sc"><table><thead><tr><th>Mois<th>Moyenne %<th>Mois en hausse<th>Meilleur %<th>Pire %</thead>${A.map((x, i) => `<tr class="${i === now ? 'on' : ''}"><td>${MO[i]}<td class="${cl(M[i])}">${sg(M[i])}<td>${x.filter(y => y > 0).length} sur ${x.length}<td class="up">${sg(Math.max(...x))}<td class="dn">${sg(Math.min(...x))}`).join('')}</table></div><div class="pad dim">Le mois en cours est surligné. Vingt observations par mois, c'est peu : une moyenne peut venir d'une ou deux années extrêmes.</div>`);
  }
};
const SES = [['Sydney', 'Australia/Sydney', 7, 16], ['Tokyo', 'Asia/Tokyo', 9, 18], ['Londres', 'Europe/London', 8, 17], ['New York', 'America/New_York', 8, 17]];
const local = z => { const p = Object.fromEntries(new Intl.DateTimeFormat('en-GB', {timeZone: z, weekday: 'short', hour: '2-digit', minute: '2-digit', second: '2-digit', hourCycle: 'h23'}).formatToParts(new Date()).map(a => [a.type, a.value])); return {...p, h: +p.hour + p.minute / 60} };
function sessions() { const n = new Date(), H = n.getHours() + n.getMinutes() / 60; return SES.map(([c, z, o, e]) => { const l = local(z), sh = ((l.h - H) % 24 + 24) % 24, a = ((o - sh) % 24 + 24) % 24, w = e - o, on = !/S(at|un)/.test(l.weekday) && l.h >= o && l.h < e, seg = (x, y) => `<i class="${on ? 'on' : ''}" style="left:${x / 24 * 100}%;width:${y / 24 * 100}%"></i>`, hm = x => { x = (x % 24 + 24) % 24; return String(Math.floor(x + .001)).padStart(2, '0') + 'h' + String(Math.round((x % 1) * 60) % 60).padStart(2, '0') }; return `<div class="tl"><span>${c} ${hm(a)}–${hm(a + w)} ${on ? '· ouvert' : ''}</span>${a + w > 24 ? seg(a, 24 - a) + seg(0, a + w - 24) : seg(a, w)}<u style="left:${H / 24 * 100}%"></u></div>` }).join('') + '<div class="pad dim">Trait orange : maintenant. Horaires habituels, hors jours fériés.</div>' }
function widget(sel, name, cfg) { const b = $(sel); if (!b || b.firstChild) return; b.innerHTML = '<div class="tradingview-widget-container" style="height:100%"><div class="tradingview-widget-container__widget" style="height:100%"></div></div>'; const s = document.createElement('script'); s.src = `https://s3.tradingview.com/external-embedding/embed-widget-${name}.js`; s.async = true; s.textContent = JSON.stringify(cfg); s.onerror = () => { b.innerHTML = '<div class="pad dim">TradingView ne se charge pas. Vérifie ton bloqueur de publicités.</div>' }; b.firstChild.append(s) }
const AFTER = {
  VUE() { widget('#tvv', 'mini-symbol-overview', {symbol: 'CAPITALCOM:VIX', width: '100%', height: '100%', locale: 'fr', dateRange: '1M', colorTheme: 'dark', isTransparent: true, autosize: true}); patchSent(); react(); newsMode() },
  NEWS() { react(); newsMode() },
  BC() { if (!has('rates')) return; pathDraw(); if (!S.bc) return; const r = S.D.rates.cb[S.bc]; draw('g1', [...r.hist, [today(), r.rate]], {time: 1, step: 1, d: 2, lab: t => t.slice(0, 4)}); if (S.bc === 'USD' && has('us')) draw('g2', S.D.us.rows.filter(x => x[2]).map(x => [x[0], x[2]]), {d: 2}) },
  MACRO() { if (!has('eco') || !has('macro')) return; const L = fiche(S.macC), x = L.find(y => y.k === S.mac) || L[0]; if (x.h.length > 3) draw('g1', x.h, {bars: /mois|trimestr|emploi/i.test(x.n) && !/chômage|10 ans/i.test(x.n), zero: /mois|trimestr|emploi/i.test(x.n) && !/chômage|10 ans/i.test(x.n), d: x.d}) },
  BQ() { bqChart(); loadOr() },
  COT() { if (has('cot')) draw('g1', cotSerie(S.cot), {bars: 1, zero: 1, d: 0, time: 1}) },
  SAISON() { if (has('season')) draw('g1', S.seaM, {bars: 1, zero: 1, d: 1, all: 1, notag: 1, lab: i => innerWidth < 600 ? MO[i][0].toUpperCase() : MO[i]}) }
};
function render() {
  plots = []; $('#nav').innerHTML = Object.entries(PAGES).map(([k, v]) => `<button data-p="${k}" class="${k === S.page ? 'on' : ''}">${v}</button>`).join(''); const nb = $('#nav .on'); if (nb) $('#nav').scrollLeft = nb.offsetLeft - innerWidth / 2 + nb.offsetWidth / 2;
  const p = $('#pg'), t = document.createElement('template'); t.innerHTML = P[S.page](); const N = [...t.content.children], O = [...p.children];
  if (p.dataset.page === S.page && N.length === O.length) N.forEach((n, i) => { const k = n.dataset.keep; if (k && k === O[i].dataset.keep) return; const a = O[i].querySelectorAll('.sc,.one'), b = n.querySelectorAll('.sc,.one'), sc = [...a].map(x => [x.scrollTop, x.scrollLeft]); O[i].replaceWith(n); if (a.length === b.length) b.forEach((x, j) => { x.scrollTop = sc[j][0]; x.scrollLeft = sc[j][1] }) });
  else { p.replaceChildren(...N); p.dataset.page = S.page } AFTER[S.page]?.();
}
function go(p) { if (location.hash.slice(1) !== p) location.hash = p; else { S.page = p; render() } }
addEventListener('hashchange', () => { const p = location.hash.slice(1); if (PAGES[p]) { S.page = p; S.nn = 60; render(); scrollTo(0, 0); suite() } });
document.addEventListener('click', e => {
  const b = e.target.closest('[data-p],[data-k],[data-y]'); if (!b) return; const d = b.dataset;
  if (d.p) return go(d.p);
  if (e.target.closest('a[href]')) return; const k = d.k || d.y; if (k === 'uh') S.uh.push(d.v); else if (k === 'nf' || k === 'ei') S[k] = d.v === '1'; else S[k] = d.v;
  if (['nt', 'nf', 'nc'].includes(k)) { S.nn = 60; leFil().vide = 0 } render(); if (['nt', 'nf', 'nc'].includes(k)) haut(); suite(); if (k === 'bc' && d.y) scrollTo(0, 0); if (k === 'mac' && d.y && innerWidth < 1000) $('#g1')?.closest('.pn').scrollIntoView({block: 'start', behavior: 'smooth'}); if (k === 'macC' && d.y) $('#fic')?.scrollIntoView({block: 'start'});
});

/* ---------- commande ---------- */
const AL = {ACCUEIL: 'VUE', HOME: 'VUE', MENU: 'VUE', BANQUES: 'BC', TAUX: 'BC', CALENDRIER: 'CAL', AGENDA: 'CAL', SAISONNALITE: 'SAISON', SAISONNALITÉ: 'SAISON', INFO: 'NEWS'};
const HINT = 'Page ou devise : COT, MACRO, JPY'; $('#q').placeholder = HINT;
const say = m => { $('#q').value = ''; $('#q').placeholder = m; clearTimeout(say.t); say.t = setTimeout(() => $('#q').placeholder = HINT, 6000) };
$('#cmd').onsubmit = e => {
  e.preventDefault(); const v = $('#q').value.trim().toUpperCase().replace(/[/\s.]/g, ''); $('#q').value = ''; if (!v) return;
  if (v === 'AIDE' || v === 'HELP') return say(Object.keys(PAGES).join(' ') + ' ou une devise'); const p = PAGES[v] ? v : AL[v]; if (p) return go(p);
  if (CCY.includes(v)) { S.macC = v; return go('MACRO') }
  say('Commande inconnue')
};
addEventListener('keydown', e => { if (!/INPUT|SELECT/.test(document.activeElement.tagName) && /^[a-z0-9]$/i.test(e.key) && !e.metaKey && !e.ctrlKey && !e.altKey) $('#q').focus() });

/* ---------- news ---------- */
const SRC = {'reuters.com': 'Reuters', 'cnbc.com': 'CNBC', 'bloomberg.com': 'Bloomberg', 'marketwatch.com': 'MarketWatch', 'financialtimes.com': 'FT', 'wsj.com': 'WSJ', 'apnews.com': 'AP', 'asia.nikkei.com': 'Nikkei', 'france24.com': 'France 24', 'nytimes.com': 'NYT', 'cnn.com': 'CNN', 'nbcnews.com': 'NBC', 'ecb.europa.eu': 'BCE', 'federalreserve.gov': 'Fed', 'en.afp.com': 'AFP', 'axios.com': 'Axios', 'aljazeera.com': 'Al Jazeera', 'washingtonpost.com': 'Washington Post', 'politico.com': 'Politico'}, DID = {};
const ECO = '(economy|inflation|gdp|jobs|jobless|unemployment|rates?|bonds?|yields?|tariffs?|trade|exports?|retail sales|budget|consumer|manufacturing|factory|housing|stocks)';
const TAG = {USD: new RegExp(`\\bfed(eral reserve)?\\b|\\bfomc\\b|\\bwarsh\\b|treasur(y|ies) yield|\\bdollar\\b|payrolls|wall street|\\bdow\\b|s&p 500|nasdaq|\\b(U\\.S\\.|US|American|America's) ${ECO}\\b`, 'i'),
  EUR: new RegExp(`\\becb\\b|euro ?zone|euro area|\\beuro\\b|lagarde|bundesbank|\\b(german|germany's|french|france's|italian|spanish) ${ECO}\\b`, 'i'), GBP: new RegExp(`\\bboe\\b|bank of england|sterling|\\bgilts?\\b|\\b(uk|uk's|british|britain's) ${ECO}\\b`, 'i'),
  JPY: new RegExp(`\\bboj\\b|bank of japan|\\byen\\b|\\bueda\\b|nikkei (225|share|stock|average)|\\b(japan|japan's|japanese|tokyo) ${ECO}\\b`, 'i'), CHF: new RegExp(`\\bsnb\\b|swiss (franc|national)|\\b(swiss|switzerland's) ${ECO}\\b`, 'i'), CAD: new RegExp(`bank of canada|\\bloonie\\b|macklem|\\b(canada|canada's|canadian) (dollar|${ECO})\\b`, 'i'),
  AUD: new RegExp(`\\brba\\b|reserve bank of australia|\\b(australia|australia's|australian) (dollar|${ECO})\\b`, 'i'), NZD: new RegExp(`\\brbnz\\b|\\bnew zealand('s)? (dollar|${ECO})\\b`, 'i'), Or: /\bgold( price|,|\s(and|falls|rises|hits|slips|gains|climbs|jumps|steadies|surges|drops|eases|holds|extends|rally)|$)|\bbullion\b/i, Pétrole: /\boil\b|\bopec\b|\bcrude\b|hormuz|\bbrent\b|\bpétrole\b/i};
const KW = /\b(central banks?|interest rates?|rate (cut|hike)s?|inflation|cpi|pce|unemployment|jobless|gdp|econom(y|ic|ies)|recession|tariffs?|trade (deal|truce|war|talks)|stocks?|shares|equit(y|ies)|bourses?|bonds?|bond yields?|markets?|bitcoin|currenc(y|ies)|industrial output|export (ban|curb|control)s?|chip (curb|ban|export)s?|sanctions?|ceasefire|geopolitic\w*|banques? centrales?|taux|march[ée]s financiers|droits de douane)\b|économi/i;
/* géopolitique et décisions de Washington : ça bouge les marchés même sans mot d'économie */
const GEO = /\b(air ?strikes?|precision strikes?|strikes? (on|against|cuba|iran)|(us|u\.s\.|israeli|russian|ukrainian|iranian|chinese) (military )?(strikes?|attacks?)|military|missiles?|drones?|troops|warships?|navy|naval|invasion|invades?|war|wartime|coup|nuclear|blockade|truce|nato|pentagon|kremlin|putin|zelensk\w+|hegseth|rubio|houthis?|hezbollah|hamas|taiwan|state of emergency|martial law|earthquake|tsunami|frappes?|guerre|militaires?|armée|cessez-le-feu|nucléaire|otan|trump|white house|maison blanche|truth social)\b/i;
const SPORT = /\b(nba|nfl|nhl|mlb|ncaa|premier league|champions league|cricket|touchdowns?|quarterback|coach(es)?|playoffs?|bowl|olympics?|tennis|football|soccer|roundup|concussion)\b/i;
const keepNews = x => x.k.length > 0 || (KW.test(x.m) || GEO.test(x.m)) && !SOFT.test(x.m) && !SPORT.test(x.m);
const SOFT = /podcast|\bop-ed\b|prop trad|brokers?\b|swing traders|playbook|job market|housing tips|stock picks?|best stocks|stocks? to buy|why i.?m|say?s? career|retail stock|beauty|joshing|josh brown|cramer/i;
const tidy = t => t.replace(/#(?=\p{L})/gu, '').replace(/\b(É|E)tatsUnis/g, 'États-Unis').replace(/ÉtatsUnis/g, 'États-Unis').replace(/\s*\| CNN.*$/, '').replace(/https?:\/\/\S+|\b[\w.-]+\.(ly|rs|cx|fu|al|com|co|gg|bg|ms|news|it|st|fr)\/\S*/gi, '').replace(/\s*(📷|📸|🎨|🎥|📌).*$/u, '').replace(/\s+/g, ' ').trim().replace(/\s*((read|hear|see|watch) more[^.]*|more( here)?:|:)$/i, '').trim();
function addPost(h, key, rec, embed, pop, L = S.news) {
  const e = rec.embed?.external || embed?.external, u = e?.uri || (rec.facets || []).flatMap(x => x.features || []).map(x => x.uri).find(x => /^https:\/\/(?!bsky\.)/.test(x || '')) || '', m = tidy(e?.title || '') || tidy(rec.text || ''), id = h + '/' + key; if (!m) return false; const t = Math.min(Date.now(), +new Date(rec.createdAt)), dup = L.find(x => x.id === id || x.m === m && Math.abs(x.t - t) < 1728e5); if (dup) { if (dup.s === SRC[h] && t < dup.t) dup.t = t; if (/\b(urgent|breaking)\b/i.test((rec.text || '').slice(0, 40))) dup.ur = 1; return false }
  L.push({id, t, ur: /\b(urgent|breaking)\b/i.test((rec.text || '').slice(0, 40)), s: SRC[h], m, pop, k: Object.keys(TAG).filter(k => TAG[k].test(m)), u: /^https:\/\//.test(u) ? u : ''}); return true;
}
const page = (h, c) => json(`https://public.api.bsky.app/xrpc/app.bsky.feed.getAuthorFeed?actor=${h}&limit=100&filter=posts_no_replies${c ? '&cursor=' + encodeURIComponent(c) : ''}`);
function showNews() {
  const g = $('#ug'); if (g) { const u = urgent(); if (g.dataset.h !== u) { g.innerHTML = u; g.dataset.h = u } react() }
  const n = $('#nl'); if (n) { const box = n.classList.contains('sc'), t0 = box ? n.getBoundingClientRect().top : 0, lu = box ? n.scrollTop > 8 : n.getBoundingClientRect().top < 0, a = lu && [...n.querySelectorAll('[data-i]')].find(x => x.getBoundingClientRect().bottom > t0), id = a && a.dataset.i, y = a && a.getBoundingClientRect().top, s0 = n.scrollTop;
    n.innerHTML = newsList(); n.scrollTop = s0; const b = id && [...n.querySelectorAll('[data-i]')].find(x => x.dataset.i === id); if (b) { const d = b.getBoundingClientRect().top - y; if (Math.abs(d) > 1) box ? n.scrollTop += d : scrollBy(0, d) } }
  S.news.forEach(x => x.pop = 0); clearTimeout(suite.t); suite.t = setTimeout(suite, 120);
}
async function loadNews() {
  const r = await Promise.allSettled(Object.keys(SRC).map(h => page(h).then(j => { LIVE.cur[h] ??= j.cursor; j.feed.filter(x => !x.reason).forEach(({post: o}) => { DID[o.author.did] = h; addPost(h, o.uri.split('/').pop(), o.record, o.embed) }) })));
  S.ne = !S.news.length && r.every(x => x.status === 'rejected'); showNews(); if (!js) jetstream(); react();
}
/* flux Bluesky : les titres arrivent à la seconde où les rédactions les publient */
let js, jet = false, jt = 2000;
function jetstream() {
  const ids = Object.keys(DID); if (!ids.length) return; js = new WebSocket('wss://jetstream2.us-east.bsky.network/subscribe?wantedCollections=app.bsky.feed.post&' + ids.map(d => 'wantedDids=' + encodeURIComponent(d)).join('&'));
  const st = v => { jet = v };
  js.onopen = () => { jt = 2000; st(true) }; const me = js; js.onclose = () => { if (js !== me) return; st(false); setTimeout(jetstream, jt); jt = Math.min(6e4, jt * 2) }; js.onerror = () => me.close();
  js.onmessage = e => { let m; try { m = JSON.parse(e.data) } catch (x) { return } const c = m.commit; if (c?.operation !== 'create' || c.record?.reply || !DID[m.did]) return; if (addPost(DID[m.did], c.rkey, c.record, null, 1)) showNews() };
}

/* ---------- horloge ---------- */
function clock() {
  $('#clk').innerHTML = SES.slice().reverse().map(([c, z, o, e]) => { const l = local(z), on = !/S(at|un)/.test(l.weekday) && l.h >= o && l.h < e; return `<span title="${on ? 'Séance ouverte' : 'Séance fermée'}"><i class="${on ? 'on' : ''}"></i>${innerWidth < 600 ? {'New York': 'NY', Londres: 'LDN'}[c] || c : c} <span class="num">${l.hour}:${l.minute}</span></span>` }).join('');
  if ($('#nx')) $('#nx').innerHTML = nextEv();
}
function foot() { const s = S.D.status; $('#ft').innerHTML = `${s && !s.err ? `Données mises à jour le ${new Date(s.at).toLocaleString('fr-FR', {dateStyle: 'short', timeStyle: 'short'})}. ` : ''}Sources : BCE, BRI, OCDE, Eurostat, BLS, BEA, Census et Fed (via FRED), ONS, Statistique Canada, ABS, SECO et OFS (via la BNS), CFTC, Trésor américain, CNN, Cboe, Fed d\'Atlanta, Banque d\'Angleterre, Forex Factory, biquote, investingLive, TradingView et les comptes Bluesky des rédactions. Information seulement, pas un conseil d'investissement.` }
setInterval(clock, 1000); /* Tout se met à jour seul : news à la seconde, secours toutes les 5 min (1 min si le flux est coupé), données dès que le serveur en publie, nouvelle version du site rechargée seule */
let tn = Date.now(), th = 0, act = Date.now(); const VER = document.querySelector('script[src*="app.js"]').src.split('v=')[1];
const news5 = force => { if (force || !document.hidden && Date.now() - tn > (jet ? 3e5 : 6e4)) { tn = Date.now(); loadNews() } };
async function fresh() { if (document.hidden) return; try { const a = await json(`data/status.json?v=${Date.now()}`); if (a.at !== S.D.status?.at) await loadAll() } catch (e) {} }
async function version() { if (document.hidden) return; try { const v = (await (await fetch('./?x=' + Date.now(), {cache: 'no-store'})).text()).match(/app\.js\?v=(\w+)/)?.[1]; if (v && v !== VER && sessionStorage.vu !== v && Date.now() - act > 3e4) { sessionStorage.vu = v; location.replace(location.pathname + '?v=' + v + location.hash) } } catch (e) {} }
['pointerdown', 'keydown', 'scroll'].forEach(e => addEventListener(e, () => { act = Date.now() }, {passive: true}));
function reveil() { if (document.hidden) { th = Date.now(); return } const abs = Date.now() - th; if (abs < 2e4) return; if (abs > 36e5) { S.news.length = 0; LIVE.cur = {}; LIVE.vide = 0 } th = Date.now(); jt = 2000; const o = js; if (o) { js = null; jet = false; try { o.close() } catch (e) {} } news5(1); loadFJ(); fresh(); loadFG(); loadBQ(); version() }
document.addEventListener('visibilitychange', reveil); addEventListener('pageshow', e => { if (e.persisted) { th = Date.now() - 3e4; reveil() } }); addEventListener('online', () => { th = Date.now() - 3e4; reveil() });
setInterval(news5, 15e3); setInterval(fresh, 12e4); setInterval(version, 18e4); setInterval(react, 6e4); setInterval(loadFG, 3e5); setInterval(() => { if ($('#ses')) $('#ses').innerHTML = sessions() }, 6e4);
if (PAGES[location.hash.slice(1)]) S.page = location.hash.slice(1);
render(); clock(); loadNews(); loadFG(); loadAll().then(loadBQ);
let bqt = 0; setInterval(() => { const n = Date.now(), hot = (S.ev || []).some(o => o.a == null && o.f != null && n > o.t - 5e3 && n < o.t + 9e5); if (n - bqt > (hot ? 15e3 : 12e4)) { bqt = n; if (!document.hidden) loadBQ() } }, 5e3);
