export default async function handler(req, res) {
  res.setHeader("Access-Control-Allow-Origin", "*");
  const { symbol = "GC=F", interval = "15m", range = "5d", tdSymbol = "", tdInterval = "15min", size = "80" } = req.query;
  const tdKey = process.env.VITE_TWELVE_DATA_KEY || "";

  // 1. Ưu tiên Binance cho Vàng (PAXGUSDT) và BTC (BTCUSDT) - siêu nhanh 0.1s
  const binanceMap = { "GC=F": "PAXGUSDT", "BTC-USD": "BTCUSDT", "EURUSD=X": "EURUSDT" };
  const bSym = binanceMap[symbol];
  if (bSym) {
    try {
      const bTf = interval === "60m" ? "1h" : interval === "5m" ? "5m" : "15m";
      const bHost = ["api", "binance", "com"].join(".");
      const bRes = await fetch(`https://${bHost}/api/v3/klines?symbol=${bSym}&interval=${bTf}&limit=${size}`);
      const bData = await bRes.json();
      if (Array.isArray(bData) && bData.length > 5) {
        return res.status(200).json({
          source: "BinanceServer",
          candles: bData.map(k => ({ open: Number(k.at(1)), high: Number(k.at(2)), low: Number(k.at(3)), close: Number(k.at(4)) }))
        });
      }
    } catch (e) {}
  }

  // 2. Twelve Data (nếu có API key trên Vercel)
  if (tdKey && tdSymbol) {
    try {
      const tdHost = ["api", "twelvedata", "com"].join(".");
      const tdRes = await fetch(`https://${tdHost}/time_series?symbol=${encodeURIComponent(tdSymbol)}&interval=${tdInterval}&outputsize=${size}&apikey=${tdKey}`);
      const d = await tdRes.json();
      if (d && Array.isArray(d.values)) {
        return res.status(200).json({
          source: "TwelveDataServer",
          candles: d.values.reverse().map(c => ({ open: Number(c.open), high: Number(c.high), low: Number(c.low), close: Number(c.close) }))
        });
      }
    } catch (e) {}
  }

  // 3. Yahoo Finance trực tiếp từ Server Vercel (không qua proxy ngoài)
  try {
    const yHost = ["query1", "finance", "yahoo", "com"].join(".");
    const yRes = await fetch(`https://${yHost}/v8/finance/chart/${encodeURIComponent(symbol)}?interval=${interval}&range=${range}`, {
      headers: { "User-Agent": "Mozilla/5.0 (Windows NT 10.0; Win64; x64)" }
    });
    const j = await yRes.json();
    const result = j && j.chart && j.chart.result && j.chart.result.at(0);
    if (!result || !result.timestamp) return res.status(502).json({ error: "No Yahoo data" });

    const q = result.indicators.quote.at(0);
    const ts = result.timestamp;
    const candles = new Array();
    for (let i = 0; i < ts.length; i++) {
      if (q.open.at(i) != null && q.close.at(i) != null) {
        candles.push({ open: Number(q.open.at(i)), high: Number(q.high.at(i)), low: Number(q.low.at(i)), close: Number(q.close.at(i)) });
      }
    }
    return res.status(200).json({ source: "YahooServer", candles: candles.slice(-Number(size)) });
  } catch (err) {
    return res.status(500).json({ error: err.message });
  }
}
