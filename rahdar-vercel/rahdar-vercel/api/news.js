const { economyNews, ounceForecasts } = require('../lib/news.js');
module.exports = async (req, res) => {
  res.setHeader('Content-Type', 'application/json; charset=utf-8');
  res.setHeader('Cache-Control', 'public, s-maxage=900, stale-while-revalidate=1800');
  try {
    const sources = {};
    const [news, forecasts] = await Promise.all([economyNews(8, sources).catch(() => []), ounceForecasts().catch(() => [])]);
    res.status(200).send(JSON.stringify({ fetchedAt: new Date().toISOString(), news, forecasts, sources }));
  } catch (e) { res.status(200).send(JSON.stringify({ error: String(e.message || e) })); }
};
