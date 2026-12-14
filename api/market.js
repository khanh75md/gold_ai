// api/market.js - Vercel Serverless Proxy (Không bao giờ bị CORS)
export default async function handler(req, res) {
  res.setHeader("Access-Control-Allow-Origin", "*");
  const { symbol = "GC=F", interval = "15m", range = "5d", tdSymbol = "", tdInterval = "15min", size = "80" } = req.query;
  const tdKey = process.env.VITE_TWELVE_DATA_KEY || "";

  if (tdKey && tdSymbol) {
    try {
      const tdUrl = `https://twelvedata.com{encodeURIComponent(tdSymbol)}&interval=${tdInterval}&outputsize=${size}&apikey=${tdKey}`;
      const r = await fetch(tdUrl);
      const d = await r.json();
      if (d && Array.isArray(d.values)) {
        return res.status(200).json({ source: "TwelveData", candles: d.values.reverse().map(c => ({ open: +c.open, high: +c.high, low: +c.low, close: +c.close })) });
      }
    } catch (e) {}
  }

  try {
    const yUrl = `https://yahoo.com{encodeURIComponent(symbol)}?interval=${interval}&range=${range}`;
    const r = await fetch(yUrl, { headers: { "User-Agent": "Mozilla/5.0" } });
    const j = await r.json();
    const result = j?.chart?.result?.[0];
    if (!result || !result.timestamp) return res.status(502).json({ error: "No Yahoo data" });

    const q = result.indicators.quote[0];
    const candles = result.timestamp.reduce((acc, t, i) => {
      if (q.open[i] != null && q.close[i] != null) acc.push({ open: +q.open[i], high: +q.high[i], low: +q.low[i], close: +q.close[i] });
      return acc;
    }, []);
    return res.status(200).json({ source: "YahooServerless", candles: candles.slice(-Number(size)) });
  } catch (err) {
    return res.status(500).json({ error: err.message });
  }
}
