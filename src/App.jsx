import { useState, useEffect, useCallback, useRef } from 'react';
import { fetchLiveMarketPrice, getAutoDailyNewsVN, getSavedOffset, saveOffset, getSymbolDecimals } from './priceApi';

function getAutoSessionVN() {
  const vnTime = new Date(new Date().toLocaleString('en-US', { timeZone: 'Asia/Ho_Chi_Minh' }));
  const h = vnTime.getHours();
  if (h >= 6 && h < 14) return 'Phiên Á';
  if (h >= 14 && h < 19) return 'Phiên Âu';
  if (h >= 19 && h < 23) return 'Giao phiên Âu-Mỹ';
  return 'Phiên Mỹ';
}

function getTimeVN() {
  return new Date().toLocaleTimeString('vi-VN', { timeZone: 'Asia/Ho_Chi_Minh', hour: '2-digit', minute: '2-digit' });
}

const CHIP_CSS = { background: 'rgba(212,175,55,0.12)', border: '1px solid rgba(212,175,55,0.4)', color: '#f3e5ab', borderRadius: '99px', padding: '3px 9px', fontSize: '0.72rem', whiteSpace: 'nowrap', cursor: 'pointer' };

export default function App() {
  const [symbol, setSymbol] = useState('XAUUSD (Vàng)');
  const [price, setPrice] = useState('');
  const [priceStatus, setPriceStatus] = useState('');
  const [tf, setTf] = useState('M15');
  const [session, setSession] = useState(getAutoSessionVN);
  const [winRate, setWinRate] = useState('-- %');
  const [dailyNews, setDailyNews] = useState(getAutoDailyNewsVN);
  const [note, setNote] = useState(() => getAutoDailyNewsVN().text);
  const [loading, setLoading] = useState(false);
  const [result, setResult] = useState('');
  const [error, setError] = useState('');
  const lastFetchedPriceRef = useRef(null);

  const refreshPrice = useCallback(async (sym) => {
    setPriceStatus('↻ ...');
    try {
      const p = await fetchLiveMarketPrice(sym);
      setPrice(p);
      lastFetchedPriceRef.current = Number(p);
      const off = getSavedOffset(sym);
      setPriceStatus(off !== 0 ? `↻ XM (${off > 0 ? '+' : ''}${off})` : `↻ Live ${getTimeVN()}`);
    } catch {
      setPriceStatus('↻ Nhập tay');
    }
  }, []);

  useEffect(() => {
    setSession(getAutoSessionVN());
    const newsInfo = getAutoDailyNewsVN();
    setDailyNews(newsInfo);
    setNote(newsInfo.text);
    lastFetchedPriceRef.current = null;
    refreshPrice(symbol);
  }, [symbol, refreshPrice]);

  const handlePriceManualChange = (newVal) => {
    setPrice(newVal);
    const numNew = Number(newVal);
    if (lastFetchedPriceRef.current !== null && !isNaN(numNew) && numNew > 0) {
      const dec = getSymbolDecimals(symbol);
      const currentOff = getSavedOffset(symbol);
      const rawBase = lastFetchedPriceRef.current - currentOff;
      const newOffset = Number((numNew - rawBase).toFixed(dec));
      if (Math.abs(newOffset) < rawBase * 0.05) {
        saveOffset(symbol, newOffset);
        setPriceStatus(newOffset !== 0 ? `↻ XM (${newOffset > 0 ? '+' : ''}${newOffset})` : `↻ Live ${getTimeVN()}`);
      }
    }
  };

  const addNews = (item) => {
    setNote((prev) => (!prev || prev.startsWith('Không có tin') ? `Tin: ${item}` : prev.includes(item) ? prev : `${prev} | ${item}`));
  };

  const handleAnalyze = async () => {
    const rawKey = import.meta.env.VITE_GEMINI_API_KEY;
    if (!rawKey) return setError('Thiếu VITE_GEMINI_API_KEY trên Vercel.');

    setLoading(true);
    setError('');
    setWinRate('Đang tính...');

    let activePrice = price;
    if (!activePrice) {
      try {
        activePrice = await fetchLiveMarketPrice(symbol);
        setPrice(activePrice);
      } catch {}
    }

    const clock = getTimeVN();
    const prompt = `Chuyên gia Sniper MT5 sàn XM. Mã: ${symbol} | Giá hiện tại: ${activePrice || 'Tự cập nhật'} | Khung: ${tf} | Giờ VN: ${clock} (${session}) | Tin tức: ${note}.
Bám sát giá ${activePrice} để tính Entry, SL, TP1/TP2 và đánh giá xác suất thắng (0-100%). Nếu sắp ra tin mạnh trong 30p tới so với ${clock}, cảnh báo ĐỨNG NGOÀI và hạ tỷ lệ dưới 50%.

TRẢ LỜI ĐÚNG ĐỊNH DẠNG SAU (KHÔNG VIẾT THÊM):
WINRATE: [Con số từ 0-100]% ([Cao / Trung bình / Rủi ro])
• LỆNH: [BUY / SELL / ĐỨNG NGOÀI]
• ENTRY: [Vùng giá quanh ${activePrice}]
• SL: [Điểm cắt lỗ]
• TP1 / TP2: [Chốt lời 1 / Chốt lời 2]
• LÝ DO & TIN TỨC: [Tối đa 15 từ về cản & giờ ra tin]`;

    try {
      const host = ['generativelanguage', 'googleapis', 'com'].join('.');
      const models = ['gemini-3.5-flash-lite', 'gemini-3.5-flash', 'gemini-3.0-flash'];
      let out = '';
      let lastErr = '';

      for (const m of models) {
        const res = await fetch(`https://${host}/v1beta/models/${m}:generateContent?key=${encodeURIComponent(rawKey.trim())}`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ contents: [{ parts: [{ text: prompt }] }], generationConfig: { temperature: 0.3, maxOutputTokens: 220 } }),
        });
        const data = await res.json();
        if (res.ok) {
          out = data.candidates?.[0]?.content?.parts?.[0]?.text || '';
          if (out) break;
        } else {
          lastErr = data.error?.message || `HTTP ${res.status}`;
          if (res.status !== 503 && res.status !== 429) throw new Error(lastErr);
        }
      }

      if (!out) throw new Error(lastErr || 'Google đang bận, thử lại sau vài giây.');

      const lines = out.trim().split('\n').map((l) => l.trim()).filter(Boolean);
      const winLine = lines.find((l) => l.toUpperCase().startsWith('WINRATE:'));
      const bodyLines = lines.filter((l) => !l.toUpperCase().startsWith('WINRATE:'));

      if (winLine) {
        setWinRate(winLine.replace(/^WINRATE:\s*/i, '').trim());
      } else {
        const fallbackMatch = out.match(/(\d{1,3}%)/);
        setWinRate(fallbackMatch ? fallbackMatch[1] : 'Đã quét');
      }
      setResult(bodyLines.join('\n'));
    } catch (err) {
      setError(`Lỗi: ${err?.message || String(err)}`);
      setWinRate('-- %');
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="app-wrapper">
      <header className="header">
        <h1>AI Sniper Pro</h1>
        <span className="version-tag">AUTO {session.toUpperCase()}</span>
      </header>
      <main>
        <section className="card">
          <div className="grid-mobile">
            <div className="form-group">
              <label>Mã giao dịch</label>
              <select className="form-control" value={symbol} onChange={(e) => { setSymbol(e.target.value); setPrice(''); setWinRate('-- %'); }}>
                <option value="XAUUSD (Vàng)">🟡 XAUUSD (Vàng)</option>
                <option value="USOil (Dầu WTI)">🛢️ USOil (Dầu WTI)</option>
                <option value="UKOil (Dầu Brent)">🛢️ UKOil (Dầu Brent)</option>
                <option value="DXY (Chỉ số USD)">💵 DXY (Chỉ số USD)</option>
                <option value="EURUSD">💶 EUR/USD</option>
                <option value="GBPUSD">💷 GBP/USD</option>
                <option value="USDJPY">💴 USD/JPY</option>
              </select>
            </div>
            <div className="form-group">
              <label>Khung / Phiên</label>
              <div style={{ display: 'flex', gap: '4px' }}>
                <select className="form-control" style={{ padding: '8px 4px' }} value={tf} onChange={(e) => setTf(e.target.value)}>
                  <option value="M5">M5</option><option value="M15">M15</option><option value="H1">H1</option><option value="H4">H4</option>
                </select>
                <select className="form-control" style={{ padding: '8px 4px' }} value={session} onChange={(e) => setSession(e.target.value)}>
                  <option value="Phiên Á">Á</option><option value="Phiên Âu">Âu</option><option value="Giao phiên Âu-Mỹ">Âu-Mỹ</option><option value="Phiên Mỹ">Mỹ</option>
                </select>
              </div>
            </div>
            <div className="form-group">
              <div style={{ display: 'flex', justifyContent: 'space-between', marginBottom: '4px' }}>
                <label style={{ marginBottom: 0 }}>Giá trực tiếp</label>
                <span onClick={() => refreshPrice(symbol)} style={{ fontSize: '0.7rem', color: '#d4af37', cursor: 'pointer', fontWeight: 600 }}>{priceStatus}</span>
              </div>
              <input type="text" className="form-control" placeholder="Đang tải giá..." value={price} onChange={(e) => handlePriceManualChange(e.target.value)} />
            </div>
            <div className="form-group">
              <label>Xác suất lệnh (%)</label>
              <input type="text" className="form-control" readOnly value={winRate} style={{ color: '#d4af37', fontWeight: 700, textAlign: 'center', backgroundColor: 'rgba(212, 175, 55, 0.08)' }} />
            </div>
          </div>
          <div className="form-group" style={{ marginBottom: '8px' }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', marginBottom: '4px' }}>
              <label style={{ marginBottom: 0 }}>Lịch tin tức hôm nay (VN)</label>
              <span onClick={() => setNote(getAutoDailyNewsVN().text)} style={{ fontSize: '0.72rem', color: '#d4af37', cursor: 'pointer', fontWeight: 600 }}>Mặc định</span>
            </div>
            {dailyNews.hasNews && dailyNews.list.length > 0 && (
              <div style={{ display: 'flex', gap: '5px', overflowX: 'auto', paddingBottom: '6px', marginBottom: '4px' }}>
                {dailyNews.list.map((item) => (<button key={item} type="button" onClick={() => addNews(item)} style={CHIP_CSS}>+ {item}</button>))}
              </div>
            )}
            <input type="text" className="form-control" value={note} onChange={(e) => setNote(e.target.value)} />
          </div>
          <button className="btn-gold" onClick={handleAnalyze} disabled={loading}>{loading ? `⏳ ĐANG QUÉT ${symbol}...` : `⚡ QUÉT LỆNH ${symbol}`}</button>
          {error && <div className="error-banner">{error}</div>}
        </section>
                {result && (
          <section className="card">
            <div className="result-header">
              <span className="result-title">🎯 {symbol} • {tf} • {session}</span>
            </div>
            <div className="result-content">{result}</div>
          </section>
        )}
      </main>
    </div>
  );
}
