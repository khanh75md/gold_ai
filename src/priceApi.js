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

  if (rawTdKey && cfg.td) {
    try {
      const tdHost = ['api', 'twelvedata', 'com'].join('.');
      const url = `${proto}${tdHost}/price?symbol=${encodeURIComponent(cfg.td)}&apikey=${encodeURIComponent(rawTdKey.trim())}`;
      const res = await fetch(url, { cache: 'no-store' });
      if (res.ok) {
        const data = await res.json();
        if (data?.price && !data?.code) rawPrice = Number(data.price);
      }
    } catch {}
  }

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

  if (rawPrice === null && cfg.yahoo) {
    const res = await fetch(`/api/price?ticker=${encodeURIComponent(cfg.yahoo)}`, { cache: 'no-store' });
    if (res.ok) {
      const data = await res.json();
      if (data?.price) rawPrice = Number(data.price);
    }
  }

  if (rawPrice === null || isNaN(rawPrice)) throw new Error('Không lấy được giá');

  priceCache[selectedSymbol] = { raw: rawPrice, time: Date.now() };
  return (rawPrice + offset).toFixed(cfg.dec);
}

// Tính toán bộ chỉ báo chuyên sâu từ 50 cây nến thực tế
export async function fetchTechnicalSummary(selectedSymbol, tf, session) {
  const cfg = getSymbolConfig(selectedSymbol);
  const offset = getSavedOffset(selectedSymbol);
  const rawTdKey = import.meta.env.VITE_TWELVE_API_KEY;
  const intervalMap = { M5: '5min', M15: '15min', H1: '1h', H4: '4h' };
  const interval = intervalMap[tf] || '15min';

  // Thiết lập ngưỡng RSI động theo từng phiên
  let obLevel = 70;
  let osLevel = 30;
  if (session === 'Phiên Á') {
    obLevel = 65;
    osLevel = 35;
  } else if (session === 'Giao phiên Âu-Mỹ' || session === 'Phiên Mỹ') {
    obLevel = 78;
    osLevel = 22;
  }

  if (!rawTdKey || !cfg.td) {
    return `Chưa có dữ liệu nến chi tiết cho mã này. Ngưỡng RSI ${session}: Quá mua >=${obLevel}, Quá bán <=${osLevel}.`;
  }

  try {
    const proto = 'https://';
    const tdHost = ['api', 'twelvedata', 'com'].join('.');
    const url = `${proto}${tdHost}/time_series?symbol=${encodeURIComponent(cfg.td)}&interval=${interval}&outputsize=50&apikey=${encodeURIComponent(rawTdKey.trim())}`;
    const res = await fetch(url, { cache: 'no-store' });
    if (!res.ok) throw new Error('Lỗi tải nến');
    const data = await res.json();
    if (!data?.values || data.values.length < 20) throw new Error('Thiếu dữ liệu nến');

    // Đảo ngược mảng từ cũ -> mới và cộng bù lệch XM
    const candles = data.values.reverse().map((c) => ({
      o: Number(c.open) + offset,
      h: Number(c.high) + offset,
      l: Number(c.low) + offset,
      c: Number(c.close) + offset,
      v: Number(c.volume) || 1,
    }));

    // 1. Tính RSI (14)
    let gains = 0;
    let losses = 0;
    for (let i = candles.length - 14; i < candles.length; i++) {
      const diff = candles[i].c - candles[i - 1].c;
      if (diff >= 0) gains += diff;
      else losses -= diff;
    }
    const rs = losses === 0 ? 100 : gains / losses;
    const rsi = (100 - 100 / (1 + rs)).toFixed(1);
    let rsiState = 'Trung tính';
    if (Number(rsi) >= obLevel) rsiState = `QUÁ MUA theo ${session} (>=${obLevel})`;
    else if (Number(rsi) <= osLevel) rsiState = `QUÁ BÁN theo ${session} (<=${osLevel})`;
    else if (Number(rsi) >= 46 && Number(rsi) <= 54) rsiState = 'Vùng nhiễu Sideway (46-54)';

    // 2. Tính 3 nến Heikin Ashi gần nhất
    const ha = [];
    for (let i = 0; i < candles.length; i++) {
      const curr = candles[i];
      const haClose = (curr.o + curr.h + curr.l + curr.c) / 4;
      const haOpen = i === 0 ? (curr.o + curr.c) / 2 : (ha[i - 1].o + ha[i - 1].c) / 2;
      const haHigh = Math.max(curr.h, haOpen, haClose);
      const haLow = Math.min(curr.l, haOpen, haClose);
      ha.push({ o: haOpen, c: haClose, h: haHigh, l: haLow, bull: haClose >= haOpen });
    }
    const last3HA = ha.slice(-3);
    const haColors = last3HA.map((x) => (x.bull ? 'XANH' : 'ĐỎ')).join(' -> ');
    const lastHA = last3HA[2];
    const hasLowerWick = lastHA.bull && lastHA.o - lastHA.l > (lastHA.c - lastHA.o) * 0.3;
    const hasUpperWick = !lastHA.bull && lastHA.h - lastHA.o > (lastHA.o - lastHA.c) * 0.3;
    const haTrend = last3HA.every((x) => x.bull)
      ? `Xu hướng TĂNG mạnh (${hasLowerWick ? 'có râu dưới cảnh báo yếu dần' : 'không râu dưới bám trend cực tốt'})`
      : last3HA.every((x) => !x.bull)
      ? `Xu hướng GIẢM mạnh (${hasUpperWick ? 'có râu trên cảnh báo yếu dần' : 'không râu trên bám trend cực tốt'})`
      : 'Nến HA đổi màu liên tục (Nhiễu/Đảo chiều)';

    // 3. SMC Swing High / Low (20 nến gần nhất) & Volume Profile POC (50 nến)
    const recent20 = candles.slice(-20);
    const swingHigh = Math.max(...recent20.map((x) => x.h)).toFixed(cfg.dec);
    const swingLow = Math.min(...recent20.map((x) => x.l)).toFixed(cfg.dec);

    const minAll = Math.min(...candles.map((x) => x.l));
    const maxAll = Math.max(...candles.map((x) => x.h));
    const step = (maxAll - minAll) / 10 || 0.1;
    const buckets = Array(10).fill(0);
    candles.forEach((x) => {
      const idx = Math.min(9, Math.floor((x.c - minAll) / step));
      buckets[idx] += x.v;
    });
    const maxVolIdx = buckets.indexOf(Math.max(...buckets));
    const pocPrice = (minAll + step * (maxVolIdx + 0.5)).toFixed(cfg.dec);

    return `• RSI(14): ${rsi} [${rsiState} | Chuẩn ${session}: ${osLevel}-${obLevel}]
• Heikin Ashi (3 nến): ${haColors} => ${haTrend}
• SMC Liquidity (20 nến): Đỉnh thanh khoản ${swingHigh} | Đáy thanh khoản ${swingLow}
• Volume Profile (POC 50 nến): Vùng tập trung khối lượng lớn nhất tại ${pocPrice}`;
  } catch {
    return `Không tải được lịch sử nến. Áp dụng ngưỡng RSI ${session}: Quá mua >=${obLevel}, Quá bán <=${osLevel}.`;
  }
}
