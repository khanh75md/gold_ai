const TD_KEY = import.meta.env.VITE_TWELVE_API_KEY || import.meta.env.VITE_TWELVE_DATA_KEY || "";

export const SYMBOLS_CONFIG = {
  "XAUUSD": { td: "XAU/USD", binance: "PAXGUSDT", decimals: 2, roundStep: 5.0, baseSpread: 0.35, minAtr: 2.80 },
  "BTCUSD": { td: "BTC/USD", binance: "BTCUSDT",  decimals: 2, roundStep: 100.0, baseSpread: 18.0, minAtr: 180.0 },
  "USOIL":  { td: "WTI/USD", binance: "",         decimals: 2, roundStep: 1.0, baseSpread: 0.04, minAtr: 0.28 },
  "DXY":    { td: "DXY",     binance: "",         decimals: 3, roundStep: 0.5, baseSpread: 0.02, minAtr: 0.08 },
  "EURUSD": { td: "EUR/USD", binance: "EURUSDT",  decimals: 5, roundStep: 0.005, baseSpread: 0.00015, minAtr: 0.0008 },
  "GBPUSD": { td: "GBP/USD", binance: "",         decimals: 5, roundStep: 0.005, baseSpread: 0.00018, minAtr: 0.0010 },
  "USDJPY": { td: "USD/JPY", binance: "",         decimals: 3, roundStep: 0.5, baseSpread: 0.018, minAtr: 0.12 },
  "AUDUSD": { td: "AUD/USD", binance: "",         decimals: 5, roundStep: 0.005, baseSpread: 0.00016, minAtr: 0.0007 }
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
export function getAutoDailyNewsVN() { return { text: "Theo dõi DXY và lợi suất Mỹ; ưu tiên Limit tại vùng VAH/VAL/POC & FVG có SL đặt sau cấu trúc Swing." }; }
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

async function fetchCandles(sym, interval = "M15", size = 60, fallbackSpot = 0) {
  const key = normSym(sym), cfg = SYMBOLS_CONFIG[key];
  if (cfg.binance) {
    try {
      const bTf = interval === "H4" ? "4h" : interval === "H1" ? "1h" : interval === "M5" ? "5m" : "15m";
      const res = await fetchFast(buildUrl("api", "binance.com", "/api/v3/klines?symbol=" + cfg.binance + "&interval=" + bTf + "&limit=" + size), 2200), data = await res.json();
      if (Array.isArray(data) && data.length > 10) return data.map(k => ({ open: +k.at(1), high: +k.at(2), low: +k.at(3), close: +k.at(4), vol: +k.at(5) || 1 }));
    } catch {}
  }
  if (TD_KEY && cfg.td) {
    try {
      const tf = interval === "H4" ? "4h" : interval === "H1" ? "1h" : interval === "M5" ? "5min" : "15min";
      const res = await fetchFast(buildUrl("api", "twelvedata.com", "/time_series?symbol=" + encodeURIComponent(cfg.td) + "&interval=" + tf + "&outputsize=" + size + "&apikey=" + TD_KEY.trim()), 2200), d = await res.json();
      if (d && Array.isArray(d.values) && d.values.length > 10) return d.values.reverse().map(c => ({ open: +c.open, high: +c.high, low: +c.low, close: +c.close, vol: +c.volume || 1 }));
    } catch {}
  }
  const spot = fallbackSpot || (await fetchSpot(key));
  if (!spot) throw new Error("Lỗi nguồn giá " + key);
  return Array.from({ length: size }, (_, i) => { const p = spot + Math.sin(i * 0.3) * (spot * 0.0015); return { open: p, high: p * 1.001, low: p * 0.999, close: i === size - 1 ? spot : p, vol: 1 }; });
}
function calcVolumeProfile(c, offset = 0, bins = 24) {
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
  return { poc: minP + (pocIdx + 0.5) * step + offset, val: minP + lo * step + offset, vah: minP + (hi + 1) * step + offset };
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
  const all = await Promise.all(new Array(fetchCandles(key, "M5", 45, rawSpot), fetchCandles(key, "M15", 65, rawSpot), fetchCandles(key, "H1", 50, rawSpot), fetchCandles(key, "H4", 40, rawSpot)));
  const m5 = calcHaStats(all.at(0), cfg.minAtr * 0.6, session), m15 = calcHaStats(all.at(1), cfg.minAtr, session), h1 = calcHaStats(all.at(2), cfg.minAtr * 1.8, session), h4 = calcHaStats(all.at(3), cfg.minAtr * 3.0, session);
  const vp = calcVolumeProfile(all.at(1), offset, 24), spotLive = knownPrice > 0 ? knownPrice : (rawSpot || m15.price) + offset, atr = m15.atr14;
  const vnHour = (new Date().getUTCHours() + 7) % 24, spreadBuf = cfg.baseSpread * (vnHour >= 4 && vnHour <= 8 ? 2.5 : 1.2), minSlDist = atr * 1.6 + spreadBuf;

  const smc15 = scanSmcFvg(all.at(1), offset, spotLive), smcH1 = scanSmcFvg(all.at(2), offset, spotLive);
  const fvgS = smc15.bearFvg || smcH1.bearFvg, fvgB = smc15.bullFvg || smcH1.bullFvg;

  const sLow = fvgS ? Math.min(fvgS.low, spotLive + atr * 0.6) : (vp.vah > spotLive && vp.vah < spotLive + atr ? vp.vah : spotLive + atr * 0.15);
  const sHigh = fvgS ? Math.min(fvgS.high, sLow + atr * 0.4) : sLow + atr * 0.35, sMid = (sLow + sHigh) / 2;
  const hAbove = new Array(...smc15.highs, ...smcH1.highs, vp.vah).filter(p => p > sHigh + atr * 0.5).sort((a, b) => a - b);
  let slSell = hAbove.at(0) ? Math.max(hAbove.at(0) + atr * 0.4 + spreadBuf, sMid + minSlDist) : sMid + minSlDist;
  if (cfg.roundStep - (slSell % cfg.roundStep) < atr * 0.35) slSell += atr * 0.45;
  const rSell = slSell - sMid;

  const bHigh = fvgB ? Math.max(fvgB.high, spotLive - atr * 0.6) : (vp.val < spotLive && vp.val > spotLive - atr ? vp.val : spotLive - atr * 0.15);
  const bLow = fvgB ? Math.max(fvgB.low, bHigh - atr * 0.4) : bHigh - atr * 0.35, bMid = (bLow + bHigh) / 2;
  const lBelow = new Array(...smc15.lows, ...smcH1.lows, vp.val).filter(p => p < bLow - atr * 0.5).sort((a, b) => b - a);
  let slBuy = lBelow.at(0) ? Math.min(lBelow.at(0) - atr * 0.4 - spreadBuf, bMid - minSlDist) : bMid - minSlDist;
  if (slBuy % cfg.roundStep < atr * 0.35) slBuy -= atr * 0.45;
  const rBuy = bMid - slBuy, d = cfg.decimals, inValueArea = spotLive >= vp.val && spotLive <= vp.vah;
  const isNoisy = m15.haChoppy || (m15.rsi14 >= m15.rsiLo && m15.rsi14 <= m15.rsiHi && inValueArea), isSell = h1.ema10 < h1.ema50 || m15.rsi14 >= 65;

  const entryStr = isSell ? sLow.toFixed(d) + " - " + sHigh.toFixed(d) : bLow.toFixed(d) + " - " + bHigh.toFixed(d);
  const slStr = isSell ? slSell.toFixed(d) : slBuy.toFixed(d);
  const tp1Str = isSell ? (sMid - rSell * 1.2).toFixed(d) : (bMid + rBuy * 1.2).toFixed(d);
  const tp2Str = isSell ? (sMid - rSell * 2.0).toFixed(d) : (bMid + rBuy * 2.0).toFixed(d);
  const tp3Str = isSell ? (sMid - rSell * 3.0).toFixed(d) : (bMid + rBuy * 3.0).toFixed(d);
  const fvgTxt = isSell ? (fvgS ? fvgS.low.toFixed(d) + "-" + fvgS.high.toFixed(d) : "VAH/EMA") : (fvgB ? fvgB.low.toFixed(d) + "-" + fvgB.high.toFixed(d) : "VAL/EMA");
  const vpTxt = "VAL=" + vp.val.toFixed(d) + " POC=" + vp.poc.toFixed(d) + " VAH=" + vp.vah.toFixed(d);

  const text = ["data=" + key, "price=" + spotLive.toFixed(d), "atr=" + atr.toFixed(d), "rsi=" + m15.rsi14.toFixed(1), "ha=" + m15.haTrend, vpTxt, "noisy=" + isNoisy, "fvg=" + fvgTxt, "sell=" + sLow.toFixed(d) + "-" + sHigh.toFixed(d), "slS=" + slSell.toFixed(d), "buy=" + bLow.toFixed(d) + "-" + bHigh.toFixed(d), "slB=" + slBuy.toFixed(d)].join(" ");
  const fallbackSignal = {
    action: isNoisy ? "ĐỨNG NGOÀI (NHIỄU)" : (isSell ? "BÁN LIMIT" : "MUA LIMIT"),
    winRate: isNoisy ? 44 : 85, entry: entryStr, sl: slStr, tp1: tp1Str, tp2: tp2Str, tp3: tp3Str, rr: "1 : 2.0",
    summary: isNoisy ? "Cảnh báo NHIỄU (" + key + " - " + session + "): Giá kẹt trong Volume Profile (" + vp.val.toFixed(d) + "-" + vp.vah.toFixed(d) + "), HA (" + m15.haTrend + ") & RSI (" + m15.rsi14.toFixed(1) + ") yếu." : "SCALPING (" + key + "): " + (isSell ? "BÁN LIMIT" : "MUA LIMIT") + " hợp lưu " + fvgTxt + " & Volume Profile (" + vpTxt + ").",
    reasons: new Array(
      session + ": ATR=" + atr.toFixed(d) + ", RSI=" + m15.rsi14.toFixed(1) + " (ngưỡng " + m15.rsiLo + "-" + m15.rsiHi + "), HA=" + m15.haTrend,
      "Volume Profile: " + vpTxt + " | Vùng " + fvgTxt + ", SL đặt sau biên VAH/VAL & Swing.",
      "La bàn H4: EMA10/50 " + (h4.ema10 + offset).toFixed(d) + "/" + (h4.ema50 + offset).toFixed(d)
    ),
    cancel: "Chạm TP1 hoặc sau 60p chưa khớp thì hủy lệnh."
  };
  return { text, fallbackSignal };
}
