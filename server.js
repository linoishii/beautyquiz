const http = require('http');
const https = require('https');
const fs = require('fs');
const path = require('path');

const PORT = 8080;

function sendJSON(res, status, obj) {
  const body = JSON.stringify(obj);
  res.writeHead(status, { 'Content-Type': 'application/json; charset=utf-8' });
  res.end(body);
}

function serveFile(res, filePath) {
  fs.readFile(filePath, (err, content) => {
    if (err) { res.writeHead(404); res.end('Not found'); return; }
    const ext = path.extname(filePath).toLowerCase();
    const ct = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css' }[ext] || 'text/plain';
    res.writeHead(200, { 'Content-Type': ct + '; charset=utf-8' });
    res.end(content);
  });
}

const server = http.createServer((req, res) => {
  res.setHeader('Access-Control-Allow-Origin', '*');
  res.setHeader('Access-Control-Allow-Methods', 'GET, POST, OPTIONS');
  res.setHeader('Access-Control-Allow-Headers', 'Content-Type');

  if (req.method === 'OPTIONS') { res.writeHead(204); res.end(); return; }

  const urlPath = req.url.split('?')[0];

  if (urlPath === '/api/analyze' && req.method === 'POST') {
    const chunks = [];
    req.on('data', chunk => chunks.push(chunk));
    req.on('end', () => {
      let parsed;
      try {
        parsed = JSON.parse(Buffer.concat(chunks).toString());
      } catch (e) {
        sendJSON(res, 400, { error: { message: 'Invalid JSON: ' + e.message } });
        return;
      }

      const { apiKey, imageBase64, mediaType, prompt } = parsed;
      if (!apiKey) { sendJSON(res, 400, { error: { message: 'APIキーが空です' } }); return; }
      if (!imageBase64) { sendJSON(res, 400, { error: { message: '画像データがありません' } }); return; }

      const payload = JSON.stringify({
        model: 'claude-opus-4-5',
        max_tokens: 400,
        messages: [{ role: 'user', content: [
          { type: 'image', source: { type: 'base64', media_type: mediaType || 'image/jpeg', data: imageBase64 } },
          { type: 'text', text: prompt }
        ]}]
      });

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

      const apiReq = https.request(options, apiRes => {
        const respChunks = [];
        apiRes.on('data', c => respChunks.push(c));
        apiRes.on('end', () => {
          const respBody = Buffer.concat(respChunks).toString();
          console.log('Anthropic status:', apiRes.statusCode);
          console.log('Anthropic response (first 200):', respBody.substring(0, 200));
          try {
            JSON.parse(respBody);
            res.writeHead(apiRes.statusCode, { 'Content-Type': 'application/json; charset=utf-8' });
            res.end(respBody);
          } catch (e) {
            sendJSON(res, 500, { error: { message: 'APIエラー (status ' + apiRes.statusCode + '): ' + respBody.substring(0, 300) } });
          }
        });
      });

      apiReq.on('error', e => {
        sendJSON(res, 500, { error: { message: 'API接続エラー: ' + e.message } });
      });

      apiReq.write(payload);
      apiReq.end();
    });
    return;
  }

  // 静的ファイル
  const filePath = path.join(__dirname, urlPath === '/' ? 'index.html' : urlPath);
  serveFile(res, filePath);
});

server.listen(PORT, () => {
  console.log('\n  =============================');
  console.log('  AI Beauty Diagnosis');
  console.log('  http://localhost:' + PORT);
  console.log('  =============================\n');
  console.log('  Ctrl+C で停止\n');
});
