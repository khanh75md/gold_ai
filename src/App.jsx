import { useState, useEffect, useCallback, useRef } from 'react';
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
  const [tf, setTf] = useState('M15');
  const [session, setSession] = useState(getSessionVN);
  const [winRate, setWinRate] = useState('-- %');
  const [news, setNews] = useState(getAutoDailyNewsVN);
  const [note, setNote] = useState(() => getAutoDailyNewsVN().text);
  const [loading, setLoading] = useState(false);
  const [result, setResult] = useState('');
  const [error, setError] = useState('');
  const lastRef = useRef(null);

  const loadPrice = useCallback(async (sym) => {
    setStatus('↻ ...');
    try {
      const p = await fetchLiveMarketPrice(sym);
      setPrice(p);
      lastRef.current = Number(p);
      const off = getSavedOffset(sym);
      setStatus(off !== 0 ? `↻ XM (${off > 0 ? '+' : ''}${off})` : `↻ Live ${getTimeVN()}`);
    } catch {
      setStatus('↻ Nhập tay');
    }
  }, []);

  useEffect(() => {
    setSession(getSessionVN());
    const n = getAutoDailyNewsVN();
    setNews(n);
    setNote(n.text);
    lastRef.current = null;
    loadPrice(symbol);
  }, [symbol, loadPrice]);

  const onManualPrice = (val) => {
    setPrice(val);
    const num = Number(val);
    if (lastRef.current !== null && !isNaN(num) && num > 0) {
      const dec = getSymbolDecimals(symbol);
      const base = lastRef.current - getSavedOffset(symbol);
      const off = Number((num - base).toFixed(dec));
      if (Math.abs(off) < base * 0.05) {
        saveOffset(symbol, off);
        setStatus(off !== 0 ? `↻ XM (${off > 0 ? '+' : ''}${off})` : `↻ Live ${getTimeVN()}`);
      }
    }
  };

  const onScan = async () => {
    const rawKey = import.meta.env.VITE_GEMINI_API_KEY;
    if (!rawKey) return setError('Thiếu VITE_GEMINI_API_KEY trên Vercel.');
    setLoading(true);
    setError('');
    setWinRate('Đang tính...');

    try {
         let cur = price;
   setStatus('↻ ...');
   try {
     cur = await fetchLiveMarketPrice(symbol);
           setPrice('');
      setTimeout(() => setPrice(cur), 50);
     lastRef.current = Number(cur);
     const off = getSavedOffset(symbol);
     setStatus(off !== 0 ? `↻ XM (${off > 0 ? '+' : ''}${off})` : `↻ Live ${getTimeVN()}`);
   } catch {
     setStatus('↻ Giá cũ');
   }

      const tech = await fetchTechIndicators(symbol, tf, session);
      const clock = getTimeVN();
      const prompt = `Chuyên gia Sniper MT5 XM. Mã: ${symbol} | Giá: ${cur} | Khung: ${tf} | Giờ VN: ${clock} (${session}) | Tin: ${note} | Kỹ thuật: ${tech}. Quy tắc: Thuận Heikin Ashi + SMC + POC. Nếu HA đổi màu liên tục hoặc RSI nhiễu (46-54) hoặc sắp ra tin trong 30p tới so với ${clock}, báo ĐỨNG NGOÀI (<50%).\nTRẢ LỜI ĐÚNG 6 DÒNG:\nWINRATE: [0-100]% ([Cao/Trung bình/Nhiễu])\n• LỆNH: [BUY/SELL/ĐỨNG NGOÀI]\n• ENTRY: [Vùng giá quanh ${cur}]\n• SL: [Cắt lỗ sau SMC]\n• TP1 / TP2: [Chốt lời 1 / 2]\n• LÝ DO: [Tối đa 16 từ về RSI + HA + SMC/POC + Tin]`;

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
      price={price} onManualPrice={onManualPrice} status={status} onRefreshPrice={() => loadPrice(symbol)}
      winRate={winRate} news={news} note={note} setNote={setNote} onResetNews={() => setNote(getAutoDailyNewsVN().text)}
      loading={loading} onScan={onScan} error={error} result={result}
    />
  );
}
