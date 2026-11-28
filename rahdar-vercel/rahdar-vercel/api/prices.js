// دریافت قیمت‌ها از tgju و تبدیل به JSON ساده. ریال -> تومان
const UA = 'Mozilla/5.0 (Linux; Android 13) AppleWebKit/537.36 Chrome/120 Mobile Safari/537.36';
const BASE = 'https://www.tgju.org/profile/';
const PAGES = { usd: 'price_dollar_rl', gold18: 'geram18', sekeb: 'sekeb', sekee: 'sekee', ons: 'ons', gerami: 'gerami', futures: 'gold_futures' };
const GRAM = 31.1035, COIN_PURE_G = 7.3197; // 8.133 گرم × عیار ۹۰۰

const num = s => Number(String(s).replace(/[,٬\s]/g, ''));

async function get(url) {
  const ctl = new AbortController();
  const t = setTimeout(() => ctl.abort(), 8000);
  try {
    const r = await fetch(url, { signal: ctl.signal, headers: { 'User-Agent': UA, 'Accept-Language': 'fa-IR,fa;q=0.9' } });
    if (!r.ok) throw new Error('HTTP ' + r.status);
    return await r.text();
  } finally { clearTimeout(t); }
}

const dayNum = d => { const [y, m, dd] = d.split('/').map(Number); return y * 365 + (m <= 6 ? (m - 1) * 31 : 186 + (m - 7) * 30) + dd; };

function parseProfile(html) {
  let m = html.match(/data-col="info\.last_trade\.PDrCotVal"[^>]*>\s*([\d,]+(?:\.\d+)?)/);
  const text = html.replace(/<script[\s\S]*?<\/script>/g, ' ').replace(/<style[\s\S]*?<\/style>/g, ' ')
    .replace(/<[^>]+>/g, ' ').replace(/&nbsp;/g, ' ').replace(/\s+/g, ' ');
  if (!m) m = text.match(/نرخ فعلی[^\d]{0,80}([\d,]{3,}(?:\.\d+)?)/);
  const price = m ? num(m[1]) : null;

  let ret30 = null, src = null;
  // ۱) جمله‌ی «نسبت به ماه گذشته ... افزایش/کاهش X درصد»
  let t = text.match(/نسبت به ماه گذشته[\s\S]{0,500}?(افزایش|کاهش)\s*([\d.]+)\s*درصد/);
  if (t) { ret30 = (t[1] === 'کاهش' ? -1 : 1) * parseFloat(t[2]); src = 'sentence'; }
  // ۲) جدول عملکرد: «یک ماه  مقدار  درصد%»
  if (ret30 == null) {
    t = text.match(/یک ماه\s+(-?[\d,]+(?:\.\d+)?)\s+(-?[\d.]+)\s*%/);
    if (t) { const sign = t[1].startsWith('-') || t[2].startsWith('-') ? -1 : 1; ret30 = sign * Math.abs(parseFloat(t[2])); src = 'performance'; }
  }
  // ۳) آرشیو قیمت‌ها: بسته‌شدن قدیمی‌ترین ردیف (حدود ۳۰ روز قبل) نسبت به قیمت فعلی
  if (ret30 == null && price) {
    const rows = [...text.matchAll(/(14\d\d\/\d\d\/\d\d)\s+([\d,]+)\s+([\d,]+)\s+([\d,]+)\s+([\d,]+)/g)]
      .map(r => ({ d: dayNum(r[1]), close: num(r[5]) })).filter(r => r.close > 0);
    if (rows.length > 5) {
      const newest = Math.max(...rows.map(r => r.d));
      const old = rows.reduce((a, r) => (Math.abs(newest - r.d - 30) < Math.abs(newest - a.d - 30) ? r : a));
      if (newest - old.d >= 20) { ret30 = +((price / old.close - 1) * 100).toFixed(2); src = 'archive'; }
    }
  }
  let ret7 = null;
  const w = text.match(/نسبت به هفته گذشته[\s\S]{0,500}?(افزایش|کاهش)\s*([\d.]+)\s*درصد/);
  if (w) ret7 = (w[1] === 'کاهش' ? -1 : 1) * parseFloat(w[2]);
  return { price, ret30, ret7, src };
}

module.exports = async (req, res) => {
  const out = { items: {}, errors: {}, warnings: {}, ret30Source: {}, fetchedAt: new Date().toISOString() };
  const raw = {};
  await Promise.all(Object.entries(PAGES).map(async ([k, slug]) => {
    try {
      raw[k] = parseProfile(await get(BASE + slug));
      if (!raw[k].price) throw new Error('قیمت پیدا نشد (ساختار صفحه عوض شده؟)');
    } catch (e) { (k === 'gerami' || k === 'futures' ? out.warnings : out.errors)[k] = String(e.message || e); }
  }));
  Object.keys(raw).forEach(k => { out.ret30Source[k] = raw[k].src; });
  const toman = v => Math.round(v / 10);
  const ons = raw.ons && raw.ons.price;
  if (raw.usd) out.items.usd = { price: toman(raw.usd.price), intrinsicUsd: 1, ret30: raw.usd.ret30, ret7: raw.usd.ret7 };
  if (raw.gold18) out.items.gold18 = { price: toman(raw.gold18.price), intrinsicUsd: ons ? +(ons / GRAM * 0.75).toFixed(2) : null, ret30: raw.gold18.ret30, ret7: raw.gold18.ret7 };
  ['sekeb', 'sekee'].forEach(k => {
    if (raw[k]) out.items[k] = { price: toman(raw[k].price), intrinsicUsd: ons ? +(ons / GRAM * COIN_PURE_G).toFixed(2) : null, ret30: raw[k].ret30, ret7: raw[k].ret7 };
  });
  const PURE = { gerami: 0.9, futures: 4.3318 * 0.75 }; // گرمی: ۱ گرم عیار ۹۰۰ (فرض)، آبشده: مثقال ۴٫۳۳۱۸ گرم عیار ۷۵۰
  ['gerami', 'futures'].forEach(k => { if (raw[k]) out.items[k] = { price: toman(raw[k].price), intrinsicUsd: ons ? +(ons / GRAM * PURE[k]).toFixed(2) : null, ret30: raw[k].ret30, ret7: raw[k].ret7 }; });
  if (ons) out.ons = ons;
  out.usd = out.items.usd || null;
  res.setHeader('Content-Type', 'application/json; charset=utf-8');
  res.setHeader('Cache-Control', 'public, s-maxage=60, stale-while-revalidate=120');
  res.status(200).send(JSON.stringify(out));
};
