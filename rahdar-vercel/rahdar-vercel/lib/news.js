// اخبار اقتصادی و پیش‌بینی اونس از تیتر خبرها (Google News RSS). فقط تیتر و لینک؛ متن خبر کپی نمی‌شود.
const UA = 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 Chrome/120 Safari/537.36';
const gn = (q, hl, gl, ceid) => 'https://news.google.com/rss/search?q=' + encodeURIComponent(q) + '&hl=' + hl + '&gl=' + gl + '&ceid=' + ceid;
const FA = [(q) => gn(q, 'fa', 'IR', 'IR:fa')], EN = [(q) => gn(q, 'en-US', 'US', 'US:en')];

async function getText(url) {
  const ctl = new AbortController(); const t = setTimeout(() => ctl.abort(), 10000);
  try {
    const r = await fetch(url, { headers: { 'User-Agent': UA, 'Accept-Language': 'fa,en;q=0.8' }, signal: ctl.signal });
    if (!r.ok) throw new Error('HTTP ' + r.status);
    return await r.text();
  } finally { clearTimeout(t); }
}
const dec = s => String(s || '').replace(/<!\[CDATA\[([\s\S]*?)\]\]>/g, '$1').replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&quot;/g, '"').replace(/&#39;|&apos;/g, "'").replace(/&amp;/g, '&').replace(/<[^>]+>/g, '').trim();
// مقدمه‌ی خبر از توضیح RSS: تمیز، بدون تکرار تیتر، حداکثر دو جمله (~۲۲۰ نویسه)
function lead(raw, title) {
  let d = String(raw || '').replace(/<[^>]+>/g, ' ').replace(/&nbsp;|&#160;/g, ' ').replace(/\s+/g, ' ').trim();
  if (!d || /news\.google\.com|^https?:/.test(d)) return '';
  const t0 = title.replace(/\s+/g, ' ').slice(0, 25);
  if (t0 && d.startsWith(t0)) d = d.slice(title.length).replace(/^[\s:؛،\-–—.]+/, '');
  d = d.replace(/(ادامه(\s*مطلب)?|بیشتر بخوانید|مشاهده\s*کامل|\.\.\.|…)\s*$/g, '').trim();
  if (d.length < 40) return '';
  if (d.length <= 220) return d;
  const cut = d.slice(0, 220), i = Math.max(cut.lastIndexOf('. '), cut.lastIndexOf('؟'), cut.lastIndexOf('!'), cut.lastIndexOf('؛'));
  return (i > 80 ? cut.slice(0, i + 1) : cut.replace(/\s\S*$/, '') + '…');
}
function parseRss(xml) {
  return [...xml.matchAll(/<item>([\s\S]*?)<\/item>/g)].map(m => {
    const b = m[1], g = tag => { const x = b.match(new RegExp('<' + tag + '[^>]*>([\\s\\S]*?)</' + tag + '>')); return x ? dec(x[1]) : ''; };
    let title = g('title').replace(/https?:\/\/\S+/g, '').replace(/\s+/g, ' ').trim(), source = g('source');
    if (source && title.endsWith(' - ' + source)) title = title.slice(0, -(source.length + 3));
    else { const i = title.lastIndexOf(' - '); if (!source && i > 0) { source = title.slice(i + 3); title = title.slice(0, i); } }
    const t = Date.parse(g('pubDate'));
    return { title, link: g('link'), source, t: isNaN(t) ? 0 : t, desc: lead(g('description'), title) };
  }).filter(x => x.title && x.link);
}
const HOSTNAME = { 'donya-e-eqtesad.com': 'دنیای اقتصاد', 'ecoiran.com': 'اکوایران', 'www.eghtesadnews.com': 'اقتصادنیوز', 'www.shana.ir': 'شانا', 'feeds.bbci.co.uk': 'بی‌بی‌سی فارسی' };
async function feed(urls, stats) {
  const out = [];
  await Promise.all(urls.map(async u => {
    const host = (u.match(/\/\/([^/]+)/) || [])[1] || u;
    try {
      const items = parseRss(await getText(u)).map(x => Object.assign(x, { host, source: x.source || HOSTNAME[host] || '', desc: HOSTNAME[host] ? x.desc : '' }));
      out.push(...items); if (stats) stats[host] = (stats[host] || 0) + items.length;
    } catch (e) { if (stats) stats[host] = (stats[host] || 0) + ' ✗ ' + (e.message || e); }
  }));
  return out;
}
const norm = t => t.replace(/[+\-–—:؛،,.!؟?«»"'()\[\]]/g, ' ').replace(/\s+/g, ' ').replace(/ ?فیلم| ?عکس| ?ویدئو/g, '').trim().slice(0, 28);
const uniq = a => { const s = new Set(); return a.filter(x => { const k = norm(x.title); if (s.has(k)) return false; s.add(k); return true; }); };

// اخبار اقتصادی روز: منابع فارسی اقتصادی (در صورت دسترسی) + Google News فارسی + کمی جهانی
const FA_FEEDS = ['https://donya-e-eqtesad.com/feeds/', 'https://ecoiran.com/feeds/', 'https://www.eghtesadnews.com/feeds/', 'https://www.shana.ir/rss', 'https://feeds.bbci.co.uk/persian/rss.xml'];
const ECO = /اقتصاد|دلار|طلا|سکه|بورس|تورم|بانک|ارز|نفت|قیمت|صادرات|واردات|مالیات|یارانه|سهام|صندوق|بودجه|بنزین|مسکن|نرخ|تجارت|سرمایه|اونس|صنعت/;
const STRONG = /دلار|طلا|سکه|بورس|تورم|نرخ|نفت|اونس|ارز|بانک مرکزی|بودجه|مالیات|یارانه|صندوق|سهام|بنزین|مسکن|قیمت/;
const NEG = /آتش\s*سوزی|حادثه|تصادف|فوتبال|والیبال|سینما|فیلم|زلزله|دستگیر|قتل|هواشناسی|سیل|بازیگر|کنسرت/;
const TOPICS = [
  ['gold', /(قیمت|نرخ)\s*(طلا|سکه|نیم\s*سکه|ربع\s*سکه|طلای)|طلا.*سکه|سکه.*طلا|طلافروش/], ['usd', /(قیمت|نرخ)\s*(دلار|ارز|یورو)|دلار امروز|بازار ارز/],
  ['crypto', /بیت\s*کوین|ارز\s*دیجیتال|اتریوم|رمز\s*ارز|تتر/], ['bourse', /بورس|شاخص\s*کل|فرابورس/], ['oil', /نفت|برنت|اوپک/],
  ['inflation', /تورم/], ['budget', /بودجه/], ['bank', /بانک/], ['car', /خودرو/], ['housing', /مسکن|اجاره/],
];
const topicOf = x => { if (!/[\u0600-\u06FF]/.test(x.title)) return /gold/i.test(x.title) ? 'gold-en' : /oil|crude/i.test(x.title) ? 'oil-en' : 'en:' + norm(x.title); const t = TOPICS.find(r => r[1].test(x.title)); return t ? t[0] : 'x:' + norm(x.title); };
async function economyNews(limit = 8, stats) {
  const g = ['اقتصاد ایران', 'قیمت دلار و طلا', 'بورس تهران'].map(x => FA[0](x)).concat([EN[0]('gold price OR Federal Reserve OR oil price')]);
  const all = await feed(FA_FEEDS.concat(g), stats);
  const items = uniq(all.filter(x => x.t > Date.now() - 48 * 3600e3).sort((a, b) => b.t - a.t));
  const isFa = x => /[\u0600-\u06FF]/.test(x.title);
  const rank = x => (STRONG.test(x.title) ? 2 : 1);
  const cand = items.filter(x => isFa(x) && ECO.test(x.title) && !NEG.test(x.title)).sort((a, b) => rank(b) - rank(a) || b.t - a.t);
  const seen = new Set(), per = {}, fa = [];
  for (const x of cand) {
    const tp = topicOf(x); if (seen.has(tp)) continue;       // از هر موضوع فقط یک خبر
    per[x.host] = (per[x.host] || 0) + 1; if (per[x.host] > 3) continue;
    seen.add(tp); if (fa.length < limit - 2) fa.push(x);
  }
  const en = []; for (const x of items.filter(x => !isFa(x))) { const tp = topicOf(x); if (!seen.has(tp) && en.length < 2) { seen.add(tp); en.push(x); } }
  return fa.concat(en).sort((a, b) => b.t - a.t);
}

// پیش‌بینی اونس: تیترهایی که نهادهای معتبر در آن‌ها نام برده شده‌اند
const INST = [[/Goldman/i, 'گلدمن ساکس'], [/J\.?P\.? ?Morgan/i, 'جی‌پی‌مورگان'], [/\bUBS\b/, 'یو‌بی‌اس'], [/\bCiti(group|bank)?\b/i, 'سیتی‌گروپ'], [/Bank of America|BofA/i, 'بانک آو آمریکا'], [/Morgan Stanley/i, 'مورگان استنلی'], [/HSBC/i, 'اچ‌اس‌بی‌سی'], [/Wells Fargo/i, 'ولز فارگو'], [/Commerzbank/i, 'کامرتس‌بانک'], [/Macquarie/i, 'مک‌کواری'], [/World Gold Council/i, 'شورای جهانی طلا']];
async function ounceForecasts(limit = 6) {
  const qs = ['gold price forecast Goldman Sachs', 'gold price target JPMorgan UBS Citi', 'gold outlook Morgan Stanley HSBC Bank of America', 'World Gold Council gold outlook'].map(q => EN[0](q));
  const items = uniq((await feed(qs)).filter(x => x.t > Date.now() - 21 * 86400e3 && /gold/i.test(x.title)).sort((a, b) => b.t - a.t));
  return items.map(x => {
    const inst = INST.filter(i => i[0].test(x.title)).map(i => i[1]);
    const nums = [...x.title.matchAll(/\$\s?([\d,]{4,6})/g)].map(m => +m[1].replace(/,/g, '')).filter(n => n >= 1000 && n <= 20000);
    return Object.assign(x, { inst, targets: nums });
  }).filter(x => x.inst.length && (x.targets.length || /forecast|target|outlook|predict|expect|see|raise|lift|hike|cut/i.test(x.title))).slice(0, limit);
}
const fnum = n => Number(n).toLocaleString('fa-IR');
const fyear = y => String(y).replace(/\d/g, d => '۰۱۲۳۴۵۶۷۸۹'[d]);
function describeForecast(x) {
  const t = x.title, inst = x.inst.join(' و '), yrs = t.match(/\b20[2-3]\d\b/g) || [], year = yrs.length ? yrs[yrs.length - 1] : null;
  const pcts = [...t.matchAll(/(\d{1,2}(?:\.\d+)?)\s?(?:%|percent)/gi)].map(m => m[1]);
  const down = /\b(cuts?|lowers?|trims?|slash(es)?|downgrad\w*)\b/i.test(t), up = /\b(raises?|lifts?|hikes?|boosts?|upgrad\w*)\b/i.test(t);
  if (x.targets.length) {
    const tg = Math.max(...x.targets), ch = down ? '؛ کاهش پیش‌بینی' + (pcts[0] ? ' ' + fnum(pcts[0]) + '٪' : '') : up ? '؛ افزایش پیش‌بینی' + (pcts[0] ? ' ' + fnum(pcts[0]) + '٪' : '') : '';
    return { text: inst + ': ' + fnum(tg) + ' دلار' + (year || ch ? ' (' + (year ? 'هدف ' + fyear(year) : '') + ch.replace(/^؛ /, year ? '؛ ' : '') + ')' : ''), key: x.inst.join('+') + ':' + tg + ':' + (year || '') };
  }
  if (pcts.length >= 2 && /upside|rise|rall|gain/i.test(t) && /correction|drop|fall|declin|decreas/i.test(t)) return { text: inst + ': سناریوی صعود ' + fnum(pcts[0]) + '٪ یا افت ' + fnum(pcts[1]) + '٪' + (year ? ' (' + fyear(year) + ')' : ''), key: x.inst.join('+') + ':s:' + pcts.join(',') };
  if (pcts.length && /upside|rise|rall|gain/i.test(t)) return { text: inst + ': سناریوی صعود ' + fnum(pcts[0]) + '٪' + (year ? ' (' + fyear(year) + ')' : ''), key: x.inst.join('+') + ':u:' + pcts[0] };
  if (pcts.length && /drop|correction|fall|declin/i.test(t)) return { text: inst + ': احتمال افت ' + fnum(pcts[0]) + '٪' + (year ? ' (' + fyear(year) + ')' : ''), key: x.inst.join('+') + ':d:' + pcts[0] };
  return null;
}
module.exports = { economyNews, ounceForecasts, parseRss, describeForecast, fnum, fyear };
