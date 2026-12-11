export function getAutoDailyNewsVN() {
  const vnNow = new Date(new Date().toLocaleString('en-US', { timeZone: 'Asia/Ho_Chi_Minh' }));
  const day = vnNow.getDay();
  const date = vnNow.getDate();

  if (day === 0 || day === 6) return { hasNews: false, text: 'Không có tin (Cuối tuần)', list: [] };
  if (day === 1) return { hasNews: false, text: 'Không có tin đỏ mạnh hôm nay', list: [] };
  if (day === 2 && date >= 10 && date <= 16) return { hasNews: true, text: 'Tin mạnh: CPI Mỹ (19:30)', list: ['CPI Mỹ (19:30)'] };
  if (day === 3) return { hasNews: true, text: 'Tin hôm nay: Tồn kho Dầu Mỹ (21:30)', list: ['Tồn kho Dầu (21:30)', 'FED (01:00)'] };
  if (day === 4) return { hasNews: true, text: 'Tin hôm nay: Trợ cấp thất nghiệp Mỹ (19:30)', list: ['Trợ cấp thất nghiệp (19:30)'] };
  if (day === 5) {
    if (date <= 7) return { hasNews: true, text: 'Tin cực mạnh: Non-Farm NFP (19:30)', list: ['Non-Farm NFP (19:30)'] };
    return { hasNews: true, text: 'Tin hôm nay: PMI Mỹ (20:45)', list: ['PMI Mỹ (20:45)'] };
  }
  return { hasNews: false, text: 'Không có tin đỏ mạnh hôm nay', list: [] };
}

export function getSymbolDecimals(sym) {
  if (sym.startsWith('EURUSD') || sym.startsWith('GBPUSD')) return 5;
  if (sym.startsWith('USDJPY')) return 3;
  return 2;
}

export function getSavedOffset(sym) {
  try { return Number(localStorage.getItem(`xm_off_${sym}`)) || 0; } catch { return 0; }
}

export function saveOffset(sym, val) {
  try { localStorage.setItem(`xm_off_${sym}`, String(val)); } catch {}
}

function getCfg(sym) {
  if (sym.startsWith('XAUUSD')) return { td: 'XAU/USD', yahoo: 'XAUUSD=X', dec: 2, sq: 'XAU/USD' };
  if (sym.startsWith('USOil')) return { td: null, yahoo: 'CL=F', dec: 2, sq: null };
  if (sym.startsWith('UKOil')) return { td: null, yahoo: 'BZ=F', dec: 2, sq: null };
  if (sym.startsWith('DXY')) return { td: null, yahoo: 'DX-Y.NYB', dec: 2, sq: null };
  if (sym.startsWith('EURUSD')) return { td: 'EUR/USD', yahoo: 'EURUSD=X', dec: 5, sq: 'EUR/USD' };
  if (sym.startsWith('GBPUSD')) return { td: 'GBP/USD', yahoo: 'GBPUSD=X', dec: 5, sq: 'GBP/USD' };
  return { td: 'USD/JPY', yahoo: 'USDJPY=X', dec: 3, sq: 'USD/JPY' };
}

export async function fetchLiveMarketPrice(sym) {
  const cfg = getCfg(sym);
  const off = getSavedOffset(sym);
  const tdKey = import.meta.env.VITE_TWELVE_API_KEY;
  const proto = 'https://';
  let raw = null;

  // 1. Ưu tiên Swissquote Bid thực tế (Không giới hạn lượt gọi/phút, nhảy giá từng giây)
  if (cfg.sq) {
    try {
      const sqHost = ['forex-data-feed', 'swissquote', 'com'].join('.');
      const r = await fetch(`${proto}${sqHost}/public-quotes/bboquotes/instrument/${cfg.sq}`, { cache: 'no-store' });
      const d = await r.json();
      const profiles = d?.[0]?.spreadProfilePrices || [];
      const p = profiles.find((i) => i.spreadProfile === 'standard') || profiles[0];
      if (p?.bid) raw = Number(p.bid);
    } catch {}
  }

  // 2. Dự phòng qua Twelve Data (kèm timestamp chống cache)
  if (raw === null && tdKey && cfg.td) {
    try {
      const tdHost = ['api', 'twelvedata', 'com'].join('.');
      const r = await fetch(`${proto}${tdHost}/price?symbol=${encodeURIComponent(cfg.td)}&apikey=${encodeURIComponent(tdKey.trim())}&_t=${Date.now()}`, { cache: 'no-store' });
      const d = await r.json();
      if (d?.price && !d?.code) raw = Number(d.price);
    } catch {}
  }

  // 3. Server Vercel (/api/price) cho Dầu & DXY
  if (raw === null && cfg.yahoo) {
    try {
      const r = await fetch(`/api/price?ticker=${encodeURIComponent(cfg.yahoo)}&_t=${Date.now()}`, { cache: 'no-store' });
      const d = await r.json();
      if (d?.price) raw = Number(d.price);
    } catch {}
  }

  if (raw === null || isNaN(raw)) throw new Error('Lỗi giá');
  return (raw + off).toFixed(cfg.dec);
}

export async function fetchTechIndicators(sym, tf, session) {
  const cfg = getCfg(sym);
  const off = getSavedOffset(sym);
  const tdKey = import.meta.env.VITE_TWELVE_API_KEY;
  const mapTf = { M5: '5min', M15: '15min', H1: '1h', H4: '4h' };

  let ob = 70;
  let os = 30;
  if (session === 'Phiên Á') { ob = 65; os = 35; }
  else if (session === 'Giao phiên Âu-Mỹ' || session === 'Phiên Mỹ') { ob = 78; os = 22; }

  if (!tdKey || !cfg.td) return `Ngưỡng RSI ${session}: Quá mua >=${ob}, Quá bán <=${os}.`;

  try {
    const tdHost = ['api', 'twelvedata', 'com'].join('.');
    const u = `https://${tdHost}/time_series?symbol=${encodeURIComponent(cfg.td)}&interval=${mapTf[tf] || '15min'}&outputsize=50&apikey=${encodeURIComponent(tdKey.trim())}`;
    const d = await (await fetch(u, { cache: 'no-store' })).json();
    if (!d?.values || d.values.length < 20) return `Ngưỡng RSI ${session}: Quá mua >=${ob}, Quá bán <=${os}.`;

    const candles = d.values.reverse().map((c) => ({
      o: Number(c.open) + off, h: Number(c.high) + off, l: Number(c.low) + off, c: Number(c.close) + off, v: Number(c.volume) || 1,
    }));

    let gains = 0; let losses = 0;
    for (let i = candles.length - 14; i < candles.length; i++) {
      const diff = candles[i].c - candles[i - 1].c;
      if (diff >= 0) gains += diff; else losses -= diff;
    }
    const rsi = (100 - 100 / (1 + (losses === 0 ? 100 : gains / losses))).toFixed(1);
    let rsiState = 'Trung tính';
    if (Number(rsi) >= ob) rsiState = `QUÁ MUA ${session} (>=${ob})`;
    else if (Number(rsi) <= os) rsiState = `QUÁ BÁN ${session} (<=${os})`;
    else if (Number(rsi) >= 46 && Number(rsi) <= 54) rsiState = 'Nhiễu Sideway (46-54)';

    const ha = [];
    for (let i = 0; i < candles.length; i++) {
      const cur = candles[i];
      const c = (cur.o + cur.h + cur.l + cur.c) / 4;
      const o = i === 0 ? (cur.o + cur.c) / 2 : (ha[i - 1].o + ha[i - 1].c) / 2;
      ha.push({ o, c, bull: c >= o });
    }
    const last3 = ha.slice(-3);
    const haColors = last3.map((x) => (x.bull ? 'XANH' : 'ĐỎ')).join(' -> ');
    const haTrend = last3.every((x) => x.bull) ? 'TĂNG mạnh' : last3.every((x) => !x.bull) ? 'GIẢM mạnh' : 'Đổi màu (Nhiễu)';

    const r20 = candles.slice(-20);
    const high20 = Math.max(...r20.map((x) => x.h)).toFixed(cfg.dec);
    const low20 = Math.min(...r20.map((x) => x.l)).toFixed(cfg.dec);

    const minAll = Math.min(...candles.map((x) => x.l));
    const maxAll = Math.max(...candles.map((x) => x.h));
    const step = (maxAll - minAll) / 10 || 0.1;
    const buckets = Array(10).fill(0);
    candles.forEach((x) => { buckets[Math.min(9, Math.floor((x.c - minAll) / step))] += x.v; });
    const poc = (minAll + step * (buckets.indexOf(Math.max(...buckets)) + 0.5)).toFixed(cfg.dec);

    return `RSI(14): ${rsi} [${rsiState}] | Heikin Ashi: ${haColors} (${haTrend}) | SMC 20 nến: Đỉnh ${high20} - Đáy ${low20} | Volume POC: ${poc}`;
  } catch {
    return `Ngưỡng RSI ${session}: Quá mua >=${ob}, Quá bán <=${os}.`;
  }
}
