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

export function getSavedOffset(sym = "XAU/USD") {
  try { return parseFloat(localStorage.getItem("sniper_offset_" + normSym(sym))) || 0; } catch (e) { return 0; }
}

export function saveOffset(sym = "XAU/USD", val = 0) {
  try { localStorage.setItem("sniper_offset_" + normSym(sym), String(parseFloat(val) || 0)); } catch (e) {}
}

async function fetchCandles(sym, interval = "15min", size = 80) {
  const key = normSym(sym), cfg = SYMBOLS_CONFIG[key] || SYMBOLS_CONFIG["XAU/USD"];
  if (TD_KEY) {
    try {
      const tf = interval === "H1" ? "1h" : interval === "H4" ? "4h" : interval === "M5" ? "5min" : "15min";
      const res = await fetch(["https:/", "api." + "twelvedata.com", "time_series"].join("/") + "?symbol=" + encodeURIComponent(cfg.td) + "&interval=" + tf + "&outputsize=" + size + "&apikey=" + TD_KEY);
      const data = await res.json();
      if (data && Array.isArray(data.values)) return data.values.reverse().map(c => ({ open: +c.open, high: +c.high, low: +c.low, close: +c.close }));
    } catch (e) {}
  }
  const yTf = interval === "H1" || interval === "H4" ? "60m" : interval === "M5" ? "5m" : "15m";
  const yUrl = ["https:/", "query1.finance." + "yahoo.com", "v8", "finance", "chart", encodeURIComponent(cfg.yahoo)].join("/") + "?interval=" + yTf + "&range=" + (yTf === "60m" ? "1mo" : "5d");
  const res = await fetch(["https:/", "api." + "allorigins.win", "raw"].join("/") + "?url=" + encodeURIComponent(yUrl));
  const json = await res.json();
  const r = json && json.chart && json.chart.result && json.chart.result.at(0);
  if (!r) throw new Error("Lỗi dữ liệu " + key);
  const q = r.indicators.quote.at(0), ts = r.timestamp || new Array(), out = new Array();
  for (let i = 0; i < ts.length; i++) if (q.open.at(i) != null && q.close.at(i) != null) out.push({ open: +q.open.at(i), high: +q.high.at(i), low: +q.low.at(i), close: +q.close.at(i) });
  return out.slice(-size);
}

function calcStats(c) {
  const cl = c.map(x => x.close), ema = (a, p) => a.reduce((acc, v, i) => i === 0 ? v : v * (2 / (p + 1)) + acc * (1 - 2 / (p + 1)), 0);
  let trS = 0, g = 0, l = 0;
  for (let i = 1; i < c.length; i++) {
    const tr = Math.max(c.at(i).high - c.at(i).low, Math.abs(c.at(i).high - c.at(i - 1).close), Math.abs(c.at(i).low - c.at(i - 1).close));
    trS = i <= 14 ? trS + tr : (trS * 13 + tr) / 14;
  }
  for (let i = Math.max(1, cl.length - 14); i < cl.length; i++) { const d = cl.at(i) - cl.at(i - 1); if (d >= 0) g += d; else l -= d; }
  return { ema10: ema(cl, 10), ema50: ema(cl, 50), atr14: c.length > 1 ? trS / Math.min(14, c.length - 1) : 0, rsi14: 100 - 100 / (1 + (l === 0 ? 100 : g / l)), price: cl.at(-1) || 0 };
}

function getSwings(c, n = 65) {
  const s = c.slice(-n), highs = new Array(), lows = new Array();
  for (let i = 2; i < s.length - 2; i++) {
    if (s.at(i).high > s.at(i - 1).high && s.at(i).high > s.at(i - 2).high && s.at(i).high >= s.at(i + 1).high && s.at(i).high >= s.at(i + 2).high) highs.push(s.at(i).high);
    if (s.at(i).low < s.at(i - 1).low && s.at(i).low < s.at(i - 2).low && s.at(i).low <= s.at(i + 1).low && s.at(i).low <= s.at(i + 2).low) lows.push(s.at(i).low);
  }
  return { highs, lows };
}

export async function fetchLiveMarketPrice(sym = "XAU/USD") {
  const key = normSym(sym), cfg = SYMBOLS_CONFIG[key] || SYMBOLS_CONFIG["XAU/USD"], offset = getSavedOffset(key);
  const c = await fetchCandles(key, "M5", 10), rawPrice = c.at(-1) ? c.at(-1).close : 0;
  const price = Number((rawPrice + offset).toFixed(cfg.decimals));
  return { symbol: key, price, currentPrice: price, rawPrice, offset, timestamp: new Date().toLocaleTimeString("vi-VN") };
}

export async function fetchTechIndicators(sym = "XAU/USD", timeframe = "M15") {
  const key = normSym(sym), cfg = SYMBOLS_CONFIG[key] || SYMBOLS_CONFIG["XAU/USD"], offset = getSavedOffset(key);
  const pair = await Promise.all(new Array(fetchCandles(key, "M15", 80), fetchCandles(key, "H1", 60)));
  const m15 = calcStats(pair.at(0)), h1 = calcStats(pair.at(1)), livePrice = Number((m15.price + offset).toFixed(cfg.decimals));
  const direction = m15.rsi14 >= 65 ? "SELL" : m15.rsi14 <= 35 ? "BUY" : (h1.ema10 > h1.ema50 ? "BUY" : "SELL");
  const entryCenter = (direction === "SELL" ? Math.max(livePrice, m15.ema10 + m15.atr14 * 0.45) : Math.min(livePrice, m15.ema10 - m15.atr14 * 0.45)) + offset;
  const vnHour = (new Date().getUTCHours() + 7) % 24, spreadBuf = cfg.baseSpread * (vnHour >= 4 && vnHour <= 8 ? 2.5 : 1.2);
  const minDist = Math.max(m15.atr14 * 0.8, cfg.baseSpread * 3), swM15 = getSwings(pair.at(0), 65), swH1 = getSwings(pair.at(1), 48);
  let rawSL = 0, slReason = "";
  if (direction === "SELL") {
    const hM15 = swM15.highs.filter(p => p > entryCenter + minDist).sort((a, b) => a - b), hH1 = swH1.highs.filter(p => p > entryCenter + minDist).sort((a, b) => a - b);
    if (hM15.length) { rawSL = hM15.at(0) + m15.atr14 * 0.35 + spreadBuf; slReason = "Neo đỉnh M15 (" + hM15.at(0).toFixed(cfg.decimals) + ")"; }
    else if (hH1.length) { rawSL = hH1.at(0) + h1.atr14 * 0.25 + spreadBuf; slReason = "Neo đỉnh H1 (" + hH1.at(0).toFixed(cfg.decimals) + ")"; }
    else { rawSL = entryCenter + h1.atr14 * 1.5 + spreadBuf; slReason = "Mở rộng 1.5x ATR H1"; }
    if (cfg.roundStep - (rawSL % cfg.roundStep) < m15.atr14 * 0.4) rawSL += m15.atr14 * 0.45;
  } else {
    const lM15 = swM15.lows.filter(p => p < entryCenter - minDist).sort((a, b) => b - a), lH1 = swH1.lows.filter(p => p < entryCenter - minDist).sort((a, b) => b - a);
    if (lM15.length) { rawSL = lM15.at(0) - m15.atr14 * 0.35 - spreadBuf; slReason = "Neo đáy M15 (" + lM15.at(0).toFixed(cfg.decimals) + ")"; }
    else if (lH1.length) { rawSL = lH1.at(0) - h1.atr14 * 0.25 - spreadBuf; slReason = "Neo đáy H1 (" + lH1.at(0).toFixed(cfg.decimals) + ")"; }
    else { rawSL = entryCenter - h1.atr14 * 1.5 - spreadBuf; slReason = "Mở rộng 1.5x ATR H1"; }
    if (rawSL % cfg.roundStep < m15.atr14 * 0.4) rawSL -= m15.atr14 * 0.45;
  }
  const sl = Number((rawSL + offset).toFixed(cfg.decimals)), risk = Math.abs(sl - entryCenter), mult = direction === "SELL" ? -1 : 1;
  return {
    symbol: key, timeframe, price: livePrice, currentPrice: livePrice, direction, orderType: direction === "SELL" ? "BÁN LIMIT" : "MUA LIMIT",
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
      const txt = data && data.candidates && data.candidates.at(0) && data.candidates.at(0).content.parts.at(0).text;
      if (txt) return txt.trim();
    } catch (e) {}
  }
  return "• Phiên Á: Thanh khoản Vàng & Tiền tệ ổn định, chú ý giãn spread đầu phiên.\n• Phiên Âu - Mỹ: Theo dõi dữ liệu Lạm phát & Lãi suất FED tác động trực tiếp đến DXY và XAUUSD.";
}
