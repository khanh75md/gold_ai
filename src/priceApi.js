export async function fetchLiveMarketPrice(selectedSymbol) {
  const proto = 'https://';

  if (selectedSymbol.startsWith('XAUUSD')) {
    try {
      const goldUrl = proto + ['api', 'gold-api', 'com'].join('.') + '/price/XAU';
      const res = await fetch(goldUrl);
      if (res.ok) {
        const data = await res.json();
        if (data?.price) return Number(data.price).toFixed(2);
      }
    } catch (_) {}

    const binanceUrl = proto + ['api', 'binance', 'com'].join('.') + '/api/v3/ticker/price?symbol=PAXGUSDT';
    const resFallback = await fetch(binanceUrl);
    if (resFallback.ok) {
      const data = await resFallback.json();
      if (data?.price) return Number(data.price).toFixed(2);
    }
    throw new Error('Không lấy được giá XAUUSD');
  }

  if (selectedSymbol.startsWith('USOil') || selectedSymbol.startsWith('UKOil')) {
    const ticker = selectedSymbol.startsWith('USOil') ? 'CL=F' : 'BZ=F';
    const yahooUrl = proto + ['query1', 'finance', 'yahoo', 'com'].join('.') + `/v8/finance/chart/${ticker}?interval=1m&range=1d`;
    const proxyUrl = proto + ['api', 'allorigins', 'win'].join('.') + '/raw?url=' + encodeURIComponent(yahooUrl);
    const res = await fetch(proxyUrl);
    if (res.ok) {
      const data = await res.json();
      const price = data?.chart?.result?.[0]?.meta?.regularMarketPrice;
      if (price) return Number(price).toFixed(2);
    }
    throw new Error('Không lấy được giá Dầu');
  }

  const fxUrl = proto + ['open', 'er-api', 'com'].join('.') + '/v6/latest/USD';
  const fxRes = await fetch(fxUrl);
  if (fxRes.ok) {
    const fxData = await fxRes.json();
    const r = fxData?.rates;
    if (r) {
      if (selectedSymbol.startsWith('EURUSD') && r.EUR) return (1 / r.EUR).toFixed(5);
      if (selectedSymbol.startsWith('GBPUSD') && r.GBP) return (1 / r.GBP).toFixed(5);
      if (selectedSymbol.startsWith('USDJPY') && r.JPY) return Number(r.JPY).toFixed(3);
      if (selectedSymbol.startsWith('DXY') && r.EUR && r.JPY && r.GBP && r.CAD && r.SEK && r.CHF) {
        const dxy = 50.14348112 * Math.pow(r.EUR, 0.576) * Math.pow(r.JPY, 0.136) * Math.pow(r.GBP, 0.119) * Math.pow(r.CAD, 0.091) * Math.pow(r.SEK, 0.042) * Math.pow(r.CHF, 0.036);
        return dxy.toFixed(2);
      }
    }
  }
  throw new Error('Không lấy được tỷ giá');
}
