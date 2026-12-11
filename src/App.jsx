import { useState, useEffect, useCallback } from 'react';
import { fetchLiveMarketPrice, fetchTechIndicators, getAutoDailyNewsVN, getSavedOffset, saveOffset, getSymbolDecimals } from './priceApi';
import SniperCard from './SniperCard';

function getSessionVN() {
  const h = new Date(new Date().toLocaleString('en-US', { timeZone: 'Asia/Ho_Chi_Minh' })).getHours();
  if (h >= 6 && h < 14) return 'Phiên Á';
  if (h >= 14 && h < 19) return 'Phiên Âu';
  if (h >= 19 && h < 23) return 'Giao phiên Âu-Mỹ';
  return 'Phiên Mỹ';
}

function getTimeVN() {
  return new Date().toLocaleTimeString('vi-VN', { timeZone: 'Asia/Ho_Chi_Minh', hour: '2-digit', minute: '2-digit' });
}

export default function App() {
  const [symbol, setSymbol] = useState('XAUUSD (Vàng)');
  const [price, setPrice] = useState('');
  const [status, setStatus] = useState('');
  const [offset, setOffset] = useState(() => getSavedOffset('XAUUSD (Vàng)'));
  const [tf, setTf] = useState('M15');
  const [session, setSession] = useState(getSessionVN);
  const [winRate, setWinRate] = useState('-- %');
  const [news, setNews] = useState(getAutoDailyNewsVN);
  const [note, setNote] = useState(() => getAutoDailyNewsVN().text);
  const [loading, setLoading] = useState(false);
  const [result, setResult] = useState('');
  const [error, setError] = useState('');

  const loadPrice = useCallback(async (sym) => {
    setStatus('↻ ...');
    try {
      const p = await fetchLiveMarketPrice(sym);
      setPrice(p);
      setStatus(`↻ Live ${getTimeVN()}`);
      return p;
    } catch {
      setStatus('↻ Lỗi mạng');
      return '';
    }
  }, []);

  useEffect(() => {
    setSession(getSessionVN());
    const n = getAutoDailyNewsVN();
    setNews(n);
    setNote(n.text);
    setOffset(getSavedOffset(symbol));
    loadPrice(symbol);
  }, [symbol, loadPrice]);

  const onStepOffset = (dir) => {
    const dec = getSymbolDecimals(symbol);
    let step = 0.0005;
    if (symbol.startsWith('XAUUSD')) step = 0.5;
    else if (symbol.startsWith('USOil') || symbol.startsWith('UKOil') || symbol.startsWith('DXY')) step = 0.1;
    else if (symbol.startsWith('USDJPY')) step = 0.05;

    const delta = dir * step;
    const nextOff = Number((offset + delta).toFixed(dec));
    setOffset(nextOff);
    saveOffset(symbol, nextOff);
    if (price && !isNaN(Number(price))) {
      setPrice((Number(price) + delta).toFixed(dec));
    }
  };

  const onScan = async () => {
    const rawKey = import.meta.env.VITE_GEMINI_API_KEY;
    if (!rawKey) return setError('Thiếu VITE_GEMINI_API_KEY trên Vercel.');
    setLoading(true);
    setError('');
    setWinRate('Đang tính...');

    try {
      const freshPrice = await loadPrice(symbol);
      const cur = freshPrice || price;
      if (!cur) throw new Error('Không lấy được giá trực tiếp từ sàn, thử lại sau vài giây.');

      const tech = await fetchTechIndicators(symbol, tf, session);
      const clock = getTimeVN();
            const prompt = `Chuyên gia Sniper MT5 XM. Mã: ${symbol} | Giá hiện tại: ${cur} | Khung: ${tf} | Giờ VN: ${clock} (${session}) | Tin: ${note} | Kỹ thuật: ${tech}.
QUY TẮC TOÁN HỌC BẮT BUỘC (TUYỆT ĐỐI KHÔNG ĐƯỢC SAI):
- Nếu là lệnh BUY hoặc BUY LIMIT: Bắt buộc SL < ENTRY < TP1 < TP2.
- Nếu là lệnh SELL hoặc SELL LIMIT: Bắt buộc SL > ENTRY > TP1 > TP2.
- Khoảng cách hồi của lệnh LIMIT không được quá xa giá hiện tại ${cur} (M5: cách 2-4 giá; M15: cách 4-8 giá; H1: cách 8-15 giá; H4: cách 15-25 giá). Tuyệt đối không lấy đáy/đỉnh quá xa làm Entry.

CHIẾN LƯỢC VÀO LỆNH:
1. Nếu Heikin Ashi XANH: Nếu RSI chưa chạm ngưỡng quá mua của ${session} thì báo BUY ngay quanh ${cur}; nếu RSI đã chạm quá mua thì báo BUY LIMIT đón hồi nhẹ 4-8 giá. Kèm 1 kèo BUY STOP trên đỉnh cản gần nhất 2-3 giá.
2. Nếu Heikin Ashi ĐỎ: Nếu RSI chưa chạm ngưỡng quá bán của ${session} thì báo SELL ngay quanh ${cur}; nếu RSI đã chạm quá bán thì báo SELL LIMIT đón hồi nhẹ 4-8 giá. Kèm 1 kèo SELL STOP dưới đáy cản gần nhất 2-3 giá.

TRẢ LỜI ĐÚNG 8 DÒNG SAU:
WINRATE: [60-90]% ([Cao/Khả thi])
• LỆNH CHÍNH: [BUY / BUY LIMIT / SELL / SELL LIMIT]
• ENTRY: [Mức giá chuẩn sát ${cur}]
• SL: [Mức cắt lỗ đúng chiều]
• TP1 / TP2: [Chốt lời 1 / 2 đúng chiều]
• KÈO PHÁ VỠ (STOP): [BUY STOP hoặc SELL STOP + SL + TP đúng chiều]
• HỦY LỆNH: [Hủy Limit nếu chạm TP1 hoặc khớp Stop hoặc sau 30p/60p/3h/8h]
• LÝ DO: [Tối đa 16 từ về HA + RSI + SMC]`;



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
      setWinRate(winLine ? winLine.replace(/^WINRATE:\s*/i, '').trim() : 'Đã quét');
      setResult(bodyLines.join('\n'));
    } catch (e) {
      setError(`Lỗi: ${e?.message || String(e)}`);
      setWinRate('-- %');
    } finally {
      setLoading(false);
    }
  };

  return (
    <SniperCard
      symbol={symbol}
      onSymbolChange={(s) => { setSymbol(s); setPrice(''); setWinRate('-- %'); }}
      tf={tf} setTf={setTf} session={session} setSession={setSession}
      price={price} status={status} onRefreshPrice={() => loadPrice(symbol)}
      offset={offset} onStepOffset={onStepOffset}
      winRate={winRate} news={news} note={note} setNote={setNote} onResetNews={() => setNote(getAutoDailyNewsVN().text)}
      loading={loading} onScan={onScan} error={error} result={result}
    />
  );
}
