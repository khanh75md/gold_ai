function calcEMA(closes, period) {
  if (closes.length < period) return closes[closes.length - 1];
  const k = 2 / (period + 1);
  let ema = closes.slice(0, period).reduce((a, b) => a + b, 0) / period;
  for (let i = period; i < closes.length; i++) {
    ema = closes[i] * k + ema * (1 - k);
  }
  return ema;
}

async function analyzeSingleTf(tdSymbol, interval, off, dec) {
  const tdKey = import.meta.env.VITE_TWELVE_API_KEY;
  const tdHost = ['api', 'twelvedata', 'com'].join('.');
  const u = `https://${tdHost}/time_series?symbol=${encodeURIComponent(tdSymbol)}&interval=${interval}&outputsize=60&apikey=${encodeURIComponent(tdKey.trim())}`;
  const d = await (await fetch(u, { cache: 'no-store' })).json();
  if (!d?.values || d.values.length < 50) return null;

  const candles = d.values.reverse().map((c) => ({
    o: Number(c.open) + off,
    h: Number(c.high) + off,
    l: Number(c.low) + off,
    c: Number(c.close) + off,
    v: Number(c.volume) || 1,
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
  const tdKey = import.meta.env.VITE_TWELVE_API_KEY;
  const mapTf = { M5: '5min', M15: '15min', H1: '1h', H4: '4h' };

  let ob = 70;
  let os = 30;
  if (session === 'Phiên Á') { ob = 65; os = 35; }
  else if (session === 'Giao phiên Âu-Mỹ' || session === 'Phiên Mỹ') { ob = 78; os = 22; }

  if (!tdKey || !cfg.td) return `Ngưỡng RSI ${session}: Quá mua >=${ob}, Quá bán <=${os}.`;

  try {
    // Quét song song đủ 4 khung: M5, M15, H1 (tìm xu hướng) và H4 (cảnh báo chốt TP)
    const [m5Data, m15Data, h1Data, h4Data] = await Promise.all([
      analyzeSingleTf(cfg.td, '5min', off, cfg.dec),
      analyzeSingleTf(cfg.td, '15min', off, cfg.dec),
      analyzeSingleTf(cfg.td, '1h', off, cfg.dec),
      analyzeSingleTf(cfg.td, '4h', off, cfg.dec),
    ]);

    const mainMap = { M5: m5Data, M15: m15Data, H1: h1Data, H4: h4Data };
    const mainData = mainMap[tf] || m15Data || h1Data;
    if (!mainData) return `Ngưỡng RSI ${session}: Quá mua >=${ob}, Quá bán <=${os}.`;

    const candles = mainData.candles;

    // Tính RSI(14) & ATR(14) trên khung chính
    let gains = 0; let losses = 0; let trSum = 0;
    for (let i = candles.length - 14; i < candles.length; i++) {
      const diff = candles[i].c - candles[i - 1].c;
      if (diff >= 0) gains += diff; else losses -= diff;
      const tr = Math.max(
        candles[i].h - candles[i].l,
        Math.abs(candles[i].h - candles[i - 1].c),
        Math.abs(candles[i].l - candles[i - 1].c)
      );
      trSum += tr;
    }
    const rsi = (100 - 100 / (1 + (losses === 0 ? 100 : gains / losses))).toFixed(1);
    const atr = (trSum / 14).toFixed(cfg.dec);

    // Heikin Ashi 3 nến
    const ha = [];
    for (let i = 0; i < candles.length; i++) {
      const cur = candles[i];
      const c = (cur.o + cur.h + cur.l + cur.c) / 4;
      const o = i === 0 ? (cur.o + cur.c) / 2 : (ha[i - 1].o + ha[i - 1].c) / 2;
      ha.push({ o, c, bull: c >= o });
    }
    const last3 = ha.slice(-3);
    const haColors = last3.map((x) => (x.bull ? 'XANH' : 'ĐỎ')).join(' -> ');

    // SMC 20 nến
    const r20 = candles.slice(-20);
    const high20 = Math.max(...r20.map((x) => x.h)).toFixed(cfg.dec);
    const low20 = Math.min(...r20.map((x) => x.l)).toFixed(cfg.dec);

    const m5Info = m5Data ? `M5 [${m5Data.trend}, EMA10:${m5Data.ema10}/50:${m5Data.ema50}]` : 'M5 [N/A]';
    const m15Info = m15Data ? `M15 [${m15Data.trend}, EMA10:${m15Data.ema10}/50:${m15Data.ema50}]` : 'M15 [N/A]';
    const h1Info = h1Data ? `H1 [${h1Data.trend}, EMA10:${h1Data.ema10}/50:${h1Data.ema50}]` : 'H1 [N/A]';
    const h4Info = h4Data ? `H4 [${h4Data.trend} | Cản EMA10=${h4Data.ema10}, EMA50=${h4Data.ema50}]` : 'H4 [N/A]';

    return [
      `Khung chọn ${tf}: EMA10=${mainData.ema10}, EMA50=${mainData.ema50} | ATR(14)=${atr} | RSI(14)=${rsi} (Chuẩn ${session}: ${os}-${ob}) | HA=${haColors} | SMC: ${low20}-${high20}`,
      `Xu hướng 3 khung vào lệnh: ${m5Info} | ${m15Info} | ${h1Info}`,
      `Khung H4 cảnh báo TP: ${h4Info}`,
    ].join('\n');
  } catch {
    return `Ngưỡng RSI ${session}: Quá mua >=${ob}, Quá bán <=${os}.`;
  }
}
