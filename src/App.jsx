import { useState } from 'react';

export default function App() {
  const [currentPrice, setCurrentPrice] = useState('');
  const [timeframe, setTimeframe] = useState('M15');
  const [session, setSession] = useState('Phiên Mỹ');
  const [balance, setBalance] = useState('1000');
  const [riskPercent, setRiskPercent] = useState('1');
  const [marketNote, setMarketNote] = useState('');
  const [loading, setLoading] = useState(false);
  const [result, setResult] = useState('');
  const [error, setError] = useState('');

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

    const prompt = `Bạn là chuyên gia Sniper XAUUSD trên MT5 sàn XM.
Dữ liệu: Giá ${currentPrice || 'tự cập nhật hiện hành'} | Khung ${timeframe} | ${session} | Vốn $${balance} (Rủi ro $${riskMoney}) | Ghi chú: ${marketNote || 'Không'}.

YÊU CẦU TRẢ LỜI SIÊU NGẮN GỌN, ĐÚNG 6 DÒNG SAU ĐỂ ĐỌC NHANH TRÊN ĐIỆN THOẠI (KHÔNG VIẾT DÀI DÒNG, KHÔNG GIẢI THÍCH THÊM):
• LỆNH: [BUY / SELL / ĐỨNG NGOÀI]
• ENTRY: [Vùng giá vào lệnh]
• SL: [Điểm cắt lỗ]
• TP1 / TP2: [Điểm chốt lời 1 / Điểm chốt lời 2]
• LOT GỢI Ý (XM): [Số lot theo rủi ro $${riskMoney}]
• LÝ DO NGẮN: [Tối đa 15 từ về cấu trúc giá/cản]`;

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
        <h1>AI Vàng Sniper Pro</h1>
        <span className="version-tag">V4.0 • GEMINI 3.5</span>
      </header>

      <main>
        <section className="card">
          <div className="grid-mobile">
            <div className="form-group">
              <label>Giá XAUUSD (Tùy chọn)</label>
              <input
                type="text"
                className="form-control"
                placeholder="VD: 2655.40"
                value={currentPrice}
                onChange={(e) => setCurrentPrice(e.target.value)}
              />
            </div>

            <div className="form-group">
              <label>Khung / Phiên</label>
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
                  <option value="Phiên Mỹ">Mỹ</option>
                  <option value="Giao phiên Âu-Mỹ">Âu-Mỹ</option>
                </select>
              </div>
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

            <div className="form-group">
              <label>Ghi chú / Tin tức</label>
              <input
                type="text"
                className="form-control"
                placeholder="VD: Tin CPI, quét đỉnh..."
                value={marketNote}
                onChange={(e) => setMarketNote(e.target.value)}
              />
            </div>
          </div>

          <button className="btn-gold" onClick={handleAnalyze} disabled={loading}>
            {loading ? '⏳ ĐANG QUÉT TÍN HIỆU...' : '⚡ QUÉT LỆNH SNIPER NGAY'}
          </button>

          {error && <div className="error-banner">{error}</div>}
        </section>

        {result && (
          <section className="card">
            <div className="result-header">
              <span className="result-title">🎯 Tín hiệu {timeframe} • {session}</span>
            </div>
            <div className="result-content">{result}</div>
          </section>
        )}
      </main>
    </div>
  );
}
