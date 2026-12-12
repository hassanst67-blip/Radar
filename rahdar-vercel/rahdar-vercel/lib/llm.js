// خلاصه‌ی فارسی خبرها با Claude (اختیاری: فقط اگر ANTHROPIC_API_KEY تنظیم شده باشد).
// فقط تیتر و منبع به API فرستاده می‌شود؛ مدل می‌تواند با جست‌وجوی وب جزئیات را پیدا کند.
async function summarize(items, kind) {
  const key = process.env.ANTHROPIC_API_KEY;
  if (!key || !items.length) return null;
  const list = items.map((x, i) => ({ i, title: x.title, source: x.source || '' }));
  const focus = kind === 'forecast'
    ? 'این‌ها پیش‌بینی قیمت طلا یا اونس از نهادها هستند. در هر خلاصه حتماً بگو: چه نهادی، چه عددی (هدف قیمت به دلار یا درصد صعود/افت)، تا چه زمانی (سال یا ماه)، و دلیل اصلی اگر پیدا کردی.'
    : 'این‌ها خبرهای اقتصادی هستند. در هر خلاصه اصل ماجرا و عددهای مهم (قیمت، درصد، تاریخ) را بگو.';
  const prompt = 'برای هر خبر زیر یک خلاصه‌ی فارسی کوتاه (حداکثر ۲ جمله، ساده و روان) بنویس که اصل داستان را به مخاطب بگوید، نه این‌که تیتر را تکرار کند. ' + focus +
    ' برای یافتن جزئیات می‌توانی جست‌وجو کنی. اگر جزئیاتی پیدا نکردی چیزی نساز و بنویس «جزئیات عددی در منبع پیدا نشد». ' +
    'نتیجه را فقط به صورت یک آرایه‌ی JSON بده، بدون هیچ متن دیگر: [{"i":0,"t":"..."}]\n\nخبرها:\n' + JSON.stringify(list);
  const ctl = new AbortController(), timer = setTimeout(() => ctl.abort(), 45000);
  try {
    const r = await fetch('https://api.anthropic.com/v1/messages', {
      method: 'POST', signal: ctl.signal,
      headers: { 'x-api-key': key, 'anthropic-version': '2023-06-01', 'content-type': 'application/json' },
      body: JSON.stringify({ model: process.env.ANTHROPIC_MODEL || 'claude-sonnet-5-5', max_tokens: 1800, messages: [{ role: 'user', content: prompt }], tools: [{ type: 'web_search_20250305', name: 'web_search', max_uses: 4 }] }),
    });
    if (!r.ok) throw new Error('HTTP ' + r.status);
    const j = await r.json();
    const text = (j.content || []).filter(b => b.type === 'text').map(b => b.text).join('\n');
    const m = text.match(/\[[\s\S]*\]/); if (!m) return null;
    const arr = JSON.parse(m[0]), out = {};
    arr.forEach(o => { if (o && typeof o.i === 'number' && typeof o.t === 'string' && o.t.trim()) out[o.i] = o.t.trim().slice(0, 400); });
    return out;
  } catch (e) { return null; } finally { clearTimeout(timer); }
}
module.exports = { summarize };
