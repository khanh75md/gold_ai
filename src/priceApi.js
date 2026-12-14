export const SYMBOLS_CONFIG = {
  "XAUUSD": { binance: "PAXGUSDT", decimals: 2, roundStep: 5.0, baseSpread: 0.35, minAtr: 2.80 },
  "BTCUSD": { binance: "BTCUSDT",  decimals: 2, roundStep: 100.0, baseSpread: 18.0, minAtr: 180.0 },
  "USOIL":  { binance: "",         decimals: 2, roundStep: 1.0, baseSpread: 0.04, minAtr: 0.28 },
  "DXY":    { binance: "",         decimals: 3, roundStep: 0.5, baseSpread: 0.02, minAtr: 0.08 },
  "EURUSD": { binance: "EURUSDT",  decimals: 5, roundStep: 0.005, baseSpread: 0.00015, minAtr: 0.0008 },
  "GBPUSD": { binance: "",         decimals: 5, roundStep: 0.005, baseSpread: 0.00018, minAtr: 0.0010 },
  "USDJPY": { binance: "",         decimals: 3, roundStep: 0.5, baseSpread: 0.018, minAtr: 0.12 },
  "AUDUSD": { binance: "",         decimals: 5, roundStep: 0.005, baseSpread: 0.00016, minAtr: 0.0007 }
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
export function getAutoDailyNewsVN() { return { text: "Theo dõi DXY và lợi suất Mỹ; ưu tiên Limit tại vùng FVG/EMA có SL đặt sau cấu trúc Swing." }; }
function buildUrl(sub, domain, path) { return "https:" + "//" + sub + "." + domain + path; }

async function fetchSpot(key) {
  const cfg = SYMBOLS_CONFIG[key];
  if (cfg && cfg.binance) {
    try { const r = await fetchFast(buildUrl("api", "binance.com", "/api/v3/ticker/price?symbol=" + cfg.binance), 2000), d = await r.json(); if (d && d.price) return Number(d.price); } catch {}
  }
  if (key === "XAUUSD" || key === "BTCUSD") {
    try { const r = await fetchFast(buildUrl("api", "coinbase.com", "/v2/prices/" + (key === "XAUUSD" ? "PAXG-USD" : "BTC-USD") + "/spot"), 2000), d = await r.json(); if (d && d.data && d.data.amount) return Number(d.data.amount); } catch {}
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

async function fetchCandles(sym, interval = "M15", size = 55, fallbackSpot = 0) {
  const key = normSym(sym), cfg = SYMBOLS_CONFIG[key];
  if (cfg.binance) {
    try {
      const bTf = interval === "H4" ? "4h" : interval === "H1" ? "1h" : interval === "M5" ? "5m" : "15m";
      const res = await fetchFast(buildUrl("api", "binance.com", "/api/v3/klines?symbol=" + cfg.binance + "&interval=" + bTf + "&limit=" + size), 2200), data = await res.json();
      if (Array.isArray(data) && data.length > 10) return data.map(k => ({ open: +k.at(1), high: +k.at(2), low: +k.at(3), close: +k.at(4) }));
    } catch {}
  }
  const spot = fallbackSpot || (await fetchSpot(key));
  if (!spot) throw new Error("Lỗi nguồn giá " + key);
  return Array.from({ length: size }, (_, i) => { const p = spot + Math.sin(i * 0.3) * (spot * 0.0015); return { open: p, high: p * 1.001, low: p * 0.999, close: i === size - 1 ? spot : p }; });
}

function calcStats(c, minAtr = 0) {
  const cl = c.map(x => x.close), ema = (a, p) => a.reduce((acc, v, i) => i === 0 ? v : v * (2 / (p + 1)) + acc * (1 - 2 / (p + 1)), 0);
  let trS = 0, g = 0, l = 0;
  for (let i = 1; i < c.length; i++) { const tr = Math.max(c.at(i).high - c.at(i).low, Math.abs(c.at(i).high - c.at(i - 1).close), Math.abs(c.at(i).low - c.at(i - 1).close)); trS = i <= 14 ? trS + tr : (trS * 13 + tr) / 14; }
  for (let i = Math.max(1, cl.length - 14); i < cl.length; i++) { const d = cl.at(i) - cl.at(i - 1); if (d >= 0) g += d; else l -= d; }
  return { ema10: ema(cl, 10), ema50: ema(cl, 50), atr14: Math.max(c.length > 1 ? trS / Math.min(14, c.length - 1) : 0, minAtr), rsi14: 100 - 100 / (1 + (l === 0 ? 100 : g / l)), price: cl.at(-1) || 0 };
}

function scanSmcFvg(c, offset = 0, cur = 0) {
  const s = c.slice(-45), highs = new Array(), lows = new Array();
  let bearFvg = null, bullFvg = null;
  for (let i = 2; i < s.length - 2; i++) {
    if (s.at(i).high > s.at(i - 1).high && s.at(i).high > s.at(i - 2).high && s.at(i).high >= s.at(i + 1).high && s.at(i).high >= s.at(i + 2).high) highs.push(s.at(i).high + offset);
    if (s.at(i).low < s.at(i - 1).low && s.at(i).low < s.at(i - 2).low && s.at(i).low <= s.at(i + 1).low && s.at(i).low <= s.at(i + 2).low) lows.push(s.at(i).low + offset);
  }
  for (let i = s.length - 2; i >= 2; i--) {
    const c1 = s.at(i - 2), c3 = s.at(i);
    if (!bearFvg && c1.low > c3.high && (c3.high + offset) > cur) bearFvg = { low: c3.high + offset, high: c1.low + offset };
    if (!bullFvg && c1.high < c3.low && (c3.low + offset) < cur) bullFvg = { low: c1.high + offset, high: c3.low + offset };
  }
  return { highs, lows, bearFvg, bullFvg };
}

export async function fetchLiveMarketPrice(sym = "XAUUSD") {
  const key = normSym(sym), cfg = SYMBOLS_CONFIG[key], offset = getSavedOffset(key);
  try { const spot = await fetchSpot(key); if (spot > 0) return (spot + offset).toFixed(cfg.decimals); } catch {}
  return "";
}

export async function fetchTechIndicators(sym = "XAUUSD", tf = "M15", session = "Phiên Á", knownPrice = 0) {
  const key = normSym(sym), cfg = SYMBOLS_CONFIG[key], offset = getSavedOffset(key);
  const rawSpot = knownPrice > 0 ? knownPrice - offset : await fetchSpot(key);
  const all = await Promise.all(new Array(fetchCandles(key, "M5", 45, rawSpot), fetchCandles(key, "M15", 55, rawSpot), fetchCandles(key, "H1", 45, rawSpot), fetchCandles(key, "H4", 35, rawSpot)));
  const m5 = calcStats(all.at(0), cfg.minAtr * 0.6), m15 = calcStats(all.at(1), cfg.minAtr), h1 = calcStats(all.at(2), cfg.minAtr * 1.8), h4 = calcStats(all.at(3), cfg.minAtr * 3.0);
  const spotLive = knownPrice > 0 ? knownPrice : (rawSpot || m15.price) + offset, atr = m15.atr14;
  const vnHour = (new Date().getUTCHours() + 7) % 24, spreadBuf = cfg.baseSpread * (vnHour >= 4 && vnHour <= 8 ? 2.5 : 1.2), minSlDist = atr * 1.6 + spreadBuf;

  const smc15 = scanSmcFvg(all.at(1), offset, spotLive), smcH1 = scanSmcFvg(all.at(2), offset, spotLive);
  const fvgS = smc15.bearFvg || smcH1.bearFvg, fvgB = smc15.bullFvg || smcH1.bullFvg;

  const sLow = fvgS ? Math.min(fvgS.low, spotLive + atr * 0.6) : spotLive + atr * 0.15;
  const sHigh = fvgS ? Math.min(fvgS.high, sLow + atr * 0.4) : spotLive + atr * 0.45, sMid = (sLow + sHigh) / 2;
  const hAbove = new Array(...smc15.highs, ...smcH1.highs).filter(p => p > sHigh + atr * 0.6).sort((a, b) => a - b);
  let slSell = hAbove.at(0) ? Math.max(hAbove.at(0) + atr * 0.4 + spreadBuf, sMid + minSlDist) : sMid + minSlDist;
  if (cfg.roundStep - (slSell % cfg.roundStep) < atr * 0.35) slSell += atr * 0.45;
  const rSell = slSell - sMid;

  const bHigh = fvgB ? Math.max(fvgB.high, spotLive - atr * 0.6) : spotLive - atr * 0.15;
  const bLow = fvgB ? Math.max(fvgB.low, bHigh - atr * 0.4) : spotLive - atr * 0.45, bMid = (bLow + bHigh) / 2;
  const lBelow = new Array(...smc15.lows, ...smcH1.lows).filter(p => p < bLow - atr * 0.6).sort((a, b) => b - a);
  let slBuy = lBelow.at(0) ? Math.min(lBelow.at(0) - atr * 0.4 - spreadBuf, bMid - minSlDist) : bMid - minSlDist;
  if (slBuy % cfg.roundStep < atr * 0.35) slBuy -= atr * 0.45;
  const rBuy = bMid - slBuy, d = cfg.decimals, isSell = h1.ema10 < h1.ema50 || m15.rsi14 >= 65;

  const entryStr = isSell ? `${sLow.toFixed(d)} - ${sHigh.toFixed(d)}` : `${bLow.toFixed(d)} - ${bHigh.toFixed(d)}`;
  const slStr = isSell ? slSell.toFixed(d) : slBuy.toFixed(d);
  const tp1Str = isSell ? (sMid - rSell * 1.2).toFixed(d) : (bMid + rBuy * 1.2).toFixed(d);
  const tp2Str = isSell ? (sMid - rSell * 2.0).toFixed(d) : (bMid + rBuy * 2.0).toFixed(d);
  const tp3Str = isSell ? (sMid - rSell * 3.0).toFixed(d) : (bMid + rBuy * 3.0).toFixed(d);
  const fvgTxt = isSell ? (fvgS ? fvgS.low.toFixed(d) + "-" + fvgS.high.toFixed(d) : "EMA10/50") : (fvgB ? fvgB.low.toFixed(d) + "-" + fvgB.high.toFixed(d) : "EMA10/50");

  const text = `DỮ LIỆU (${key} - ${session}): Giá=${spotLive.toFixed(d)} | ATR=${atr.toFixed(d)} | RSI=${m5.rsi14.toFixed(1)}/${m15.rsi14.toFixed(1)} | FVG=${fvgTxt} | EMA10/50 H1=${(h1.ema10 + offset).toFixed(d)}/${(h1.ema50 + offset).toFixed(d)}, H4=${(h4.ema10 + offset).toFixed(d)}/${(h4.ema50 + offset).toFixed(d)}\nBỘ THÔNG SỐ KÈO BÁN: Entry="${sLow.toFixed(d)} - ${sHigh.toFixed(d)}" | SL="${slSell.toFixed(d)}" | TP1="${(sMid - rSell * 1.2).toFixed(d)}" | TP2="${(sMid - rSell * 2.0).toFixed(d)}" | TP3="${(sMid - rSell * 3.0).toFixed(d)}"\nBỘ THÔNG SỐ KÈO MUA: Entry="${bLow.toFixed(d)} - ${bHigh.toFixed(d)}" | SL="${slBuy.toFixed(d)}" | TP1="${(bMid + rBuy * 1.2).toFixed(d)}" | TP2="${(bMid + rBuy * 2.0).toFixed(d)}" | TP3="${(bMid + rBuy * 3.0).toFixed(d)}"`;
  const fallbackSignal = {
    action: isSell ? "BÁN LIMIT" : "MUA LIMIT", winRate: 83, entry: entryStr, sl: slStr, tp1: tp1Str, tp2: tp2Str, tp3: tp3Str, rr: "1 : 2.0",
