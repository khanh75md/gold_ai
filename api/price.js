export default async function handler(req, res) {
  const { ticker } = req.query;
  if (!ticker) return res.status(400).json({ error: 'Missing ticker' });

  try {
    const host = ['query1', 'finance', 'yahoo', 'com'].join('.');
    const url = `https://${host}/v8/finance/chart/${encodeURIComponent(ticker)}?interval=1m&range=1d`;
    const response = await fetch(url, {
      headers: { 'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64)' },
    });
    if (!response.ok) return res.status(response.status).json({ error: 'Upstream error' });

    const data = await response.json();
    const price = data?.chart?.result?.[0]?.meta?.regularMarketPrice;
    if (!price) return res.status(404).json({ error: 'Not found' });

    res.setHeader('Cache-Control', 's-maxage=5, stale-while-revalidate=10');
    return res.status(200).json({ price: Number(price) });
  } catch (err) {
    return res.status(500).json({ error: err.message });
  }
}
