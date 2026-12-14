// src/priceApi.js
const TD_KEY = import.meta.env.VITE_TWELVE_DATA_KEY || "";
const GEMINI_KEY = import.meta.env.VITE_GEMINI_API_KEY || "";

export const SYMBOLS_CONFIG = {
  "XAU/USD": { td: "XAU/USD", yahoo: "GC=F", name: "Vàng (XAUUSD)", decimals: 2, roundStep: 5.0, baseSpread: 0.35 },
  "BTC/USD": { td: "BTC/USD", yahoo: "BTC-USD", name: "Bitcoin (BTCUSD)", decimals: 2, roundStep: 100.0, baseSpread: 18.0 },
  "WTI/USD": { td: "WTI/USD", yahoo: "CL=F", name: "Dầu Thô (USOIL)", decimals: 2, roundStep: 1.0, baseSpread: 0.04 },
  "DXY":     { td: "DXY",     yahoo: "DX-Y.NYB", name: "Chỉ số USD (DXY)", decimals: 3, roundStep: 0.5, baseSpread: 0.02 },
  "EUR/USD": { td: "EUR/USD", yahoo: "EURUSD=X", name: "EUR/USD", decimals: 5, roundStep: 0.005, baseSpread: 0.00015 },
  "GBP/USD": { td: "GBP/USD", yahoo: "GBPUSD=X", name: "GBP/USD", decimals: 5, roundStep: 0.005, baseSpread: 0.00018 },
  "USD/JPY": { td: "USD/JPY", yahoo: "JPY=X", name: "USD/JPY", decimals: 3, roundStep: 0.5, baseSpread: 0.018 },
  "AUD/USD": { td: "AUD/USD", yahoo: "AUDUSD=X", name: "AUD/USD", decimals: 5, roundStep: 0.005, baseSpread: 0.00016 }
};

function normalizeSymbol(raw) {
  const s = (raw || "XAU/USD").toUpperCase().replace(/[^A-Z0-9/]/g, "");
  if (SYMBOLS_CONFIG[s]) return s;
  if (s.includes("XAU") || s.includes("GOLD")) return "XAU/USD";
  if (s.includes("BTC")) return "BTC/USD";
  if (s.includes("OIL") || s.includes("WTI") || s.includes("CL")) return "WTI/USD";
  if (s.includes("DXY")) return "DXY";
  if (s === "EURUSD") return "EUR/USD";
  if (s === "GBPUSD") return "GBP/USD";
  if (s === "USDJPY") return "USD/JPY";
  if (s === "AUDUSD") return "AUD/USD";
  return "XAU/USD";
}

export async function fetchCandles(symbolKey, interval = "15min", size = 80) {
  const key = normalizeSymbol(symbolKey);
  const cfg = SYMBOLS_CONFIG[key];

  if (TD_KEY) {
    try {
      const tf = interval === "H1" ? "1h" : interval === "H4" ? "4h" : interval === "M5" ? "5min" : "15min";
      const url = "https://twelvedata.com" + encodeURIComponent(cfg.td) + "&interval=" + tf + "&outputsize=" + size + "&apikey=" + TD_KEY;
      const res = await fetch(url);
      const data = await res.json();
      if (data && Array.isArray(data.values)) {
        return data.values.reverse().map(c => ({
          datetime: c.datetime,
          open: +c.open,
          high: +c.high,
          low: +c.low,
          close: +c.close
        }));
      }
    } catch (e) {
      console.warn("TD fallback:", e);
    }
  }

  const yTf = interval === "H1" || interval === "H4" ? "60m" : interval === "M5" ? "5m" : "15m";
  const range = yTf === "60m" ? "1mo" : "5d";
  const yUrl = "https://yahoo.com" + encodeURIComponent(cfg.yahoo) + "?interval=" + yTf + "&range=" + range;
  const res = await fetch("https://allorigins.win" + encodeURIComponent(yUrl));
  const json = await res.json();
  const result = json && json.chart && json.chart.result && json.chart.result[0];
  if (!result) throw new Error("Không tải được dữ liệu giá " + key);

  const q = result.indicators.quote[0];
  const ts = result.timestamp || [];
  const candles = [];
  for (let i = 0; i < ts.length; i++) {
    if (q.open[i] != null && q.high[i] != null && q.low[i] != null && q.close[i] != null) {
      candles.push({
        datetime: new Date(ts[i] * 1000).toISOString(),
        open: +q.open[i],
        high: +q.high[i],
        low: +q.low[i],
        close: +q.close[i]
      });
    }
  }
  return candles.slice(-size);
}

function calcStats(candles) {
  const closes = candles.map(c => c.close);
  const ema = (arr, p) => arr.reduce((acc, v, i) => (i === 0 ? v : v * (2 / (p + 1)) + acc * (1 - 2 / (p + 1))), 0);

  let trSum = 0;
  for (let i = 1; i < candles.length; i++) {
    const tr = Math.max(candles[i].high - candles[i].low, Math.abs(candles[i].high - candles[i - 1].close), Math.abs(candles[i].low - candles[i - 1].close));
    trSum = i <= 14 ? trSum + tr : (trSum * 13 + tr) / 14;
  }
  const atr14 = candles.length > 1 ? trSum / Math.min(14, candles.length - 1) : 0;

  let gains = 0, losses = 0;
  for (let i = Math.max(1, closes.length - 14); i < closes.length; i++) {
    const d = closes[i] - closes[i - 1];
    if (d >= 0) gains += d; else losses -= d;
  }
  const rsi14 = 100 - 100 / (1 + (losses === 0 ? 100 : gains / losses));

  return { ema10: ema(closes, 10), ema50: ema(closes, 50), atr14, rsi14, price: closes[closes.length - 1] || 0 };
}

function getSwings(candles, lookback = 60) {
  const s = candles.slice(-lookback);
  const highs = [], lows = [];
  for (let i = 2; i < s.length - 2; i++) {
    if (s[i].high > s[i - 1].high && s[i].high > s[i - 2].high && s[i].high >= s[i + 1].high && s[i].high >= s[i + 2].high) highs.push(s[i].high);
    if (s[i].low < s[i - 1].low && s[i].low < s[i - 2].low && s[i].low <= s[i + 1].low && s[i].low <= s[i + 2].low) lows.push(s[i].low);
  }
  return { highs, lows };
}

export async function analyzeMarketSniper(symbolKey = "XAU/USD", timeframe = "M15", brokerOffset = 0) {
  const key = normalizeSymbol(symbolKey);
  const cfg = SYMBOLS_CONFIG[key];
  const [cM15, cH1] = await Promise.all([fetchCandles(key, "M15", 80), fetchCandles(key, "H1", 60)]);

  const m15 = calcStats(cM15);
  const h1 = calcStats(cH1);
  const livePrice = m15.price + brokerOffset;

  const isBull = h1.ema10 > h1.ema50;
  const direction = m15.rsi14 >= 65 ? "SELL" : m15.rsi14 <= 35 ? "BUY" : isBull ? "BUY" : "SELL";
  const orderType = direction === "SELL" ? "BÁN LIMIT" : "MUA LIMIT";

  const entryCenter = direction === "SELL"
    ? Math.max(livePrice, m15.ema10 + m15.atr14 * 0.45) + brokerOffset
    : Math.min(livePrice, m15.ema10 - m15.atr14 * 0.45) + brokerOffset;

  const halfZone = m15.atr14 * 0.18;
  const entryLow = +(entryCenter - halfZone).toFixed(cfg.decimals);
  const entryHigh = +(entryCenter + halfZone).toFixed(cfg.decimals);

  const vnHour = (new Date().getUTCHours() + 7) % 24;
  const spreadBuf = cfg.baseSpread * (vnHour >= 4 && vnHour <= 8 ? 2.5 : 1.2);
  const minDist = Math.max(m15.atr14 * 0.8, cfg.baseSpread * 3);

  const swM15 = getSwings(cM15, 65);
  const swH1 = getSwings(cH1, 48);

  let rawSL = 0;
  let slReason = "";

  if (direction === "SELL") {
    const hM15 = swM15.highs.filter(p => p > entryCenter + minDist).sort((a, b) => a - b);
    const hH1 = swH1.highs.filter(p => p > entryCenter + minDist).sort((a, b) => a - b);
    if (hM15.length) {
      rawSL = hM15[0] + m15.atr14 * 0.35 + spreadBuf;
      slReason = "Neo trên đỉnh Swing High M15 (" + hM15[0].toFixed(cfg.decimals) + ")";
    } else if (hH1.length) {
      rawSL = hH1[0] + h1.atr14 * 0.25 + spreadBuf;
      slReason = "Neo trên đỉnh cấu trúc H1 (" + hH1[0].toFixed(cfg.decimals) + ")";
    } else {
      rawSL = entryCenter + h1.atr14 * 1.5 + spreadBuf;
      slReason = "Mở rộng 1.5x ATR H1";
    }
    if (cfg.roundStep - (rawSL % cfg.roundStep) < m15.atr14 * 0.4) rawSL += m15.atr14 * 0.45;
  } else {
    const lM15 = swM15.lows.filter(p => p < entryCenter - minDist).sort((a, b) => b - a);
    const lH1 = swH1.lows.filter(p => p < entryCenter - minDist).sort((a, b) => b - a);
    if (lM15.length) {
      rawSL = lM15[0] - m15.atr14 * 0.35 - spreadBuf;
      slReason = "Neo dưới đáy Swing Low M15 (" + lM15[0].toFixed(cfg.decimals) + ")";
    } else if (lH1.length) {
      rawSL = lH1[0] - h1.atr14 * 0.25 - spreadBuf;
      slReason = "Neo dưới đáy cấu trúc H1 (" + lH1[0].toFixed(cfg.decimals) + ")";
    } else {
      rawSL = entryCenter - h1.atr14 * 1.5 - spreadBuf;
      slReason = "Mở rộng 1.5x ATR H1";
    }
    if (rawSL % cfg.roundStep < m15.atr14 * 0.4) rawSL -= m15.atr14 * 0.45;
  }

  const finalSL = +(rawSL + brokerOffset).toFixed(cfg.decimals);
  const risk = Math.abs(finalSL - entryCenter);
  const mult = direction === "SELL" ? -1 : 1;

  const tp1 = +(entryCenter + mult * risk * 1.0).toFixed(cfg.decimals);
  const tp2 = +(entryCenter + mult * risk * 2.0).toFixed(cfg.decimals);
  const tp3 = +(entryCenter + mult * risk * 3.0).toFixed(cfg.decimals);

  let summary = "Ưu tiên " + orderType + " theo cấu trúc M15-H1. SL đặt sau đỉnh/đáy an toàn.";
  if (GEMINI_KEY) {
    try {
      const gUrl = "https://googleapis.com" + GEMINI_KEY;
      const gRes = await fetch(gUrl, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ contents: [{ parts: [{ text: "Nhận định ngắn 2 câu tiếng Việt cho kèo " + orderType + " " + key + " giá " + livePrice.toFixed(cfg.decimals) + ", SL " + finalSL + " (" + slReason + ")." }] }] })
      });
      const gData = await gRes.json();
      const txt = gData && gData.candidates && gData.candidates[0] && gData.candidates[0].content.parts[0].text;
      if (txt) summary = txt.trim();
    } catch (e) {
      console.warn("Gemini fallback:", e);
    }
  }

  return {
    symbol: key,
    timeframe,
    currentPrice: +livePrice.toFixed(cfg.decimals),
    price: +livePrice.toFixed(cfg.decimals),
    orderType,
    direction,
    confidence: Math.min(92, Math.max(72, Math.round(75 + Math.abs(m15.rsi14 - 50) * 0.4))),
    entryRange: entryLow.toFixed(cfg.decimals) + " - " + entryHigh.toFixed(cfg.decimals),
    entry: entryLow.toFixed(cfg.decimals) + " - " + entryHigh.toFixed(cfg.decimals),
    entryLow,
    entryHigh,
    sl: finalSL,
    stopLoss: finalSL,
    tp1,
    tp2,
    tp3,
    rrRatio: "1 : 2.0",
    atr: +m15.atr14.toFixed(cfg.decimals),
    rsi: +m15.rsi14.toFixed(1),
    ema10: +m15.ema10.toFixed(cfg.decimals),
    ema50: +m15.ema50.toFixed(cfg.decimals),
    summary,
    reasons: [
      "Cấu trúc SL: " + slReason + " (Đệm spread: " + spreadBuf.toFixed(cfg.decimals) + ").",
      "Chỉ báo: RSI M15 = " + m15.rsi14.toFixed(1) + " | ATR M15 = " + m15.atr14.toFixed(cfg.decimals) + " | ATR H1 = " + h1.atr14.toFixed(cfg.decimals),
