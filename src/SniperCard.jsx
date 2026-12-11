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

const STEP = {
  background: '#1c1c21',
  border: '1px solid rgba(212,175,55,0.45)',
  color: '#d4af37',
  borderRadius: '4px',
  padding: '1px 8px',
  fontSize: '0.78rem',
  fontWeight: 800,
  cursor: 'pointer',
};

export default function SniperCard(p) {
  return (
    <div className="app-wrapper">
      <header className="header">
        <h1>AI Sniper Pro</h1>
        <span className="version-tag">AUTO {p.session.toUpperCase()}</span>
      </header>
      <main>
        <section className="card">
          <div className="grid-mobile">
            <div className="form-group">
              <label>Mã giao dịch</label>
              <select className="form-control" value={p.symbol} onChange={(e) => p.onSymbolChange(e.target.value)}>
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
                <select className="form-control" style={{ padding: '8px 4px' }} value={p.tf} onChange={(e) => p.setTf(e.target.value)}>
                  <option value="M5">M5</option>
                  <option value="M15">M15</option>
                  <option value="H1">H1</option>
                  <option value="H4">H4</option>
                </select>
                <select className="form-control" style={{ padding: '8px 4px' }} value={p.session} onChange={(e) => p.setSession(e.target.value)}>
                  <option value="Phiên Á">Á</option>
                  <option value="Phiên Âu">Âu</option>
                  <option value="Giao phiên Âu-Mỹ">Âu-Mỹ</option>
                  <option value="Phiên Mỹ">Mỹ</option>
                </select>
              </div>
            </div>
            <div className="form-group">
              <div style={{ display: 'flex', justifyContent: 'space-between', marginBottom: '4px' }}>
                <label style={{ marginBottom: 0 }}>Giá trực tiếp</label>
                <span onClick={p.onRefreshPrice} style={{ fontSize: '0.7rem', color: '#d4af37', cursor: 'pointer', fontWeight: 600 }}>{p.status}</span>
              </div>
              <input type="text" className="form-control" readOnly placeholder="Đang tải giá..." value={p.price} style={{ fontWeight: 700 }} />
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginTop: '4px' }}>
                <span style={{ fontSize: '0.68rem', color: '#a1a1aa' }}>Lệch XM: <b style={{ color: '#f3e5ab' }}>{p.offset >= 0 ? `+${p.offset}` : p.offset}</b></span>
                <div style={{ display: 'flex', gap: '4px' }}>
                  <button type="button" style={STEP} onClick={() => p.onStepOffset(-1)}>-</button>
                  <button type="button" style={STEP} onClick={() => p.onStepOffset(1)}>+</button>
                </div>
              </div>
            </div>
            <div className="form-group">
              <label>Xác suất lệnh (%)</label>
              <input type="text" className="form-control" readOnly value={p.winRate} style={{ color: '#d4af37', fontWeight: 700, textAlign: 'center', backgroundColor: 'rgba(212, 175, 55, 0.08)' }} />
            </div>
          </div>
          <div className="form-group" style={{ marginBottom: '8px' }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', marginBottom: '4px' }}>
              <label style={{ marginBottom: 0 }}>Lịch tin tức hôm nay (VN)</label>
              <span onClick={p.onResetNews} style={{ fontSize: '0.72rem', color: '#d4af37', cursor: 'pointer', fontWeight: 600 }}>Mặc định</span>
            </div>
            {p.news.hasNews && p.news.list.length > 0 && (
              <div style={{ display: 'flex', gap: '5px', overflowX: 'auto', paddingBottom: '6px', marginBottom: '4px' }}>
                {p.news.list.map((it) => (
                  <button key={it} type="button" onClick={() => p.setNote((prev) => (prev.includes(it) ? prev : `${prev} | ${it}`))} style={CHIP}>+ {it}</button>
                ))}
              </div>
            )}
            <input type="text" className="form-control" value={p.note} onChange={(e) => p.setNote(e.target.value)} />
          </div>
          <button className="btn-gold" onClick={p.onScan} disabled={p.loading}>{p.loading ? `⏳ ĐANG QUÉT ${p.symbol}...` : `⚡ QUÉT LỆNH ${p.symbol}`}</button>
          {p.error && <div className="error-banner">{p.error}</div>}
        </section>
        {p.result && (
          <section className="card">
            <div className="result-header"><span className="result-title">🎯 {p.symbol} • {p.tf} • {p.session}</span></div>
            <div className="result-content">{p.result}</div>
          </section>
        )}
      </main>
    </div>
  );
}
