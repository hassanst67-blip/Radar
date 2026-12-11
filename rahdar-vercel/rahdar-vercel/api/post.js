// /api/post?slot=1..9|auto&key=SECRET [&dry=1 برای پیش‌نمایش بدون ارسال] [&slot=test برای پیام آزمایشی]
const { SLOTS, nearestSlot, buildSlot, send } = require('../lib/poster.js');
module.exports = async (req, res) => {
  res.setHeader('Content-Type', 'application/json; charset=utf-8');
  const q = new URL(req.url, 'http://x').searchParams, out = (c, o) => res.status(c).send(JSON.stringify(o));
  try {
    const secret = process.env.POST_SECRET;
    if (!secret) return out(500, { error: 'POST_SECRET تنظیم نشده است.' });
    if (q.get('key') !== secret && req.headers.authorization !== 'Bearer ' + secret) return out(401, { error: 'غیرمجاز' });
    const sl = q.get('slot') || 'auto';
    if (sl === 'test') { const r = await send(['✅ اتصال رادار به این کانال برقرار است.']); return out(200, { test: true, result: r }); }
    const slot = sl === 'auto' ? nearestSlot() : SLOTS.find(s => String(s.id) === sl);
    if (!slot) return out(200, { skipped: true, reason: 'در این ساعت برنامه‌ای نیست' });
    const msgs = await buildSlot(slot);
    if (!msgs.length) return out(200, { slot: slot.id, empty: true, note: 'داده‌ای برای ارسال نبود' });
    if (q.get('dry')) return out(200, { slot: slot.id, dry: true, messages: msgs });
    return out(200, { slot: slot.id, sent: await send(msgs) });
  } catch (e) { return out(200, { error: String(e.message || e) }); }
};
