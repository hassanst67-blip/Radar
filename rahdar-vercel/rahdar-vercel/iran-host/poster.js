// زمان‌بند ارسال تلگرام (روی میزبان ایرانی یا کامپیوتر خودتان) — node iran-host/poster.js
// متغیرها: TELEGRAM_BOT_TOKEN, TELEGRAM_CHANNEL (مثلاً @forexsignalchanee), SITE_URL (اختیاری), PINNED_YIELD (اختیاری)
const { SLOTS, tehranNow, buildSlot, send } = require('../lib/poster.js');
const done = new Set();
const dayKey = () => new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Tehran' }).format(new Date());
async function tick() {
  const n = tehranNow(), day = dayKey();
  for (const s of SLOTS) {
    const [h, m] = s.t.split(':').map(Number), k = day + ':' + s.id;
    if (n.h === h && n.m >= m && n.m < m + 10 && !done.has(k)) {
      done.add(k);
      try {
        const msgs = await buildSlot(s);
        if (!msgs.length) { console.log(k, 'داده‌ای برای ارسال نبود'); continue; }
        console.log(k, JSON.stringify(await send(msgs)));
      } catch (e) { console.log(k, 'خطا:', e.message || e); }
    }
  }
}
console.log('زمان‌بند رادار فعال شد. ساعت‌ها (تهران):', SLOTS.map(s => s.t).join(' '));
if (process.argv[2] === 'test') send(['✅ اتصال رادار به این کانال برقرار است.']).then(r => { console.log(JSON.stringify(r)); process.exit(0); }).catch(e => { console.log('خطا:', e.message); process.exit(1); });
else { tick(); setInterval(tick, 30000); }
