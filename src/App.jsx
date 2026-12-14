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
    try {
      const p = await fetchLiveMarketPrice(sym);
      if (p) setPrice(p);
      return p;
    } catch { return ''; }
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
      const tech = await fetchTechIndicators(symbol, tf, session);
      const clock = getTimeVN();

      const prompt = [
        `Phân tích Sniper MT5 XM. Mã: ${symbol} | Giá: ${cur} | Khung: ${tf} | Giờ VN: ${clock} (${session}) | Tin: ${note}.`,
        tech,
        'QUY TẮC BẮT BUỘC:',
        '1. Dựa vào EMA10/50 H1, H4 và RSI_M15 để chọn đúng 1 hướng: BÁN LIMIT hoặc MUA LIMIT.',
        '2. SAO CHÉP NGUYÊN VĂN 100% CÁC CON SỐ Entry, SL, TP1, TP2, TP3 TỪ "BỘ THÔNG SỐ KÈO BÁN" (nếu chọn Bán) HOẶC "BỘ THÔNG SỐ KÈO MUA" (nếu chọn Mua) Ở TRÊN. Tuyệt đối không tự ý thay đổi.',
        '3. Viết ngắn gọn súc tích.',
        `CHỈ TRẢ VỀ JSON: {"action":"BÁN LIMIT hoặc MUA LIMIT","winRate":82,"entry":"sao chép Entry","sl":"sao chép SL","tp1":"sao chép TP1","tp2":"sao chép TP2","tp3":"sao chép TP3","rr":"1 : 2.0","summary":"Kiểu SCALPING (${symbol}): ...","reasons":["${session}: ...","Cấu trúc SL Swing: ...","ATR & RSI: ...","La bàn H4: ..."],"cancel":"Chạm TP1 hoặc sau 60p chưa khớp thì hủy lệnh."}`
      ].join('\n');

      const host = ['generativelanguage', 'googleapis', 'com'].join('.');
      const keyParam = encodeURIComponent(rawKey.trim());
      let candidateModels = ['gemini-2.5-flash', 'gemini-2.0-flash'];
      try {
        const listRes = await fetch(`https://${host}/v1beta/models?key=${keyParam}`);
        const listJson = await listRes.json();
        if (listJson && Array.isArray(listJson.models)) {
          const valid = listJson.models
            .filter(m => Array.isArray(m.supportedGenerationMethods) && m.supportedGenerationMethods.includes('generateContent') && m.name.includes('gemini'))
            .map(m => m.name.replace('models/', ''))
            .sort((a, b) => (b.includes('flash') ? 1 : 0) - (a.includes('flash') ? 1 : 0));
          if (valid.length) candidateModels = valid.slice(0, 3);
        }
      } catch {}

      let out = '', lastErr = '';
      for (const m of candidateModels) {
        try {
          const url = `https://${host}/v1beta/models/${m}:generateContent?key=${keyParam}`;
          const payload = {
            contents: [{ parts: [{ text: prompt }] }],
            generationConfig: {
              temperature: 0.1,
              maxOutputTokens: 2048,
              responseMimeType: 'application/json',
              ...(m.includes('2.5') ? { thinkingConfig: { thinkingBudget: 0 } } : {})
            }
          };
          const res = await fetch(url, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(payload) });
          const jsonRes = await res.json();
          if (res.ok) {
            out = jsonRes.candidates?.[0]?.content?.parts?.[0]?.text || '';
            if (out && out.includes('}')) break;
          } else {
            lastErr = jsonRes?.error?.message || `HTTP ${res.status}`;
          }
        } catch (err) { lastErr = err.message; }
      }

      if (!out) throw new Error(`Lỗi Gemini API: ${lastErr || 'Thử lại sau vài giây.'}`);
      const sIdx = out.indexOf('{'), eIdx = out.lastIndexOf('}');
      if (sIdx === -1 || eIdx === -1 || eIdx <= sIdx) throw new Error('AI trả về thiếu dữ liệu, vui lòng bấm quét lại.');
      const parsed = JSON.parse(out.slice(sIdx, eIdx + 1));

      setData({
        action: parsed.action || 'CHỜ TÍN HIỆU',
        winRate: Number(parsed.winRate) || 75,
        entry: parsed.entry || cur,
        sl: parsed.sl || '---',
        tp1: parsed.tp1 || '---',
        tp2: parsed.tp2 || '---',
        tp3: parsed.tp3 || '---',
        rr: parsed.rr || '1 : 2.0',
        summary: parsed.summary || '',
        reasons: Array.isArray(parsed.reasons) ? parsed.reasons : [String(parsed.reasons || '')],
        cancel: parsed.cancel || 'Chạm TP1 hoặc sau 60p chưa khớp thì hủy lệnh.',
        time: clock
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
