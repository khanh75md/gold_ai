const TD_KEY = import.meta.env.VITE_TWELVE_API_KEY || import.meta.env.VITE_TWELVE_DATA_KEY || "";

export const SYMBOLS_CONFIG = {
  "XAUUSD": { td: "XAU/USD", sq: "XAU/USD", binance: "PAXGUSDT", decimals: 2, roundStep: 5.0, baseSpread: 0.35, minAtr: 2.80 },
  "BTCUSD": { td: "BTC/USD", sq: "BTC/USD", binance: "BTCUSDT",  decimals: 2, roundStep: 100.0, baseSpread: 18.0, minAtr: 180.0 },
  "USOIL":  { td: "WTI/USD", sq: "",        binance: "",         decimals: 2, roundStep: 1.0, baseSpread: 0.04, minAtr: 0.28 },
  "DXY":    { td: "DXY",     sq: "",        binance: "",         decimals: 3, roundStep: 0.5, baseSpread: 0.02, minAtr: 0.08 },
  "EURUSD": { td: "EUR/USD", sq: "EUR/USD", binance: "EURUSDT",  decimals: 5, roundStep: 0.005, baseSpread: 0.00015, minAtr: 0.0008 },
  "GBPUSD": { td: "GBP/USD", sq: "GBP/USD", binance: "",         decimals: 5, roundStep: 0.005, baseSpread: 0.00018, minAtr: 0.0010 },
  "USDJPY": { td: "USD/JPY", sq: "USD/JPY", binance: "",         decimals: 3, roundStep: 0.5, baseSpread: 0.018, minAtr: 0.12 },
  "AUDUSD": { td: "AUD/USD", sq: "AUD/USD", binance: "",         decimals: 5, roundStep: 0.005, baseSpread: 0.00016, minAtr: 0.0007 }
};

function normSym(raw) {
  const s = (raw || "XAUUSD").toUpperCase().replace(/[^A-Z]/g, "");
  if (s.includes("XAU") || s.includes("VANG") || s.includes("GOLD")) return "XAUUSD";
  if (s.includes("BTC")) return "BTCUSD";
  if (s.includes("OIL") || s.includes("DAU") || s.includes("WTI")) return "USOIL";
  if (s.includes("DXY")) return "DXY";
  return s.length === 6 ? s : "XAUUSD";
}

async function fetchFast(url, ms = 2500) {
  const ctrl = new AbortController(), id = setTimeout(() => ctrl.abort(), ms);
  try { const r = await fetch(url, { signal: ctrl.signal }); clearTimeout(id); return r; } catch (e) { clearTimeout(id); throw e; }
}

export function getSavedOffset(sym = "XAUUSD") { try { return parseFloat(localStorage.getItem("sniper_offset_" + normSym(sym))) || 0; } catch { return 0; } }
export function saveOffset(sym = "XAUUSD", val = 0) { try { localStorage.setItem("sniper_offset_" + normSym(sym), String(parseFloat(val) || 0)); } catch {} }
export function getAutoDailyNewsVN() { return { text: "Tự động đồng bộ giá Spot MT5; ưu tiên Limit tại vùng VAH/VAL/POC & FVG có SL đặt sau cấu trúc Swing." }; }
function buildUrl(sub, domain, path) { return "https:" + "//" + sub + "." + domain + path; }

async function fetchDirectBrokerSpot(key) {
  const cfg = SYMBOLS_CONFIG[key];
  if (TD_KEY && cfg && cfg.td) {
    try {
      const r = await fetchFast(buildUrl("api", "twelvedata.com", "/price?symbol=" + encodeURIComponent(cfg.td) + "&apikey=" + TD_KEY.trim()), 2000), d = await r.json();
      if (d && d.price) return Number(d.price);
    } catch {}
  }
  if (cfg && cfg.sq) {
    try {
      const r = await fetchFast(buildUrl("forex-data-feed", "swissquote.com", "/public-quotes/bboquotes/instrument/" + cfg.sq), 2200), d = await r.json();
      const p = d?.at(0)?.spreadProfilePrices?.at(0);
      if (p && p.bid && p.ask) return (Number(p.bid) + Number(p.ask)) / 2;
    } catch {}
  }
  if (key === "XAUUSD") {
    try { const r = await fetchFast(buildUrl("api", "gold-api.com", "/price/XAU"), 2000), d = await r.json(); if (d && d.price) return Number(d.price); } catch {}
  }
  if (cfg && cfg.binance) {
    try { const r = await fetchFast(buildUrl("api", "binance.com", "/api/v3/ticker/price?symbol=" + cfg.binance), 2000), d = await r.json(); if (d && d.price) return Number(d.price); } catch {}
  }
  const rFx = await fetchFast(buildUrl("open", "er-api.com", "/v6/latest/USD"), 2500), dFx = await rFx.json();
  if (dFx && dFx.rates) {
    if (key === "EURUSD") return 1 / dFx.rates.EUR;
    if (key === "GBPUSD") return 1 / dFx.rates.GBP;
    if (key === "AUDUSD") return 1 / dFx.rates.AUD;
    if (key === "USDJPY") return dFx.rates.JPY;
    if (key === "DXY") return 50.14348 * Math.pow(dFx.rates.EUR, 0.576) * Math.pow(dFx.rates.JPY, 0.136) * Math.pow(dFx.rates.GBP, 0.119) * Math.pow(dFx.rates.CAD, 0.091) * Math.pow(dFx.rates.SEK, 0.042) * Math.pow(dFx.rates.CHF, 0.036);
  }
  return 0;
}

async function fetchCandles(sym, interval = "M15", size = 60, fallbackSpot = 0) {
  const key = normSym(sym), cfg = SYMBOLS_CONFIG[key];
  if (TD_KEY && cfg.td) {
    try {
      const tf = interval === "H4" ? "4h" : interval === "H1" ? "1h" : interval === "M5" ? "5min" : "15min";
      const res = await fetchFast(buildUrl("api", "twelvedata.com", "/time_series?symbol=" + encodeURIComponent(cfg.td) + "&interval=" + tf + "&outputsize=" + size + "&apikey=" + TD_KEY.trim()), 2200), d = await res.json();
      if (d && Array.isArray(d.values) && d.values.length > 10) return d.values.reverse().map(c => ({ open: +c.open, high: +c.high, low: +c.low, close: +c.close, vol: +c.volume || 1 }));
    } catch {}
  }
  if (cfg.binance) {
    try {
      const bTf = interval === "H4" ? "4h" : interval === "H1" ? "1h" : interval === "M5" ? "5m" : "15m";
      const res = await fetchFast(buildUrl("api", "binance.com", "/api/v3/klines?symbol=" + cfg.binance + "&interval=" + bTf + "&limit=" + size), 2200), data = await res.json();
      if (Array.isArray(data) && data.length > 10) return data.map(k => ({ open: +k.at(1), high: +k.at(2), low: +k.at(3), close: +k.at(4), vol: +k.at(5) || 1 }));
    } catch {}
  }
  const spot = fallbackSpot || (await fetchDirectBrokerSpot(key));
  if (!spot) throw new Error("Lỗi nguồn giá " + key);
  return Array.from({ length: size }, (_, i) => { const p = spot + Math.sin(i * 0.3) * (spot * 0.0015); return { open: p, high: p * 1.001, low: p * 0.999, close: i === size - 1 ? spot : p, vol: 1 }; });
}

function calcVolumeProfile(c, autoDiff = 0, bins = 24) {
  let minP = Infinity, maxP = -Infinity, totVol = 0;
  for (let i = 0; i < c.length; i++) { if (c.at(i).low < minP) minP = c.at(i).low; if (c.at(i).high > maxP) maxP = c.at(i).high; }
  const step = Math.max((maxP - minP) / bins, 0.00001), vols = new Array(bins).fill(0);
  for (let i = 0; i < c.length; i++) {
    const cur = c.at(i), mid = (cur.high + cur.low + cur.close) / 3, v = (cur.vol || 1) * (1 + (cur.high - cur.low) / Math.max(mid * 0.001, 0.0001));
    const idx = Math.min(bins - 1, Math.max(0, Math.floor((mid - minP) / step)));
    vols[idx] += v; totVol += v;
  }
  let pocIdx = 0;
  for (let i = 1; i < bins; i++) if (vols.at(i) > vols.at(pocIdx)) pocIdx = i;
  let vaVol = vols.at(pocIdx), lo = pocIdx, hi = pocIdx;
  while (vaVol < totVol * 0.7 && (lo > 0 || hi < bins - 1)) {
    const vLo = lo > 0 ? vols.at(lo - 1) : -1, vHi = hi < bins - 1 ? vols.at(hi + 1) : -1;
    if (vHi >= vLo) { hi++; vaVol += vHi; } else { lo--; vaVol += vLo; }
  }
  return { poc: minP + (pocIdx + 0.5) * step + autoDiff, val: minP + lo * step + autoDiff, vah: minP + (hi + 1) * step + autoDiff };
}

function calcHaStats(c, minAtr = 0, session = "Phiên Á") {
  const cl = c.map(x => x.close), ema = (a, p) => a.reduce((acc, v, i) => i === 0 ? v : v * (2 / (p + 1)) + acc * (1 - 2 / (p + 1)), 0);
  let trS = 0, g = 0, l = 0, haOpen = (c.at(0).open + c.at(0).close) / 2;
  const haList = new Array();
  for (let i = 0; i < c.length; i++) {
    const cur = c.at(i), haClose = (cur.open + cur.high + cur.low + cur.close) / 4;
    if (i > 0) haOpen = (haOpen + haClose) / 2;
    const haHigh = Math.max(cur.high, haOpen, haClose), haLow = Math.min(cur.low, haOpen, haClose), body = Math.abs(haClose - haOpen), range = Math.max(haHigh - haLow, 0.00001), isGreen = haClose >= haOpen;
    haList.push({ color: isGreen ? "XANH" : "ĐỎ", doji: body / range < 0.25, badWick: isGreen ? (haOpen - haLow) > body * 0.6 : (haHigh - haOpen) > body * 0.6 });
    if (i > 0) { const tr = Math.max(cur.high - cur.low, Math.abs(cur.high - c.at(i - 1).close), Math.abs(cur.low - c.at(i - 1).close)); trS = i <= 14 ? trS + tr : (trS * 13 + tr) / 14; }
  }
  for (let i = Math.max(1, cl.length - 14); i < cl.length; i++) { const d = cl.at(i) - cl.at(i - 1); if (d >= 0) g += d; else l -= d; }
  const rsi14 = 100 - 100 / (1 + (l === 0 ? 100 : g / l)), last3 = haList.slice(-3), last2 = haList.slice(-2), curHa = last3.at(-1), isAuMy = session.includes("Âu") || session.includes("Mỹ");
  const rsiLo = session === "Phiên Á" ? 44 : isAuMy ? 47 : 45, rsiHi = session === "Phiên Á" ? 56 : isAuMy ? 53 : 55;
  const sameColor = isAuMy ? last2.at(0).color === last2.at(1).color : (last3.at(0).color === last3.at(1).color && last3.at(1).color === last3.at(2).color);
  return { ema10: ema(cl, 10), ema50: ema(cl, 50), atr14: Math.max(c.length > 1 ? trS / Math.min(14, c.length - 1) : 0, minAtr), rsi14, price: cl.at(-1) || 0, haTrend: last3.map(x => x.color).join("-"), haChoppy: !sameColor || curHa.doji || curHa.badWick, rsiLo, rsiHi };
}

function scanSmcFvg(c, autoDiff = 0, cur = 0) {
  const s = c.slice(-45), highs = new Array(), lows = new Array();
  let bearFvg = null, bullFvg = null;
  for (let i = 2; i < s.length - 2; i++) {
    if (s.at(i).high > s.at(i - 1).high && s.at(i).high > s.at(i - 2).high && s.at(i).high >= s.at(i + 1).high && s.at(i).high >= s.at(i + 2).high) highs.push(s.at(i).high + autoDiff);
    if (s.at(i).low < s.at(i - 1).low && s.at(i).low < s.at(i - 2).low && s.at(i).low <= s.at(i + 1).low && s.at(i).low <= s.at(i + 2).low) lows.push(s.at(i).low + autoDiff);
  }
  for (let i = s.length - 2; i >= 2; i--) {
    const c1 = s.at(i - 2), c3 = s.at(i);
    if (!bearFvg && c1.low > c3.high && (c3.high + autoDiff) > cur) bearFvg = { low: c3.high + autoDiff, high: c1.low + autoDiff };
    if (!bullFvg && c1.high < c3.low && (c3.low + autoDiff) < cur) bullFvg = { low: c1.high + autoDiff, high: c3.low + autoDiff };
  }
  return { highs, lows, bearFvg, bullFvg };
}

export async function fetchLiveMarketPrice(sym = "XAUUSD") {
  const key = normSym(sym), cfg = SYMBOLS_CONFIG[key], userOff = getSavedOffset(key);
  try { const spot = await fetchDirectBrokerSpot(key); if (spot > 0) return (spot + userOff).toFixed(cfg.decimals); } catch {}
  return "";
}

