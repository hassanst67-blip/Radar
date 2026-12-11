// اجرای همین برنامه روی میزبان ایرانی (Node 18 به بالا): node server.js
const http = require('http'), fs = require('fs'), path = require('path');
const API = { prices: require('../api/prices.js'), funds: require('../api/funds.js'), stocks: require('../api/stocks.js'), probe: require('../api/probe.js'), register: require('../api/register.js'), news: require('../api/news.js'), post: require('../api/post.js') };
const PUB = path.join(__dirname, '..', 'public');
const MIME = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript', '.png': 'image/png', '.webmanifest': 'application/manifest+json', '.json': 'application/json' };
http.createServer((req, res) => {
  res.status = c => { res.statusCode = c; return res; };
  res.send = b => res.end(b);
  const u = new URL(req.url, 'http://x');
  const m = u.pathname.match(/^\/api\/(\w+)$/);
  if (m && API[m[1]]) return API[m[1]](req, res);
  const f = path.join(PUB, u.pathname === '/' ? 'index.html' : u.pathname);
  if (!f.startsWith(PUB) || !fs.existsSync(f) || fs.statSync(f).isDirectory()) { res.statusCode = 404; return res.end('404'); }
  res.setHeader('Content-Type', MIME[path.extname(f)] || 'application/octet-stream');
  fs.createReadStream(f).pipe(res);
}).listen(process.env.PORT || 3000, () => console.log('رادار روی پورت ' + (process.env.PORT || 3000)));
