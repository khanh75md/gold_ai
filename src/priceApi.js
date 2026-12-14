export function getAutoDailyNewsVN() {
  const vnNow = new Date(new Date().toLocaleString('en-US', { timeZone: 'Asia/Ho_Chi_Minh' }));
  const day = vnNow.getDay();
  const date = vnNow.getDate();

  if (day === 0 || day === 6) return { hasNews: false, text: 'Cuối tuần (Thị trường đóng cửa - Dùng giá đóng cửa T6)', list: [] };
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
  if (sym.startsWith('BTCUSD')) return { td: 'BTC/USD', yahoo: 'BTC-USD', dec: 2, sq: null };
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

  // 1. Swissquote Bid trực tiếp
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

  // 2. Twelve Data API
  if (raw === null && tdKey && cfg.td) {
    try {
      const tdHost = ['api', 'twelvedata', 'com'].join('.');
      const r = await fetch(`${proto}${tdHost}/price?symbol=${encodeURIComponent(cfg.td)}&apikey=${encodeURIComponent(tdKey.trim())}`, { cache: 'no-store' });
      const d = await r.json();
      if (d?.price && !d?.code) raw = Number(d.price);
    } catch {}
  }

  // 3. Server Vercel (/api/price)
  if (raw === null && cfg.yahoo) {
    try {
      const r = await fetch(`/api/price?ticker=${encodeURIComponent(cfg.yahoo)}`, { cache: 'no-store' });
      const d = await r.json();
      if (d?.price) raw = Number(d.price);
    } catch {}
  }

  // 4. Dự phòng cuối tuần: Lấy giá đóng cửa cây nến cuối cùng từ /api/candles
  if (raw === null && cfg.yahoo) {
    try {
      const r = await fetch(`/api/candles?ticker=${encodeURIComponent(cfg.yahoo)}&interval=15m`, { cache: 'no-store' });
      const d = await r.json();
      const list = d?.candles;
      if (list && list.length > 0) {
        raw = Number(list[list.length - 1].c);
      }
    } catch {}
  }

  if (raw === null || isNaN(raw)) throw new Error('Lỗi giá');
  return (raw + off).toFixed(cfg.dec);
}

function calcEMA(closes, period) {
  if (closes.length < period) return closes[closes.length - 1];
  const k = 2 / (period + 1);
  let ema = closes.slice(0, period).reduce((a, b) => a + b, 0) / period;
  for (let i = period; i < closes.length; i++) {
    ema = closes[i] * k + ema * (1 - k);
  }
  return ema;
}

async function analyzeSingleTf(yahooTicker, interval, off, dec) {
  const u = `/api/candles?ticker=${encodeURIComponent(yahooTicker)}&interval=${interval}`;
  const d = await (await fetch(u, { cache: 'no-store' })).json();
  if (!d?.candles || d.candles.length < 50) return null;

  const candles = d.candles.map((c) => ({
    o: Number(c.o) + off, h: Number(c.h) + off,
    l: Number(c.l) + off, c: Number(c.c) + off, v: Number(c.v) || 1,
  }));

  const closes = candles.map((x) => x.c);
  const lastPrice = closes[closes.length - 1];
  const ema10 = calcEMA(closes, 10);
  const ema50 = calcEMA(closes, 50);

  let trend = 'SIDEWAY';
  if (lastPrice > ema10 && ema10 > ema50) trend = 'TĂNG MẠNH';
  else if (lastPrice < ema10 && ema10 < ema50) trend = 'GIẢM MẠNH';
  else if (lastPrice > ema50) trend = 'TĂNG (Hồi nhẹ)';
  else if (lastPrice < ema50) trend = 'GIẢM (Hồi nhẹ)';

  return { candles, lastPrice, ema10: ema10.toFixed(dec), ema50: ema50.toFixed(dec), trend };
}

export async function fetchTechIndicators(sym, tf, session) {
  const cfg = getCfg(sym);
  const off = getSavedOffset(sym);

  let ob = 70; let os = 30;
  if (session === 'Phiên Á') { ob = 65; os = 35; }
  else if (session === 'Giao phiên Âu-Mỹ' || session === 'Phiên Mỹ') { ob = 78; os = 22; }

  try {
    const [m5Data, m15Data, h1Data, h4Data] = await Promise.all([
      analyzeSingleTf(cfg.yahoo, '5m', off, cfg.dec),
      analyzeSingleTf(cfg.yahoo, '15m', off, cfg.dec),
      analyzeSingleTf(cfg.yahoo, '1h', off, cfg.dec),
      analyzeSingleTf(cfg.yahoo, '4h', off, cfg.dec),
    ]);

    const mainMap = { M5: m5Data, M15: m15Data, H1: h1Data, H4: h4Data };
    const mainData = mainMap[tf] || m15Data || h1Data;
    if (!mainData) return `Ngưỡng RSI ${session}: Quá mua >=${ob}, Quá bán <=${os}.`;

    const candles = mainData.candles;
    let avgGain = 0; let avgLoss = 0; let avgTr = 0;
    const startIdx = candles.length - 14;
    for (let i = startIdx; i < candles.length; i++) {
      const diff = candles[i].c - candles[i - 1].c;
      if (diff >= 0) avgGain += diff; else avgLoss -= diff;
      const tr = Math.max(
        candles[i].h - candles[i].l,
        Math.abs(candles[i].h - candles[i - 1].c),
        Math.abs(candles[i].l - candles[i - 1].c)
      );
      avgTr += tr;
    }
    const rsi = (100 - 100 / (1 + (avgLoss === 0 ? 100 : avgGain / avgLoss))).toFixed(1);
            let rawAtr = avgTr / 14;
    if (sym.startsWith('XAUUSD')) {
      const minGold = { M5: 3.0, M15: 5.0, H1: 8.5, H4: 15.0 }[tf] || 5.0;
      rawAtr = Math.max(rawAtr, minGold);
    } else if (sym.startsWith('BTCUSD')) {
      const minBtc = { M5: 100, M15: 160, H1: 320, H4: 600 }[tf] || 160;
      rawAtr = Math.max(rawAtr, minBtc);
    } else if (sym.startsWith('USOil') || sym.startsWith('UKOil')) {
      const minOil = { M5: 0.25, M15: 0.38, H1: 0.65, H4: 1.20 }[tf] || 0.38;
      rawAtr = Math.max(rawAtr, minOil);
    } else if (sym.startsWith('USDJPY')) {
      const minJpy = { M5: 0.12, M15: 0.20, H1: 0.38, H4: 0.70 }[tf] || 0.20;
      rawAtr = Math.max(rawAtr, minJpy);
    } else if (sym.startsWith('DXY')) {
      const minDxy = { M5: 0.10, M15: 0.18, H1: 0.30, H4: 0.55 }[tf] || 0.18;
      rawAtr = Math.max(rawAtr, minDxy);
    } else {
      const minFx = { M5: 0.0012, M15: 0.0020, H1: 0.0038, H4: 0.0070 }[tf] || 0.0020;
      rawAtr = Math.max(rawAtr, minFx);
    }
    const atr = rawAtr.toFixed(cfg.dec);



    const ha = [];
    for (let i = 0; i < candles.length; i++) {
      const cur = candles[i];
      const c = (cur.o + cur.h + cur.l + cur.c) / 4;
      const o = i === 0 ? (cur.o + cur.c) / 2 : (ha[i - 1].o + ha[i - 1].c) / 2;
      ha.push({ o, c, bull: c >= o });
    }
    const last3 = ha.slice(-3);
    const haColors = last3.map((x) => (x.bull ? 'XANH' : 'ĐỎ')).join(' -> ');

    const r20 = candles.slice(-20);
    const high20 = Math.max(...r20.map((x) => x.h)).toFixed(cfg.dec);
    const low20 = Math.min(...r20.map((x) => x.l)).toFixed(cfg.dec);
    
    let fvgInfo = 'Không có FVG rõ gần giá';
    for (let i = candles.length - 2; i >= candles.length - 15; i--) {
      const c1 = candles[i - 2];
      const c3 = candles[i];
      if (!c1 || !c3) continue;
      if (c3.l > c1.h) {
        fvgInfo = `Bullish FVG (Hỗ trợ mua): ${c1.h.toFixed(cfg.dec)} - ${c3.l.toFixed(cfg.dec)}`;
        break;
      }
      if (c3.h < c1.l) {
        fvgInfo = `Bearish FVG (Kháng cự bán): ${c3.h.toFixed(cfg.dec)} - ${c1.l.toFixed(cfg.dec)}`;
        break;
      }
    }

    const m5Info = m5Data ? `M5 [${m5Data.trend}, EMA10:${m5Data.ema10}/50:${m5Data.ema50}]` : 'M5 [N/A]';
    const m15Info = m15Data ? `M15 [${m15Data.trend}, EMA10:${m15Data.ema10}/50:${m15Data.ema50}]` : 'M15 [N/A]';
    const h1Info = h1Data ? `H1 [${h1Data.trend}, EMA10:${h1Data.ema10}/50:${h1Data.ema50}]` : 'H1 [N/A]';
    const h4Info = h4Data ? `H4 [${h4Data.trend} | Cản EMA10=${h4Data.ema10}, EMA50=${h4Data.ema50}]` : 'H4 [N/A]';

    return [
            `Khung ${tf}: EMA10=${mainData.ema10}, EMA50=${mainData.ema50} | ATR(14)=${atr} | RSI(14)=${rsi} (${os}-${ob}) | HA=${haColors} | SMC: ${low20}-${high20} | ${fvgInfo}`,
      `3 khung vào lệnh: ${m5Info} | ${m15Info} | ${h1Info}`,
      `Khung H4 cảnh báo TP: ${h4Info}`,
    ].join('\n');
  } catch {
    return `Ngưỡng RSI ${session}: Quá mua >=${ob}, Quá bán <=${os}.`;
  }
}
