const { test } = require('node:test');
const assert = require('node:assert/strict');
const http = require('node:http');
const { once } = require('node:events');
const sharp = require('sharp');

test('remote moderation validates responses, fails closed, times out, and never loads TensorFlow on Fly', async () => {
  const secret = 'test-only-shared-secret-at-least-32-characters';
  let mode = 'safe';
  const scores = { Drawing: 0, Neutral: 1, Sexy: 0, Hentai: 0, Porn: 0 };
  const upstream = http.createServer(async (req, res) => {
    assert.equal(req.headers.authorization, `Bearer ${secret}`);
    assert.equal(req.headers['content-type'], 'application/octet-stream');
    const chunks = [];
    for await (const chunk of req) chunks.push(chunk);
    assert.equal(Buffer.concat(chunks).length, 224 * 224 * 3);
    if (mode === 'timeout') return;
    if (mode === 'unavailable') { res.writeHead(503); return res.end(); }
    if (mode === 'oversized') return res.end(' '.repeat(9000));
    if (mode === 'malformed') return res.end('{');
    res.end(JSON.stringify({ modelName: mode === 'mismatch' ? 'wrong' : 'MobileNetV2', modelVersion: 'nsfwjs@4.4.0',
      scores: mode === 'invalid' ? { ...scores, Neutral: 4 } : mode === 'blocked' ? { ...scores, Neutral: 0, Porn: 1 } : scores }));
  });
  upstream.listen(0, '127.0.0.1');
  await once(upstream, 'listening');
  Object.assign(process.env, { NODE_ENV: 'test', MODERATION_PROVIDER: 'remote', MODERATION_MODEL_NAME: 'MobileNetV2',
    MODERATION_SERVICE_URL: `http://127.0.0.1:${upstream.address().port}/classify`, MODERATION_SHARED_SECRET: secret,
    MODERATION_TIMEOUT_MS: '300', MODERATION_MAX_CONCURRENT: '1' });
  const { moderateContent } = require('../dist/modules/artworks/contentModeration');
  const image = await sharp({ create: { width: 1024, height: 1024, channels: 3, background: 'white' } }).png().toBuffer();
  try {
    assert.equal((await moderateContent(image)).status, 'PASSED');
    mode = 'blocked'; assert.equal((await moderateContent(image)).status, 'BLOCKED');
    for (const failure of ['invalid', 'mismatch', 'malformed', 'oversized', 'unavailable', 'timeout']) {
      mode = failure;
      const result = await moderateContent(image);
      assert.equal(result.status, 'FAILED', failure);
      assert.equal(result.scores, null);
    }
    // Let the abort complete before testing recovery and malformed input.
    await new Promise(resolve => setTimeout(resolve, 30));
    mode = 'safe'; assert.equal((await moderateContent(image)).status, 'PASSED');
    assert.equal((await moderateContent(Buffer.alloc(20))).status, 'FAILED');
    assert.ok(!Object.keys(require.cache).some(file => /node_modules[\\/](@tensorflow|nsfwjs)[\\/]/.test(file)));
  } finally { upstream.closeAllConnections(); await new Promise(resolve => upstream.close(resolve)); }
});
