const BOX = { background: '#16161a', border: '1.5px solid rgba(212, 175, 55, 0.65)', borderRadius: '8px', padding: '10px', boxShadow: '0 2px 8px rgba(0, 0, 0, 0.45)' };
const LBL = { fontSize: '0.68rem', color: '#a1a1aa', textTransform: 'uppercase', marginBottom: '4px', display: 'block' };

export default function SniperProUI(p) {
  const d = p.data;
  const isBuy = d?.action?.includes('MUA') || d?.action?.includes('BUY');
  const isSell = d?.action?.includes('BÁN') || d?.action?.includes('SELL');
  const actionColor = isBuy ? '#22c55e' : isSell ? '#ef4444' : '#eab308';

  const speakResult = () => {
    if (!d || !window.speechSynthesis) return;
    window.speechSynthesis.cancel();
    const msg = new SpeechSynthesisUtterance(
      `Tín hiệu ${p.symbol}, ${d.action}. Vùng vào ${d.entry}. Cắt lỗ ${d.sl}. Chốt lời 1 ${d.tp1}. Chốt lời 2 ${d.tp2}.`
    );
    msg.lang = 'vi-VN';
    window.speechSynthesis.speak(msg);
  };

  return (
    <div className="app-wrapper" style={{ maxWidth: '480px', margin: '0 auto', padding: '10px' }}>
      <header style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '10px', borderBottom: '1px solid rgba(212,175,55,0.25)', paddingBottom: '8px' }}>
        <span style={{ color: '#d4af37', fontWeight: 800, fontSize: '1.05rem' }}>▲ AI SNIPER PRO</span>
        <select value={p.symbol} onChange={(e) => p.onSymbolChange(e.target.value)} style={{ background: '#18181b', color: '#fff', border: '1px solid #d4af37', borderRadius: '6px', padding: '4px 8px', fontWeight: 700, fontSize: '0.82rem' }}>
          <option value="XAUUSD (Vàng)">XAU / USD</option>
          <option value="BTCUSD (Bitcoin)">BTC / USD</option>
          <option value="USOil (Dầu WTI)">USOIL (WTI)</option>
          <option value="UKOil (Dầu Brent)">UKOIL (BRENT)</option>
          <option value="DXY (Chỉ số USD)">DXY (USD)</option>
          <option value="EURUSD">EUR / USD</option>
          <option value="GBPUSD">GBP / USD</option>
          <option value="USDJPY">USD / JPY</option>
        </select>
      </header>

      <div style={{ ...BOX, display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '10px', padding: '8px 10px' }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: '6px' }}>
          <span style={{ fontSize: '0.78rem', color: '#a1a1aa' }}>Bù lệch sàn:</span>
          <input type="number" step="0.01" value={p.offset} onChange={(e) => p.onOffsetInput(e.target.value)} style={{ width: '68px', background: '#09090b', border: '1px solid rgba(212,175,55,0.4)', color: '#fff', borderRadius: '4px', padding: '3px 6px', fontSize: '0.8rem', textAlign: 'center' }} />
        </div>
        <div style={{ display: 'flex', gap: '4px' }}>
          <select value={p.tf} onChange={(e) => p.setTf(e.target.value)} style={{ background: '#09090b', color: '#d4af37', border: '1px solid rgba(212,175,55,0.4)', borderRadius: '4px', padding: '3px 6px', fontSize: '0.78rem', fontWeight: 700 }}>
            <option value="M5">M5</option><option value="M15">M15</option><option value="H1">H1</option><option value="H4">H4</option>
          </select>
          <span style={{ background: 'rgba(212,175,55,0.15)', color: '#d4af37', border: '1px solid rgba(212,175,55,0.4)', borderRadius: '4px', padding: '3px 7px', fontSize: '0.72rem', fontWeight: 700 }}>{p.session.toUpperCase()}</span>
        </div>
      </div>

      {d && (
        <section style={{ ...BOX, marginBottom: '10px' }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: '12px', marginBottom: '10px' }}>
            <span style={{ fontSize: '1.85rem', fontWeight: 900, color: actionColor }}>{d.action}</span>
            <div style={{ fontSize: '0.72rem', color: '#a1a1aa', lineHeight: 1.4 }}>
              <div>KHUNG {p.tf} SCALPING • BỘ LỌC M5-M15-H1</div>
              <div>LÚC {d.time} • GIÁ <b style={{ color: '#fff' }}>{p.price}</b></div>
            </div>
          </div>

          <div style={{ marginBottom: '12px' }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: '0.75rem', marginBottom: '4px' }}>
              <span style={{ color: '#a1a1aa' }}>ĐỘ TIN CẬY</span>
              <b style={{ color: '#fff' }}>{d.winRate}%</b>
            </div>
            <div style={{ height: '6px', background: '#27272a', borderRadius: '99px', overflow: 'hidden' }}>
              <div style={{ width: `${d.winRate}%`, height: '100%', background: d.winRate >= 70 ? '#22c55e' : '#eab308' }} />
            </div>
          </div>

          <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '8px', marginBottom: '10px' }}>
            <div style={BOX}><span style={LBL}>VÙNG VÀO (ENTRY)</span><b style={{ color: '#22c55e', fontSize: '0.95rem' }}>{d.entry}</b></div>
            <div style={BOX}><span style={LBL}>CẮT LỖ (SL)</span><b style={{ color: '#ef4444', fontSize: '0.95rem' }}>{d.sl}</b></div>
            <div style={BOX}><span style={LBL}>CHỐT LỜI 1</span><b style={{ color: '#22c55e', fontSize: '0.95rem' }}>{d.tp1}</b></div>
            <div style={BOX}><span style={LBL}>CHỐT LỜI 2</span><b style={{ color: '#22c55e', fontSize: '0.95rem' }}>{d.tp2}</b></div>
            <div style={BOX}><span style={LBL}>CHỐT LỜI 3</span><b style={{ color: '#22c55e', fontSize: '0.95rem' }}>{d.tp3}</b></div>
            <div style={BOX}><span style={LBL}>R:R (TP2)</span><b style={{ color: '#fff', fontSize: '0.95rem' }}>{d.rr}</b></div>
          </div>

          <div style={{ ...BOX, background: '#0c0c0e', fontSize: '0.82rem', color: '#e4e4e7', marginBottom: '10px', lineHeight: 1.45 }}>{d.summary}</div>

          <div style={{ fontSize: '0.76rem', color: '#d4d4d8', marginBottom: '10px', lineHeight: 1.55 }}>
            <div style={{ color: '#a1a1aa', fontWeight: 700, marginBottom: '4px' }}>LÝ DO KỸ THUẬT</div>
            {d.reasons.map((r, i) => (<div key={i}>• {r}</div>))}
            <div style={{ color: '#eab308', marginTop: '4px' }}>! {p.note}</div>
          </div>

          <div style={{ fontSize: '0.76rem', color: '#f3e5ab', borderTop: '1px solid rgba(255,255,255,0.08)', paddingTop: '8px' }}>
            <b>ĐIỀU KIỆN HỦY:</b> {d.cancel}
          </div>
        </section>
      )}

      {p.error && <div className="error-banner" style={{ marginBottom: '8px' }}>{p.error}</div>}

      <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '8px', marginBottom: '8px' }}>
        <button type="button" onClick={p.onRefreshPrice} style={{ ...BOX, color: '#d4af37', fontWeight: 700, fontSize: '0.78rem', cursor: 'pointer', textAlign: 'center' }}>↻ GIÁ: {p.price || '...'}</button>
        <button type="button" onClick={speakResult} disabled={!d} style={{ ...BOX, color: '#fff', fontWeight: 700, fontSize: '0.78rem', cursor: 'pointer', textAlign: 'center' }}>🔊 ĐỌC KẾT QUẢ</button>
      </div>

      <button className="btn-gold" onClick={p.onScan} disabled={p.loading} style={{ width: '100%', padding: '12px', fontWeight: 800, fontSize: '0.92rem' }}>
        {p.loading ? '⏳ ĐANG QUÉT DỮ LIỆU THỊ TRƯỜNG...' : '⚡ QUÉT DỮ LIỆU THỊ TRƯỜNG THẬT'}
      </button>
    </div>
  );
}
