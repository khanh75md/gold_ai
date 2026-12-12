      const prompt = `Chuyên gia Sniper MT5 XM. Mã: ${symbol} | Giá hiện tại: ${cur} | Khung: ${tf} | Giờ VN: ${clock} (${session}) | Tin: ${note}.
DỮ LIỆU ĐA KHUNG EMA 10/50 & ATR(14):
${tech}

QUY TẮC PHÂN TÍCH, ATR & CHỐT LỜI:
1. Bắt buộc toán học: BUY/BUY LIMIT thì SL < ENTRY < TP1 < TP2; SELL/SELL LIMIT thì SL > ENTRY > TP1 > TP2.
2. Tính chuẩn theo chỉ số ATR(14) thực tế của khung ${tf}:
   - Khoảng cách SL bắt buộc bằng khoảng 1.2 x ATR (chống quét râu).
   - Khoảng cách TP1 bằng 1.5 x ATR, TP2 bằng 2.5 x ATR.
3. Xác định lệnh chính dựa trên hợp lưu 3 khung M5, M15, H1 (EMA 10/50 + HA + RSI) tại vùng đệm EMA10 - EMA50 (cách ${cur} tối đa 1.5 x ATR).
4. Cảnh báo chốt lời (TP) dựa riêng vào khung H4 (EMA10/50).

TRẢ LỜI ĐÚNG 8 DÒNG SAU:
WINRATE: [60-92]% ([Cao/Trung bình/Khả thi])
• LỆNH CHÍNH: [BUY / BUY LIMIT / SELL / SELL LIMIT]
• ENTRY: [Mức giá quanh EMA10/50 sát ${cur}]
• SL: [Cắt lỗ chuẩn 1.2xATR]
• TP1 / TP2: [Chốt lời 1 / Chốt lời 2 chuẩn ATR]
• BIÊN ĐỘ ATR(14): [Ghi rõ giá trị ATR(14) khung ${tf} + mức SL an toàn]
• CẢNH BÁO TP (H4): [GỒNG TP2 XA hoặc CHỐT TP1 SỚM + mốc EMA10/50 H4]
• XU HƯỚNG & HỦY: [Tóm tắt EMA10/50 M5-H1 + Mốc STOP/Hủy Limit nếu chạm TP1 hoặc hết hạn]`;
