// ابزار بررسی منابع: /api/probe?u=https://tradersarena.ir/...
const ALLOW = ['tradersarena.ir','codal.ir','fipiran.com','ice.ir','melligold.com','tgju.org','tsetmc.com','mahoormeyar.ir','rahavard365.com','fipiran.ir'];
const UA = 'Mozilla/5.0 (Linux; Android 13) AppleWebKit/537.36 Chrome/120 Mobile Safari/537.36';
module.exports = async (req, res) => {
  res.setHeader('Content-Type', 'application/json; charset=utf-8');
  let u;
  try { u = new URL(new URL(req.url, 'http://x').searchParams.get('u')); } catch (e) { return res.status(400).send(JSON.stringify({ error: 'u نامعتبر' })); }
  if (u.protocol !== 'https:' || !ALLOW.some(d => u.hostname === d || u.hostname.endsWith('.' + d))) return res.status(403).send(JSON.stringify({ error: 'دامنه مجاز نیست', allowed: ALLOW }));
  const ctl = new AbortController(); const t = setTimeout(() => ctl.abort(), 10000);
  try {
    const r = await fetch(u.href, { signal: ctl.signal, headers: { 'User-Agent': UA, 'Accept-Language': 'fa-IR,fa;q=0.9' } });
    const body = await r.text();
    const uniq = a => [...new Set(a)].slice(0, 15);
    const out = {
      status: r.status, type: r.headers.get('content-type'), length: body.length,
      apiHints: uniq([...body.matchAll(/["'(](\/?api\/[\w\-\/.?=&]+|https?:\/\/[^"'\s)]*(?:api|json)[^"'\s)]*)/gi)].map(m => m[1])),
      scripts: uniq([...body.matchAll(/<script[^>]+src="([^"]+)"/g)].map(m => m[1])),
      inlineCalls: uniq([...body.matchAll(/<script(?![^>]*\bsrc=)[^>]*>([\s\S]*?)<\/script>/g)].flatMap(m => [...m[1].matchAll(/[^\n]{0,120}(?:\$\.ajax|\$\.get|\$\.post|getJSON|fetch\(|axios|XMLHttpRequest|url\s*:|ajax\s*:|\.load\()[^\n]{0,160}/g)].map(x => x[0].trim()))).slice(0, 12),
      nextData: (body.match(/__NEXT_DATA__[^>]*>([\s\S]{0,1500})/) || [])[1] || null,
      text: body.replace(/<script[\s\S]*?<\/script>/g, ' ').replace(/<style[\s\S]*?<\/style>/g, ' ').replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ').slice(0, 900),
    };
    res.status(200).send(JSON.stringify(out));
  } catch (e) { res.status(200).send(JSON.stringify({ error: String(e.message || e) })); }
  finally { clearTimeout(t); }
};
