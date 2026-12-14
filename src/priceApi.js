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

function normSym(raw) {
  const s = (raw || "XAU/USD").toUpperCase().replace(/[^A-Z0-9/]/g, "");
  if (SYMBOLS_CONFIG[s]) return s;
  if (s.includes("XAU") || s.includes("GOLD")) return "XAU/USD";
  if (s.includes("BTC")) return "BTC/USD";
  if (s.includes("OIL") || s.includes("WTI") || s.includes("CL")) return "WTI/USD";
  if (s.includes("DXY")) return "DXY";
  return s.length === 6 ? s.slice(0, 3) + "/" + s.slice(3) : "XAU/USD";
}

export function getSavedOffset(symbol = "XAU/USD") {
  try {
    const val = localStorage.getItem("sniper_offset_" + normSym(symbol));
    return val ? parseFloat(val) || 0 : 0;
  } catch (e) { return 0; }
}

export function saveOffset(symbol = "XAU/USD", offset = 0) {
  try {
    localStorage.setItem("sniper_offset_" + normSym(symbol), String(parseFloat(offset) || 0));
  } catch (e) { console.warn(e); }
}

async function fetchCandles(symbolKey, interval = "15min", size = 80) {
  const key = normSym(symbolKey);
  const cfg = SYMBOLS_CONFIG[key] || SYMBOLS_CONFIG["XAU/USD"];
  if (TD_KEY) {
    try {
      const tf = interval === "H1" ? "1h" : interval === "H4" ? "4h" : interval === "M5" ? "5min" : "15min";
      const tdUrl = ["https:/", "api." + "twelvedata.com", "time_series"].join("/") + "?symbol=" + encodeURIComponent(cfg.td) + "&interval=" + tf + "&outputsize=" + size + "&apikey=" + TD_KEY;
      const res = await fetch(tdUrl);
      const data = await res.json();
      if (data && Array.isArray(data.values)) {
        return data.values.reverse().map(c => ({ datetime: c.datetime, open: Number(c.open), high: Number(c.high), low: Number(c.low), close: Number(c.close) }));
      }
    } catch (e) { console.warn("TD fallback:", e); }
  }
  const yTf = interval === "H1" || interval === "H4" ? "60m" : interval === "M5" ? "5m" : "15m";
  const yUrl = ["https:/", "query1.finance." + "yahoo.com", "v8", "finance", "chart", encodeURIComponent(cfg.yahoo)].join("/") + "?interval=" + yTf + "&range=" + (yTf === "60m" ? "1mo" : "5d");
  const proxyUrl = ["https:/", "api." + "allorigins.win", "raw"].join("/") + "?url=" + encodeURIComponent(yUrl);
  const res = await fetch(proxyUrl);
  const json = await res.json();
  const result = json && json.chart && json.chart.result && json.chart.result.at(0);
  if (!result) throw new Error("Lỗi tải dữ liệu " + key);
  const q = result.indicators.quote.at(0);
  const ts = result.timestamp || new Array();
  const candles = new Array();
  for (let i = 0; i < ts.length; i++) {
    if (q.open.at(i) != null && q.close.at(i) != null) {
      candles.push({ datetime: new Date(ts.at(i) * 1000).toISOString(), open: Number(q.open.at(i)), high: Number(q.high.at(i)), low: Number(q.low.at(i)), close: Number(q.close.at(i)) });
    }
  }
  return candles.slice(-size);
}

function calcStats(candles) {
  const closes = candles.map(c => c.close);
  const ema = (arr, p) => arr.reduce((acc, v, i) => (i === 0 ? v : v * (2 / (p + 1)) + acc * (1 - 2 / (p + 1))), 0);
  let trSum = 0;
  for (let i = 1; i < candles.length; i++) {
    const cur = candles.at(i), prev = candles.at(i - 1);
    const tr = Math.max(cur.high - cur.low, Math.abs(cur.high - prev.close), Math.abs(cur.low - prev.close));
    trSum = i <= 14 ? trSum + tr : (trSum * 13 + tr) / 14;
  }
  const atr14 = candles.length > 1 ? trSum / Math.min(14, candles.length - 1) : 0;
  let gains = 0, losses = 0;
  for (let i = Math.max(1, closes.length - 14); i < closes.length; i++) {
    const d = closes.at(i) - closes.at(i - 1);
    if (d >= 0) gains += d; else losses -= d;
  }
  const rsi14 = 100 - 100 / (1 + (losses === 0 ? 100 : gains / losses));
  return { ema10: ema(closes, 10), ema50: ema(closes, 50), atr14, rsi14, price: closes.at(-1) || 0 };
}

function getSwings(candles, lookback = 65) {
  const s = candles.slice(-lookback), highs = new Array(), lows = new Array();
  for (let i = 2; i < s.length - 2; i++) {
    const c = s.at(i), p1 = s.at(i - 1), p2 = s.at(i - 2), n1 = s.at(i + 1), n2 = s.at(i + 2);
    if (c.high > p1.high && c.high > p2.high && c.high >= n1.high && c.high >= n2.high) highs.push(c.high);
    if (c.low < p1.low && c.low < p2.low && c.low <= n1.low && c.low <= n2.low) lows.push(c.low);
  }
  return { highs, lows };
}

export async function fetchLiveMarketPrice(symbolKey = "XAU/USD") {
  const key = normSym(symbolKey);
  const cfg = SYMBOLS_CONFIG[key] || SYMBOLS_CONFIG["XAU/USD"];
  const offset = getSavedOffset(key);
  const candles = await fetchCandles(key, "M5", 10);
  const rawPrice = candles.at(-1) ? candles.at(-1).close : 0;
  const price = Number((rawPrice + offset).toFixed(cfg.decimals));
  return { symbol: key, price, currentPrice: price, rawPrice, offset, timestamp: new Date().toLocaleTimeString("vi-VN") };
}

export async function fetchTechIndicators(symbolKey = "XAU/USD", timeframe = "M15") {
  const key = normSym(symbolKey);
  const cfg = SYMBOLS_CONFIG[key] || SYMBOLS_CONFIG["XAU/USD"];
  const offset = getSavedOffset(key);
  const pair = await Promise.all(new Array(fetchCandles(key, "M15", 80), fetchCandles(key, "H1", 60)));
  const cM15 = pair.at(0), cH1 = pair.at(1);
  const m15 = calcStats(cM15), h1 = calcStats(cH1);
  const livePrice = Number((m15.price + offset).toFixed(cfg.decimals));
  const direction = m15.rsi14 >= 65 ? "SELL" : m15.rsi14 <= 35 ? "BUY" : (h1.ema10 > h1.ema50 ? "BUY" : "SELL");
  const entryCenter = (direction === "SELL" ? Math.max(livePrice, m15.ema10 + m15.atr14 * 0.45) : Math.min(livePrice, m15.ema10 - m15.atr14 * 0.45)) + offset;
  const vnHour = (new Date().getUTCHours() + 7) % 24;
  const spreadBuf = cfg.baseSpread * (vnHour >= 4 && vnHour <= 8 ? 2.5 : 1.2);
  const minDist = Math.max(m15.atr14 * 0.8, cfg.baseSpread * 3);
  const swM15 = getSwings(cM15, 65), swH1 = getSwings(cH1, 48);

  let rawSL = 0, slReason = "";
  if (direction === "SELL") {
    const hM15 = swM15.highs.filter(p => p > entryCenter + minDist).sort((a, b) => a - b);
    const hH1 = swH1.highs.filter(p => p > entryCenter + minDist).sort((a, b) => a - b);
    if (hM15.length) { rawSL = hM15.at(0) + m15.atr14 * 0.35 + spreadBuf; slReason = "Neo đỉnh M15 (" + hM15.at(0).toFixed(cfg.decimals) + ")"; }
    else if (hH1.length) { rawSL = hH1.at(0) + h1.atr14 * 0.25 + spreadBuf; slReason = "Neo đỉnh H1 (" + hH1.at(0).toFixed(cfg.decimals) + ")"; }
    else { rawSL = entryCenter + h1.atr14 * 1.5 + spreadBuf; slReason = "Mở rộng 1.5x ATR H1"; }
    if (cfg.roundStep - (rawSL % cfg.roundStep) < m15.atr14 * 0.4) rawSL += m15.atr14 * 0.45;
  } else {
    const lM15 = swM15.lows.filter(p => p < entryCenter - minDist).sort((a, b) => b - a);
    const lH1 = swH1.lows.filter(p => p < entryCenter - minDist).sort((a, b) => b - a);
    if (lM15.length) { rawSL = lM15.at(0) - m15.atr14 * 0.35 - spreadBuf; slReason = "Neo đáy M15 (" + lM15.at(0).toFixed(cfg.decimals) + ")"; }
    else if (lH1.length) { rawSL = lH1.at(0) - h1.atr14 * 0.25 - spreadBuf; slReason = "Neo đáy H1 (" + lH1.at(0).toFixed(cfg.decimals) + ")"; }
    else { rawSL = entryCenter - h1.atr14 * 1.5 - spreadBuf; slReason = "Mở rộng 1.5x ATR H1"; }
    if (rawSL % cfg.roundStep < m15.atr14 * 0.4) rawSL -= m15.atr14 * 0.45;
  }

  const sl = Number((rawSL + offset).toFixed(cfg.decimals));
  const risk = Math.abs(sl - entryCenter);
  const mult = direction === "SELL" ? -1 : 1;
  return {
    symbol: key, timeframe, price: livePrice, currentPrice: livePrice, direction,
    orderType: direction === "SELL" ? "BÁN LIMIT" : "MUA LIMIT",
    ema10: Number((m15.ema10 + offset).toFixed(cfg.decimals)), ema50: Number((m15.ema50 + offset).toFixed(cfg.decimals)),
    ema10H1: Number((h1.ema10 + offset).toFixed(cfg.decimals)), ema50H1: Number((h1.ema50 + offset).toFixed(cfg.decimals)),
    atr: Number(m15.atr14.toFixed(cfg.decimals)), atrH1: Number(h1.atr14.toFixed(cfg.decimals)), rsi: Number(m15.rsi14.toFixed(1)),
    entryLow: Number((entryCenter - m15.atr14 * 0.18).toFixed(cfg.decimals)), entryHigh: Number((entryCenter + m15.atr14 * 0.18).toFixed(cfg.decimals)),
    sl, stopLoss: sl, slReason, tp1: Number((entryCenter + mult * risk).toFixed(cfg.decimals)),
    tp2: Number((entryCenter + mult * risk * 2).toFixed(cfg.decimals)), tp3: Number((entryCenter + mult * risk * 3).toFixed(cfg.decimals))
  };
}

export async function getAutoDailyNewsVN() {
  if (GEMINI_KEY) {
    try {
      const gUrl = ["https:/", "generativelanguage." + "googleapis.com", "v1beta", "models", "gemini-2.5-flash:generateContent"].join("/") + "?key=" + GEMINI_KEY;
      const res = await fetch(gUrl, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ contents: new Array({ parts: new Array({ text: "Tóm tắt 3 gạch đầu dòng ngắn gọn tin tức vĩ mô ảnh hưởng Vàng, USD, BTC hôm nay bằng tiếng Việt." }) }) }) });
      const data = await res.json();
