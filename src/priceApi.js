// src/priceApi.js
// AI Sniper Pro - Core Market Data & Smart Swing SL/TP Engine (Single Block)

const TWELVE_DATA_KEY = import.meta.env.VITE_TWELVE_DATA_KEY || "";
const GEMINI_API_KEY = import.meta.env.VITE_GEMINI_API_KEY || "";

export const SYMBOLS_CONFIG = {
  "XAU/USD": { td: "XAU/USD", yahoo: "GC=F", name: "Vàng (XAUUSD)", decimals: 2, pipSize: 0.1, roundStep: 5.0, baseSpread: 0.35 },
  "BTC/USD": { td: "BTC/USD", yahoo: "BTC-USD", name: "Bitcoin (BTCUSD)", decimals: 2, pipSize: 1.0, roundStep: 100.0, baseSpread: 18.0 },
  "WTI/USD": { td: "WTI/USD", yahoo: "CL=F", name: "Dầu Thô (USOIL)", decimals: 2, pipSize: 0.01, roundStep: 1.0, baseSpread: 0.04 },
  "DXY":     { td: "DXY",     yahoo: "DX-Y.NYB", name: "Chỉ số USD (DXY)", decimals: 3, pipSize: 0.01, roundStep: 0.5, baseSpread: 0.02 },
  "EUR/USD": { td: "EUR/USD", yahoo: "EURUSD=X", name: "EUR/USD", decimals: 5, pipSize: 0.0001, roundStep: 0.005, baseSpread: 0.00015 },
  "GBP/USD": { td: "GBP/USD", yahoo: "GBPUSD=X", name: "GBP/USD", decimals: 5, pipSize: 0.0001, roundStep: 0.005, baseSpread: 0.00018 },
  "USD/JPY": { td: "USD/JPY", yahoo: "JPY=X", name: "USD/JPY", decimals: 3, pipSize: 0.01, roundStep: 0.5, baseSpread: 0.018 },
  "AUD/USD": { td: "AUD/USD", yahoo: "AUDUSD=X", name: "AUD/USD", decimals: 5, pipSize: 0.0001, roundStep: 0.005, baseSpread: 0.00016 }
};

function normalizeSymbol(rawSymbol) {
  if (!rawSymbol) return "XAU/USD";
  const clean = rawSymbol.toUpperCase().replace(/[^A-Z0-9/]/g, "");
  if (SYMBOLS_CONFIG[clean]) return clean;
  if (clean.includes("XAU") || clean.includes("GOLD")) return "XAU/USD";
  if (clean.includes("BTC")) return "BTC/USD";
  if (clean.includes("OIL") || clean.includes("WTI") || clean.includes("CL")) return "WTI/USD";
  if (clean.includes("DXY")) return "DXY";
  if (clean === "EURUSD") return "EUR/USD";
  if (clean === "GBPUSD") return "GBP/USD";
  if (clean === "USDJPY") return "USD/JPY";
  if (clean === "AUDUSD") return "AUD/USD";
  return "XAU/USD";
}

export async function fetchCandles(symbolKey, interval = "15min", outputsize = 100) {
  const normKey = normalizeSymbol(symbolKey);
  const cfg = SYMBOLS_CONFIG[normKey];

  if (TWELVE_DATA_KEY) {
    try {
      const tdInterval =
        interval === "H1" || interval === "1h" ? "1h" :
        interval === "H4" || interval === "4h" ? "4h" :
        interval === "M5" || interval === "5min" ? "5min" : "15min";

      const baseTd = "https://twelvedata.com";
      const url = `${baseTd}?symbol=${encodeURIComponent(cfg.td)}&interval=${tdInterval}&outputsize=${outputsize}&apikey=${TWELVE_DATA_KEY}`;
      const res = await fetch(url);
      const data = await res.json();

      if (data && Array.isArray(data.values)) {
        return data.values.reverse().map(c => ({
          datetime: c.datetime,
          open: parseFloat(c.open),
          high: parseFloat(c.high),
          low: parseFloat(c.low),
          close: parseFloat(c.close)
        }));
      }
    } catch (err) {
      console.warn("Twelve Data fallback to Yahoo:", err);
    }
  }

  try {
    const yInterval = interval === "H1" || interval === "H4" || interval === "1h" || interval === "4h" ? "60m" : interval === "M5" || interval === "5min" ? "5m" : "15m";
    const range = yInterval === "60m" ? "1mo" : "5d";
    const baseYahoo = "https://yahoo.com";
    const yahooUrl = `${baseYahoo}${encodeURIComponent(cfg.yahoo)}?interval=${yInterval}&range=${range}`;
    const proxyUrl = `https://allorigins.win{encodeURIComponent(yahooUrl)}`;

    const res = await fetch(proxyUrl);
    const json = await res.json();
    const result = json?.chart?.result?.at(0);
    if (!result) throw new Error("Dữ liệu Yahoo Finance trống");

    const quotes = result.indicators.quote.at(0);
    const timestamps = result.timestamp || [];

    const candles = [];
    for (let i = 0; i < timestamps.length; i++) {
      if (
        quotes.open[i] !== null &&
        quotes.high[i] !== null &&
        quotes.low[i] !== null &&
        quotes.close[i] !== null
      ) {
        candles.push({
          datetime: new Date(timestamps[i] * 1000).toISOString(),
          open: Number(quotes.open[i]),
          high: Number(quotes.high[i]),
          low: Number(quotes.low[i]),
          close: Number(quotes.close[i])
        });
      }
    }
    return candles.slice(-outputsize);
  } catch (err) {
    throw new Error(`Không thể tải dữ liệu nến cho ${normKey}: ${err.message}`);
  }
}

function calculateIndicators(candles) {
  const closes = candles.map(c => c.close);

  const calcEMA = (data, period) => {
    if (!data.length) return 0;
    const k = 2 / (period + 1);
    let ema = data.at(0);
    for (let i = 1; i < data.length; i++) {
      ema = data[i] * k + ema * (1 - k);
    }
    return ema;
  };

  let trSum = 0;
  for (let i = 1; i < candles.length; i++) {
    const tr = Math.max(
      candles[i].high - candles[i].low,
      Math.abs(candles[i].high - candles[i - 1].close),
      Math.abs(candles[i].low - candles[i - 1].close)
    );
    if (i <= 14) trSum += tr;
    else trSum = (trSum * 13 + tr) / 14;
  }
  const atr14 = candles.length > 1 ? trSum / Math.min(14, candles.length - 1) : 0;

  let gains = 0;
  let losses = 0;
  const startIdx = Math.max(1, closes.length - 14);
  for (let i = startIdx; i < closes.length; i++) {
    const diff = closes[i] - closes[i - 1];
    if (diff >= 0) gains += diff;
    else losses -= diff;
  }
  const rs = losses === 0 ? 100 : gains / losses;
  const rsi14 = 100 - 100 / (1 + rs);

  return {
    ema10: calcEMA(closes, 10),
    ema50: calcEMA(closes, 50),
    atr14,
    rsi14,
    currentPrice: closes.at(-1) || 0
  };
}

function detectSwingPoints(candles, lookback = 60) {
  const slice = candles.slice(-lookback);
  const swingHighs = [];
  const swingLows = [];

  for (let i = 2; i < slice.length - 2; i++) {
    const isSwingHigh =
      slice[i].high > slice[i - 1].high &&
      slice[i].high > slice[i - 2].high &&
      slice[i].high >= slice[i + 1].high &&
      slice[i].high >= slice[i + 2].high;

    const isSwingLow =
      slice[i].low < slice[i - 1].low &&
      slice[i].low < slice[i - 2].low &&
      slice[i].low <= slice[i + 1].low &&
      slice[i].low <= slice[i + 2].low;

    if (isSwingHigh) {
      swingHighs.push({ price: slice[i].high, index: i, time: slice[i].datetime });
    }
    if (isSwingLow) {
      swingLows.push({ price: slice[i].low, index: i, time: slice[i].datetime });
    }
  }

  return { swingHighs, swingLows };
}

function getSpreadMultiplier() {
  const now = new Date();
  const vnHour = (now.getUTCHours() + 7) % 24;
  const dayOfWeek = now.getUTCDay();

  if ((dayOfWeek === 1 && vnHour < 9) || (vnHour >= 4 && vnHour <= 8)) {
    return 2.5;
  }
  return 1.2;
}

function calculateStructuralSL({
  direction,
  entryPrice,
  candlesM15,
  candlesH1,
  atrM15,
  atrH1,
  symbolKey
}) {
  const cfg = SYMBOLS_CONFIG[symbolKey] || SYMBOLS_CONFIG["XAU/USD"];
  const spreadBuffer = cfg.baseSpread * getSpreadMultiplier();

  const m15Swings = detectSwingPoints(candlesM15, 65);
  const h1Swings = detectSwingPoints(candlesH1, 48);

  let rawSL = 0;
  let structureReason = "";

  if (direction === "SELL") {
    const minDistance = Math.max(atrM15 * 0.8, cfg.baseSpread * 3);
    const validM15Highs = m15Swings.swingHighs
      .filter(s => s.price > entryPrice + minDistance)
      .sort((a, b) => a.price - b.price);

    const validH1Highs = h1Swings.swingHighs
      .filter(s => s.price > entryPrice + minDistance)
      .sort((a, b) => a.price - b.price);

    if (validM15Highs.length > 0) {
      const topM15 = validM15Highs.at(0).price;
      rawSL = topM15 + atrM15 * 0.35 + spreadBuffer;
      structureReason = `Neo trên đỉnh Swing High M15 (${topM15.toFixed(cfg.decimals)})`;
    } else if (validH1Highs.length > 0) {
      const topH1 = validH1Highs.at(0).price;
      rawSL = topH1 + atrH1 * 0.25 + spreadBuffer;
      structureReason = `Neo trên đỉnh cấu trúc H1 (${topH1.toFixed(cfg.decimals)})`;
    } else {
      rawSL = entryPrice + atrH1 * 1.5 + spreadBuffer;
      structureReason = `Mở rộng 1.5x ATR H1 (phá đỉnh cấu trúc)`;
    }

    const remainder = rawSL % cfg.roundStep;
    if (cfg.roundStep - remainder < atrM15 * 0.4) {
      rawSL += atrM15 * 0.45;
    }
  } else {
    const minDistance = Math.max(atrM15 * 0.8, cfg.baseSpread * 3);
    const validM15Lows = m15Swings.swingLows
      .filter(s => s.price < entryPrice - minDistance)
      .sort((a, b) => b.price - a.price);

    const validH1Lows = h1Swings.swingLows
      .filter(s => s.price < entryPrice - minDistance)
      .sort((a, b) => b.price - a.price);

    if (validM15Lows.length > 0) {
      const botM15 = validM15Lows.at(0).price;
      rawSL = botM15 - atrM15 * 0.35 - spreadBuffer;
      structureReason = `Neo dưới đáy Swing Low M15 (${botM15.toFixed(cfg.decimals)})`;
    } else if (validH1Lows.length > 0) {
      const botH1 = validH1Lows.at(0).price;
      rawSL = botH1 - atrH1 * 0.25 - spreadBuffer;
      structureReason = `Neo dưới đáy cấu trúc H1 (${botH1.toFixed(cfg.decimals)})`;
    } else {
      rawSL = entryPrice - atrH1 * 1.5 - spreadBuffer;
      structureReason = `Mở rộng 1.5x ATR H1 (phá đáy cấu trúc)`;
    }

    const remainder = rawSL % cfg.roundStep;
    if (remainder < atrM15 * 0.4) {
      rawSL -= atrM15 * 0.45;
    }
  }

  return {
    slPrice: Number(rawSL.toFixed(cfg.decimals)),
    structureReason,
    spreadBufferApplied: Number(spreadBuffer.toFixed(cfg.decimals))
  };
}

export async function analyzeMarketSniper(symbolKey = "XAU/USD", timeframe = "M15", brokerOffset = 0) {
  const normKey = normalizeSymbol(symbolKey);
  const cfg = SYMBOLS_CONFIG[normKey];

  const [candlesM15, candlesH1] = await Promise.all([
    fetchCandles(normKey, "M15", 80),
    fetchCandles(normKey, "H1", 60)
  ]);

  const indM15 = calculateIndicators(candlesM15);
