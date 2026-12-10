export function getAutoDailyNewsVN() {
  const vnNow = new Date(new Date().toLocaleString('en-US', { timeZone: 'Asia/Ho_Chi_Minh' }));
  const dayOfWeek = vnNow.getDay();
  const dateOfMonth = vnNow.getDate();

  if (dayOfWeek === 0 || dayOfWeek === 6) {
    return { hasNews: false, text: 'Không có tin (Thị trường đóng cửa cuối tuần)', list: [] };
  }
  if (dayOfWeek === 1) {
    return { hasNews: false, text: 'Không có tin đỏ mạnh hôm nay', list: [] };
  }
  if (dayOfWeek === 2) {
    if (dateOfMonth >= 10 && dateOfMonth <= 16) {
      return { hasNews: true, text: 'Tin mạnh: CPI Mỹ (19:30)', list: ['CPI Mỹ (19:30)', 'Core CPI (19:30)'] };
    }
    return { hasNews: false, text: 'Không có tin đỏ mạnh hôm nay', list: [] };
  }
  if (dayOfWeek === 3) {
    const list = ['Tồn kho Dầu Mỹ (21:30)'];
    if (dateOfMonth >= 11 && dateOfMonth <= 17) list.unshift('PPI Mỹ (19:30)');
    if (dateOfMonth >= 15 && dateOfMonth <= 22) list.push('Tin FED / FOMC (01:00)');
    return { hasNews: true, text: `Tin hôm nay: ${list.join(' | ')}`, list };
  }
  if (dayOfWeek === 4) {
    const list = ['Trợ cấp thất nghiệp Mỹ (19:30)'];
    if (dateOfMonth >= 22 && dateOfMonth <= 29) list.push('GDP Mỹ (19:30)');
    return { hasNews: true, text: `Tin hôm nay: ${list.join(' | ')}`, list };
  }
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

async function fetchYahooLive(ticker, decimals = 2) {
  const proto = 'https://';
  const yUrl = proto + ['query1', 'finance', 'yahoo', 'com'].join('.') + `/v8/finance/chart/${ticker}?interval=1m&range=1d&_t=${Date.now()}`;
  const proxy = proto + ['api', 'allorigins', 'win'].join('.') + '/raw?url=' + encodeURIComponent(yUrl);

  const res = await fetch(proxy, { cache: 'no-store' });
  if (!res.ok) throw new Error('Yahoo proxy error');
  const data = await res.json();
  const meta = data?.chart?.result?.[0]?.meta;
  const price = meta?.regularMarketPrice;
  if (!price) throw new Error('No price data');
  return Number(price).toFixed(decimals);
}

export async function fetchLiveMarketPrice(selectedSymbol) {
  const proto = 'https://';

  // 1. Vàng Spot XAU/USD (Khớp giá MT5)
  if (selectedSymbol.startsWith('XAUUSD')) {
    try {
      return await fetchYahooLive('XAUUSD=X', 2);
    } catch (_) {}

    try {
      const swissUrl = proto + ['forex-data-feed', 'swissquote', 'com'].join('.') + `/public-quotes/bboquotes/instrument/XAU/USD?_t=${Date.now()}`;
      const res = await fetch(swissUrl, { cache: 'no-store' });
      if (res.ok) {
        const data = await res.json();
        const bid = data?.[0]?.spreadProfilePrices?.[0]?.bid;
        if (bid) return Number(bid).toFixed(2);
      }
    } catch (_) {}

    const goldUrl = proto + ['api', 'gold-api', 'com'].join('.') + '/price/XAU';
    const resFallback = await fetch(goldUrl, { cache: 'no-store' });
    if (resFallback.ok) {
      const data = await resFallback.json();
      if (data?.price) return Number(data.price).toFixed(2);
    }
    throw new Error('Không lấy được giá XAUUSD');
  }

  // 2. Dầu WTI & Brent
  if (selectedSymbol.startsWith('USOil')) return await fetchYahooLive('CL=F', 2);
  if (selectedSymbol.startsWith('UKOil')) return await fetchYahooLive('BZ=F', 2);

  // 3. Chỉ số USD & Các cặp tiền chính
  if (selectedSymbol.startsWith('DXY')) return await fetchYahooLive('DX-Y.NYB', 2);
  if (selectedSymbol.startsWith('EURUSD')) return await fetchYahooLive('EURUSD=X', 5);
  if (selectedSymbol.startsWith('GBPUSD')) return await fetchYahooLive('GBPUSD=X', 5);
  if (selectedSymbol.startsWith('USDJPY')) return await fetchYahooLive('USDJPY=X', 3);

  throw new Error('Không hỗ trợ mã này');
}

