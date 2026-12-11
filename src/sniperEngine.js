import { calculateTechnicalContext } from './indicators';
import { getSavedOffset } from './priceApi';

function getTdInfo(sym) {
  if (sym.startsWith('XAUUSD')) return { td: 'XAU/USD', dec: 2 };
  if (sym.startsWith('EURUSD')) return { td: 'EUR/USD', dec: 5 };
  if (sym.startsWith('GBPUSD')) return { td: 'GBP/USD', dec: 5 };
  if (sym.startsWith('USDJPY')) return { td: 'USD/JPY', dec: 3 };
  return { td: null, dec: 2 };
}

export async function runSniperAnalysis({ symbol, activePrice, tf, session, note, clock }) {
  const rawKey = import.meta.env.VITE_GEMINI_API_KEY;
  if (!rawKey) throw new Error('Thiếu VITE_GEMINI_API_KEY trên Vercel.');

  const cfg = getTdInfo(symbol);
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
          o: Number(c.open) + off, h: Number(c.high) + off,
          l: Number(c.low) + off, c: Number(c.close) + off, v: Number(c.volume) || 1,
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
