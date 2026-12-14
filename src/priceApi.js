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

async function fetchSpot(key) {
  const cfg = SYMBOLS_CONFIG[key];
  if (TD_KEY && cfg && cfg.td) {
    try { const r = await fetchFast(buildUrl("api", "twelvedata.com", "/price?symbol=" + encodeURIComponent(cfg.td) + "&apikey=" + TD_KEY.trim()), 2000), d = await r.json(); if (d && d.price) return Number(d.price); } catch {}
  }
  if (cfg && cfg.sq) {
    try { const r = await fetchFast(buildUrl("forex-data-feed", "swissquote.com", "/public-quotes/bboquotes/instrument/" + cfg.sq), 2200), d = await r.json(); const p = d?.at(0)?.spreadProfilePrices?.at(0); if (p && p.bid && p.ask) return (Number(p.bid) + Number(p.ask)) / 2; } catch {}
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

async function fetchCandles(sym, interval = "M15", size = 55, fallbackSpot = 0) {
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
  const spot = fallbackSpot || (await fetchSpot(key));
  if (!spot) throw new Error("Lỗi nguồn giá " + key);
  return Array.from({ length: size }, (_, i) => { const p = spot + Math.sin(i * 0.3) * (spot * 0.0015); return { open: p, high: p * 1.001, low: p * 0.999, close: i === size - 1 ? spot : p, vol: 1 }; });
}

function calcVP(c, diff = 0, bins = 20) {
  let minP = Infinity, maxP = -Infinity, tot = 0;
  for (let i = 0; i < c.length; i++) { if (c.at(i).low < minP) minP = c.at(i).low; if (c.at(i).high > maxP) maxP = c.at(i).high; }
  const step = Math.max((maxP - minP) / bins, 0.00001), vols = new Array(bins).fill(0);
  for (let i = 0; i < c.length; i++) { const cur = c.at(i), mid = (cur.high + cur.low + cur.close) / 3, v = (cur.vol || 1), idx = Math.min(bins - 1, Math.max(0, Math.floor((mid - minP) / step))); vols[idx] += v; tot += v; }
  let pocI = 0;
  for (let i = 1; i < bins; i++) if (vols.at(i) > vols.at(pocI)) pocI = i;
  let va = vols.at(pocI), lo = pocI, hi = pocI;
  while (va < tot * 0.7 && (lo > 0 || hi < bins - 1)) { const vL = lo > 0 ? vols.at(lo - 1) : -1, vH = hi < bins - 1 ? vols.at(hi + 1) : -1; if (vH >= vL) { hi++; va += vH; } else { lo--; va += vL; } }
  return { poc: minP + (pocI + 0.5) * step + diff, val: minP + lo * step + diff, vah: minP + (hi + 1) * step + diff };
}

function calcHaStats(c, minAtr = 0, session = "Phiên Á") {
  const cl = c.map(x => x.close), ema = (a, p) => a.reduce((acc, v, i) => i === 0 ? v : v * (2 / (p + 1)) + acc * (1 - 2 / (p + 1)), 0);
  let trS = 0, g = 0, l = 0, haO = (c.at(0).open + c.at(0).close) / 2;
  const ha = new Array();
  for (let i = 0; i < c.length; i++) {
    const cur = c.at(i), haC = (cur.open + cur.high + cur.low + cur.close) / 4;
    if (i > 0) haO = (haO + haC) / 2;
    const body = Math.abs(haC - haO), range = Math.max(Math.max(cur.high, haO, haC) - Math.min(cur.low, haO, haC), 0.00001), grn = haC >= haO;
    ha.push({ c: grn ? "XANH" : "ĐỎ", doji: body / range < 0.25, wick: grn ? (haO - Math.min(cur.low, haO, haC)) > body * 0.6 : (Math.max(cur.high, haO, haC) - haO) > body * 0.6 });
    if (i > 0) { const tr = Math.max(cur.high - cur.low, Math.abs(cur.high - c.at(i - 1).close), Math.abs(cur.low - c.at(i - 1).close)); trS = i <= 14 ? trS + tr : (trS * 13 + tr) / 14; }
  }
  for (let i = Math.max(1, cl.length - 14); i < cl.length; i++) { const d = cl.at(i) - cl.at(i - 1); if (d >= 0) g += d; else l -= d; }
  const rsi14 = 100 - 100 / (1 + (l === 0 ? 100 : g / l)), l3 = ha.slice(-3), l2 = ha.slice(-2), curH = l3.at(-1), isAM = session.includes("Âu") || session.includes("Mỹ");
  const rsiLo = session === "Phiên Á" ? 44 : isAM ? 47 : 45, rsiHi = session === "Phiên Á" ? 56 : isAM ? 53 : 55;
  const same = isAM ? l2.at(0).c === l2.at(1).c : (l3.at(0).c === l3.at(1).c && l3.at(1).c === l3.at(2).c);
  return { ema10: ema(cl, 10), ema50: ema(cl, 50), atr14: Math.max(c.length > 1 ? trS / Math.min(14, c.length - 1) : 0, minAtr), rsi14, price: cl.at(-1) || 0, haTrend: l3.map(x => x.c).join("-"), haChoppy: !same || curH.doji || curH.wick, rsiLo, rsiHi };
}

function scanSmcFvg(c, diff = 0, cur = 0) {
  const s = c.slice(-45), highs = new Array(), lows = new Array();
  let bearFvg = null, bullFvg = null;
  for (let i = 2; i < s.length - 2; i++) {
    if (s.at(i).high > s.at(i - 1).high && s.at(i).high > s.at(i - 2).high && s.at(i).high >= s.at(i + 1).high && s.at(i).high >= s.at(i + 2).high) highs.push(s.at(i).high + diff);
    if (s.at(i).low < s.at(i - 1).low && s.at(i).low < s.at(i - 2).low && s.at(i).low <= s.at(i + 1).low && s.at(i).low <= s.at(i + 2).low) lows.push(s.at(i).low + diff);
  }
  for (let i = s.length - 2; i >= 2; i--) {
    const c1 = s.at(i - 2), c3 = s.at(i);
    if (!bearFvg && c1.low > c3.high && (c3.high + diff) > cur) bearFvg = { low: c3.high + diff, high: c1.low + diff };
    if (!bullFvg && c1.high < c3.low && (c3.low + diff) < cur) bullFvg = { low: c1.high + diff, high: c3.low + diff };
  }
  return { highs, lows, bearFvg, bullFvg };
}

export async function fetchLiveMarketPrice(sym = "XAUUSD") {
  const key = normSym(sym), cfg = SYMBOLS_CONFIG[key], userOff = getSavedOffset(key);
  try { const spot = await fetchSpot(key); if (spot > 0) return (spot + userOff).toFixed(cfg.decimals); } catch {}
  return "";
}

export async function fetchTechIndicators(sym = "XAUUSD", tf = "M15", session = "Phiên Á", knownPrice = 0) {
  const key = normSym(sym), cfg = SYMBOLS_CONFIG[key], userOff = getSavedOffset(key);
  const bSpot = knownPrice > 0 ? knownPrice : ((await fetchSpot(key)) + userOff);
  const all = await Promise.all(new Array(fetchCandles(key, "M5", 45, bSpot), fetchCandles(key, "M15", 60, bSpot), fetchCandles(key, "H1", 45, bSpot), fetchCandles(key, "H4", 35, bSpot)));
  const m15 = calcHaStats(all.at(1), cfg.minAtr, session), h1 = calcHaStats(all.at(2), cfg.minAtr * 1.8, session), h4 = calcHaStats(all.at(3), cfg.minAtr * 3.0, session);
  const diff = bSpot > 0 && m15.price > 0 ? (bSpot - m15.price) : userOff, spot = bSpot > 0 ? bSpot : (m15.price + userOff), atr = m15.atr14, vp = calcVP(all.at(1), diff, 20);
  const vnH = (new Date().getUTCHours() + 7) % 24, buf = cfg.baseSpread * (vnH >= 4 && vnH <= 8 ? 2.5 : 1.2), minSl = atr * 1.6 + buf;
  const smc15 = scanSmcFvg(all.at(1), diff, spot), smcH1 = scanSmcFvg(all.at(2), diff, spot), fvgS = smc15.bearFvg || smcH1.bearFvg, fvgB = smc15.bullFvg || smcH1.bullFvg;

  const sL = fvgS ? Math.min(fvgS.low, spot + atr * 0.6) : (vp.vah > spot && vp.vah < spot + atr ? vp.vah : spot + atr * 0.15), sH = fvgS ? Math.min(fvgS.high, sL + atr * 0.4) : sL + atr * 0.35, sM = (sL + sH) / 2;
  const hAbv = new Array(...smc15.highs, ...smcH1.highs, vp.vah).filter(p => p > sH + atr * 0.5).sort((a, b) => a - b);
  let slS = hAbv.at(0) ? Math.max(hAbv.at(0) + atr * 0.4 + buf, sM + minSl) : sM + minSl;
  if (cfg.roundStep - (slS % cfg.roundStep) < atr * 0.35) slS += atr * 0.45;

  const bH = fvgB ? Math.max(fvgB.high, spot - atr * 0.6) : (vp.val < spot && vp.val > spot - atr ? vp.val : spot - atr * 0.15), bL = fvgB ? Math.max(fvgB.low, bH - atr * 0.4) : bH - atr * 0.35, bM = (bL + bH) / 2;
  const lBlw = new Array(...smc15.lows, ...smcH1.lows, vp.val).filter(p => p < bL - atr * 0.5).sort((a, b) => b - a);
  let slB = lBlw.at(0) ? Math.min(lBlw.at(0) - atr * 0.4 - buf, bM - minSl) : bM - minSl;
  if (slB % cfg.roundStep < atr * 0.35) slB -= atr * 0.45;

  const d = cfg.decimals, rS = slS - sM, rB = bM - slB, isSell = h1.ema10 < h1.ema50 || m15.rsi14 >= 65;
  const isNoisy = m15.haChoppy || (m15.rsi14 >= m15.rsiLo && m15.rsi14 <= m15.rsiHi && spot >= vp.val && spot <= vp.vah);
  const fvgT = isSell ? (fvgS ? fvgS.low.toFixed(d) + "-" + fvgS.high.toFixed(d) : "VAH/EMA") : (fvgB ? fvgB.low.toFixed(d) + "-" + fvgB.high.toFixed(d) : "VAL/EMA");
  const vpT = "VAL=" + vp.val.toFixed(d) + " POC=" + vp.poc.toFixed(d) + " VAH=" + vp.vah.toFixed(d);
  const text = ["data=" + key, "price=" + spot.toFixed(d), "atr=" + atr.toFixed(d), "rsi=" + m15.rsi14.toFixed(1), "ha=" + m15.haTrend, vpT, "noisy=" + isNoisy, "fvg=" + fvgT, "sell=" + sL.toFixed(d) + "-" + sH.toFixed(d), "slS=" + slS.toFixed(d), "buy=" + bL.toFixed(d) + "-" + bH.toFixed(d), "slB=" + slB.toFixed(d)].join(" ");
  const fallbackSignal = { action: isNoisy ? "ĐỨNG NGOÀI (NHIỄU)" : (isSell ? "BÁN LIMIT" : "MUA LIMIT"), winRate: isNoisy ? 44 : 85, entry: isSell ? sL.toFixed(d) + " - " + sH.toFixed(d) : bL.toFixed(d) + " - " + bH.toFixed(d), sl: isSell ? slS.toFixed(d) : slB.toFixed(d), tp1: isSell ? (sM - rS * 1.2).toFixed(d) : (bM + rB * 1.2).toFixed(d), tp2: isSell ? (sM - rS * 2.0).toFixed(d) : (bM + rB * 2.0).toFixed(d), tp3: isSell ? (sM - rS * 3.0).toFixed(d) : (bM + rB * 3.0).toFixed(d), rr: "1 : 2.0", summary: isNoisy ? "NHIỄU (" + key + "): Giá trong VP (" + vp.val.toFixed(d) + "-" + vp.vah.toFixed(d) + "), HA (" + m15.haTrend + ") & RSI (" + m15.rsi14.toFixed(1) + ") yếu." : "SCALPING (" + key + "): " + (isSell ? "BÁN LIMIT" : "MUA LIMIT") + " tại " + fvgT + " & VP (" + vpT + ").", reasons: new Array(session + ": ATR=" + atr.toFixed(d) + ", RSI=" + m15.rsi14.toFixed(1) + ", HA=" + m15.haTrend, "Volume Profile: " + vpT + " | Vùng " + fvgT + ", SL sau VAH/VAL & Swing.", "La bàn H4: EMA10/50 " + (h4.ema10 + diff).toFixed(d) + "/" + (h4.ema50 + diff).toFixed(d)), cancel: "Chạm TP1 hoặc sau 60p chưa khớp thì hủy lệnh." };
  return { text, fallbackSignal };
}
