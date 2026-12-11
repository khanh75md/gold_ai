import { useState, useEffect, useCallback, useRef } from 'react';
import { fetchLiveMarketPrice, fetchTechIndicators, getAutoDailyNewsVN, getSavedOffset, saveOffset, getSymbolDecimals } from './priceApi';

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

const CHIP = { background: 'rgba(212,175,55,0.12)', border: '1px solid rgba(212,175,55,0.4)', color: '#f3e5ab', borderRadius: '99px', padding: '3px 9px', fontSize: '0.72rem', whiteSpace: 'nowrap', cursor: 'pointer' };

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
      if (!cur) {
        try { cur = await fetchLiveMarketPrice(symbol); setPrice(cur); } catch {}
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
                <span onClick={() => loadPrice(symbol)} style={{ fontSize: '0.7rem', color: '#d4af37', cursor: 'pointer', fontWeight: 600 }}>{status}</span>
              </div>
              <input type="text" className="form-control" placeholder="Đang tải giá..." value={price} onChange={(e) => onManualPrice(e.target.value)} />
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
            {news.hasNews && news.list.length > 0 && (
              <div style={{ display: 'flex', gap: '5px', overflowX: 'auto', paddingBottom: '6px', marginBottom: '4px' }}>
                {news.list.map((it) => (<button key={it} type="button" onClick={() => setNote((p) => (p.includes(it) ? p : `${p} | ${it}`))} style={CHIP}>+ {it}</button>))}
              </div>
            )}
            <input type="text" className="form-control" value={note} onChange={(e) => setNote(e.target.value)} />
          </div>
          <button className="btn-gold" onClick={onScan} disabled={loading}>{loading ? `⏳ ĐANG QUÉT ${symbol}...` : `⚡ QUÉT LỆNH ${symbol}`}</button>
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
