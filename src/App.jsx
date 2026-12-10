import { useState, useEffect } from 'react';

function getAutoSessionVN() {
  const now = new Date();
  const vnTime = new Date(now.toLocaleString('en-US', { timeZone: 'Asia/Ho_Chi_Minh' }));
  const hour = vnTime.getHours();

  if (hour >= 6 && hour < 14) return 'Phiên Á';
  if (hour >= 14 && hour < 19) return 'Phiên Âu';
  if (hour >= 19 && hour < 23) return 'Giao phiên Âu-Mỹ';
  return 'Phiên Mỹ';
}

export default function App() {
  const [symbol, setSymbol] = useState('XAUUSD (Vàng)');
  const [currentPrice, setCurrentPrice] = useState('');
  const [timeframe, setTimeframe] = useState('M15');
  const [session, setSession] = useState(getAutoSessionVN);
  const [balance, setBalance] = useState('1000');
  const [riskPercent, setRiskPercent] = useState('1');
  const [marketNote, setMarketNote] = useState('');
  const [loading, setLoading] = useState(false);
  const [result, setResult] = useState('');
  const [error, setError] = useState('');

  useEffect(() => {
    setSession(getAutoSessionVN());
  }, []);

  const handleAnalyze = async () => {
    const rawKey = import.meta.env.VITE_GEMINI_API_KEY;
    if (!rawKey) {
      setError('Thiếu VITE_GEMINI_API_KEY trên Vercel.');
      return;
    }

    const apiKey = rawKey.trim();
    setLoading(true);
    setError('');

    const riskMoney = ((Number(balance) || 1000) * (Number(riskPercent) || 1)) / 100;
    const autoSession = session || getAutoSessionVN();

    const prompt = `Bạn là chuyên gia Sniper thực chiến trên MT5 sàn XM.
Dữ liệu quét lệnh:
- Mã giao dịch: ${symbol}
- Giá tham chiếu: ${currentPrice || 'Tự cập nhật theo vùng giá hiện hành'}
- Khung thời gian: ${timeframe}
- Phiên giao dịch hiện tại: ${autoSession}
- Vốn: $${balance} | Rủi ro tối đa: $${riskMoney} (${riskPercent}%)
- Ghi chú / Tin tức: ${marketNote || 'Không'}

YÊU CẦU TRẢ LỜI SIÊU NGẮN GỌN, ĐÚNG 6 DÒNG SAU ĐỂ ĐỌC NHANH TRÊN ĐIỆN THOẠI (KHÔNG VIẾT DÀI DÒNG, KHÔNG GIẢI THÍCH THÊM):
• MÃ / LỆNH: ${symbol} — [BUY / SELL / ĐỨNG NGOÀI]
• ENTRY: [Vùng giá vào lệnh]
• SL: [Điểm cắt lỗ]
• TP1 / TP2: [Điểm chốt lời 1 / Điểm chốt lời 2]
• LOT GỢI Ý (XM): [Số lot chuẩn cho ${symbol} theo rủi ro $${riskMoney}]
• LÝ DO NGẮN: [Tối đa 15 từ về cấu trúc giá/cản theo ${autoSession}]`;

    try {
      const protocol = 'https://';
      const host = ['generativelanguage', 'googleapis', 'com'].join('.');
      const models = ['gemini-3.5-flash-lite', 'gemini-3.5-flash', 'gemini-3.0-flash'];

      let outputText = '';
      let lastError = '';

      for (const model of models) {
        const path = `/v1beta/models/${model}:generateContent`;
        const endpoint = protocol + host + path + '?key=' + encodeURIComponent(apiKey);

        const response = await fetch(endpoint, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            contents: [{ parts: [{ text: prompt }] }],
            generationConfig: {
              temperature: 0.3,
              maxOutputTokens: 250,
            },
          }),
        });

        const data = await response.json();

        if (response.ok) {
          outputText = data.candidates?.[0]?.content?.parts?.[0]?.text || '';
          if (outputText) break;
        } else {
          lastError = data.error?.message || `Lỗi HTTP ${response.status}`;
          if (response.status !== 503 && response.status !== 429) {
            throw new Error(lastError);
          }
        }
      }

      if (!outputText) {
        throw new Error(lastError || 'Máy chủ Google đang bận, thử lại sau vài giây.');
      }

      setResult(String(outputText).trim());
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
              <select
                className="form-control"
                value={symbol}
                onChange={(e) => {
                  setSymbol(e.target.value);
                  setCurrentPrice('');
                }}
              >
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
              <label>Khung / Phiên (Tự động)</label>
              <div style={{ display: 'flex', gap: '4px' }}>
                <select
                  className="form-control"
                  style={{ padding: '8px 4px' }}
                  value={timeframe}
                  onChange={(e) => setTimeframe(e.target.value)}
                >
                  <option value="M5">M5</option>
                  <option value="M15">M15</option>
                  <option value="H1">H1</option>
                  <option value="H4">H4</option>
                </select>
                <select
                  className="form-control"
                  style={{ padding: '8px 4px' }}
                  value={session}
                  onChange={(e) => setSession(e.target.value)}
                >
                  <option value="Phiên Á">Á</option>
                  <option value="Phiên Âu">Âu</option>
                  <option value="Giao phiên Âu-Mỹ">Âu-Mỹ</option>
                  <option value="Phiên Mỹ">Mỹ</option>
                </select>
              </div>
            </div>

            <div className="form-group">
              <label>Giá hiện tại (Tùy chọn)</label>
              <input
                type="text"
                className="form-control"
                placeholder="Để trống = Quét tự do"
                value={currentPrice}
                onChange={(e) => setCurrentPrice(e.target.value)}
              />
            </div>

            <div className="form-group">
              <label>Vốn ($) / Rủi ro (%)</label>
              <div style={{ display: 'flex', gap: '4px' }}>
                <input
                  type="number"
                  className="form-control"
                  value={balance}
                  onChange={(e) => setBalance(e.target.value)}
                />
                <input
                  type="number"
                  className="form-control"
                  style={{ width: '58px' }}
                  value={riskPercent}
                  onChange={(e) => setRiskPercent(e.target.value)}
                />
              </div>
            </div>
          </div>

          <div className="form-group" style={{ marginBottom: '8px' }}>
            <input
              type="text"
              className="form-control"
              placeholder="Ghi chú / Tin tức (VD: Tin CPI, quét đỉnh...)"
              value={marketNote}
              onChange={(e) => setMarketNote(e.target.value)}
            />
          </div>

          <button className="btn-gold" onClick={handleAnalyze} disabled={loading}>
            {loading ? `⏳ ĐANG QUÉT ${symbol}...` : `⚡ QUÉT LỆNH ${symbol}`}
          </button>

          {error && <div className="error-banner">{error}</div>}
        </section>

        {result && (
          <section className="card">
            <div className="result-header">
              <span className="result-title">🎯 {symbol} • {timeframe} • {session}</span>
            </div>
            <div className="result-content">{result}</div>
          </section>
        )}
      </main>
    </div>
  );
}
