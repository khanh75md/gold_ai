export default async function handler(req, res) {
  if (req.method !== 'POST') {
    return res.status(405).json({ error: 'Method not allowed' });
  }

  const rawKey = process.env.VITE_GEMINI_API_KEY || process.env.GEMINI_API_KEY;
  if (!rawKey) {
    return res.status(500).json({ error: 'Server chưa nhận được biến VITE_GEMINI_API_KEY trên Vercel.' });
  }

  const apiKey = rawKey.trim();
  const { prompt } = req.body || {};

  if (!prompt) {
    return res.status(400).json({ error: 'Thiếu nội dung prompt phân tích.' });
  }

  try {
    const protocol = 'https://';
    const host = ['generativelanguage', 'googleapis', 'com'].join('.');
    const path = '/v1beta/models/gemini-2.5-flash:generateContent';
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
      return res.status(response.status).json({
        error: data.error?.message || `Lỗi từ Google API (HTTP ${response.status})`,
      });
    }

    const outputText = data.candidates?.[0]?.content?.parts?.[0]?.text || 'Không có dữ liệu phản hồi.';
    return res.status(200).json({ result: outputText });
  } catch (err) {
    return res.status(500).json({ error: `Lỗi kết nối máy chủ: ${err.message}` });
  }
}
