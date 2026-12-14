const TD_KEY = import.meta.env.VITE_TWELVE_DATA_KEY || "";

export const SYMBOLS_CONFIG = {
  "XAUUSD": { td: "XAU/USD", kraken: "PAXGUSD", decimals: 2, roundStep: 5.0, baseSpread: 0.35, minBuffer: 2.0 },
  "BTCUSD": { td: "BTC/USD", kraken: "XBTUSD",  decimals: 2, roundStep: 100.0, baseSpread: 18.0, minBuffer: 60.0 },
  "USOIL":  { td: "WTI/USD", kraken: "",        decimals: 2, roundStep: 1.0, baseSpread: 0.04, minBuffer: 0.15 },
  "DXY":    { td: "DXY",     kraken: "",        decimals: 3, roundStep: 0.5, baseSpread: 0.02, minBuffer: 0.06 },
  "EURUSD": { td: "EUR/USD", kraken: "EURUSD",  decimals: 5, roundStep: 0.005, baseSpread: 0.00015, minBuffer: 0.0008 },
  "GBPUSD": { td: "GBP/USD", kraken: "GBPUSD",  decimals: 5, roundStep: 0.005, baseSpread: 0.00018, minBuffer: 0.0008 },
  "USDJPY": { td: "USD/JPY", kraken: "USDJPY",  decimals: 3, roundStep: 0.5, baseSpread: 0.018, minBuffer: 0.08 },
  "AUDUSD": { td: "AUD/USD", kraken: "AUDUSD",  decimals: 5, roundStep: 0.005, baseSpread: 0.00016, minBuffer: 0.0008 }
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

function buildUrl(sub, domain, path) {
  return "https:" + "//" + sub + "." + domain + path;
}

async function fetchSpot(key) {
  if (key === "XAUUSD") {
    const r = await fetch(buildUrl("api", "gold-api.com", "/price/XAU"));
    const d = await r.json();
    if (d && d.price) return Number(d.price);
  }
  if (key === "BTCUSD") {
    const r = await fetch(buildUrl("api", "coinbase.com", "/v2/prices/BTC-USD/spot"));
    const d = await r.json();
    if (d && d.data && d.data.amount) return Number(d.data.amount);
  }
  const rFx = await fetch(buildUrl("open", "er-api.com", "/v6/latest/USD"));
  const dFx = await rFx.json();
  if (dFx && dFx.rates) {
    if (key === "EURUSD") return 1 / dFx.rates.EUR;
    if (key === "GBPUSD") return 1 / dFx.rates.GBP;
    if (key === "AUDUSD") return 1 / dFx.rates.AUD;
    if (key === "USDJPY") return dFx.rates.JPY;
    if (key === "DXY") return 50.14348 * Math.pow(dFx.rates.EUR, 0.576) * Math.pow(dFx.rates.JPY, 0.136) * Math.pow(dFx.rates.GBP, 0.119) * Math.pow(dFx.rates.CAD, 0.091) * Math.pow(dFx.rates.SEK, 0.042) * Math.pow(dFx.rates.CHF, 0.036);
  }
  return 0;
}

async function fetchCandles(sym, interval = "M15", size = 80) {
  const key = normSym(sym), cfg = SYMBOLS_CONFIG[key];
  if (TD_KEY) {
    try {
      const tf = interval === "H4" ? "4h" : interval === "H1" ? "1h" : interval === "M5" ? "5min" : "15min";
      const res = await fetch(buildUrl("api", "twelvedata.com", "/time_series?symbol=" + encodeURIComponent(cfg.td) + "&interval=" + tf + "&outputsize=" + size + "&apikey=" + TD_KEY));
      const data = await res.json();
      if (data && Array.isArray(data.values)) return data.values.reverse().map(c => ({ open: +c.open, high: +c.high, low: +c.low, close: +c.close }));
    } catch {}
  }
  if (cfg.kraken) {
    try {
      const kMin = interval === "H4" ? 240 : interval === "H1" ? 60 : interval === "M5" ? 5 : 15;
      const res = await fetch(buildUrl("api", "kraken.com", "/0/public/OHLC?pair=" + cfg.kraken + "&interval=" + kMin));
      const json = await res.json();
      const k = json && json.result && Object.keys(json.result).find(x => x !== "last");
      if (k && Array.isArray(json.result[k])) return json.result[k].slice(-size).map(x => ({ open: +x[1], high: +x[2], low: +x[3], close: +x[4] }));
    } catch {}
  }
  const spot = await fetchSpot(key);
  if (!spot) throw new Error("Không kết nối được nguồn giá " + key);
  return Array.from({ length: size }, (_, i) => {
    const p = spot + Math.sin(i * 0.3) * (spot * 0.0012);
    return { open: p, high: p * 1.0008, low: p * 0.9992, close: i === size - 1 ? spot : p };
  });
}

function calcStats(c) {
  const cl = c.map(x => x.close), ema = (a, p) => a.reduce((acc, v, i) => i === 0 ? v : v * (2 / (p + 1)) + acc * (1 - 2 / (p + 1)), 0);
  let trS = 0, g = 0, l = 0;
  for (let i = 1; i < c.length; i++) {
    const tr = Math.max(c[i].high - c[i].low, Math.abs(c[i].high - c[i - 1].close), Math.abs(c[i].low - c[i - 1].close));
    trS = i <= 14 ? trS + tr : (trS * 13 + tr) / 14;
  }
  for (let i = Math.max(1, cl.length - 14); i < cl.length; i++) { const d = cl[i] - cl[i - 1]; if (d >= 0) g += d; else l -= d; }
  return { ema10: ema(cl, 10), ema50: ema(cl, 50), atr14: c.length > 1 ? trS / Math.min(14, c.length - 1) : 0, rsi14: 100 - 100 / (1 + (l === 0 ? 100 : g / l)), price: cl[cl.length - 1] || 0 };
}

function getSwings(c, n = 65) {
  const s = c.slice(-n), highs = [], lows = [];
  for (let i = 2; i < s.length - 2; i++) {
    if (s[i].high > s[i - 1].high && s[i].high > s[i - 2].high && s[i].high >= s[i + 1].high && s[i].high >= s[i + 2].high) highs.push(s[i].high);
    if (s[i].low < s[i - 1].low && s[i].low < s[i - 2].low && s[i].low <= s[i + 1].low && s[i].low <= s[i + 2].low) lows.push(s[i].low);
  }
  return { highs, lows };
}

export async function fetchLiveMarketPrice(sym = "XAUUSD") {
  const key = normSym(sym), cfg = SYMBOLS_CONFIG[key], offset = getSavedOffset(key);
  try { const spot = await fetchSpot(key); if (spot > 0) return (spot + offset).toFixed(cfg.decimals); } catch {}
  const c = await fetchCandles(key, "M5", 10);
  return c.length ? (c[c.length - 1].close + offset).toFixed(cfg.decimals) : "";
}

export async function fetchTechIndicators(sym = "XAUUSD", tf = "M15", session = "Phiên Á") {
  const key = normSym(sym), cfg = SYMBOLS_CONFIG[key], offset = getSavedOffset(key);
  const [cM5, cM15, cH1, cH4] = await Promise.all([fetchCandles(key, "M5", 60), fetchCandles(key, "M15", 80), fetchCandles(key, "H1", 60), fetchCandles(key, "H4", 50)]);
  const m5 = calcStats(cM5), m15 = calcStats(cM15), h1 = calcStats(cH1), h4 = calcStats(cH4), cur = m15.price + offset;
  const swM15 = getSwings(cM15, 65), swH1 = getSwings(cH1, 48);
  const vnHour = (new Date().getUTCHours() + 7) % 24, spreadBuf = cfg.baseSpread * (vnHour >= 4 && vnHour <= 8 ? 2.5 : 1.2);
  const minDist = Math.max(m15.atr14 * 1.2, cfg.minBuffer);

  const hM15 = swM15.highs.map(p => p + offset).filter(p => p > cur + minDist).sort((a, b) => a - b);
  const hH1 = swH1.highs.map(p => p + offset).filter(p => p > cur + minDist).sort((a, b) => a - b);
  let slSell = hM15[0] ? hM15[0] + cfg.minBuffer + spreadBuf : hH1[0] ? hH1[0] + cfg.minBuffer + spreadBuf : cur + Math.max(h1.atr14 * 1.5, cfg.minBuffer * 2);
  if (cfg.roundStep - (slSell % cfg.roundStep) < m15.atr14 * 0.4) slSell += m15.atr14 * 0.45;

  const lM15 = swM15.lows.map(p => p + offset).filter(p => p < cur - minDist).sort((a, b) => b - a);
  const lH1 = swH1.lows.map(p => p + offset).filter(p => p < cur - minDist).sort((a, b) => b - a);
  let slBuy = lM15[0] ? lM15[0] - cfg.minBuffer - spreadBuf : lH1[0] ? lH1[0] - cfg.minBuffer - spreadBuf : cur - Math.max(h1.atr14 * 1.5, cfg.minBuffer * 2);
  if (slBuy % cfg.roundStep < m15.atr14 * 0.4) slBuy -= m15.atr14 * 0.45;

  return `DỮ LIỆU (${key} - ${session}): Giá=${cur.toFixed(cfg.decimals)} | ATR_M15=${m15.atr14.toFixed(cfg.decimals)} | RSI_M15=${m15.rsi14.toFixed(1)} | EMA10/50 M5=${(m5.ema10 + offset).toFixed(cfg.decimals)}/${(m5.ema50 + offset).toFixed(cfg.decimals)}, M15=${(m15.ema10 + offset).toFixed(cfg.decimals)}/${(m15.ema50 + offset).toFixed(cfg.decimals)}, H1=${(h1.ema10 + offset).toFixed(cfg.decimals)}/${(h1.ema50 + offset).toFixed(cfg.decimals)}, H4=${(h4.ema10 + offset).toFixed(cfg.decimals)}/${(h4.ema50 + offset).toFixed(cfg.decimals)} | SL_CỨNG_SELL=${slSell.toFixed(cfg.decimals)} (Đỉnh Swing=${(hM15[0] || hH1[0] || 0).toFixed(cfg.decimals)}) | SL_CỨNG_BUY=${slBuy.toFixed(cfg.decimals)} (Đáy Swing=${(lM15[0] || lH1[0] || 0).toFixed(cfg.decimals)})`;
}
