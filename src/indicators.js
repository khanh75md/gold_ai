export function calculateTechnicalContext(candles, session, decimals) {
  let obLevel = 70;
  let osLevel = 30;
  if (session === 'Phiên Á') {
    obLevel = 65;
    osLevel = 35;
  } else if (session === 'Giao phiên Âu-Mỹ' || session === 'Phiên Mỹ') {
    obLevel = 78;
    osLevel = 22;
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
  if (Number(rsi) >= obLevel) rsiState = `QUÁ MUA theo ${session} (>=${obLevel})`;
  else if (Number(rsi) <= osLevel) rsiState = `QUÁ BÁN theo ${session} (<=${osLevel})`;
  else if (Number(rsi) >= 46 && Number(rsi) <= 54) rsiState = 'Vùng nhiễu Sideway (46-54)';

  const ha = [];
  for (let i = 0; i < candles.length; i++) {
    const curr = candles[i];
    const haClose = (curr.o + curr.h + curr.l + curr.c) / 4;
    const haOpen = i === 0 ? (curr.o + curr.c) / 2 : (ha[i - 1].o + ha[i - 1].c) / 2;
    ha.push({ o: haOpen, c: haClose, bull: haClose >= haOpen });
  }
  const last3HA = ha.slice(-3);
  const haColors = last3HA.map((x) => (x.bull ? 'XANH' : 'ĐỎ')).join(' -> ');
  const haTrend = last3HA.every((x) => x.bull)
    ? 'TĂNG mạnh'
    : last3HA.every((x) => !x.bull)
    ? 'GIẢM mạnh'
    : 'Đổi màu liên tục (Nhiễu)';

  const recent20 = candles.slice(-20);
  const swingHigh = Math.max(...recent20.map((x) => x.h)).toFixed(decimals);
  const swingLow = Math.min(...recent20.map((x) => x.l)).toFixed(decimals);

  const minAll = Math.min(...candles.map((x) => x.l));
  const maxAll = Math.max(...candles.map((x) => x.h));
  const step = (maxAll - minAll) / 10 || 0.1;
  const buckets = Array(10).fill(0);
  candles.forEach((x) => {
    const idx = Math.min(9, Math.floor((x.c - minAll) / step));
    buckets[idx] += x.v;
  });
  const pocPrice = (minAll + step * (buckets.indexOf(Math.max(...buckets)) + 0.5)).toFixed(decimals);

  return `• RSI(14): ${rsi} [${rsiState} | Chuẩn ${session}: ${osLevel}-${obLevel}]
• Heikin Ashi: ${haColors} (${haTrend})
• SMC (20 nến): Đỉnh ${swingHigh} | Đáy ${swingLow}
• Volume Profile POC: ${pocPrice}`;
}
