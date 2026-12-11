export function calculateTechnicalContext(candles, session, decimals) {
  let ob = 70;
  let os = 30;
  if (session === 'Phiên Á') {
    ob = 65;
    os = 35;
  } else if (session === 'Giao phiên Âu-Mỹ' || session === 'Phiên Mỹ') {
    ob = 78;
    os = 22;
  }

  let gains = 0;
  let losses = 0;
  for (let i = candles.length - 14; i < candles.length; i++) {
    const diff = candles[i].c - candles[i - 1].c;
    if (diff >= 0) gains += diff;
    else losses -= diff;
  }
  const rs = losses === 0 ? 100 : gains / losses;
  const rsi = (100 - 100 / (1 + rs)).toFixed(1);

  let rsiState = 'Trung tính';
  if (Number(rsi) >= ob) rsiState = `QUÁ MUA ${session} (>=${ob})`;
  else if (Number(rsi) <= os) rsiState = `QUÁ BÁN ${session} (<=${os})`;
  else if (Number(rsi) >= 46 && Number(rsi) <= 54) rsiState = 'Nhiễu Sideway (46-54)';

  const ha = [];
  for (let i = 0; i < candles.length; i++) {
    const cur = candles[i];
    const c = (cur.o + cur.h + cur.l + cur.c) / 4;
    const o = i === 0 ? (cur.o + cur.c) / 2 : (ha[i - 1].o + ha[i - 1].c) / 2;
    ha.push({ o, c, bull: c >= o });
  }
  const last3 = ha.slice(-3);
  const haColors = last3.map((x) => (x.bull ? 'XANH' : 'ĐỎ')).join(' -> ');
  const haTrend = last3.every((x) => x.bull) ? 'TĂNG mạnh' : last3.every((x) => !x.bull) ? 'GIẢM mạnh' : 'Đổi màu (Nhiễu)';

  const r20 = candles.slice(-20);
  const high20 = Math.max(...r20.map((x) => x.h)).toFixed(decimals);
  const low20 = Math.min(...r20.map((x) => x.l)).toFixed(decimals);

  const minAll = Math.min(...candles.map((x) => x.l));
  const maxAll = Math.max(...candles.map((x) => x.h));
  const step = (maxAll - minAll) / 10 || 0.1;
  const buckets = Array(10).fill(0);
  candles.forEach((x) => {
    const idx = Math.min(9, Math.floor((x.c - minAll) / step));
    buckets[idx] += x.v;
  });
  const poc = (minAll + step * (buckets.indexOf(Math.max(...buckets)) + 0.5)).toFixed(decimals);

  return [
    `• RSI(14): ${rsi} [${rsiState} | Chuẩn ${session}: ${os}-${ob}]`,
    `• Heikin Ashi: ${haColors} (${haTrend})`,
    `• SMC (20 nến): Đỉnh ${high20} | Đáy ${low20}`,
    `• Volume Profile POC: ${poc}`,
  ].join('\n');
}
