const CHIP = {
  background: 'rgba(212,175,55,0.12)',
  border: '1px solid rgba(212,175,55,0.4)',
  color: '#f3e5ab',
  borderRadius: '99px',
  padding: '3px 9px',
  fontSize: '0.72rem',
  whiteSpace: 'nowrap',
  cursor: 'pointer',
};

export default function SniperCard(props) {
  const {
    symbol, onSymbolChange, tf, setTf, session, setSession,
    price, onManualPrice, status, onRefreshPrice,
    winRate, news, note, setNote, onResetNews,
    loading, onScan, error, result,
  } = props;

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
              <select className="form-control" value={symbol} onChange={(e) => onSymbolChange(e.target.value)}>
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
                <span onClick={onRefreshPrice} style={{ fontSize: '0.7rem', color: '#d4af37', cursor: 'pointer', fontWeight: 600 }}>{status}</span>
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
              <span onClick={onResetNews} style={{ fontSize: '0.72rem', color: '#d4af37', cursor: 'pointer', fontWeight: 600 }}>Mặc định</span>
            </div>
            {news.hasNews && news.list.length > 0 && (
              <div style={{ display: 'flex', gap: '5px', overflowX: 'auto', paddingBottom: '6px', marginBottom: '4px' }}>
                {news.list.map((it) => (
                  <button key={it} type="button" onClick={() => setNote((p) => (p.includes(it) ? p : `${p} | ${it}`))} style={CHIP}>+ {it}</button>
                ))}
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
