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

function getCurrentTimeVN() {
  const now = new Date();
  return now.toLocaleTimeString('vi-VN', {
    timeZone: 'Asia/Ho_Chi_Minh',
    hour: '2-digit',
    minute: '2-digit',
  });
}

const QUICK_NEWS = [
  'Không tin mạnh',
  'CPI Mỹ (19:30)',
  'Non-Farm (19:30)',
  'Trợ cấp thất nghiệp (19:30)',
  'PMI Mỹ (20:45)',
  'Tồn kho Dầu (21:30)',
  'Tin FED / FOMC (01:00)',
];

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

  const handleSelectNews = (newsItem) => {
    if (newsItem === 'Không tin mạnh') {
      setMarketNote('Thị trường không có tin đỏ mạnh');
      return;
    }
    setMarketNote((prev) => {
      if (!prev || prev === 'Thị trường không có tin đỏ mạnh') return `Tin: ${newsItem}`;
      if (prev.includes(newsItem)) return prev;
      return `${prev} | ${newsItem}`;
    });
  };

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
    const vnClock = getCurrentTimeVN();

    const prompt = `Bạn là chuyên gia Sniper thực chiến trên MT5 sàn XM.
Dữ liệu quét lệnh:
- Mã giao dịch: ${symbol}
- Giá tham chiếu: ${currentPrice || 'Tự cập nhật theo vùng giá hiện hành'}
- Khung thời gian: ${timeframe}
- Giờ Việt Nam hiện tại: ${vnClock} (${autoSession})
- Vốn: $${balance} | Rủi ro tối đa: $${riskMoney} (${riskPercent}%)
- Lịch tin tức & Ghi chú: ${marketNote || 'Không có ghi chú tin tức'}

Lưu ý quan trọng: Đối chiếu giờ Việt Nam hiện tại (${vnClock}) với thời gian ra tin trong phần Ghi chú. Nếu sắp ra tin mạnh trong vòng 30 phút tới, ưu tiên cảnh báo ĐỨNG NGOÀI hoặc đặt SL rộng tránh quét râu.

YÊU CẦU TRẢ LỜI SIÊU NGẮN GỌN, ĐÚNG 6 DÒNG SAU ĐỂ ĐỌC NHANH TRÊN ĐIỆN THOẠI (KHÔNG VIẾT DÀI DÒNG, KHÔNG GIẢI THÍCH THÊM):
• MÃ / LỆNH: ${symbol} — [BUY / SELL / ĐỨNG NGOÀI]
• ENTRY: [Vùng giá vào lệnh]
• SL: [Điểm cắt lỗ]
• TP1 / TP2: [Điểm chốt lời 1 / Điểm chốt lời 2]
• LOT GỢI Ý (XM): [Số lot chuẩn cho ${symbol} theo rủi ro $${riskMoney}]
• LÝ DO & TIN TỨC: [Tối đa 15 từ về cấu trúc giá/cản và lưu ý giờ ra tin]`;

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
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '4px' }}>
              <label style={{ marginBottom: 0 }}>Tin tức & Giờ ra tin (VN)</label>
              {marketNote && (
                <span
                  onClick={() => setMarketNote('')}
                  style={{ fontSize: '0.72rem', color: '#ef4444', cursor: 'pointer', fontWeight: 600 }}
                >
                  Xóa
                </span>
              )}
            </div>

            <div style={{ display: 'flex', gap: '5px', overflowX: 'auto', paddingBottom: '6px', marginBottom: '4px' }}>
              {QUICK_NEWS.map((item) => (
                <button
                  key={item}
                  type="button"
                  onClick={() => handleSelectNews(item)}
                  style={{
                    background: 'rgba(212, 175, 55, 0.12)',
                    border: '1px solid rgba(212, 175, 55, 0.4)',
                    color: '#f3e5ab',
                    borderRadius: '99px',
                    padding: '3px 9px',
                    fontSize: '0.72rem',
                    whiteSpace: 'nowrap',
                    cursor: 'pointer',
                  }}
                >
                  + {item}
                </button>
              ))}
            </div>

            <input
              type="text"
              className="form-control"
              placeholder="Chọn nhanh tin bên trên hoặc nhập giờ ra tin (VD: 19:30 CPI)..."
              value={marketNote}
              onChange={(e) => setMarketNote(e.target.value)}
            />
          </div>

          <button className="btn-gold" onClick={handleAnalyze} disabled={loading}>
