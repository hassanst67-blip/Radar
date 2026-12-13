// ساخت و ارسال پیام‌های کانال تلگرام. توکن و کانال فقط از متغیرهای محیطی خوانده می‌شوند، هرگز داخل کد نیست.
const { fetchPrices } = require('../api/prices.js');
const { buildSnapshot } = require('../api/snapshot.js');
const { economyNews, ounceForecasts } = require('./news.js');
const tse = require('./tsetmc.js');
const { describeForecast } = require('./news.js');
const { summarize } = require('./llm.js');

const cl = (x, a = -1, b = 1) => Math.max(a, Math.min(b, x));
const fa = (x, d = 0) => isFinite(x) ? Number(x).toLocaleString('fa-IR', { maximumFractionDigits: d }) : '—';
const sp = x => (x > 0 ? '+' : '') + fa(x * 100, 1) + '٪';
const esc = s => String(s == null ? '' : s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
const MONO = process.env.TABLE_STYLE === 'mono';
const RLM = '\u200F';
const pre = lines => '<pre>' + lines.map(esc).join('\n') + '</pre>';
const pad = (s, n) => { s = String(s); return s.length >= n ? s : s + ' '.repeat(n - s.length); };
// جدول: حالت پیش‌فرض متن ساده با فونت عادی تلگرام (راست‌به‌چپ)؛ با TABLE_STYLE=mono جدول هم‌عرض
function tbl(head, rows, widths, fmt) {
  if (MONO) return pre([head.map((h, i) => pad(h, widths[i])).join('')].concat(rows.map(r => r.map((c, i) => pad(c, widths[i])).join(''))));
  const f = fmt || (r => '<b>' + esc(r[0]) + '</b>: ' + esc(r[1]) + (r.length > 2 ? ' — ' + r.slice(2).map(esc).join(' | ') : ''));
  return rows.map(r => RLM + '• ' + f(r)).join('\n');
}
const heat = b => b >= 0.15 ? '🔴 گران' : b >= 0.05 ? '🟠 نسبتاً گران' : b > -0.05 ? '⚪ نزدیک منصفانه' : b > -0.15 ? '🟢 ارزان' : '🟢🟢 فرصت بررسی';

// برنامه‌ی ارسال به وقت تهران
const SLOTS = [
  { id: 1, t: '08:00', parts: ['prices', 'fair', 'bubbles'] },
  { id: 2, t: '09:30', parts: ['news'] },
  { id: 3, t: '10:30', parts: ['ounce'] },
  { id: 4, t: '12:00', parts: ['stocks'] },
  { id: 5, t: '13:30', parts: ['funds'] },
  { id: 6, t: '15:30', parts: ['prices', 'bubbles', 'rank'] },
  { id: 7, t: '17:30', parts: ['news'] },
  { id: 8, t: '19:30', parts: ['ounce', 'rank'] },
  { id: 9, t: '21:30', parts: ['prices', 'fair', 'bubbles', 'stocks'] },
];
function tehranNow(d = new Date()) {
  const p = new Intl.DateTimeFormat('en-GB', { timeZone: 'Asia/Tehran', hour: '2-digit', minute: '2-digit', hour12: false }).formatToParts(d);
  return { h: +p.find(x => x.type === 'hour').value % 24, m: +p.find(x => x.type === 'minute').value };
}
function nearestSlot(d = new Date(), tol = 50) {
  const n = tehranNow(d), mins = n.h * 60 + n.m; let best = null;
  SLOTS.forEach(s => { const [h, m] = s.t.split(':').map(Number), diff = Math.abs(h * 60 + m - mins); if (diff <= tol && (!best || diff < best.diff)) best = { s, diff }; });
  return best && best.s;
}
function header(title) {
  const d = new Date(), tz = { timeZone: 'Asia/Tehran' };
  const date = new Intl.DateTimeFormat('fa-IR-u-ca-persian', Object.assign({ year: 'numeric', month: '2-digit', day: '2-digit' }, tz)).format(d);
  const time = new Intl.DateTimeFormat('fa-IR', Object.assign({ hour: '2-digit', minute: '2-digit', hour12: false }, tz)).format(d);
  return RLM + '📡 <b>رادار | ' + esc(title) + '</b>\n' + RLM + '<i>' + esc(date) + ' — ساعت ' + esc(time) + '</i>\n';
}
const footer = () => (process.env.DISCLAIMER ? '\n' + RLM + '<i>' + esc(process.env.DISCLAIMER) + '</i>' : '') + (process.env.SITE_URL ? '\n' + esc(process.env.SITE_URL) : '');

async function getCtx(need) {
  const c = {};
  const prices = await fetchPrices(); c.prices = prices; c.snap = buildSnapshot(prices);
  if (need.has('news')) {
    c.news = (await economyNews().catch(() => [])).slice(0, 6);
    const g = await summarize(c.news, 'news'); if (g) c.news.forEach((n, i) => { if (g[i]) n.gist = g[i]; });
  }
  if (need.has('ounce')) {
    c.forecasts = (await ounceForecasts().catch(() => [])).slice(0, 5);
    const g = await summarize(c.forecasts, 'forecast');
    c.forecasts.forEach((f, i) => { f.gist = (g && g[i]) || describeForecast(f); });
  }
  if (need.has('stocks') || need.has('funds') || need.has('rank')) { try { c.mkt = await tse.marketData(); } catch (e) { c.mktErr = String(e.message || e); } }
  return c;
}
const S = {
  prices(c) {
    const it = c.prices.items, R = [];
    if (it.usd) R.push(['دلار آزاد', fa(it.usd.price) + ' ت']);
    if (it.gold18) R.push(['طلای ۱۸ عیار', fa(it.gold18.price) + ' ت']);
    if (it.sekee) R.push(['سکه امامی', fa(it.sekee.price) + ' ت']);
    if (it.sekeb) R.push(['سکه بهار آزادی', fa(it.sekeb.price) + ' ت']);
    if (c.prices.ons) R.push(['اونس جهانی', fa(c.prices.ons, 2) + ' دلار']);
    return R.length ? RLM + '💰 <b>قیمت‌های مهم بازار</b>\n' + tbl(['بازار', 'قیمت'], R, [16, 22]) : '';
  },
  fair(c) {
    const m = c.snap.m.usd;
    return RLM + '🧮 <b>ارزش ذاتی دلار</b>\n' + tbl(['', ''], [['دلار ذاتی', fa(c.snap.fair) + ' ت'], ['دلار بازار', fa(m.p) + ' ت'], ['حباب دلار', sp(m.b)]], [14, 20]) +
      (m.b >= 0.03 ? '\n' + RLM + 'حباب دلار بالای ۳٪ است؛ خرید دلار جذاب نیست و صندوق درآمد ثابت جای مناسب صبر است.' : '');
  },
  bubbles(c) {
    const R = Object.values(c.snap.m).map(x => [x.n, sp(x.b), heat(x.b)]);
    return RLM + '🗺 <b>حباب بازارها</b> (نسبت به دلار ذاتی)\n' + tbl(['بازار', 'حباب', 'وضعیت'], R, [15, 8, 18]);
  },
  rank(c) {
    const bd = c.snap.m.usd.b, gold = ['gold18', 'sekeb', 'sekee'].map(k => c.snap.m[k]).filter(Boolean), rows = [];
    rows.push({ n: 'دلار', s: c.snap.m.usd.s });
    if (gold.length) rows.push({ n: 'طلا و سکه', s: gold.reduce((a, x) => a + x.s, 0) / gold.length });
    rows.push({ n: 'صندوق درآمد ثابت', s: bd >= 0.03 ? 0.6 + 0.4 * cl((bd - 0.03) / 0.07, 0, 1) : bd >= 0 ? 0.1 + 0.2 * bd / 0.03 : -0.3 });
    if (c.mkt) { const a = tse.scoreStocks(c.mkt).map(s => s.score).sort((x, y) => x - y); if (a.length >= 10) rows.push({ n: 'بورس (میانه‌ی سهم‌های پرمعامله)', s: a[Math.floor(a.length / 2)] }); }
    rows.sort((a, b) => b.s - a.s);
    return RLM + '🏆 <b>اگر امروز پول نقد داشتی، کدام بازار جذاب‌تر بود؟</b>\n' + tbl(['', ''], rows.map((r, i) => [fa(i + 1) + '. ' + r.n, fa(Math.round((cl(r.s) + 1) / 2 * 100)) + ' از ۱۰۰']), [26, 10]);
  },
  news(c) {
    const l = (c.news || []).filter(n => /[\u0600-\u06FF]/.test(n.title) || n.gist);
    if (!l.length) return '';
    const cut = t => t.length > 150 ? t.slice(0, 147) + '…' : t;
    return RLM + '📰 <b>اخبار اقتصادی</b>\n' + l.map(n => {
      const src = n.source ? ' <i>(' + esc(n.source) + ')</i>' : '';
      return RLM + '• <a href="' + esc(n.link) + '">' + esc(cut(/[\u0600-\u06FF]/.test(n.title) ? n.title : (n.gist ? n.gist.split(/[.؛]/)[0] : n.title))) + '</a>' + src + (/[\u0600-\u06FF]/.test(n.title) && (n.gist || n.desc) ? '\n' + RLM + esc(n.gist || n.desc) : '');
    }).join('\n\n');
  },
  ounce(c) {
    let t = RLM + '🥇 <b>اونس جهانی طلا</b>' + (c.prices.ons ? ': ' + fa(c.prices.ons, 2) + ' دلار' + (c.prices.onsRet && c.prices.onsRet.ret7 != null ? ' (' + (c.prices.onsRet.ret7 > 0 ? '+' : '') + fa(c.prices.onsRet.ret7, 1) + '٪ در ۷ روز)' : '') : '');
    const f = c.forecasts || [];
    if (!f.length) return t + '\n' + RLM + 'پیش‌بینی تازه‌ای از نهادهای معتبر پیدا نشد.';
    return t + '\n' + RLM + '<b>پیش‌بینی نهادها</b>\n' + f.slice(0, 5).map(x => RLM + '• ' + (x.gist ? esc(x.gist) : '<b>' + esc(x.inst.join('، ')) + '</b>: پیش‌بینی/چشم‌انداز تازه برای طلا (جزئیات عددی در تیتر نیامده)') +
      '\n' + RLM + '<a href="' + esc(x.link) + '">منبع' + (x.source ? ': ' + esc(x.source) : '') + '</a>').join('\n\n');
  },
  stocks(c) {
    if (!c.mkt) return '';
    if (c.mkt.closed) return RLM + '📈 <b>سهم‌های ارزنده</b>\nبازار بسته است؛ فهرست در روز معاملاتی بعد ارسال می‌شود.';
    const l = tse.scoreStocks(c.mkt).filter(s => s.score >= 0.1).slice(0, 8);
    if (!l.length) return RLM + '📈 <b>سهم‌های ارزنده</b>\nامروز سهمی با معیارهای رادار پیدا نشد.';
    const R = l.map(s => [s.s, 'P/E ' + fa(s.pe, 1) + ' (صنعت ' + fa(s.med, 1) + ')', 'پول حقیقی ' + (s.fl > 0 ? '+' : '') + fa(s.fl, 1) + ' م.ت']);
    return RLM + '📈 <b>سهم‌های ارزنده</b> (P/E نسبت به صنعت + پول حقیقی)\n' + tbl(['نماد', 'P/E', 'پول حقیقی'], R, [9, 22, 16]);
  },
  async funds(c) {
    if (!c.mkt) return '';
    const l = (await tse.fixedFunds(c.mkt)).filter(f => f.v >= (c.mkt.closed ? 0 : 0.5) || /ماهور/.test(f.s)).sort((a, b) => b.y.r30 - a.y.r30);
    if (!l.length) return '';
    const pin = process.env.PINNED_YIELD ? ' (بازده ثبت‌شده: ' + fa(+process.env.PINNED_YIELD, 1) + '٪)' : '';
    const top = l.filter(f => !/ماهور/.test(f.s)).slice(0, 5), mh = l.find(f => /ماهور/.test(f.s));
    const row = f => [f.s, 'ماهانه ' + fa(f.y.r30 * 100, 1) + '٪', 'سالانه ≈ ' + fa(f.y.a * 100, 0) + '٪', 'NAV ' + (f.b == null ? '—' : sp(f.b))];
    return RLM + '🏦 <b>بهترین صندوق‌های درآمد ثابت (بازده ماهانه)</b>\n' + tbl(['نماد', 'ماهانه', 'سالانه', 'NAV'], top.map(row).concat(mh ? [[mh.s + ' 📌'].concat(row(mh).slice(1))] : []), [10, 14, 14, 12]) +
      '\n' + RLM + '<i>بازده تقریبی از تغییر قیمت ۳۰ روز است و با بازده رسمی NAV فرق دارد.' + esc(pin) + '</i>';
  },
};
// خروجی: آرایه‌ای از پیام‌ها (هر کدام زیر ۴۰۰۰ نویسه)
async function buildSlot(slot) {
  const need = new Set(slot.parts), c = await getCtx(need), blocks = [];
  for (const p of slot.parts) { try { const t = await S[p](c); if (t) blocks.push(t); } catch (e) { /* بخش ناموفق حذف می‌شود */ } }
  if (!blocks.length) return [];
  const msgs = [], vis = t => t.replace(/<[^>]+>/g, '').length;
  let cur = header(titleOf(slot)), has = false;
  for (const b of blocks) {
    if (has && vis(cur + '\n' + b + footer()) > 3800) { msgs.push(cur + footer()); cur = header(titleOf(slot)); has = false; }
    cur += '\n' + b + '\n'; has = true;
  }
  msgs.push(cur + footer());
  return msgs;
}
function titleOf(s) { return ({ 1: 'صبحگاهی', 2: 'اخبار اقتصادی', 3: 'اونس جهانی', 4: 'سهم‌های ارزنده', 5: 'صندوق‌های درآمد ثابت', 6: 'به‌روزرسانی عصر', 7: 'اخبار عصر', 8: 'جمع‌بندی بازارها', 9: 'گزارش پایان روز' })[s.id] || 'گزارش'; }
async function send(msgs) {
  const T = process.env.TELEGRAM_BOT_TOKEN, C = process.env.TELEGRAM_CHANNEL;
  if (!T || !C) throw new Error('TELEGRAM_BOT_TOKEN یا TELEGRAM_CHANNEL تنظیم نشده است');
  const out = [];
  for (const text of msgs) {
    const r = await fetch('https://api.telegram.org/bot' + T + '/sendMessage', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ chat_id: C, text, parse_mode: 'HTML', disable_web_page_preview: true }) });
    const j = await r.json().catch(() => ({}));
    out.push({ ok: !!j.ok, error: j.ok ? undefined : (j.description || ('HTTP ' + r.status)) });
  }
  return out;
}
module.exports = { SLOTS, nearestSlot, buildSlot, send, tehranNow };
