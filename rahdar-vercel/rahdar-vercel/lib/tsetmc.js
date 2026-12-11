// داده‌ی بورس برای ارسال تلگرام. فقط از IP ایران (میزبان ایرانی یا کامپیوتر خودتان) معمولاً کار می‌کند.
const { GROUPS } = require('../api/stocks.js');
const B = 'https://cdn.tsetmc.com/api/';
const UA = 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 Chrome/120 Safari/537.36';
const fix = s => String(s || '').replace(/ي/g, 'ی').replace(/ك/g, 'ک').replace(/\u200c/g, ' ').trim();
const pick = (o, ns) => { for (const n of ns) if (o[n] !== undefined && o[n] !== null && o[n] !== '') return o[n]; return null; };
const cl = (x, a = -1, b = 1) => Math.max(a, Math.min(b, x));
async function j(p) {
  const ctl = new AbortController(); const t = setTimeout(() => ctl.abort(), 15000);
  try { const r = await fetch(B + p, { headers: { 'User-Agent': UA, Accept: 'application/json' }, signal: ctl.signal }); if (!r.ok) throw new Error('HTTP ' + r.status); return await r.json(); }
  finally { clearTimeout(t); }
}
function findList(x, d = 0) {
  if (Array.isArray(x)) return x.length && x[0] && typeof x[0] === 'object' ? x : null;
  if (!x || typeof x !== 'object' || d > 4) return null;
  let best = null; for (const v of Object.values(x)) { const r = findList(v, d + 1); if (r && (!best || r.length > best.length)) best = r; } return best;
}
const FT = [[/اهرم/, 'lev'], [/مختلط/, 'mix'], [/درآمد\s*ثابت/, 'fixed'], [/زعفران/, 'saf'], [/طلا|سکه|شمش/, 'gold'], [/سهام|شاخص|بورس|پیشران|آرمان/, 'eq']];
function parse(mw, ct) {
  const arr = findList(mw && mw.marketwatch !== undefined ? mw.marketwatch : mw) || [], cts = findList(ct && ct.clientTypeAllDto !== undefined ? ct.clientTypeAllDto : ct) || [];
  const flow = {}; cts.forEach(c => { const k = pick(c, ['insCode']); if (k != null) flow[k] = { vib: +c.buy_I_Volume || 0, vis: +c.sell_I_Volume || 0 }; });
  const STOCK = new Set(['300', '303', '309']), items = [], funds = [];
  arr.forEach(r => {
    const sym = fix(pick(r, ['lva'])), name = fix(pick(r, ['lvc'])), code = pick(r, ['insCode', 'id']);
    if (!sym || /\d$/.test(sym)) return;
    const close0 = +pick(r, ['pcl', 'pClosing']) || 0, last = +pick(r, ['pdv', 'pDrCotVal']) || close0, yest = +pick(r, ['py']) || 0, val = +pick(r, ['qtc']) || 0;
    if (!(last > 0)) return;
    const c = flow[code], net = c ? (c.vib - c.vis) * last : 0, fr = val > 0 ? cl(net / val) : 0;
    if (/^صندوق/.test(name) || String(r.yVal) === '305') {
      const nav = +pick(r, ['pRedTran']) || 0, hit = FT.find(x => x[0].test(name));
      funds.push({ ic: code, s: sym, n: name, ft: /ماهور/.test(sym + name) ? 'fixed' : (hit ? hit[1] : 'other'), p: Math.round(last / 10), nav: nav > 0 ? Math.round(nav / 10) : null, v: val / 1e10, fl: net / 1e10, fr });
      return;
    }
    if (r.yVal !== undefined && !STOCK.has(String(r.yVal))) return;
    const eps = +pick(r, ['eps']), pe0 = pick(r, ['pe']), close = close0 || last;
    const pe = pe0 !== null && pe0 !== '-' && +pe0 > 0 ? +pe0 : (eps > 0 ? close / eps : null);
    items.push({ s: sym, n: name, gn: GROUPS[String(pick(r, ['csv']) || '').trim()] || 'نامشخص', p: Math.round(last / 10), c: yest > 0 ? (last / yest - 1) * 100 : null, pe, v: val / 1e10, fl: net / 1e10, fr });
  });
  const bs = funds.filter(f => f.nav).map(f => Math.abs(f.p / f.nav - 1)).sort((a, b) => a - b);
  return { items, funds, navOk: bs.length >= 5 && bs[Math.floor(bs.length / 2)] < 0.15, closed: items.length > 0 && items.every(x => x.v === 0) };
}
async function marketData() {
  const q = 'ClosingPrice/GetMarketWatch?market=0&industrialGroup=' + [1, 2, 3, 4, 5, 6, 7, 8, 9].map((n, i) => '&paperTypes%5B' + i + '%5D=' + n).join('') + '&showTraded=false&withBestLimits=false&hEven=0&RefID=0';
  const [a, b] = await Promise.all([j(q), j('ClientType/GetClientTypeAll').catch(() => null)]);
  const d = parse(a, b); if (!d.items.length) throw new Error('داده‌ی بورس خالی بود'); return d;
}
function scoreStocks(d, minV = 5) {
  const by = {}; d.items.forEach(s => { if (s.pe >= 2 && s.pe < 100 && s.gn !== 'نامشخص') (by[s.gn] = by[s.gn] || []).push(s.pe); });
  const med = {}; Object.keys(by).forEach(g => { if (by[g].length >= 3) { const a = by[g].sort((x, y) => x - y); med[g] = a[Math.floor(a.length / 2)]; } });
  const liq = d.closed ? 0 : minV;
  return d.items.filter(s => s.v >= liq).map(s => {
    const rel = s.pe >= 2 && s.pe < 100 && med[s.gn] ? s.pe / med[s.gn] : null;
    return Object.assign({ med: med[s.gn] || null, rel, score: rel != null ? 0.6 * cl((1 - rel) / 0.5) + 0.4 * cl(s.fr / 0.2) : null }, s);
  }).filter(s => s.score != null).sort((a, b) => b.score - a.score);
}
async function fundYield(ic) {
  const j2 = await j('ClosingPrice/GetClosingPriceDailyList/' + ic + '/45');
  const arr = ((j2 && j2.closingPriceDaily) || []).filter(x => x && x.dEven && (+x.pClosing > 0 || +x.pDrCotVal > 0)).sort((a, b) => b.dEven - a.dEven);
  if (arr.length < 5) return null;
  const dt = x => { const s = String(x.dEven); return Date.UTC(+s.slice(0, 4), +s.slice(4, 6) - 1, +s.slice(6, 8)); }, px = x => +x.pClosing > 0 ? +x.pClosing : +x.pDrCotVal;
  const t0 = dt(arr[0]), p0 = px(arr[0]); let best = null;
  arr.forEach(x => { const k = (t0 - dt(x)) / 864e5; if (k >= 28 && (!best || Math.abs(k - 30) < Math.abs(best.k - 30))) best = { x, k }; });
  if (!best) return null;
  const r30 = p0 / px(best.x) - 1; if (!isFinite(r30) || Math.abs(r30) > 0.5) return null;
  return { r30, a: Math.pow(1 + r30, 365 / best.k) - 1 };
}
// صندوق‌های درآمد ثابت با بازده تقریبی (از تغییر قیمت ۳۰ روز)
async function fixedFunds(d, max = 40) {
  const fx = d.funds.filter(f => f.ft === 'fixed' && f.ic).sort((a, b) => (/ماهور/.test(b.s) ? 1 : 0) - (/ماهور/.test(a.s) ? 1 : 0)).slice(0, max), out = []; let i = 0;
  const w = async () => { while (i < fx.length) { const f = fx[i++]; try { const y = await fundYield(f.ic); if (y) out.push(Object.assign({ y, b: f.nav && d.navOk ? f.p / f.nav - 1 : null }, f)); } catch (e) { /* رد می‌شود */ } } };
  await Promise.all([w(), w(), w(), w(), w(), w()]);
  return out;
}
module.exports = { marketData, scoreStocks, fixedFunds, parse };
