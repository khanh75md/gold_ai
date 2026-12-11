import { calculateTechnicalContext } from './indicators';

export function getAutoDailyNewsVN() {
  const vnNow = new Date(new Date().toLocaleString('en-US', { timeZone: 'Asia/Ho_Chi_Minh' }));
  const day = vnNow.getDay();
  const date = vnNow.getDate();

  if (day === 0 || day === 6) return { hasNews: false, text: 'Không có tin (Cuối tuần)', list: [] };
  if (day === 1) return { hasNews: false, text: 'Không có tin đỏ mạnh hôm nay', list: [] };
  if (day === 2 && date >= 10 && date <= 16) return { hasNews: true, text: 'Tin mạnh: CPI Mỹ (19:30)', list: ['CPI Mỹ (19:30)'] };
  if (day === 3) return { hasNews: true, text: 'Tin hôm nay: Tồn kho Dầu Mỹ (21:30)', list: ['Tồn kho Dầu (21:30)', 'FED (01:00)'] };
  if (day === 4) return { hasNews: true, text: 'Tin hôm nay: Trợ cấp thất nghiệp Mỹ (19:30)', list: ['Trợ cấp thất nghiệp (19:30)'] };
  if (day === 5) {
    if (date <= 7) return { hasNews: true, text: 'Tin cực mạnh: Non-Farm NFP (19:30)', list: ['Non-Farm NFP (19:30)'] };
    return { hasNews: true, text: 'Tin hôm nay: PMI Mỹ (20:45)', list: ['PMI Mỹ (20:45)'] };
  }
  return { hasNews: false, text: 'Không có tin đỏ mạnh hôm nay', list: [] };
}

export function getSymbolDecimals(sym) {
  if (sym.startsWith('EURUSD') || sym.startsWith('GBPUSD')) return 5;
  if (sym.startsWith('USDJPY')) return 3;
  return 2;
}

export function getSavedOffset(sym) {
  try { return Number(localStorage.getItem(`xm_off_${sym}`)) || 0; } catch { return 0; }
}

export function saveOffset(sym, val) {
  try { localStorage.setItem(`xm_off_${sym}`, String(val)); } catch {}
}

function getCfg(sym) {
  if (sym.startsWith('XAUUSD')) return { td: 'XAU/USD', yahoo: 'XAUUSD=X', dec: 2, sq: 'XAU/USD' };
  if (sym.startsWith('USOil')) return { td: null, yahoo: 'CL=F', dec: 2, sq: null };
  if (sym.startsWith('UKOil')) return { td: null, yahoo: 'BZ=F', dec: 2, sq: null };
  if (sym.startsWith('DXY')) return { td: null, yahoo: 'DX-Y.NYB', dec: 2, sq: null };
  if (sym.startsWith('EURUSD')) return { td: 'EUR/USD', yahoo: 'EURUSD=X', dec: 5, sq: 'EUR/USD' };
  if (sym.startsWith('GBPUSD')) return { td: 'GBP/USD', yahoo: 'GBPUSD=X', dec: 5, sq: 'GBP/USD' };
  return { td: 'USD/JPY', yahoo: 'USDJPY=X', dec: 3, sq: 'USD/JPY' };
}

export async function fetchLiveMarketPrice(sym) {
  const cfg = getCfg(sym);
  const off = getSavedOffset(sym);
  const tdKey = import.meta.env.VITE_TWELVE_API_KEY;
  const proto = 'https://';
  let raw = null;

  if (tdKey && cfg.td) {
    try {
      const h = ['api', 'twelvedata', 'com'].join('.');
      const r = await fetch(`${proto}${h}/price?symbol=${encodeURIComponent(cfg.td)}&apikey=${encodeURIComponent(tdKey.trim())}`, { cache: 'no-store' });
      const d = await r.json();
      if (d?.price && !d?.code) raw = Number(d.price);
    } catch {}
  }
  if (raw === null && cfg.sq) {
    try {
      const h = ['forex-data-feed', 'swissquote', 'com'].join('.');
      const r = await fetch(`${proto}${h}/public-quotes/bboquotes/instrument/${cfg.sq}`, { cache: 'no-store' });
      const d = await r.json();
      const bid = d?.[0]?.spreadProfilePrices?.[0]?.bid;
      if (bid) raw = Number(bid);
    } catch {}
  }
  if (raw === null && cfg.yahoo) {
    const r = await fetch(`/api/price?ticker=${encodeURIComponent(cfg.yahoo)}`, { cache: 'no-store' });
    const d = await r.json();
    if (d?.price) raw = Number(d.price);
  }
  if (raw === null || isNaN(raw)) throw new Error('Lỗi giá');
  return (raw + off).toFixed(cfg.dec);
}

export async function runSniperAnalysis({ symbol, activePrice, tf, session, note, clock }) {
  const rawKey = import.meta.env.VITE_GEMINI_API_KEY;
  if (!rawKey) throw new Error('Thiếu VITE_GEMINI_API_KEY');

  const cfg = getCfg(symbol);
  const off = getSavedOffset(symbol);
  const tdKey = import.meta.env.VITE_TWELVE_API_KEY;
  const mapTf = { M5: '5min', M15: '15min', H1: '1h', H4: '4h' };
  let techData = `Áp dụng ngưỡng RSI động theo ${session}.`;

  if (tdKey && cfg.td) {
    try {
      const h = ['api', 'twelvedata', 'com'].join('.');
      const u = `https://${h}/time_series?symbol=${encodeURIComponent(cfg.td)}&interval=${mapTf[tf] || '15min'}&outputsize=50&apikey=${encodeURIComponent(tdKey.trim())}`;
      const d = await (await fetch(u, { cache: 'no-store' })).json();
      if (d?.values?.length >= 20) {
        const candles = d.values.reverse().map((c) => ({
          o: Number(c.open) + off, h: Number(c.high) + off, l: Number(c.low) + off, c: Number(c.close) + off, v: Number(c.volume) || 1,
        }));
        techData = calculateTechnicalContext(candles, session, cfg.dec);
      }
    } catch {}
  }

  const prompt = [
    `Chuyên gia Sniper MT5 XM. Mã: ${symbol} | Giá: ${activePrice} | Khung: ${tf} | Giờ VN: ${clock} (${session}) | Tin: ${note}.`,
    techData,
    `Quy tắc: Thuận màu Heikin Ashi + SMC + POC. Nếu HA đổi màu liên tục hoặc RSI nhiễu (46-54) hoặc sắp ra tin trong 30p tới so với ${clock}, báo ĐỨNG NGOÀI (<50%).`,
    'TRẢ LỜI ĐÚNG 6 DÒNG:',
    'WINRATE: [0-100]% ([Cao/Trung bình/Nhiễu])',
    '• LỆNH: [BUY/SELL/ĐỨNG NGOÀI]',
    `• ENTRY: [Vùng giá quanh ${activePrice}]`,
    '• SL: [Cắt lỗ sau SMC]',
    '• TP1 / TP2: [Chốt lời 1 / 2]',
    '• LÝ DO: [Tối đa 16 từ về RSI + HA + SMC/POC + Tin]',
  ].join('\n');

  const host = ['generativelanguage', 'googleapis', 'com'].join('.');
  const models = ['gemini-3.5-flash-lite', 'gemini-3.5-flash', 'gemini-3.0-flash'];
  let out = '';

  for (const m of models) {
    const res = await fetch(`https://${host}/v1beta/models/${m}:generateContent?key=${encodeURIComponent(rawKey.trim())}`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ contents: [{ parts: [{ text: prompt }] }], generationConfig: { temperature: 0.25, maxOutputTokens: 240 } }),
    });
    const data = await res.json();
    if (res.ok) {
      out = data.candidates?.[0]?.content?.parts?.[0]?.text || '';
      if (out) break;
    }
  }
  if (!out) throw new Error('Máy chủ AI đang bận, thử lại sau vài giây.');

  const lines = out.trim().split('\n').map((l) => l.trim()).filter(Boolean);
  const winLine = lines.find((l) => l.toUpperCase().startsWith('WINRATE:'));
  const bodyLines = lines.filter((l) => !l.toUpperCase().startsWith('WINRATE:'));
  const winRate = winLine ? winLine.replace(/^WINRATE:\s*/i, '').trim() : 'Đã quét';
  return { winRate, text: bodyLines.join('\n') };
}
