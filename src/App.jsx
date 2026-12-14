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
        'QUY TẮC TÍNH ENTRY & SL THỰC CHIẾN (TUYỆT ĐỐI KHÔNG CỘNG TRỪ SỐ CHẴN MÁY MÓC):',
        '1. Toán học: BUY/MUA thì SL < ENTRY < TP1 < TP2 < TP3; SELL/BÁN thì SL > ENTRY > TP1 > TP2 > TP3.',
        '2. Vùng ENTRY: Ưu tiên đặt tại vùng FVG (Fair Value Gap) trùng với vùng đệm EMA10 - EMA50 (ghi dạng vùng 2 đầu cách giá hiện tại tối đa 0.8xATR).',
       '3. Điểm Cắt lỗ (SL) an toàn chống quét râu: Đặt núp phía sau Đáy/Đỉnh SMC, vùng FVG hoặc đường EMA50, đồng thời cộng thêm đệm chống quét râu sau cản (XAUUSD +2.0 giá; BTCUSD +60 giá; Dầu +0.15; Tiền tệ +8 pips; DXY +0.06). Khoảng cách từ Entry đến SL bắt buộc nằm trong khoảng 1.5xATR đến 1.8xATR.',
        '4. TP1, TP2, TP3 đặt tại các vùng cản kỹ thuật / số tròn tâm lý theo tỷ lệ 1.2R, 2.0R, 3.0R. Cảnh báo GỒNG TP2 hay CHỐT TP1 SỚM theo khung H4.',
        'CHỈ TRẢ VỀ ĐÚNG 1 CHUỖI JSON THUẦN TÚY THEO MẪU SAU:',
        `{"action":"MUA hoặc BÁN hoặc MUA LIMIT hoặc BÁN LIMIT","winRate":82,"entry":"vùng giá 2 đầu quanh ${cur}","sl":"1 mốc giá SL núp sau cản","tp1":"mốc TP1","tp2":"mốc TP2","tp3":"mốc TP3","rr":"1 : 2.0","summary":"Kiểu SCALPING (${symbol}): ưu tiên ...","reasons":["${session}: ...","ATR & RSI: ...","Đa khung M5-M15-H1: ...","La bàn H4: GỒNG tới TP2-TP3 hoặc CHỐT TP1 SỚM ..."],"cancel":"Chạm TP1 hoặc sau 30p/60p/3h chưa khớp thì hủy lệnh."}`,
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

            let parsed = null;
      const start = out.indexOf('{');
      if (start !== -1) {
        let depth = 0;
        for (let i = start; i < out.length; i++) {
          if (out[i] === '{') depth++;
          else if (out[i] === '}') {
            depth--;
            if (depth === 0) {
              parsed = JSON.parse(out.slice(start, i + 1));
              break;
            }
          }
        }
      }
      if (!parsed) throw new Error('Dữ liệu AI chưa đúng định dạng, vui lòng bấm quét lại.');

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
        cancel: parsed.cancel || 'Chạm TP1 hoặc sau 30p/60p/3h chưa khớp thì hủy lệnh.',
        time: clock,
      });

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
