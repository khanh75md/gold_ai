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

function fetchWithTimeout(url, ms = 2500) {
  const controller = new AbortController();
  const id = setTimeout(() => controller.abort(), ms);
  return fetch(url, { cache: 'no-store', signal: controller.signal }).finally(() => clearTimeout(id));
}

async function fetchSwissquoteDirect(inst, decimals) {
  const proto = 'https://';
  const url = proto + ['forex-data-feed', 'swissquote', 'com'].join('.') + `/public-quotes/bboquotes/instrument/${inst}`;
  const res = await fetchWithTimeout(url, 2500);
  if (!res.ok) throw new Error('Swissquote fail');
  const data = await res.json();
  const priceObj = data?.[0]?.spreadProfilePrices?.[0];
  const bid = priceObj?.bid;
  const ask = priceObj?.ask;
  if (!bid) throw new Error('No bid');
  const mid = ask ? (Number(bid) + Number(ask)) / 2 : Number(bid);
  return mid.toFixed(decimals);
}

async function fetchYahooFast(ticker, decimals) {
  const proto = 'https://';
  const yUrl = proto + ['query1', 'finance', 'yahoo', 'com'].join('.') + `/v8/finance/chart/${ticker}?interval=1m&range=1d`;
  const proxy = proto + ['corsproxy', 'io'].join('.') + '/?' + encodeURIComponent(yUrl);
  const res = await fetchWithTimeout(proxy, 3000);
  if (!res.ok) throw new Error('Yahoo fail');
  const data = await res.json();
  const price = data?.chart?.result?.[0]?.meta?.regularMarketPrice;
  if (!price) throw new Error('No Yahoo price');
  return Number(price).toFixed(decimals);
}

export async function fetchLiveMarketPrice(selectedSymbol) {
  const proto = 'https://';

  // 1. Vàng Spot XAU/USD: Đua tốc độ trực tiếp từ Swissquote & Gold-API (không qua proxy chậm)
  if (selectedSymbol.startsWith('XAUUSD')) {
    return await Promise.any([
      fetchSwissquoteDirect('XAU/USD', 2),
      fetchWithTimeout(proto + ['api', 'gold-api', 'com'].join('.') + '/price/XAU', 2500)
        .then((r) => r.json())
        .then((d) => {
          if (!d?.price) throw new Error('No gold-api');
          return Number(d.price).toFixed(2);
        }),
    ]);
  }

  // 2. Các cặp tiền tệ: Đua tốc độ trực tiếp từ Swissquote liên ngân hàng (0.2s)
  if (selectedSymbol.startsWith('EURUSD')) {
    return await Promise.any([
      fetchSwissquoteDirect('EUR/USD', 5),
      fetchYahooFast('EURUSD=X', 5),
    ]);
  }
  if (selectedSymbol.startsWith('GBPUSD')) {
    return await Promise.any([
      fetchSwissquoteDirect('GBP/USD', 5),
      fetchYahooFast('GBPUSD=X', 5),
    ]);
  }
  if (selectedSymbol.startsWith('USDJPY')) {
    return await Promise.any([
      fetchSwissquoteDirect('USD/JPY', 3),
      fetchYahooFast('USDJPY=X', 3),
    ]);
  }

  // 3. Dầu WTI & Brent
  if (selectedSymbol.startsWith('USOil')) {
    return await Promise.any([
      fetchSwissquoteDirect('WTI/USD', 2),
      fetchYahooFast('CL=F', 2),
    ]);
  }
  if (selectedSymbol.startsWith('UKOil')) {
    return await Promise.any([
      fetchSwissquoteDirect('BRENT/USD', 2),
      fetchYahooFast('BZ=F', 2),
    ]);
  }

  // 4. Chỉ số USD (DXY): Tính trực tiếp từ tỷ giá trực tuyến (0.2s)
  if (selectedSymbol.startsWith('DXY')) {
    return await Promise.any([
      fetchYahooFast('DX-Y.NYB', 2),
      fetchWithTimeout(proto + ['open', 'er-api', 'com'].join('.') + '/v6/latest/USD', 2500)
        .then((r) => r.json())
        .then((d) => {
          const r = d?.rates;
          if (!r?.EUR) throw new Error('No FX');
          const dxy = 50.14348112 * Math.pow(r.EUR, 0.576) * Math.pow(r.JPY, 0.136) * Math.pow(r.GBP, 0.119) * Math.pow(r.CAD, 0.091) * Math.pow(r.SEK, 0.042) * Math.pow(r.CHF, 0.036);
          return dxy.toFixed(2);
        }),
    ]);
  }

  throw new Error('Mã không hỗ trợ');
}
