// فهرست صندوق‌ها از فیپیران (همان API که صفحه‌ی fund.fipiran.ir/mf/list استفاده می‌کند)
const API = 'https://fund.fipiran.ir/api/v1/';
const H = { 'Referer': 'https://fund.fipiran.ir', 'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64; rv:109.0) Gecko/20100101 Firefox/116.0' };
async function j(p) {
  const ctl = new AbortController(); const t = setTimeout(() => ctl.abort(), 12000);
  try {
    const r = await fetch(API + p, { headers: H, signal: ctl.signal });
    if (!r.ok) throw new Error('HTTP ' + r.status);
    return await r.json();
  } finally { clearTimeout(t); }
}
module.exports = async (req, res) => {
  res.setHeader('Content-Type', 'application/json; charset=utf-8');
  res.setHeader('Cache-Control', 'public, s-maxage=300, stale-while-revalidate=600');
  try {
    const [list, types] = await Promise.all([j('fund/fundcompare'), j('fund/fundtype').catch(() => null)]);
    const tm = {};
    ((types && types.items) || []).forEach(t => {
      const code = [t.code, t.id, t.fundType, t.value].find(x => x !== undefined && x !== null);
      const nm = [t.name, t.title, t.typeName, t.persianName].find(x => typeof x === 'string');
      if (code !== undefined && nm) tm[code] = nm;
    });
    const num = x => (x === null || x === undefined || x === '' || isNaN(+x)) ? null : +x;
    const items = (list.items || []).map(f => ({
      n: f.name, sym: f.smallSymbolName || null, reg: f.regNo, code: f.fundType,
      typeName: tm[f.fundType] || (typeof f.typeOfInvest === 'string' ? f.typeOfInvest : null),
      d: num(f.dailyEfficiency), w: num(f.weeklyEfficiency), m: num(f.monthlyEfficiency),
      q: num(f.quarterlyEfficiency), s: num(f.sixMonthEfficiency), a: num(f.annualEfficiency),
      nav: num(f.statisticalNav), issue: num(f.issueNav), cancel: num(f.cancelNav), asset: num(f.netAsset), date: f.date || null,
    }));
    const names = {}; items.forEach(i => { names[i.typeName || ('کد ' + i.code)] = (names[i.typeName || ('کد ' + i.code)] || 0) + 1; });
    res.status(200).send(JSON.stringify({ fetchedAt: new Date().toISOString(), count: items.length, typeNames: names, items }));
  } catch (e) { res.status(200).send(JSON.stringify({ error: String(e.message || e) })); }
};
