import { useState, useEffect, useCallback } from 'react';
import { fetchLiveMarketPrice, fetchTechIndicators, getAutoDailyNewsVN, getSavedOffset, saveOffset } from './priceApi';
import SniperProUI from './SniperProUI';

function getSessionVN() {
  const h = new Date(new Date().toLocaleString('en-US', { timeZone: 'Asia/Ho_Chi_Minh' })).getHours();
  if (h >= 6 && h < 14) return 'Phiên Á';
  if (h >= 14 && h < 19) return 'Phiên Âu';
  if (h >= 19 && h < 23) return 'Giao phiên Âu-Mỹ';
  return 'Phiên Mỹ';
}

function getTimeVN() {
  return new Date().toLocaleTimeString('vi-VN', { timeZone: 'Asia/Ho_Chi_Minh', hour: '2-digit', minute: '2-digit', second: '2-digit' });
}

export default function App() {
  const [symbol, setSymbol] = useState('XAUUSD (Vàng)');
  const [price, setPrice] = useState('');
  const [offset, setOffset] = useState(() => getSavedOffset('XAUUSD (Vàng)'));
  const [tf, setTf] = useState('M15');
  const [session, setSession] = useState(getSessionVN);
  const [note, setNote] = useState(() => getAutoDailyNewsVN().text);
  const [loading, setLoading] = useState(false);
  const [data, setData] = useState(null);
  const [error, setError] = useState('');

  const loadPrice = useCallback(async (sym) => {
    try { const p = await fetchLiveMarketPrice(sym); if (p) setPrice(p); return p; } catch { return ''; }
  }, []);

  useEffect(() => {
    setSession(getSessionVN());
    setNote(getAutoDailyNewsVN().text);
    setOffset(getSavedOffset(symbol));
    loadPrice(symbol);
  }, [symbol, loadPrice]);

  const onOffsetInput = (val) => {
    const num = Number(val);
    setOffset(val);
    if (!isNaN(num)) { saveOffset(symbol, num); loadPrice(symbol); }
  };

  const onScan = async () => {
    const rawKey = import.meta.env.VITE_GEMINI_API_KEY;
    if (!rawKey) return setError('Thiếu VITE_GEMINI_API_KEY trên Vercel.');
    setLoading(true);
    setError('');
    try {
      const cur = (await loadPrice(symbol)) || price;
      if (!cur) throw new Error('Chưa lấy được giá trực tiếp từ sàn.');
      const techObj = await fetchTechIndicators(symbol, tf, session, Number(cur));
      const techText = typeof techObj === 'string' ? techObj : techObj.text;
      const clock = getTimeVN();

      const prompt = [
        `Phân tích Sniper MT5 XM. Mã: ${symbol} | Giá: ${cur} | Khung: ${tf} | Giờ VN: ${clock} (${session}) | Tin: ${note}.`,
        techText,
        'QUY TẮC: 1. Chọn BÁN LIMIT hoặc MUA LIMIT. 2. SAO CHÉP NGUYÊN VĂN 100% Entry, SL, TP1, TP2, TP3 từ BỘ THÔNG SỐ tương ứng ở trên. 3. Viết ngắn gọn.',
        `CHỈ TRẢ VỀ JSON: {"action":"BÁN LIMIT hoặc MUA LIMIT","winRate":82,"entry":"sao chép Entry","sl":"sao chép SL","tp1":"sao chép TP1","tp2":"sao chép TP2","tp3":"sao chép TP3","rr":"1 : 2.0","summary":"Kiểu SCALPING (${symbol}): ...","reasons":["${session}: ...","Cấu trúc SL Swing: ...","ATR & RSI: ...","La bàn H4: ..."],"cancel":"Chạm TP1 hoặc sau 60p chưa khớp thì hủy lệnh."}`
      ].join('\n');

      const host = ['generativelanguage', 'googleapis', 'com'].join('.');
      const keyParam = encodeURIComponent(rawKey.trim());
      const models = ['gemini-2.5-flash', 'gemini-2.5-flash-lite', 'gemini-2.0-flash'];
      let out = '';

      for (const m of models) {
        try {
          const url = `https://${host}/v1beta/models/${m}:generateContent?key=${keyParam}`;
          const res = await fetch(url, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ contents: [{ parts: [{ text: prompt }] }], generationConfig: { temperature: 0.1, maxOutputTokens: 2048 } }) });
          const jsonRes = await res.json();
          if (res.ok) { out = jsonRes.candidates?.[0]?.content?.parts?.[0]?.text || ''; if (out && out.includes('}')) break; }
        } catch {}
      }

      let parsed = null;
      if (out && out.includes('{') && out.includes('}')) {
        try { parsed = JSON.parse(out.slice(out.indexOf('{'), out.lastIndexOf('}') + 1)); } catch {}
      }
      if (!parsed && techObj && techObj.fallbackSignal) parsed = techObj.fallbackSignal;
      if (!parsed) throw new Error('Máy chủ AI đang bận, thử lại sau vài giây.');

      setData({
        action: parsed.action || 'CHỜ TÍN HIỆU', winRate: Number(parsed.winRate) || 78, entry: parsed.entry || cur,
        sl: parsed.sl || '---', tp1: parsed.tp1 || '---', tp2: parsed.tp2 || '---', tp3: parsed.tp3 || '---',
        rr: parsed.rr || '1 : 2.0', summary: parsed.summary || '',
        reasons: Array.isArray(parsed.reasons) ? parsed.reasons : [String(parsed.reasons || '')],
        cancel: parsed.cancel || 'Chạm TP1 hoặc sau 60p chưa khớp thì hủy lệnh.', time: clock
      });
    } catch (e) { setError(`${e?.message || String(e)}`); }
    finally { setLoading(false); }
  };

  return (
    <SniperProUI
      symbol={symbol} onSymbolChange={(s) => { setSymbol(s); setData(null); }}
      price={price} onRefreshPrice={() => loadPrice(symbol)}
      offset={offset} onOffsetInput={onOffsetInput}
      tf={tf} setTf={setTf} session={session} note={note}
      loading={loading} data={data} error={error} onScan={onScan}
    />
  );
}
