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

function fetchFast(url, ms = 1800) {
  const controller = new AbortController();
  const id = setTimeout(() => controller.abort(), ms);
  return fetch(url, { cache: 'no-store', signal: controller.signal }).finally(() => clearTimeout(id));
}

// Lấy đúng giá BID thực tế khớp với biểu đồ nến trên MT5
async function fetchSwissquoteBid(inst, decimals) {
  const proto = 'https://';
  const sqHost = ['forex-data-feed', 'swissquote', 'com'].join('.');
  const url = `${proto}${sqHost}/public-quotes/bboquotes/instrument/${inst}?_t=${Date.now()}`;
  const res = await fetchFast(url, 1800);
  if (!res.ok) throw new Error('SQ fail');
  const data = await res.json();
  const profiles = data?.[0]?.spreadProfilePrices || [];
  // Ưu tiên tài khoản Standard/Prime để khớp spread sàn XM
  const p = profiles.find((item) => item.spreadProfile === 'standard') || profiles[0];
  if (!p?.bid) throw new Error('No bid');
  return Number(p.bid).toFixed(decimals);
}

async function fetchServerTicker(ticker, decimals) {
  const res = await fetchFast(`/api/price?ticker=${encodeURIComponent(ticker)}&_t=${Date.now()}`, 2000);
  if (!res.ok) throw new Error('Server ticker fail');
  const data = await res.json();
  if (!data?.price) throw new Error('No price');
  return Number(data.price).toFixed(decimals);
}

const priceCache = {};

export async function fetchLiveMarketPrice(selectedSymbol) {
  const now = Date.now();
  // Chỉ giữ cache 3 giây để giá luôn bám sát từng nhịp nến MT5
  if (priceCache[selectedSymbol] && now - priceCache[selectedSymbol].time < 3000) {
    return priceCache[selectedSymbol].value;
  }

  let result = '';

  if (selectedSymbol.startsWith('XAUUSD')) {
    // Ưu tiên giá Spot XAU/USD Bid thực tế
    result = await Promise.any([
      fetchSwissquoteBid('XAU/USD', 2),
      fetchServerTicker('XAUUSD=X', 2),
    ]);
  } else if (selectedSymbol.startsWith('USOil')) {
    // Lấy giá Spot WTI qua Yahoo/Server
    result = await fetchServerTicker('CL=F', 2);
  } else if (selectedSymbol.startsWith('UKOil')) {
    // Lấy giá Spot Brent qua Yahoo/Server
    result = await fetchServerTicker('BZ=F', 2);
  } else if (selectedSymbol.startsWith('EURUSD')) {
    result = await Promise.any([
      fetchSwissquoteBid('EUR/USD', 5),
      fetchServerTicker('EURUSD=X', 5),
    ]);
  } else if (selectedSymbol.startsWith('GBPUSD')) {
    result = await Promise.any([
      fetchSwissquoteBid('GBP/USD', 5),
      fetchServerTicker('GBPUSD=X', 5),
    ]);
  } else if (selectedSymbol.startsWith('USDJPY')) {
    result = await Promise.any([
      fetchSwissquoteBid('USD/JPY', 3),
      fetchServerTicker('USDJPY=X', 3),
    ]);
  } else if (selectedSymbol.startsWith('DXY')) {
    result = await fetchServerTicker('DX-Y.NYB', 2);
  } else {
    throw new Error('Mã không hỗ trợ');
  }

  priceCache[selectedSymbol] = { value: result, time: Date.now() };
  return result;
}
