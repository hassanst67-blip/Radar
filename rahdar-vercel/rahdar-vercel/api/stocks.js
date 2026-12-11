// سهام از دیده‌بان بازار (tsetmc): قیمت، EPS، ارزش بازار و ورود/خروج پول حقیقی
const MW = 'tsev2/data/MarketWatchInit.aspx?h=0&r=0';
const CT = 'tsev2/data/ClientTypeAll.aspx';
const HOSTS = ['https://old.tsetmc.com/', 'http://old.tsetmc.com/'];
const UA = 'Mozilla/5.0 (Windows NT 10.0; Win64; x64; rv:109.0) Gecko/20100101 Firefox/116.0';
// شماره‌ی گروه در دیده‌بان -> نام صنعت
const GROUPS = {"1":"زراعت","10":"ذغال سنگ","13":"کانه فلزی","14":"سایر معادن","17":"منسوجات","19":"محصولات چرمی","20":"محصولات چوبی","21":"محصولات کاغذ","22":"انتشار و چاپ","23":"فراورده نفتی","25":"لاستیک","27":"فلزات اساسی","28":"محصولات فلزی","29":"ماشین آلات","31":"دستگاههای برقی","32":"وسایل ارتباطی","33":"ابزار پزشکی","34":"خودرو","60":"حمل و نقل","36":"مبلمان","38":"قند و شکر","39":"چند رشته ای","40":"تامین آب، برق، گاز","42":"غذایی بجز قند","43":"مواد دارویی","44":"شیمیایی","45":"پیمانکاری","47":"خرده فروشی","49":"کاشی و سرامیک","53":"سیمان","54":"کانی غیرفلزی","56":"سرمایه گذاریها","57":"بانکها","58":"سایر مالی","64":"رادیویی","65":"مالی","67":"اداره بازارهای مالی","70":"انبوه سازی","72":"رایانه","73":"اطلاعات و ارتباطات","74":"فنی مهندسی","11":"استخراج نفت","66":"بیمه و بازنشسته"};
const fix = s => String(s || '').replace(/ي/g, 'ی').replace(/ك/g, 'ک').replace(/\u200c/g, ' ').trim();

async function get(path) {
  let last;
  for (const host of HOSTS) {
    const ctl = new AbortController(); const t = setTimeout(() => ctl.abort(), 12000);
    try {
      const r = await fetch(host + path, { headers: { 'User-Agent': UA, 'Referer': 'http://old.tsetmc.com/' }, signal: ctl.signal });
      if (!r.ok) throw new Error('HTTP ' + r.status);
      return await r.text();
    } catch (e) { last = e; } finally { clearTimeout(t); }
  }
  throw new Error((last && (last.cause && last.cause.code || last.message)) || 'fetch failed');
}

function parse(mw, ct) {
  const rows = (mw.split('@')[2] || '').split(';');
  const flow = {};
  ct.split(';').forEach(r => { const f = r.split(','); if (f.length >= 9) flow[f[0]] = { vib: +f[3], vis: +f[7] }; });
  const items = [];
  rows.forEach(r => {
    const f = r.split(',');
    if (f.length < 22) return;
    const sym = fix(f[2]), g = f[18];
    if (!GROUPS[g] || /\d$/.test(sym)) return;
    const adj = +f[6], last = +f[7] || adj, yest = +f[13], eps = +f[14], shares = +f[21], value = +f[10];
    if (!(last > 0) || !(value > 0)) return;
    const c = flow[f[0]];
    const net = c ? (c.vib - c.vis) * last : 0;             // ریال
    items.push({
      s: sym, n: fix(f[3]), g, gn: GROUPS[g],
      p: Math.round(last / 10),                              // تومان
      c: yest > 0 ? +((last / yest - 1) * 100).toFixed(2) : null,
      pe: eps > 0 && adj > 0 ? +(adj / eps).toFixed(2) : null,
      eps: isNaN(eps) ? null : eps,
      v: +(value / 1e10).toFixed(2),                         // ارزش معاملات، میلیارد تومان
      cap: shares > 0 ? Math.round(last * shares / 1e10) : null, // ارزش بازار، میلیارد تومان
      fl: +(net / 1e10).toFixed(2),                          // خالص ورود پول حقیقی، میلیارد تومان
      fr: +(Math.max(-1, Math.min(1, net / value))).toFixed(3),
    });
  });
  return items;
}

module.exports = async (req, res) => {
  res.setHeader('Content-Type', 'application/json; charset=utf-8');
  res.setHeader('Cache-Control', 'public, s-maxage=120, stale-while-revalidate=300');
  try {
    const [mw, ct] = await Promise.all([get(MW), get(CT).catch(() => '')]);
    const items = parse(mw, ct);
    if (!items.length) throw new Error('داده‌ی دیده‌بان خالی بود (بازار بسته یا قالب تغییر کرده)');
    res.status(200).send(JSON.stringify({ fetchedAt: new Date().toISOString(), count: items.length, groups: GROUPS, flowOk: !!ct, items }));
  } catch (e) { res.status(200).send(JSON.stringify({ error: String(e.message || e) })); }
};
module.exports.parse = parse;
module.exports.GROUPS = GROUPS;
