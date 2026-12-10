import { useState, useEffect, useCallback } from 'react';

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
  return new Date().toLocaleTimeString('vi-VN', {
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

const CHIP_STYLE = {
  background: 'rgba(212, 175, 55, 0.12)',
  border: '1px solid rgba(212, 175, 55, 0.4)',
  color: '#f3e5ab',
  borderRadius: '99px',
  padding: '3px 9px',
  fontSize: '0.72rem',
  whiteSpace: 'nowrap',
  cursor: 'pointer',
};

async function fetchLiveMarketPrice(selectedSymbol) {
  const proto = 'https://';

  if (selectedSymbol.startsWith('XAUUSD')) {
    try {
      const goldUrl = proto + ['api', 'gold-api', 'com'].join('.') + '/price/XAU';
      const res = await fetch(goldUrl);
      if (res.ok) {
        const data = await res.json();
        if (data?.price) return Number(data.price).toFixed(2);
      }
    } catch (_) {}

    const binanceUrl = proto + ['api', 'binance', 'com'].join('.') + '/api/v3/ticker/price?symbol=PAXGUSDT';
    const resFallback = await fetch(binanceUrl);
    if (resFallback.ok) {
      const data = await resFallback.json();
      if (data?.price) return Number(data.price).toFixed(2);
    }
    throw new Error('Không lấy được giá XAUUSD');
  }

  if (selectedSymbol.startsWith('USOil') || selectedSymbol.startsWith('UKOil')) {
    const ticker = selectedSymbol.startsWith('USOil') ? 'CL=F' : 'BZ=F';
    const yahooUrl = proto + ['query1', 'finance', 'yahoo', 'com'].join('.') + `/v8/finance/chart/${ticker}?interval=1m&range=1d`;
    const proxyUrl = proto + ['api', 'allorigins', 'win'].join('.') + '/raw?url=' + encodeURIComponent(yahooUrl);
    const res = await fetch(proxyUrl);
    if (res.ok) {
      const data = await res.json();
      const price = data?.chart?.result?.[0]?.meta?.regularMarketPrice;
      if (price) return Number(price).toFixed(2);
    }
    throw new Error('Không lấy được giá Dầu');
  }

  const fxUrl = proto + ['open', 'er-api', 'com'].join('.') + '/v6/latest/USD';
  const fxRes = await fetch(fxUrl);
  if (fxRes.ok) {
    const fxData = await fxRes.json();
    const r = fxData?.rates;
    if (r) {
      if (selectedSymbol.startsWith('EURUSD') && r.EUR) return (1 / r.EUR).toFixed(5);
      if (selectedSymbol.startsWith('GBPUSD') && r.GBP) return (1 / r.GBP).toFixed(5);
      if (selectedSymbol.startsWith('USDJPY') && r.JPY) return Number(r.JPY).toFixed(3);
      if (selectedSymbol.startsWith('DXY') && r.EUR && r.JPY && r.GBP && r.CAD && r.SEK && r.CHF) {
        const dxy = 50.14348112 * Math.pow(r.EUR, 0.576) * Math.pow(r.JPY, 0.136) * Math.pow(r.GBP, 0.119) * Math.pow(r.CAD, 0.091) * Math.pow(r.SEK, 0.042) * Math.pow(r.CHF, 0.036);
        return dxy.toFixed(2);
      }
    }
  }
  throw new Error('Không lấy được tỷ giá');
}

export default function App() {
  const [symbol, setSymbol] = useState('XAUUSD (Vàng)');
  const [currentPrice, setCurrentPrice] = useState('');
  const [priceLoading, setPriceLoading] = useState(false);
  const [priceStatus, setPriceStatus] = useState('');
  const [timeframe, setTimeframe] = useState('M15');
  const [session, setSession] = useState(getAutoSessionVN);
  const [balance, setBalance] = useState('1000');
  const [riskPercent, setRiskPercent] = useState('1');
  const [marketNote, setMarketNote] = useState('');
  const [loading, setLoading] = useState(false);
  const [result, setResult] = useState('');
  const [error, setError] = useState('');

  const updatePrice = useCallback(async (targetSymbol) => {
    setPriceLoading(true);
    setPriceStatus('Đang tải...');
    try {
      const livePrice = await fetchLiveMarketPrice(targetSymbol);
      setCurrentPrice(livePrice);
      setPriceStatus(`Live ${getCurrentTimeVN()}`);
    } catch (_) {
      setPriceStatus('Nhập tay');
    } finally {
      setPriceLoading(false);
    }
  }, []);

  useEffect(() => {
    setSession(getAutoSessionVN());
    updatePrice(symbol);
  }, [symbol, updatePrice]);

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

    let activePrice = currentPrice;
    if (!activePrice) {
      try {
        activePrice = await fetchLiveMarketPrice(symbol);
        setCurrentPrice(activePrice);
        setPriceStatus(`Live ${getCurrentTimeVN()}`);
      } catch (_) {}
    }

    const riskMoney = ((Number(balance) || 1000) * (Number(riskPercent) || 1)) / 100;
    const autoSession = session || getAutoSessionVN();
    const vnClock = getCurrentTimeVN();

    const prompt = `Bạn là chuyên gia Sniper thực chiến trên MT5 sàn XM.
Dữ liệu quét lệnh:
- Mã giao dịch: ${symbol}
- Giá thị trường trực tiếp hiện tại: ${activePrice || 'Tự cập nhật theo vùng giá hiện hành'}
- Khung thời gian: ${timeframe}
- Giờ Việt Nam hiện tại: ${vnClock} (${autoSession})
- Vốn: $${balance} | Rủi ro tối đa: $${riskMoney} (${riskPercent}%)
- Lịch tin tức & Ghi chú: ${marketNote || 'Không có ghi chú tin tức'}

Lưu ý: Bám sát tuyệt đối giá thị trường hiện tại (${activePrice}) để tính Entry, SL, TP1, TP2. Nếu sắp ra tin mạnh trong vòng 30 phút tới so với giờ VN (${vnClock}), ưu tiên cảnh báo ĐỨNG NGOÀI hoặc SL rộng.

YÊU CẦU TRẢ LỜI SIÊU NGẮN GỌN, ĐÚNG 6 DÒNG SAU ĐỂ ĐỌC NHANH TRÊN ĐIỆN THOẠI (KHÔNG VIẾT DÀI DÒNG):
• MÃ / LỆNH: ${symbol} — [BUY / SELL / ĐỨNG NGOÀI]
• ENTRY: [Vùng giá vào lệnh quanh ${activePrice}]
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
            generationConfig: { temperature: 0.3, maxOutputTokens: 250 },
          }),
        });

        const data = await response.json();

        if (response.ok) {
          outputText = data.candidates?.[0]?.content?.parts?.[0]?.text || '';
          if (outputText) break;
        } else {
          lastError = data.error?.message || `Lỗi HTTP ${response.status}`;
          if (response.status !== 503 && response.status !== 429) throw new Error(lastError);
        }
      }

      if (!outputText) throw new Error(lastError || 'Máy chủ Google đang bận, thử lại sau vài giây.');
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
              <label>Khung / Phiên</label>
              <div style={{ display: 'flex', gap: '4px' }}>
                <select className="form-control" style={{ padding: '8px 4px' }} value={timeframe} onChange={(e) => setTimeframe(e.target.value)}>
                  <option value="M5">M5</option>
                  <option value="M15">M15</option>
                  <option value="H1">H1</option>
                  <option value="H4">H4</option>
                </select>
                <select className="form-control" style={{ padding: '8px 4px' }} value={session} onChange={(e) => setSession(e.target.value)}>
                  <option value="Phiên Á">Á</option>
                  <option value="Phiên Âu">Âu</option>
