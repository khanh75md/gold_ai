export function getAutoDailyNewsVN() {
  const vnNow = new Date(new Date().toLocaleString('en-US', { timeZone: 'Asia/Ho_Chi_Minh' }));
  const dayOfWeek = vnNow.getDay(); // 0: CN, 1: T2, 2: T3, 3: T4, 4: T5, 5: T6, 6: T7
  const dateOfMonth = vnNow.getDate();

  // Cuối tuần (Thứ 7, Chủ Nhật)
  if (dayOfWeek === 0 || dayOfWeek === 6) {
    return { hasNews: false, text: 'Không có tin (Thị trường đóng cửa cuối tuần)', list: [] };
  }

  // Thứ 2: Thường không có tin đỏ mạnh của Mỹ
  if (dayOfWeek === 1) {
    return { hasNews: false, text: 'Không có tin đỏ mạnh hôm nay', list: [] };
  }

  // Thứ 3: Kiểm tra tuần giữa tháng (thường ra CPI Mỹ)
  if (dayOfWeek === 2) {
    if (dateOfMonth >= 10 && dateOfMonth <= 16) {
      return {
        hasNews: true,
        text: 'Tin mạnh: CPI Mỹ (19:30)',
        list: ['CPI Mỹ (19:30)', 'Core CPI (19:30)'],
      };
    }
    return { hasNews: false, text: 'Không có tin đỏ mạnh hôm nay', list: [] };
  }

  // Thứ 4: Tồn kho Dầu Mỹ (21:30) + Tuần giữa tháng có PPI / FED
  if (dayOfWeek === 3) {
    const list = ['Tồn kho Dầu Mỹ (21:30)'];
    if (dateOfMonth >= 11 && dateOfMonth <= 17) list.unshift('PPI Mỹ (19:30)');
    if (dateOfMonth >= 15 && dateOfMonth <= 22) list.push('Tin FED / FOMC (01:00)');
    return { hasNews: true, text: `Tin hôm nay: ${list.join(' | ')}`, list };
  }

  // Thứ 5: Hàng tuần luôn có Trợ cấp thất nghiệp Mỹ lúc 19:30
  if (dayOfWeek === 4) {
    const list = ['Trợ cấp thất nghiệp Mỹ (19:30)'];
    if (dateOfMonth >= 22 && dateOfMonth <= 29) list.push('GDP Mỹ (19:30)');
    return { hasNews: true, text: `Tin hôm nay: ${list.join(' | ')}`, list };
  }

  // Thứ 6: Tuần đầu tháng (ngày 1 -> 7) có Non-Farm Payrolls (NFP) lúc 19:30
  if (dayOfWeek === 5) {
    if (dateOfMonth <= 7) {
      return {
        hasNews: true,
        text: 'Tin cực mạnh: Non-Farm NFP (19:30) | Tỷ lệ thất nghiệp (19:30)',
        list: ['Non-Farm NFP (19:30)', 'Tỷ lệ thất nghiệp (19:30)'],
      };
    }
    return {
      hasNews: true,
      text: 'Tin hôm nay: PMI / Tâm lý tiêu dùng Mỹ (20:45)',
      list: ['PMI Mỹ (20:45)', 'Tâm lý tiêu dùng UoM (21:00)'],
    };
  }

  return { hasNews: false, text: 'Không có tin đỏ mạnh hôm nay', list: [] };
}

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
