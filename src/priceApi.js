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

export function getSymbolDecimals(sym) {
  if (sym.startsWith('EURUSD') || sym.startsWith('GBPUSD')) return 5;
  if (sym.startsWith('USDJPY')) return 3;
  return 2;
}

export function getSavedOffset(sym) {
  try {
    const v = localStorage.getItem(`xm_offset_${sym}`);
    return v ? Number(v) : 0;
  } catch {
    return 0;
  }
}

export function saveOffset(sym, val) {
  try {
    localStorage.setItem(`xm_offset_${sym}`, String(val));
  } catch {}
}

function getSymbolConfig(selectedSymbol) {
  if (selectedSymbol.startsWith('XAUUSD')) return { td: 'XAU/USD', yahoo: 'XAUUSD=X', dec: 2, sq: 'XAU/USD' };
  if (selectedSymbol.startsWith('USOil')) return { td: null, yahoo: 'CL=F', dec: 2, sq: null };
  if (selectedSymbol.startsWith('UKOil')) return { td: null, yahoo: 'BZ=F', dec: 2, sq: null };
  if (selectedSymbol.startsWith('DXY')) return { td: null, yahoo: 'DX-Y.NYB', dec: 2, sq: null };
  if (selectedSymbol.startsWith('EURUSD')) return { td: 'EUR/USD', yahoo: 'EURUSD=X', dec: 5, sq: 'EUR/USD' };
  if (selectedSymbol.startsWith('GBPUSD')) return { td: 'GBP/USD', yahoo: 'GBPUSD=X', dec: 5, sq: 'GBP/USD' };
  if (selectedSymbol.startsWith('USDJPY')) return { td: 'USD/JPY', yahoo: 'USDJPY=X', dec: 3, sq: 'USD/JPY' };
  return { td: 'XAU/USD', yahoo: 'XAUUSD=X', dec: 2, sq: 'XAU/USD' };
}

const priceCache = {};

export async function fetchLiveMarketPrice(selectedSymbol) {
  const now = Date.now();
  const cfg = getSymbolConfig(selectedSymbol);
  const offset = getSavedOffset(selectedSymbol);

  if (priceCache[selectedSymbol] && now - priceCache[selectedSymbol].time < 4000) {
    return (priceCache[selectedSymbol].raw + offset).toFixed(cfg.dec);
  }

  const rawTdKey = import.meta.env.VITE_TWELVE_API_KEY;
  const proto = 'https://';
  let rawPrice = null;

  // 1. Gọi Twelve Data (chỉ gọi cho các mã gói miễn phí hỗ trợ: Vàng & Forex)
  if (rawTdKey && cfg.td) {
    try {
      const tdHost = ['api', 'twelvedata', 'com'].join('.');
      const url = `${proto}${tdHost}/price?symbol=${encodeURIComponent(cfg.td)}&apikey=${encodeURIComponent(rawTdKey.trim())}`;
      const res = await fetch(url, { cache: 'no-store' });
      if (res.ok) {
        const data = await res.json();
        if (data?.price && !data?.code) {
          rawPrice = Number(data.price);
        }
      }
    } catch {}
  }

  // 2. Dự phòng qua Swissquote (nếu Twelve Data hết 8 lượt/phút)
  if (rawPrice === null && cfg.sq) {
    try {
      const sqHost = ['forex-data-feed', 'swissquote', 'com'].join('.');
      const sqRes = await fetch(`${proto}${sqHost}/public-quotes/bboquotes/instrument/${cfg.sq}`, { cache: 'no-store' });
      if (sqRes.ok) {
        const sqData = await sqRes.json();
        const profiles = sqData?.[0]?.spreadProfilePrices || [];
        const p = profiles.find((i) => i.spreadProfile === 'standard') || profiles[0];
        if (p?.bid) rawPrice = Number(p.bid);
      }
    } catch {}
  }

  // 3. Lấy giá Dầu & DXY qua Server Vercel (/api/price)
  if (rawPrice === null && cfg.yahoo) {
    const res = await fetch(`/api/price?ticker=${encodeURIComponent(cfg.yahoo)}`, { cache: 'no-store' });
    if (res.ok) {
      const data = await res.json();
      if (data?.price) rawPrice = Number(data.price);
    }
  }

  if (rawPrice === null || isNaN(rawPrice)) {
    throw new Error('Không lấy được giá');
  }

  priceCache[selectedSymbol] = { raw: rawPrice, time: Date.now() };
  return (rawPrice + offset).toFixed(cfg.dec);
}
