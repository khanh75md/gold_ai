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
      setPrice(p);
      return p;
    } catch {
      return '';
    }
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
    if (!isNaN(num)) {
      saveOffset(symbol, num);
      loadPrice(symbol);
    }
  };

  const onScan = async () => {
    const rawKey = import.meta.env.VITE_GEMINI_API_KEY;
    if (!rawKey) return setError('Thiếu VITE_GEMINI_API_KEY trên Vercel.');
    setLoading(true);
    setError('');

    try {
      const freshPrice = await loadPrice(symbol);
      const cur = freshPrice || price;
      if (!cur) throw new Error('Chưa lấy được giá trực tiếp từ sàn.');

      const tech = await fetchTechIndicators(symbol, tf, session);
      const clock = getTimeVN();
           const prompt = [
        `Phân tích Sniper MT5 XM. Mã: ${symbol} | Giá hiện tại: ${cur} | Khung: ${tf} | Giờ VN: ${clock} (${session}) | Tin: ${note}.`,
        tech,
        'QUY TẮC TÍNH ENTRY, SL, TP THỰC CHIẾN (BẮT BUỘC):',
        '1. Toán học: BUY/MUA thì SL < ENTRY < TP1 < TP2 < TP3; SELL/BÁN thì SL > ENTRY > TP1 > TP2 > TP3.',
        '2. Khoảng cách SL tối thiểu chống quét râu & spread sàn XM (Lấy giá trị LỚN HƠN giữa 1.2xATR và mức sàn sau):',
        '   - Với XAUUSD (Vàng): M5 tối thiểu 3.0 giá; M15 tối thiểu 4.5 giá; H1 tối thiểu 8.0 giá; H4 tối thiểu 15.0 giá.',
        '   - Với USOil / UKOil (Dầu): M5 tối thiểu 0.25; M15 tối thiểu 0.40; H1 tối thiểu 0.70; H4 tối thiểu 1.20.',
        '   - Với Tiền tệ & DXY: M5 tối thiểu 15 pips; M15 tối thiểu 25 pips; H1 tối thiểu 40 pips.',
        '3. Tính TP chuẩn theo khoảng cách SL vừa xác định: TP1 = 1.2 x khoảng cách SL; TP2 = 2.0 x khoảng cách SL; TP3 = 3.0 x khoảng cách SL.',
        'CHỈ TRẢ VỀ ĐÚNG 1 CHUỖI JSON THUẦN TÚY THEO MẪU SAU:',
        `{"action":"MUA hoặc BÁN hoặc MUA LIMIT hoặc BÁN LIMIT","winRate":82,"entry":"vùng giá sát ${cur}","sl":"mức SL chuẩn","tp1":"mức TP1","tp2":"mức TP2","tp3":"mức TP3","rr":"1 : 2.0","summary":"Kiểu SCALPING (${symbol}): ưu tiên ...","reasons":["${session}: ...","ATR & RSI: ...","Đa khung M5-M15-H1: ...","La bàn H4: GỒNG tới TP2-TP3 hoặc CHỐT TP1 SỚM ..."],"cancel":"Chạm TP1 hoặc sau 30p/60p/3h chưa khớp thì hủy lệnh."}`,
      ].join('\n');

      const host = ['generativelanguage', 'googleapis', 'com'].join('.');
      const models = ['gemini-3.5-flash-lite', 'gemini-3.5-flash', 'gemini-3.0-flash'];
      let out = '';

      for (const m of models) {
        const res = await fetch(`https://${host}/v1beta/models/${m}:generateContent?key=${encodeURIComponent(rawKey.trim())}`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
                  body: JSON.stringify({
            contents: [{ parts: [{ text: prompt }] }],
            generationConfig: {
              temperature: 0.25,
              maxOutputTokens: 800,
              responseMimeType: 'application/json',
            },
          }),

        });
        const jsonRes = await res.json();
        if (res.ok) {
          out = jsonRes.candidates?.[0]?.content?.parts?.[0]?.text || '';
          if (out) break;
        }
      }
      if (!out) throw new Error('Máy chủ AI đang bận, thử lại sau vài giây.');

      const cleanJson = out.replace(/```json|```/gi, '').trim();
      const parsed = JSON.parse(cleanJson);
      setData({ ...parsed, time: clock });
    } catch (e) {
      setError(`Lỗi: ${e?.message || String(e)}`);
    } finally {
      setLoading(false);
    }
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
