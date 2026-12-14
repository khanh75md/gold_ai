const TD_KEY = import.meta.env.VITE_TWELVE_DATA_KEY || "";

export const SYMBOLS_CONFIG = {
  "XAUUSD": { td: "XAU/USD", kraken: "PAXGUSD", decimals: 2, roundStep: 5.0, baseSpread: 0.35, minAtr: 2.80 },
  "BTCUSD": { td: "BTC/USD", kraken: "XBTUSD",  decimals: 2, roundStep: 100.0, baseSpread: 18.0, minAtr: 180.0 },
  "USOIL":  { td: "WTI/USD", kraken: "",        decimals: 2, roundStep: 1.0, baseSpread: 0.04, minAtr: 0.28 },
  "DXY":    { td: "DXY",     kraken: "",        decimals: 3, roundStep: 0.5, baseSpread: 0.02, minAtr: 0.08 },
  "EURUSD": { td: "EUR/USD", kraken: "EURUSD",  decimals: 5, roundStep: 0.005, baseSpread: 0.00015, minAtr: 0.0008 },
  "GBPUSD": { td: "GBP/USD", kraken: "GBPUSD",  decimals: 5, roundStep: 0.005, baseSpread: 0.00018, minAtr: 0.0010 },
  "USDJPY": { td: "USD/JPY", kraken: "USDJPY",  decimals: 3, roundStep: 0.5, baseSpread: 0.018, minAtr: 0.12 },
  "AUDUSD": { td: "AUD/USD", kraken: "AUDUSD",  decimals: 5, roundStep: 0.005, baseSpread: 0.00016, minAtr: 0.0007 }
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

async function fetchFast(url, ms = 2500) {
  const ctrl = new AbortController();
  const id = setTimeout(() => ctrl.abort(), ms);
  try {
    const res = await fetch(url, { signal: ctrl.signal });
    clearTimeout(id);
    return res;
  } catch (e) { clearTimeout(id); throw e; }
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
    const r = await fetchFast(buildUrl("api", "gold-api.com", "/price/XAU"), 2500);
    const d = await r.json();
    if (d && d.price) return Number(d.price);
  }
  if (key === "BTCUSD") {
    const r = await fetchFast(buildUrl("api", "coinbase.com", "/v2/prices/BTC-USD/spot"), 2500);
    const d = await r.json();
    if (d && d.data && d.data.amount) return Number(d.data.amount);
  }
  const rFx = await fetchFast(buildUrl("open", "er-api.com", "/v6/latest/USD"), 2500);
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

async function fetchCandles(sym, interval = "M15", size = 70, fallbackSpot = 0) {
  const key = normSym(sym), cfg = SYMBOLS_CONFIG[key];
  if (cfg.kraken) {
    try {
      const kMin = interval === "H4" ? 240 : interval === "H1" ? 60 : interval === "M5" ? 5 : 15;
      const res = await fetchFast(buildUrl("api", "kraken.com", "/0/public/OHLC?pair=" + cfg.kraken + "&interval=" + kMin), 2500);
      const json = await res.json();
      const k = json && json.result && Object.keys(json.result).find(x => x !== "last");
      if (k && Array.isArray(json.result[k])) return json.result[k].slice(-size).map(x => ({ open: +x[1], high: +x[2], low: +x[3], close: +x[4] }));
    } catch {}
  }
  if (TD_KEY) {
    try {
      const tf = interval === "H4" ? "4h" : interval === "H1" ? "1h" : interval === "M5" ? "5min" : "15min";
      const res = await fetchFast(buildUrl("api", "twelvedata.com", "/time_series?symbol=" + encodeURIComponent(cfg.td) + "&interval=" + tf + "&outputsize=" + size + "&apikey=" + TD_KEY), 2500);
      const data = await res.json();
      if (data && Array.isArray(data.values)) return data.values.reverse().map(c => ({ open: +c.open, high: +c.high, low: +c.low, close: +c.close }));
    } catch {}
  }
  const spot = fallbackSpot || (await fetchSpot(key));
  if (!spot) throw new Error("Không kết nối được nguồn giá " + key);
  return Array.from({ length: size }, (_, i) => {
    const p = spot + Math.sin(i * 0.3) * (spot * 0.0015);
    return { open: p, high: p * 1.001, low: p * 0.999, close: i === size - 1 ? spot : p };
  });
}

function calcStats(c, minAtr = 0) {
  const cl = c.map(x => x.close), ema = (a, p) => a.reduce((acc, v, i) => i === 0 ? v : v * (2 / (p + 1)) + acc * (1 - 2 / (p + 1)), 0);
  let trS = 0, g = 0, l = 0;
  for (let i = 1; i < c.length; i++) {
    const tr = Math.max(c[i].high - c[i].low, Math.abs(c[i].high - c[i - 1].close), Math.abs(c[i].low - c[i - 1].close));
    trS = i <= 14 ? trS + tr : (trS * 13 + tr) / 14;
  }
  for (let i = Math.max(1, cl.length - 14); i < cl.length; i++) { const d = cl[i] - cl[i - 1]; if (d >= 0) g += d; else l -= d; }
  const rawAtr = c.length > 1 ? trS / Math.min(14, c.length - 1) : 0;
  return { ema10: ema(cl, 10), ema50: ema(cl, 50), atr14: Math.max(rawAtr, minAtr), rsi14: 100 - 100 / (1 + (l === 0 ? 100 : g / l)), price: cl[cl.length - 1] || 0 };
}

function getSwings(c, n = 60) {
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
  return "";
}

export async function fetchTechIndicators(sym = "XAUUSD", tf = "M15", session = "Phiên Á", knownPrice = 0) {
  const key = normSym(sym), cfg = SYMBOLS_CONFIG[key], offset = getSavedOffset(key);
  const rawSpot = knownPrice > 0 ? knownPrice - offset : await fetchSpot(key);
  const [cM5, cM15, cH1, cH4] = await Promise.all([
    fetchCandles(key, "M5", 55, rawSpot),
    fetchCandles(key, "M15", 70, rawSpot),
    fetchCandles(key, "H1", 55, rawSpot),
    fetchCandles(key, "H4", 45, rawSpot)
  ]);
  const m5 = calcStats(cM5, cfg.minAtr * 0.6), m15 = calcStats(cM15, cfg.minAtr), h1 = calcStats(cH1, cfg.minAtr * 1.8), h4 = calcStats(cH4, cfg.minAtr * 3.0);
  const spotLive = knownPrice > 0 ? knownPrice : (rawSpot || m15.price) + offset;
  const atr = m15.atr14;

  const vnHour = (new Date().getUTCHours() + 7) % 24, spreadBuf = cfg.baseSpread * (vnHour >= 4 && vnHour <= 8 ? 2.5 : 1.2);
  const minSlDist = atr * 1.6 + spreadBuf;

  const sellEntryLow = spotLive + atr * 0.15, sellEntryHigh = spotLive + atr * 0.45, sellEntryMid = (sellEntryLow + sellEntryHigh) / 2;
  const swM15 = getSwings(cM15, 60), swH1 = getSwings(cH1, 45);
  const hAbove = [...swM15.highs, ...swH1.highs].map(p => p + offset).filter(p => p > sellEntryHigh + atr * 0.6).sort((a, b) => a - b);
  let slSell = hAbove[0] ? Math.max(hAbove[0] + atr * 0.4 + spreadBuf, sellEntryMid + minSlDist) : sellEntryMid + minSlDist;
  if (cfg.roundStep - (slSell % cfg.roundStep) < atr * 0.35) slSell += atr * 0.45;
  const riskSell = slSell - sellEntryMid;

  const buyEntryHigh = spotLive - atr * 0.15, buyEntryLow = spotLive - atr * 0.45, buyEntryMid = (buyEntryLow + buyEntryHigh) / 2;
  const lBelow = [...swM15.lows, ...swH1.lows].map(p => p + offset).filter(p => p < buyEntryLow - atr * 0.6).sort((a, b) => b - a);
  let slBuy = lBelow[0] ? Math.min(lBelow[0] - atr * 0.4 - spreadBuf, buyEntryMid - minSlDist) : buyEntryMid - minSlDist;
  if (slBuy % cfg.roundStep < atr * 0.35) slBuy -= atr * 0.45;
  const riskBuy = buyEntryMid - slBuy;

  const d = cfg.decimals;
  return [
    `DỮ LIỆU ĐA KHUNG (${key} - ${session}): Giá=${spotLive.toFixed(d)} | ATR_M15=${atr.toFixed(d)} | RSI_M5=${m5.rsi14.toFixed(1)}, RSI_M15=${m15.rsi14.toFixed(1)}`,
    `EMA10/50 4 KHUNG: M5=${(m5.ema10 + offset).toFixed(d)}/${(m5.ema50 + offset).toFixed(d)} | M15=${(m15.ema10 + offset).toFixed(d)}/${(m15.ema50 + offset).toFixed(d)} | H1=${(h1.ema10 + offset).toFixed(d)}/${(h1.ema50 + offset).toFixed(d)} | H4=${(h4.ema10 + offset).toFixed(d)}/${(h4.ema50 + offset).toFixed(d)}`,
    `BỘ THÔNG SỐ KÈO BÁN (SELL LIMIT) BẮT BUỘC DÙNG NẾU CHỌN BÁN: Entry="${sellEntryLow.toFixed(d)} - ${sellEntryHigh.toFixed(d)}" | SL="${slSell.toFixed(d)}" (cách Entry ${riskSell.toFixed(d)} giá, trên đỉnh Swing=${(hAbove[0] || slSell).toFixed(d)}) | TP1="${(sellEntryMid - riskSell * 1.2).toFixed(d)}" | TP2="${(sellEntryMid - riskSell * 2.0).toFixed(d)}" | TP3="${(sellEntryMid - riskSell * 3.0).toFixed(d)}"`,
    `BỘ THÔNG SỐ KÈO MUA (MUA LIMIT) BẮT BUỘC DÙNG NẾU CHỌN MUA: Entry="${buyEntryLow.toFixed(d)} - ${buyEntryHigh.toFixed(d)}" | SL="${slBuy.toFixed(d)}" (cách Entry ${riskBuy.toFixed(d)} giá, dưới đáy Swing=${(lBelow[0] || slBuy).toFixed(d)}) | TP1="${(buyEntryMid + riskBuy * 1.2).toFixed(d)}" | TP2="${(buyEntryMid + riskBuy * 2.0).toFixed(d)}" | TP3="${(buyEntryMid + riskBuy * 3.0).toFixed(d)}"`
  ].join("\n");
}
