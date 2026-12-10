import { useState } from 'react';

export default function App() {
  const [currentPrice, setCurrentPrice] = useState('');
  const [timeframe, setTimeframe] = useState('M15 (Scalping Sniper)');
  const [session, setSession] = useState('Phiên Mỹ (New York)');
  const [balance, setBalance] = useState('1000');
  const [riskPercent, setRiskPercent] = useState('1');
  const [marketNote, setMarketNote] = useState('');
  const [loading, setLoading] = useState(false);
  const [result, setResult] = useState('');
  const [error, setError] = useState('');

  const handleAnalyze = async () => {
    const rawKey = import.meta.env.VITE_GEMINI_API_KEY;
    if (!rawKey) {
      setError('Thiếu khóa API: Vui lòng thêm biến VITE_GEMINI_API_KEY trong Settings -> Environment Variables trên Vercel rồi Redeploy.');
      return;
    }

    const apiKey = rawKey.trim();
    setLoading(true);
    setError('');

    const prompt = `Bạn là chuyên gia giao dịch XAUUSD (Vàng) thực chiến theo phương pháp Smart Money Concepts (SMC) & Sniper trên nền tảng MT5 sàn XM.
Hãy phân tích thị trường vàng thực tế và lập kế hoạch giao dịch chi tiết dựa trên dữ liệu đầu vào sau:
- Giá XAUUSD tham chiếu hiện tại: ${currentPrice ? currentPrice : 'Tự động phân tích theo vùng giá hiện hành trên thị trường'}
- Khung thời gian chính: ${timeframe}
- Phiên giao dịch: ${session}
- Vốn tài khoản: $${balance} | Rủi ro tối đa: ${riskPercent}% ($${((Number(balance) || 1000) * (Number(riskPercent) || 1)) / 100})
- Bối cảnh / Tin tức / Ghi chú thêm: ${marketNote ? marketNote : 'Không có ghi chú đặc biệt'}

Yêu cầu trả về cấu trúc rõ ràng, ngắn gọn, đi thẳng vào thực chiến (không cần ảnh biểu đồ):
1. NHẬN ĐỊNH XU HƯỚNG & CẤU TRÚC GIÁ: Phân tích động lượng hiện tại và hành vi giá đặc trưng của ${session}.
2. VÙNG THANH KHOẢN & CẢN QUAN TRỌNG: Xác định vùng Supply/Demand hoặc Key Level cần chú ý.
3. KẾ HOẠCH VÀO LỆNH SNIPER (BUY / SELL / CHỜ XÁC NHẬN):
   - Hướng ưu tiên:
   - Vùng Entry tối ưu:
   - Cắt lỗ (SL):
   - Chốt lời (TP1 / TP2):
   - Khối lượng lệnh gợi ý (Lot chuẩn XM):
4. LƯU Ý QUẢN LÝ LỆNH: Quy tắc dời SL hòa vốn (Breakeven) và tránh nhiễu tin tức.`;

    try {
      const protocol = 'https://';
      const host = ['generativelanguage', 'googleapis', 'com'].join('.');
      const path = '/v1beta/models/gemini-3.5-flash-lite:generateContent';
      const endpoint = protocol + host + path + '?key=' + encodeURIComponent(apiKey);

      const response = await fetch(endpoint, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          contents: [{ parts: [{ text: prompt }] }],
          generationConfig: {
            temperature: 0.4,
          },
        }),
      });

      const data = await response.json();

      if (!response.ok) {
        const errMsg = typeof data.error?.message === 'string'
          ? data.error.message
          : JSON.stringify(data.error || `Lỗi HTTP ${response.status}`);
        throw new Error(errMsg);
      }

      const outputText = data.candidates?.[0]?.content?.parts?.[0]?.text;
      if (!outputText) {
        throw new Error('API không trả về nội dung phân tích.');
      }

      setResult(String(outputText));
    } catch (err) {
      setError(`Lỗi hệ thống: ${err?.message || String(err)}`);
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="app-wrapper">
      <header className="header">
        <span className="version-tag">SNIPER V4.0 • GEMINI 2.5 FLASH</span>
        <h1>AI Vàng Sniper Pro</h1>
        <p>Phân tích chiến lược XAUUSD thực tế & Quản trị vốn tự động (XM MT5)</p>
      </header>

      <main>
        <section className="card">
          <div className="grid-2">
            <div className="form-group">
              <label>Giá XAUUSD hiện tại (Tùy chọn)</label>
              <input
                type="text"
                className="form-control"
                placeholder="VD: 2655.40 (Để trống nếu quét tự do)"
                value={currentPrice}
                onChange={(e) => setCurrentPrice(e.target.value)}
              />
            </div>

            <div className="form-group">
              <label>Khung thời gian phân tích</label>
              <select
                className="form-control"
                value={timeframe}
                onChange={(e) => setTimeframe(e.target.value)}
              >
                <option>M5 (Scalping siêu ngắn)</option>
                <option>M15 (Scalping Sniper)</option>
                <option>H1 (Intraday chuẩn)</option>
                <option>H4 (Swing ngắn hạn)</option>
              </select>
            </div>

            <div className="form-group">
              <label>Phiên giao dịch hiện tại</label>
              <select
                className="form-control"
                value={session}
                onChange={(e) => setSession(e.target.value)}
              >
                <option>Phiên Á (Tokyo)</option>
                <option>Phiên Âu (London)</option>
                <option>Phiên Mỹ (New York)</option>
                <option>Giao phiên Âu - Mỹ (Biến động mạnh)</option>
              </select>
            </div>

            <div className="form-group">
              <label>Vốn tài khoản ($) / Rủi ro (%)</label>
              <div style={{ display: 'flex', gap: '8px' }}>
                <input
                  type="number"
                  className="form-control"
                  placeholder="Vốn ($)"
                  value={balance}
                  onChange={(e) => setBalance(e.target.value)}
                />
                <input
                  type="number"
                  className="form-control"
                  style={{ width: '90px' }}
                  placeholder="%"
                  value={riskPercent}
                  onChange={(e) => setRiskPercent(e.target.value)}
                />
              </div>
            </div>
          </div>

          <div className="form-group" style={{ marginBottom: '16px' }}>
            <label>Bối cảnh thị trường / Tin tức / Chỉ báo kỹ thuật (Nếu có)</label>
            <textarea
              rows="2"
              className="form-control"
              placeholder="VD: Giá đang tích lũy biên độ hẹp, sắp ra tin Non-Farm lúc 19h30..."
              value={marketNote}
              onChange={(e) => setMarketNote(e.target.value)}
            />
          </div>

          <button className="btn-gold" onClick={handleAnalyze} disabled={loading}>
            {loading ? '⏳ ĐANG PHÂN TÍCH DỮ LIỆU XAUUSD...' : '⚡ KÍCH HOẠT QUÉT TÍN HIỆU SNIPER'}
          </button>

          {error && <div className="error-banner">{error}</div>}
        </section>

        {result && (
          <section className="card">
            <div className="result-header">
              <span className="result-title">🎯 Kế hoạch giao dịch XAUUSD</span>
              <span style={{ fontSize: '0.8rem', color: 'var(--text-muted)' }}>{timeframe}</span>
            </div>
            <div className="result-content">{result}</div>
          </section>
        )}
      </main>
    </div>
  );
}
