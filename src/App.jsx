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
QUY TẮC VÀO LỆNH THỰC CHIẾN:
1. Nếu 3 nến Heikin Ashi cùng màu XANH (xu hướng tăng rõ): Ưu tiên ra lệnh BUY (nếu RSI đang cao >68 thì đặt Entry BUY LIMIT chờ hồi nhẹ về vùng hỗ trợ/POC).
2. Nếu 3 nến Heikin Ashi cùng màu ĐỎ (xu hướng giảm rõ): Ưu tiên ra lệnh SELL (nếu RSI thấp <32 thì đặt Entry SELL LIMIT chờ hồi lên kháng cự).
3. Chỉ báo ĐỨNG NGOÀI khi Heikin Ashi đổi màu liên tục (nhiễu) HOẶC sắp ra tin đỏ mạnh trong vòng 20 phút tới so với ${clock}.
4. Với lệnh LIMIT: Phải ghi rõ điều kiện HỦY LỆNH nếu chưa khớp: (a) Giá chạy chạm thẳng TP1 hoặc vượt cản SMC, HOẶC (b) Hết thời gian chờ theo khung (M5: 30p, M15: 60p, H1: 3h, H4: 8h) tính từ ${clock}.

TRẢ LỜI ĐÚNG 7 DÒNG SAU:
WINRATE: [0-100]% ([Cao/Trung bình/Nhiễu])
• LỆNH: [BUY / BUY LIMIT / SELL / SELL LIMIT / ĐỨNG NGOÀI]
• ENTRY: [Vùng giá vào lệnh quanh ${cur}]
• SL: [Cắt lỗ sau đáy/đỉnh gần nhất]
• TP1 / TP2: [Chốt lời 1 / 2]
• HỦY LỆNH: [Nếu chạm TP1 ([giá TP1]) hoặc sau [30p/60p/3h/8h] (lúc [Giờ VN hết hạn]) chưa khớp (ghi "Không áp dụng" nếu vào lệnh trực tiếp)]
• LÝ DO: [Tối đa 16 từ về HA + RSI + SMC/POC]`;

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
