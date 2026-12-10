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

async function fetchSwissquote(inst, decimals) {
  const proto = 'https://';
  const url = proto + ['forex-data-feed', 'swissquote', 'com'].join('.') + `/public-quotes/bboquotes/instrument/${inst}`;
  const res = await fetchFast(url, 1800);
  if (!res.ok) throw new Error('SQ fail');
  const data = await res.json();
  const p = data?.[0]?.spreadProfilePrices?.[0];
  if (!p?.bid) throw new Error('No bid');
  const mid = p.ask ? (Number(p.bid) + Number(p.ask)) / 2 : Number(p.bid);
  return mid.toFixed(decimals);
}

async function fetchOilDirect(type) {
  const proto = 'https://';
  // Nguồn 1: API hàng hóa trực tiếp (không qua proxy)
  const code = type === 'WTI' ? 'WTI' : 'BRENT';
  const directUrl = proto + ['api', 'oilpriceapi', 'com'].join('.') + `/v1/demo/prices/latest`;
  
  // Nguồn 2: Yahoo Finance qua proxy siêu tốc codetabs / allorigins
  const ticker = type === 'WTI' ? 'CL=F' : 'BZ=F';
  const yUrl = proto + ['query1', 'finance', 'yahoo', 'com'].join('.') + `/v8/finance/chart/${ticker}?interval=1m&range=1d`;
  const proxy1 = proto + ['api', 'codetabs', 'com'].join('.') + '/v1/proxy?quest=' + encodeURIComponent(yUrl);
  const proxy2 = proto + ['api', 'allorigins', 'win'].join('.') + '/raw?url=' + encodeURIComponent(yUrl);

  return await Promise.any([
    fetchFast(directUrl, 1800)
      .then((r) => r.json())
      .then((d) => {
        const val = d?.data?.price;
        if (!val || code !== 'WTI') throw new Error('Not WTI');
        return Number(val).toFixed(2);
      }),
    fetchFast(proxy1, 2200)
      .then((r) => r.json())
      .then((d) => {
        const val = d?.chart?.result?.[0]?.meta?.regularMarketPrice;
        if (!val) throw new Error('No proxy1');
        return Number(val).toFixed(2);
      }),
    fetchFast(proxy2, 2200)
      .then((r) => r.json())
      .then((d) => {
        const val = d?.chart?.result?.[0]?.meta?.regularMarketPrice;
        if (!val) throw new Error('No proxy2');
        return Number(val).toFixed(2);
      }),
  ]);
}

const priceCache = {};

export async function fetchLiveMarketPrice(selectedSymbol) {
  const proto = 'https://';
  const now = Date.now();

  // Trả về ngay lập tức nếu vừa lấy trong vòng 15 giây gần nhất
  if (priceCache[selectedSymbol] && now - priceCache[selectedSymbol].time < 15000) {
    return priceCache[selectedSymbol].value;
  }

  let result = '';

  if (selectedSymbol.startsWith('XAUUSD')) {
    result = await Promise.any([
      fetchSwissquote('XAU/USD', 2),
      fetchFast(proto + ['api', 'gold-api', 'com'].join('.') + '/price/XAU', 1800)
        .then((r) => r.json())
        .then((d) => {
          if (!d?.price) throw new Error('No gold');
          return Number(d.price).toFixed(2);
        }),
    ]);
  } else if (selectedSymbol.startsWith('USOil')) {
    result = await fetchOilDirect('WTI');
  } else if (selectedSymbol.startsWith('UKOil')) {
    result = await fetchOilDirect('BRENT');
  } else if (selectedSymbol.startsWith('EURUSD')) {
    result = await fetchSwissquote('EUR/USD', 5);
  } else if (selectedSymbol.startsWith('GBPUSD')) {
    result = await fetchSwissquote('GBP/USD', 5);
  } else if (selectedSymbol.startsWith('USDJPY')) {
    result = await fetchSwissquote('USD/JPY', 3);
  } else if (selectedSymbol.startsWith('DXY')) {
    const fxUrl = proto + ['open', 'er-api', 'com'].join('.') + '/v6/latest/USD';
    const r = await fetchFast(fxUrl, 1800).then((res) => res.json()).then((d) => d?.rates);
    if (!r?.EUR) throw new Error('No DXY');
    const dxy = 50.14348112 * Math.pow(r.EUR, 0.576) * Math.pow(r.JPY, 0.136) * Math.pow(r.GBP, 0.119) * Math.pow(r.CAD, 0.091) * Math.pow(r.SEK, 0.042) * Math.pow(r.CHF, 0.036);
    result = dxy.toFixed(2);
  } else {
    throw new Error('Mã không hỗ trợ');
  }

  priceCache[selectedSymbol] = { value: result, time: Date.now() };
  return result;
}

// Tự động tải ngầm giá Dầu và DXY ngay khi mở web để khi bấm chuyển mã là có số ngay
setTimeout(() => {
  fetchLiveMarketPrice('USOil (Dầu WTI)').catch(() => {});
  fetchLiveMarketPrice('UKOil (Dầu Brent)').catch(() => {});
}, 800);
