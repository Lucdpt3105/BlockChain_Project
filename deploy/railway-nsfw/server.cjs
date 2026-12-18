const http = require('node:http');
const { timingSafeEqual } = require('node:crypto');
const { createClassifier } = require('./classifier.cjs');
const RGB_BYTES = 224 * 224 * 3;

function createServer({ secret, modelName = 'MobileNetV2', classify = createClassifier(modelName) }) {
  if (!secret || secret.length < 32) throw new Error('MODERATION_SHARED_SECRET must have at least 32 characters');
  if (!['MobileNetV2', 'MobileNetV2Mid'].includes(modelName)) throw new Error('Unsupported model');
  const expected = Buffer.from(`Bearer ${secret}`);
  let active = false;
  const server = http.createServer(async (req, res) => {
    res.setHeader('Cache-Control', 'no-store');
    res.setHeader('Content-Type', 'application/json');
    const reply = (code, body) => { res.writeHead(code); res.end(JSON.stringify(body)); };
    if (req.method === 'GET' && req.url === '/health') return reply(200, { status: 'ok' });
    if (req.method !== 'POST' || req.url !== '/classify') return reply(404, { error: 'Not found' });
    const supplied = Buffer.from(req.headers.authorization || '');
    if (supplied.length !== expected.length || !timingSafeEqual(supplied, expected)) return reply(401, { error: 'Unauthorized' });
    if (req.headers['content-type'] !== 'application/octet-stream') return reply(415, { error: 'Expected raw RGB' });
    if (active) return reply(503, { error: 'Busy, retry later' });
    if (req.headers['content-length'] && Number(req.headers['content-length']) !== RGB_BYTES) return reply(400, { error: 'Expected 224x224 RGB' });
    active = true;
    try {
      const chunks = [];
      let bytes = 0;
      for await (const chunk of req) {
        bytes += chunk.length;
        if (bytes > RGB_BYTES) { reply(413, { error: 'Image too large' }); req.destroy(); return; }
        chunks.push(chunk);
      }
      if (bytes !== RGB_BYTES) return reply(400, { error: 'Expected 224x224 RGB' });
      const result = await classify(Buffer.concat(chunks));
      reply(200, result);
    } catch {
      if (!res.headersSent && !res.destroyed) reply(503, { error: 'Inference unavailable' });
    } finally { active = false; }
  });
  server.requestTimeout = 15000;
  server.headersTimeout = 10000;
  server.setTimeout(70000, socket => socket.destroy());
  server.maxConnections = 16;
  return server;
}

if (require.main === module) {
  createServer({ secret: process.env.MODERATION_SHARED_SECRET,
    modelName: process.env.MODERATION_MODEL_NAME || 'MobileNetV2',
  }).listen(Number(process.env.PORT || 8080), '0.0.0.0', () => console.log('NSFW service listening'));
}
module.exports = { createServer };
