// src/priceApi.js
export const SYMBOLS_CONFIG = {
  "XAUUSD": { td: "XAU/USD", yahoo: "GC=F", decimals: 2, roundStep: 5.0, baseSpread: 0.35, minBuffer: 2.0 },
  "BTCUSD": { td: "BTC/USD", yahoo: "BTC-USD", decimals: 2, roundStep: 100.0, baseSpread: 18.0, minBuffer: 60.0 },
  "USOIL":  { td: "WTI/USD", yahoo: "CL=F", decimals: 2, roundStep: 1.0, baseSpread: 0.04, minBuffer: 0.15 },
  "DXY":    { td: "DXY",     yahoo: "DX-Y.NYB", decimals: 3, roundStep: 0.5, baseSpread: 0.02, minBuffer: 0.06 },
  "EURUSD": { td: "EUR/USD", yahoo: "EURUSD=X", decimals: 5, roundStep: 0.005, baseSpread: 0.00015, minBuffer: 0.0008 },
  "GBPUSD": { td: "GBP/USD", yahoo: "GBPUSD=X", decimals: 5, roundStep: 0.005, baseSpread: 0.00018, minBuffer: 0.0008 },
  "USDJPY": { td: "USD/JPY", yahoo: "JPY=X", decimals: 3, roundStep: 0.5, baseSpread: 0.018, minBuffer: 0.08 },
  "AUDUSD": { td: "AUD/USD", yahoo: "AUDUSD=X", decimals: 5, roundStep: 0.005, baseSpread: 0.00016, minBuffer: 0.0008 }
};

function normSym(raw) {
  const s = (raw || "XAUUSD").toUpperCase().replace(/[^A-Z]/g, "");
  if (s.includes("XAU") || s.includes("VANG") || s.includes("GOLD")) return "XAUUSD";
  if (s.includes("BTC")) return "BTCUSD";
  if (s.includes("OIL") || s.includes("DAU") || s.includes("WTI")) return "USOIL";
  if (s.includes("DXY")) return "DXY";
  if (s.includes("EURUSD")) return "EURUSD";
  if (s.includes("GBPUSD")) return "GBPUSD";
  if (s.includes("USDJPY")) return "USDJPY";
  if (s.includes("AUDUSD")) return "AUDUSD";
  return "XAUUSD";
}

export function getSavedOffset(sym = "XAUUSD") {
  try { return parseFloat(localStorage.getItem("sniper_offset_" + normSym(sym))) || 0; } catch { return 0; }
}

export function saveOffset(sym = "XAUUSD", val = 0) {
  try { localStorage.setItem("sniper_offset_" + normSym(sym), String(parseFloat(val) || 0)); } catch {}
}

export function getAutoDailyNewsVN() {
  return { text: "Theo dõi biến động DXY và lợi suất Mỹ; ưu tiên lệnh Limit tại vùng FVG/EMA có SL đặt sau cấu trúc Swing." };
}

async function fetchCandles(sym, interval = "M15", size = 80) {
  const key = normSym(sym), cfg = SYMBOLS_CONFIG[key];
  const yTf = interval === "H4" || interval === "H1" ? "60m" : interval === "M5" ? "5m" : "15m";
  const tdTf = interval === "H4" ? "4h" : interval === "H1" ? "1h" : interval === "M5" ? "5min" : "15min";
  const range = yTf === "60m" ? "1mo" : "5d";

  const url = `/api/market?symbol=${encodeURIComponent(cfg.yahoo)}&interval=${yTf}&range=${range}&tdSymbol=${encodeURIComponent(cfg.td)}&tdInterval=${tdTf}&size=${size}`;
  const res = await fetch(url);
  if (!res.ok) throw new Error(`Lỗi máy chủ dữ liệu (${res.status}) cho ${key}`);
  const data = await res.json();
  if (!data || !Array.isArray(data.candles) || !data.candles.length) throw new Error("Không có dữ liệu nến " + key);
  return data.candles;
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

export async function fetchLiveMarketPrice(sym = "XAUUSD") {
  const key = normSym(sym), cfg = SYMBOLS_CONFIG[key], offset = getSavedOffset(key);
  const c = await fetchCandles(key, "M5", 10);
  const last = c.at(-1) ? c.at(-1).close : 0;
  return last ? (last + offset).toFixed(cfg.decimals) : "";
}

export async function fetchTechIndicators(sym = "XAUUSD", tf = "M15", session = "Phiên Á") {
  const key = normSym(sym), cfg = SYMBOLS_CONFIG[key], offset = getSavedOffset(key);
  const all = await Promise.all(new Array(fetchCandles(key, "M5", 60), fetchCandles(key, "M15", 80), fetchCandles(key, "H1", 60), fetchCandles(key, "H4", 50)));
  const m5 = calcStats(all.at(0)), m15 = calcStats(all.at(1)), h1 = calcStats(all.at(2)), h4 = calcStats(all.at(3));
  const cur = m15.price + offset, swM15 = getSwings(all.at(1), 65), swH1 = getSwings(all.at(2), 48);
  const vnHour = (new Date().getUTCHours() + 7) % 24, spreadBuf = cfg.baseSpread * (vnHour >= 4 && vnHour <= 8 ? 2.5 : 1.2);
  const minDist = Math.max(m15.atr14 * 1.2, cfg.minBuffer);

  const hM15 = swM15.highs.map(p => p + offset).filter(p => p > cur + minDist).sort((a, b) => a - b);
  const hH1 = swH1.highs.map(p => p + offset).filter(p => p > cur + minDist).sort((a, b) => a - b);
  let hardSlSell = hM15.length ? hM15.at(0) + cfg.minBuffer + spreadBuf : hH1.length ? hH1.at(0) + cfg.minBuffer + spreadBuf : cur + Math.max(h1.atr14 * 1.5, cfg.minBuffer * 2);
  if (cfg.roundStep - (hardSlSell % cfg.roundStep) < m15.atr14 * 0.4) hardSlSell += m15.atr14 * 0.45;

  const lM15 = swM15.lows.map(p => p + offset).filter(p => p < cur - minDist).sort((a, b) => b - a);
  const lH1 = swH1.lows.map(p => p + offset).filter(p => p < cur - minDist).sort((a, b) => b - a);
  let hardSlBuy = lM15.length ? lM15.at(0) - cfg.minBuffer - spreadBuf : lH1.length ? lH1.at(0) - cfg.minBuffer - spreadBuf : cur - Math.max(h1.atr14 * 1.5, cfg.minBuffer * 2);
  if (hardSlBuy % cfg.roundStep < m15.atr14 * 0.4) hardSlBuy -= m15.atr14 * 0.45;

  return [
    `DỮ LIỆU KỸ THUẬT (${key} - ${session}): Giá=${cur.toFixed(cfg.decimals)} | ATR_M15=${m15.atr14.toFixed(cfg.decimals)} | ATR_H1=${h1.atr14.toFixed(cfg.decimals)} | RSI_M15=${m15.rsi14.toFixed(1)}`,
    `EMA10/50: M5(${(m5.ema10 + offset).toFixed(cfg.decimals)}/${(m5.ema50 + offset).toFixed(cfg.decimals)}) M15(${(m15.ema10 + offset).toFixed(cfg.decimals)}/${(m15.ema50 + offset).toFixed(cfg.decimals)}) H1(${(h1.ema10 + offset).toFixed(cfg.decimals)}/${(h1.ema50 + offset).toFixed(cfg.decimals)}) H4(${(h4.ema10 + offset).toFixed(cfg.decimals)}/${(h4.ema50 + offset).toFixed(cfg.decimals)})`,
    `SL SWING CỨNG: Nếu SELL đặt SL=${hardSlSell.toFixed(cfg.decimals)} (trên đỉnh ${hM15.length ? hM15.at(0).toFixed(cfg.decimals) : "H1"}); Nếu BUY đặt SL=${hardSlBuy.toFixed(cfg.decimals)} (dưới đáy ${lM15.length ? lM15.at(0).toFixed(cfg.decimals) : "H1"}).`
  ].join("\n");
}
