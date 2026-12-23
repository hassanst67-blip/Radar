// ساخت و ارسال پیام‌های کانال تلگرام. توکن و کانال فقط از متغیرهای محیطی خوانده می‌شوند، هرگز داخل کد نیست.
const { fetchPrices } = require('../api/prices.js');
const { buildSnapshot } = require('../api/snapshot.js');
const { economyNews, ounceForecasts } = require('./news.js');
const tse = require('./tsetmc.js');
const { describeForecast, fyear } = require('./news.js');
const { summarize } = require('./llm.js');

const cl = (x, a = -1, b = 1) => Math.max(a, Math.min(b, x));
const fa = (x, d = 0) => isFinite(x) ? Number(x).toLocaleString('fa-IR', { maximumFractionDigits: d }) : '—';
const sp = x => '\u200E' + (x > 0 ? '+' : x < 0 ? '−' : '') + fa(Math.abs(x) * 100, 1) + '٪\u200E';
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
const heat = b => b >= 0.15 ? '🔴 گران' : b >= 0.05 ? '🟠 نسبتاً گران' : b > -0.05 ? '⚪ منصفانه' : b > -0.15 ? '🟢 ارزان' : '🟢🟢 فرصت';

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
function nearestSlot(d = new Date(), tol = 30) {
  const n = tehranNow(d), mins = n.h * 60 + n.m; let best = null;
  SLOTS.forEach(s => { const [h, m] = s.t.split(':').map(Number), diff = Math.abs(h * 60 + m - mins); if (diff <= tol && (!best || diff < best.diff)) best = { s, diff }; });
  return best && best.s;
}
function header(title) {
  const d = new Date(), tz = { timeZone: 'Asia/Tehran' };
  const date = new Intl.DateTimeFormat('fa-IR-u-ca-persian', Object.assign({ day: 'numeric', month: 'long', year: 'numeric' }, tz)).format(d);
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
    const all = (await ounceForecasts(14).catch(() => [])).map(f => Object.assign(f, { gistObj: describeForecast(f) })).filter(f => f.gistObj);
    const seen = new Set(); c.forecasts = all.filter(f => { if (seen.has(f.gistObj.key)) return false; seen.add(f.gistObj.key); return true; }).slice(0, 5);
    const g = await summarize(c.forecasts, 'forecast');
    if (g) c.forecasts.forEach((f, i) => { if (g[i]) f.gistObj = { text: g[i], key: 'llm:' + g[i].slice(0, 40) }; });
  }
  if (need.has('stocks') || need.has('funds') || need.has('rank')) { try { c.mkt = await tse.marketData(); } catch (e) { c.mktErr = String(e.message || e); } }
  return c;
}
// عنوان خبر: بدون دنباله‌ی بعد از | و /، بدون «+فیلم»، کوتاه
const cleanTitle = t => { let x = String(t).split(/\s[|/]\s?|[|/]/)[0].replace(/\s*\+\s*(فیلم|جدول|عکس|ویدئو|ویدیو)\s*/g, ' ').replace(/\s+/g, ' ').trim(); if (x.length > 90) { x = x.slice(0, 90).replace(/\s\S*$/, '') + '…'; } return x; };
// خط پیش‌بینی اونس از عدد و واژه‌های تیتر (کوتاه)؛ بدون عدد = حذف
function fcLine(x) {
  const t = x.title, yrs = t.match(/\b20[2-3]\d\b/g) || [], year = yrs.length ? fyear(yrs[yrs.length - 1]) : null;
  const pcts = [...t.matchAll(/(\d{1,2}(?:\.\d+)?)\s?(?:%|percent)/gi)].map(m => m[1]);
  const down = /\b(cuts?|lowers?|trims?|slash(es)?|downgrad\w*)\b/i.test(t), up = /\b(raises?|lifts?|hikes?|boosts?|upgrad\w*)\b/i.test(t), yr = year ? ' — ' + year : '';
  let text = null;
  if (x.targets.length) text = fa(Math.max(...x.targets)) + ' دلار' + yr + (down ? ' (کاهش پیش‌بینی)' : up ? ' (افزایش پیش‌بینی)' : '');
  else if (pcts.length >= 2 && /upside|rise|rall|gain/i.test(t) && /correction|drop|fall|declin/i.test(t)) text = 'سناریوی صعود ' + fa(pcts[0]) + '٪ / ریسک افت ' + fa(pcts[1]) + '٪' + yr;
  else if (pcts.length && /upside|rise|rall|gain/i.test(t)) text = 'سناریوی صعود ' + fa(pcts[0]) + '٪' + yr;
  else if (pcts.length && /drop|correction|fall|declin/i.test(t)) text = 'ریسک افت ' + fa(pcts[0]) + '٪' + yr;
  if (!text || x.inst.length > 2) return null;
  return { key: x.inst.join('+') + '|' + text, name: x.inst.join(' و '), text, link: x.link };
}
const S = {
  prices(c) {
    const it = c.prices.items, R = [], m = c.snap.m.usd;
    if (it.usd) R.push(['دلار آزاد', fa(it.usd.price) + ' ت']);
    if (it.gold18) R.push(['طلای ۱۸ عیار', fa(it.gold18.price) + ' ت']);
    if (it.sekee) R.push(['سکه امامی', fa(it.sekee.price) + ' ت']);
    if (it.sekeb) R.push(['سکه بهار آزادی', fa(it.sekeb.price) + ' ت']);
    if (c.prices.ons) R.push(['اونس جهانی', fa(c.prices.ons, 2) + ' دلار']);
    if (!R.length) return '';
    return RLM + '💰 <b>قیمت‌های مهم بازار</b>\n' + tbl(['بازار', 'قیمت'], R, [16, 22]) + '\n' + RLM + '🧮 دلار ذاتی: <b>' + fa(c.snap.fair) + ' ت</b> — حباب دلار ' + sp(m.b) +
      (m.b >= 0.03 ? '\n' + RLM + 'حباب دلار بالای ۳٪ است؛ خرید دلار جذاب نیست و صندوق درآمد ثابت جای مناسب صبر است.' : '');
  },
  fair() { return ''; },   // ارزش ذاتی دلار حالا داخل بلوک قیمت‌هاست
  bubbles(c) {
    const R = Object.values(c.snap.m).map(x => [x.n, sp(x.b), heat(x.b)]);
    return RLM + '🗺 <b>حباب بازارها</b> <i>(نسبت به دلار ذاتی)</i>\n' + tbl(['بازار', 'حباب', 'وضعیت'], R, [15, 8, 18]);
  },
  rank(c) {
    const bd = c.snap.m.usd.b, gold = ['gold18', 'sekeb', 'sekee'].map(k => c.snap.m[k]).filter(Boolean), rows = [];
    rows.push({ n: 'دلار', s: c.snap.m.usd.s });
    if (gold.length) rows.push({ n: 'طلا و سکه', s: gold.reduce((a, x) => a + x.s, 0) / gold.length });
    rows.push({ n: 'صندوق درآمد ثابت', s: bd >= 0.03 ? 0.6 + 0.4 * cl((bd - 0.03) / 0.07, 0, 1) : bd >= 0 ? 0.1 + 0.2 * bd / 0.03 : -0.3 });
    if (c.mkt) { const a = tse.scoreStocks(c.mkt).map(s => s.score).sort((x, y) => x - y); if (a.length >= 10) rows.push({ n: 'بورس', s: a[Math.floor(a.length / 2)] }); }
    rows.sort((a, b) => b.s - a.s);
    return RLM + '🏆 <b>اگر امروز پول نقد داشتی، کدام بازار جذاب‌تر بود؟</b>\n' + tbl(['', ''], rows.map((r, i) => [fa(i + 1) + '. ' + r.n, fa(Math.round((cl(r.s) + 1) / 2 * 100)) + ' از ۱۰۰']), [20, 10]);
  },
  news(c) {
    const l = (c.news || []).filter(n => /[\u0600-\u06FF]/.test(n.title) || n.gist).slice(0, 5);
    if (!l.length) return '';
    const lead = process.env.NEWS_LEAD === '1';
    return RLM + '📰 <b>اخبار اقتصادی</b>\n' + l.map(n => {
      const fa_ = /[\u0600-\u06FF]/.test(n.title), head = fa_ ? cleanTitle(n.title) : (n.gist ? cleanTitle(n.gist.split(/[.؛]/)[0]) : n.title);
      const g = n.gist || (lead && fa_ ? n.desc : '');
      return RLM + '🔹 <a href="' + esc(n.link) + '">' + esc(head) + '</a>' + (n.source ? ' <i>— ' + esc(n.source) + '</i>' : '') + (g ? '\n' + RLM + esc(g.length > 110 ? g.slice(0, 107) + '…' : g) : '');
    }).join('\n');
  },
  ounce(c) {
    const r7 = c.prices.onsRet && c.prices.onsRet.ret7;
    const t = RLM + '🥇 <b>اونس جهانی طلا: ' + fa(c.prices.ons, 2) + ' دلار</b>' + (r7 != null ? ' <i>(' + sp(r7 / 100) + ' در ۷ روز)</i>' : '');
    const seen = new Set(), L = [];
    (c.forecasts || []).forEach(f => {
      const x = f.llm && f.gist ? { key: f.link, name: f.inst.join(' و '), text: f.gist, link: f.link } : fcLine(f);
      if (x && !seen.has(x.key) && L.length < 4) { seen.add(x.key); L.push(x); }
    });
    if (!L.length) return t + '\n' + RLM + 'پیش‌بینی تازه‌ای با عدد مشخص از نهادها پیدا نشد.';
    return t + '\n\n' + RLM + '🏦 <b>پیش‌بینی نهادها</b>\n' + L.map(x => RLM + '🔹 <a href="' + esc(x.link) + '">' + esc(x.name) + '</a>: ' + esc(x.text)).join('\n');
  },
  stocks(c) {
    if (!c.mkt) return '';
    if (c.mkt.closed) return RLM + '📈 <b>سهم‌های ارزنده</b>\nبازار بسته است؛ فهرست در روز معاملاتی بعد ارسال می‌شود.';
    const l = tse.scoreStocks(c.mkt).filter(s => s.score >= 0.1).slice(0, 8);
    if (!l.length) return RLM + '📈 <b>سهم‌های ارزنده</b>\nامروز سهمی با معیارهای رادار پیدا نشد.';
    return RLM + '📈 <b>سهم‌های ارزنده</b> <i>(P/E پایین‌تر از صنعت + ورود پول حقیقی)</i>\n' + l.map(s => RLM + '🔹 <b>' + esc(s.s) + '</b> — P/E ' + fa(s.pe, 1) + ' (صنعت ' + fa(s.med, 0) + ') 💰' + (s.fl > 0 ? '+' : '') + fa(s.fl, 1)).join('\n') + '\n' + RLM + '<i>💰 = ورود پول حقیقی امروز (میلیارد تومان)</i>';
  },
  async funds(c) {
    if (!c.mkt) return '';
    const l = (await tse.fixedFunds(c.mkt)).filter(f => f.v >= (c.mkt.closed ? 0 : 0.5) || /ماهور/.test(f.s)).sort((a, b) => b.y.r30 - a.y.r30);
    if (!l.length) return '';
    const top = l.filter(f => !/ماهور/.test(f.s)).slice(0, 5), mh = l.find(f => /ماهور/.test(f.s));
    const row = (f, pin) => RLM + '🔹 <b>' + esc(f.s) + '</b>' + (pin ? ' 📌' : '') + ' — ' + fa(f.y.r30 * 100, 1) + '٪ ماهانه (≈ ' + fa(f.y.a * 100, 0) + '٪ سالانه)';
    const pinTxt = process.env.PINNED_YIELD ? '\n' + RLM + '📌 ماهور: بازده ثبت‌شده ' + fa(+process.env.PINNED_YIELD, 1) + '٪ سالانه' : '';
    return RLM + '🏦 <b>بهترین صندوق‌های درآمد ثابت</b>\n' + top.map(f => row(f)).concat(mh ? [row(mh, true)] : []).join('\n') + pinTxt +
      '\n' + RLM + '<i>بازده تقریبی از تغییر قیمت ۳۰ روز اخیر؛ با بازده رسمی NAV فرق دارد.</i>';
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
