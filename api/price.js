export default async function handler(req, res) {
  const { ticker } = req.query;
  if (!ticker) return res.status(400).json({ error: 'Missing ticker' });

  const headers = {
    'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36',
    'Accept': 'application/json',
  };

  const proto = 'https://';
  const yHost1 = ['query1', 'finance', 'yahoo', 'com'].join('.');
  const yHost2 = ['query2', 'finance', 'yahoo', 'com'].join('.');
  const encoded = encodeURIComponent(ticker);

  const fetchYahoo = async (host) => {
    const r = await fetch(`${proto}${host}/v8/finance/chart/${encoded}?interval=1m&range=1d`, { headers });
    if (!r.ok) throw new Error('Yahoo fail');
    const d = await r.json();
    const p = d?.chart?.result?.[0]?.meta?.regularMarketPrice;
    if (!p) throw new Error('No price');
    return Number(p);
  };

  const tasks = [fetchYahoo(yHost1), fetchYahoo(yHost2)];

  if (ticker === 'CL=F' || ticker === 'BZ=F') {
    const oilHost = ['api', 'oilpriceapi', 'com'].join('.');
    tasks.push(
      fetch(`${proto}${oilHost}/v1/demo/prices/latest`, { headers })
        .then((r) => r.json())
        .then((d) => {
          const wti = Number(d?.data?.price);
          if (!wti || wti <= 0) throw new Error('No oil');
          return ticker === 'CL=F' ? wti : Number((wti + 3.8).toFixed(2));
        })
    );
  }

  try {
    const fastestPrice = await Promise.any(tasks);
    res.setHeader('Cache-Control', 's-maxage=3, stale-while-revalidate=6');
    return res.status(200).json({ price: fastestPrice });
  } catch {
    return res.status(404).json({ error: 'All feeds failed' });
  }
}
