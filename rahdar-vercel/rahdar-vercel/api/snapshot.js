// ثبت روزانه‌ی نظر رادار (اجرا با Vercel Cron) + ذخیره در GitHub + هشدار تلگرام
const { fetchPrices } = require('./prices.js');
const cl = (x, a = -1, b = 1) => Math.max(a, Math.min(b, x));
const NAMES = { usd: 'دلار', gold18: 'طلای ۱۸ عیار', sekeb: 'سکه بهار آزادی', sekee: 'سکه امامی' };
const verdict = t => t >= 0.35 ? 'خرید' : t >= 0.1 ? 'خرید پله‌ای' : t > -0.15 ? 'صبر / نگه‌دار' : t > -0.35 ? 'پرهیز از خرید' : 'کاهش سهم / فروش';
const pct = x => (x > 0 ? '+' : '') + (x * 100).toFixed(1) + '٪';

function monthIndex(date) {
  const p = new Intl.DateTimeFormat('en-u-ca-persian', { year: 'numeric', month: 'numeric' }).formatToParts(date);
  const y = +p.find(x => x.type === 'year').value, m = +p.find(x => x.type === 'month').value;
  return Math.max(0, (y - 1405) * 12 + m);
}
// همان مدل برنامه با تنظیمات پیش‌فرض (وزن ۵۰/۲۰/۳۰، افق ۷ روز، تفسیر «جبران»)
function buildSnapshot(prices, now = new Date()) {
  const fair = 150000 * Math.pow(1.075, monthIndex(now));
  const it = prices.items || {}, u = it.usd;
  if (!u || !u.price) throw new Error('قیمت دلار در دسترس نیست');
  const bd = u.price / fair - 1, ur = u.ret7 == null ? null : u.ret7 / 100, m = {};
  let t = (-cl(bd / 0.15) * 50) / 80;
  m.usd = { n: NAMES.usd, p: u.price, b: +bd.toFixed(4), s: +t.toFixed(3), v: verdict(t) };
  ['gold18', 'sekeb', 'sekee'].forEach(k => {
    const x = it[k]; if (!x || !x.price || !x.intrinsicUsd) return;
    const b = x.price / (x.intrinsicUsd * fair) - 1, sv = -cl(b / 0.3);
    let num = sv * 50, den = 80;
    if (x.ret7 != null && ur != null) { const rel = (1 + x.ret7 / 100) / (1 + ur) - 1; num += -cl(rel / 0.05) * 20; den = 100; }
    t = num / den;
    m[k] = { n: NAMES[k], p: x.price, b: +b.toFixed(4), s: +t.toFixed(3), v: verdict(t) };
  });
  const d = new Date(now.getTime() + 3.5 * 3600e3).toISOString().slice(0, 10);
  return { d, t: now.getTime(), fair: Math.round(fair), src: 'server', m };
}
const LV = [-0.15, -0.05, 0.05, 0.15, 0.25];
function alertsBetween(prev, cur) {
  const out = [];
  if (!prev) return out;
  Object.keys(cur.m).forEach(k => {
    const c = cur.m[k], p = prev.m[k]; if (!p) return;
    const crossed = LV.filter(l => (p.b < l && c.b >= l) || (p.b >= l && c.b < l));
    if (crossed.length) { const l = crossed.sort((a, b) => Math.abs(c.b - a) - Math.abs(c.b - b))[0], up = c.b >= l; out.push(`حباب ${c.n} ${up ? 'از' : 'به زیر'} ${(l * 100).toFixed(0)}٪ ${up ? 'عبور کرد' : 'رسید'} (اکنون ${pct(c.b)}).`); }
    if (c.v !== p.v) out.push(`نظر رادار درباره‌ی ${c.n} از «${p.v}» به «${c.v}» تغییر کرد.`);
    if (k === 'usd' && Math.abs(c.b) < 0.02 && Math.abs(p.b) >= 0.02) out.push('دلار به محدوده‌ی ارزش ذاتی رسید.');
  });
  return out;
}

const GH = 'https://api.github.com/repos/';
async function ghLoad(env) {
  const path = env.HISTORY_PATH || 'rahdar-vercel/rahdar-vercel/public/history.json', br = env.GITHUB_BRANCH || 'main';
  const r = await fetch(GH + env.GITHUB_REPO + '/contents/' + path + '?ref=' + br, { headers: { Authorization: 'Bearer ' + env.GITHUB_TOKEN, Accept: 'application/vnd.github+json', 'User-Agent': 'radar' } });
  if (r.status === 404) return { path, br, sha: null, list: [] };
  if (!r.ok) throw new Error('GitHub: ' + r.status);
  const j = await r.json();
  return { path, br, sha: j.sha, list: JSON.parse(Buffer.from(j.content, 'base64').toString('utf8') || '[]') };
}
async function ghSave(env, h, list, day) {
  const body = { message: 'snapshot ' + day, content: Buffer.from(JSON.stringify(list)).toString('base64'), branch: h.br };
  if (h.sha) body.sha = h.sha;
  const r = await fetch(GH + env.GITHUB_REPO + '/contents/' + h.path, { method: 'PUT', headers: { Authorization: 'Bearer ' + env.GITHUB_TOKEN, Accept: 'application/vnd.github+json', 'User-Agent': 'radar', 'Content-Type': 'application/json' }, body: JSON.stringify(body) });
  if (!r.ok) throw new Error('ذخیره در GitHub ناموفق: ' + r.status);
}
async function tg(env, text) {
  const T = env.TELEGRAM_BOT_TOKEN, C = env.TELEGRAM_ALERT_CHAT_ID || env.TELEGRAM_CHAT_ID;
  if (!T || !C) return false;
  const r = await fetch('https://api.telegram.org/bot' + T + '/sendMessage', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ chat_id: C, text }) });
  return r.ok;
}

module.exports = async (req, res) => {
  res.setHeader('Content-Type', 'application/json; charset=utf-8');
  const env = process.env, send = (c, o) => res.status(c).send(JSON.stringify(o));
  try {
    const secret = env.CRON_SECRET, key = new URL(req.url, 'http://x').searchParams.get('key');
    if (env.GITHUB_TOKEN && !secret) return send(500, { error: 'برای امنیت، متغیر CRON_SECRET را تنظیم کنید.' });
    if (secret && !(req.headers.authorization === 'Bearer ' + secret || key === secret)) return send(401, { error: 'غیرمجاز' });
    const snap = buildSnapshot(await fetchPrices());
    const out = { ok: true, snapshot: snap, saved: false, alerts: [], telegram: false };
    if (!env.GITHUB_TOKEN || !env.GITHUB_REPO) { out.note = 'GITHUB_TOKEN و GITHUB_REPO تنظیم نیستند؛ فقط محاسبه شد و جایی ذخیره نشد.'; return send(200, out); }
    const h = await ghLoad(env), existed = h.list.some(e => e.d === snap.d);
    const prev = h.list.filter(e => e.d < snap.d).sort((a, b) => a.d < b.d ? 1 : -1)[0];
    const list = h.list.filter(e => e.d !== snap.d).concat(snap).sort((a, b) => a.d < b.d ? -1 : 1).slice(-800);
    await ghSave(env, h, list, snap.d);
    out.saved = true; out.alerts = alertsBetween(prev, snap);
    if (!existed && out.alerts.length) out.telegram = await tg(env, '📡 رادار\n' + out.alerts.join('\n'));
    return send(200, out);
  } catch (e) { return send(200, { error: String(e.message || e) }); }
};
module.exports.buildSnapshot = buildSnapshot;
module.exports.alertsBetween = alertsBetween;
