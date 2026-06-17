const https = require('https');

module.exports = async function handler(req, res) {
  res.setHeader('Access-Control-Allow-Origin', '*');
  res.setHeader('Access-Control-Allow-Methods', 'POST, OPTIONS');
  res.setHeader('Access-Control-Allow-Headers', 'Content-Type');

  if (req.method === 'OPTIONS') { res.status(204).end(); return; }
  if (req.method !== 'POST') { res.status(405).json({ error: { message: 'Method Not Allowed' } }); return; }

  const { apiKey, imageBase64, mediaType, prompt } = req.body || {};
  if (!apiKey)       { res.status(400).json({ error: { message: 'APIキーが空です' } }); return; }
  if (!imageBase64)  { res.status(400).json({ error: { message: '画像データがありません' } }); return; }

  const payload = JSON.stringify({
    model: 'claude-opus-4-5',
    max_tokens: 400,
    messages: [{ role: 'user', content: [
      { type: 'image', source: { type: 'base64', media_type: mediaType || 'image/jpeg', data: imageBase64 } },
      { type: 'text', text: prompt }
    ]}]
  });

  return new Promise((resolve) => {
    const options = {
      hostname: 'api.anthropic.com',
      path: '/v1/messages',
      method: 'POST',
      headers: {
        'x-api-key': apiKey,
        'anthropic-version': '2023-06-01',
        'content-type': 'application/json',
        'content-length': Buffer.byteLength(payload)
      }
    };

    const apiReq = https.request(options, (apiRes) => {
      const chunks = [];
      apiRes.on('data', c => chunks.push(c));
      apiRes.on('end', () => {
        const body = Buffer.concat(chunks).toString();
        try {
          const parsed = JSON.parse(body);
          res.status(apiRes.statusCode).json(parsed);
        } catch (e) {
          res.status(500).json({ error: { message: 'APIレスポンスの解析に失敗: ' + body.substring(0, 200) } });
        }
        resolve();
      });
    });

    apiReq.on('error', (e) => {
      res.status(500).json({ error: { message: 'API接続エラー: ' + e.message } });
      resolve();
    });

    apiReq.write(payload);
    apiReq.end();
  });
};
