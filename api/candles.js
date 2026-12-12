export default async function handler(req, res) {
  const { ticker, interval = '15m' } = req.query;
  if (!ticker) return res.status(400).json({ error: 'Missing ticker' });

  const headers = {
    'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36',
    'Accept': 'application/json',
  };

  const proto = 'https://';
  const yHost = ['query1', 'finance', 'yahoo', 'com'].join('.');
  const rangeMap = { '5m': '2d', '15m': '5d', '1h': '1mo', '4h': '2mo' };
  const range = rangeMap[interval] || '5d';
  const apiInt = interval === '4h' ? '1h' : interval;

  try {
    const url = `${proto}${yHost}/v8/finance/chart/${encodeURIComponent(ticker)}?interval=${apiInt}&range=${range}`;
    const r = await fetch(url, { headers });
    if (!r.ok) return res.status(r.status).json({ error: 'Yahoo error' });

    const data = await r.json();
    const quote = data?.chart?.result?.[0]?.indicators?.quote?.[0];
    if (!quote?.close) return res.status(404).json({ error: 'No candles' });

    let candles = [];
    for (let i = 0; i < quote.close.length; i++) {
      if (quote.close[i] !== null && quote.open[i] !== null) {
        candles.push({
          o: quote.open[i],
          h: quote.high[i],
          l: quote.low[i],
          c: quote.close[i],
          v: quote.volume?.[i] || 1,
        });
      }
    }

    // Gộp 4 nến 1h thành nến H4 chuẩn xác
    if (interval === '4h') {
      const h4 = [];
      for (let i = 0; i + 3 < candles.length; i += 4) {
        const chunk = candles.slice(i, i + 4);
        h4.push({
          o: chunk[0].o,
          h: Math.max(...chunk.map((x) => x.h)),
          l: Math.min(...chunk.map((x) => x.l)),
          c: chunk[3].c,
          v: chunk.reduce((s, x) => s + x.v, 0),
        });
      }
      candles = h4;
    }

    res.setHeader('Cache-Control', 's-maxage=10, stale-while-revalidate=20');
    return res.status(200).json({ candles: candles.slice(-65) });
  } catch (err) {
    return res.status(500).json({ error: err.message });
  }
}
