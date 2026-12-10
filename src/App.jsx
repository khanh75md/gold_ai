import { useState, useEffect, useCallback } from 'react';
import { fetchLiveMarketPrice, getAutoDailyNewsVN } from './priceApi';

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
  const [balance, setBalance] = useState('1000');
  const [risk, setRisk] = useState('1');
  const [dailyNews, setDailyNews] = useState(getAutoDailyNewsVN);
  const [note, setNote] = useState(() => getAutoDailyNewsVN().text);
  const [loading, setLoading] = useState(false);
  const [result, setResult] = useState('');
  const [error, setError] = useState('');

  const refreshPrice = useCallback(async (sym) => {
    setPriceStatus('↻ ...');
    try {
      const p = await fetchLiveMarketPrice(sym);
      setPrice(p);
      setPriceStatus(`↻ Live ${getTimeVN()}`);
    } catch {
      setPriceStatus('↻ Nhập tay');
    }
  }, []);

  useEffect(() => {
    setSession(getAutoSessionVN());
    const newsInfo = getAutoDailyNewsVN();
    setDailyNews(newsInfo);
    setNote(newsInfo.text);
    refreshPrice(symbol);
  }, [symbol, refreshPrice]);

  const addNews = (item) => {
    setNote((prev) => (!prev || prev.startsWith('Không có tin') ? `Tin: ${item}` : prev.includes(item) ? prev : `${prev} | ${item}`));
  };

  const handleAnalyze = async () => {
    const rawKey = import.meta.env.VITE_GEMINI_API_KEY;
    if (!rawKey) return setError('Thiếu VITE_GEMINI_API_KEY trên Vercel.');

    setLoading(true);
    setError('');
    let activePrice = price;
    if (!activePrice) {
      try {
        activePrice = await fetchLiveMarketPrice(symbol);
        setPrice(activePrice);
        setPriceStatus(`↻ Live ${getTimeVN()}`);
      } catch {}
    }

    const riskUsd = ((Number(balance) || 1000) * (Number(risk) || 1)) / 100;
    const clock = getTimeVN();
    const prompt = `Chuyên gia Sniper MT5 sàn XM. Mã: ${symbol} | Giá hiện tại: ${activePrice || 'Tự cập nhật'} | Khung: ${tf} | Giờ VN: ${clock} (${session}) | Vốn: $${balance} (Rủi ro $${riskUsd}) | Tin tức: ${note}. Bám sát giá ${activePrice} để tính Entry, SL, TP1/TP2. Nếu sắp ra tin mạnh trong 30p tới so với ${clock}, cảnh báo ĐỨNG NGOÀI.
TRẢ LỜI ĐÚNG 6 DÒNG NGẮN GỌN CHO ĐIỆN THOẠI:
• MÃ / LỆNH: ${symbol} — [BUY / SELL / ĐỨNG NGOÀI]
• ENTRY: [Vùng giá quanh ${activePrice}]
• SL: [Điểm cắt lỗ]
• TP1 / TP2: [Chốt lời 1 / Chốt lời 2]
• LOT GỢI Ý (XM): [Số lot theo rủi ro $${riskUsd}]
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
          body: JSON.stringify({ contents: [{ parts: [{ text: prompt }] }], generationConfig: { temperature: 0.3, maxOutputTokens: 250 } }),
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
      setResult(out.trim());
    } catch (err) {
      setError(`Lỗi: ${err?.message || String(err)}`);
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
              <select className="form-control" value={symbol} onChange={(e) => { setSymbol(e.target.value); setPrice(''); }}>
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
              <input type="text" className="form-control" placeholder="Đang tải giá..." value={price} onChange={(e) => setPrice(e.target.value)} />
            </div>
            <div className="form-group">
              <label>Vốn ($) / Rủi ro (%)</label>
              <div style={{ display: 'flex', gap: '4px' }}>
                <input type="number" className="form-control" value={balance} onChange={(e) => setBalance(e.target.value)} />
                <input type="number" className="form-control" style={{ width: '58px' }} value={risk} onChange={(e) => setRisk(e.target.value)} />
              </div>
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
            <div className="result-header"><span className="result-title">🎯 {symbol} • {tf} • {session}</span></div>
            <div className="result-content">{result}</div>
          </section>
        )}
      </main>
    </div>
  );
}
