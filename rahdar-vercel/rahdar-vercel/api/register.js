// ثبت‌نام مخاطب: اطلاعات را به تلگرام شما می‌فرستد (متغیرهای TELEGRAM_BOT_TOKEN و TELEGRAM_CHAT_ID در تنظیمات Vercel)
const toEn = s => String(s || '').replace(/[۰-۹]/g, d => '۰۱۲۳۴۵۶۷۸۹'.indexOf(d)).replace(/[٠-٩]/g, d => '٠١٢٣٤٥٦٧٨٩'.indexOf(d));
async function readBody(req) {
  if (req.body !== undefined && req.body !== null) return typeof req.body === 'string' ? JSON.parse(req.body || '{}') : req.body;
  const chunks = []; let size = 0;
  for await (const c of req) { size += c.length; if (size > 10000) throw new Error('big'); chunks.push(c); }
  return JSON.parse(Buffer.concat(chunks).toString() || '{}');
}
module.exports = async (req, res) => {
  res.setHeader('Content-Type', 'application/json; charset=utf-8');
  if (req.method !== 'POST') return res.status(405).send(JSON.stringify({ error: 'روش نامعتبر' }));
  let b;
  try { b = await readBody(req); } catch (e) { return res.status(400).send(JSON.stringify({ error: 'درخواست نامعتبر' })); }
  if (b.hp) return res.status(200).send(JSON.stringify({ ok: true, delivered: false })); // ربات‌ها
  const name = String(b.name || '').trim().slice(0, 60), phone = toEn(b.phone).replace(/[\s-]/g, ''), email = String(b.email || '').trim().slice(0, 80);
  if (name.length < 2) return res.status(400).send(JSON.stringify({ error: 'نام را وارد کنید.' }));
  if (!/^09\d{9}$/.test(phone)) return res.status(400).send(JSON.stringify({ error: 'شماره موبایل نامعتبر است.' }));
  if (email && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) return res.status(400).send(JSON.stringify({ error: 'ایمیل نامعتبر است.' }));
  const T = process.env.TELEGRAM_BOT_TOKEN, C = process.env.TELEGRAM_CHAT_ID;
  if (!T || !C) return res.status(200).send(JSON.stringify({ ok: true, delivered: false }));
  try {
    const text = '🆕 ثبت‌نام جدید در رادار\nنام: ' + name + '\nموبایل: ' + phone + (email ? '\nایمیل: ' + email : '') + '\nزمان: ' + new Date().toISOString();
    const r = await fetch('https://api.telegram.org/bot' + T + '/sendMessage', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ chat_id: C, text }) });
    return res.status(200).send(JSON.stringify({ ok: true, delivered: r.ok }));
  } catch (e) { return res.status(200).send(JSON.stringify({ ok: true, delivered: false })); }
};
