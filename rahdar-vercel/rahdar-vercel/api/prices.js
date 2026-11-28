// دریافت قیمت‌ها از tgju و تبدیل به JSON ساده. ریال -> تومان
const UA = 'Mozilla/5.0 (Linux; Android 13) AppleWebKit/537.36 Chrome/120 Mobile Safari/537.36';
const BASE = 'https://www.tgju.org/profile/';
const PAGES = { usd: 'price_dollar_rl', gold18: 'geram18', sekeb: 'sekeb', sekee: 'sekee', ons: 'ons' };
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

function parseProfile(html) {
  let m = html.match(/data-col="info\.last_trade\.PDrCotVal"[^>]*>\s*([\d,]+(?:\.\d+)?)/)
       || html.match(/نرخ فعلی[^\d]{0,80}([\d,]{3,}(?:\.\d+)?)/);
  const price = m ? num(m[1]) : null;
  let ret30 = null;
  const t = html.match(/نسبت به ماه گذشته[\s\S]{0,400}?(افزایش|کاهش)\s*([\d.]+)\s*درصد/);
  if (t) ret30 = (t[1] === 'کاهش' ? -1 : 1) * parseFloat(t[2]);
  return { price, ret30 };
}

module.exports = async (req, res) => {
  const out = { items: {}, errors: {}, fetchedAt: new Date().toISOString() };
  const raw = {};
  await Promise.all(Object.entries(PAGES).map(async ([k, slug]) => {
    try {
      raw[k] = parseProfile(await get(BASE + slug));
      if (!raw[k].price) throw new Error('قیمت پیدا نشد (ساختار صفحه عوض شده؟)');
    } catch (e) { out.errors[k] = String(e.message || e); }
  }));
  const toman = v => Math.round(v / 10);
  const ons = raw.ons && raw.ons.price;
  if (raw.usd) out.items.usd = { price: toman(raw.usd.price), intrinsicUsd: 1, ret30: raw.usd.ret30 };
  if (raw.gold18) out.items.gold18 = { price: toman(raw.gold18.price), intrinsicUsd: ons ? +(ons / GRAM * 0.75).toFixed(2) : null, ret30: raw.gold18.ret30 };
  ['sekeb', 'sekee'].forEach(k => {
    if (raw[k]) out.items[k] = { price: toman(raw[k].price), intrinsicUsd: ons ? +(ons / GRAM * COIN_PURE_G).toFixed(2) : null, ret30: raw[k].ret30 };
  });
  if (ons) out.ons = ons;
  out.usd = out.items.usd || null;
  res.setHeader('Content-Type', 'application/json; charset=utf-8');
  res.setHeader('Cache-Control', 'public, s-maxage=60, stale-while-revalidate=120');
  res.status(200).send(JSON.stringify(out));
};
