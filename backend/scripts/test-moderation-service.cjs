const { test } = require('node:test');
const assert = require('node:assert/strict');
const { once } = require('node:events');
const sharp = require('sharp');
const { createServer } = require('../../deploy/railway-nsfw/server.cjs');

test('Fly adapter calls real NSFW service with a synthetic image', { timeout: 60000 }, async () => {
  const secret = 'local-real-model-test-at-least-32-characters';
  const server = createServer({ secret });
  server.listen(0, '127.0.0.1');
  await once(server, 'listening');
  Object.assign(process.env, { NODE_ENV: 'test', MODERATION_PROVIDER: 'remote', MODERATION_MODEL_NAME: 'MobileNetV2',
    MODERATION_SERVICE_URL: `http://127.0.0.1:${server.address().port}/classify`, MODERATION_SHARED_SECRET: secret,
    MODERATION_TIMEOUT_MS: '30000' });
  try {
    const { moderateContent } = require('../dist/modules/artworks/contentModeration');
    const image = await sharp({ create: { width: 512, height: 512, channels: 3, background: 'white' } }).png().toBuffer();
    for (let run = 0; run < 2; run++) {
      const outcome = await moderateContent(image);
      assert.ok(['PASSED', 'FLAGGED', 'BLOCKED'].includes(outcome.status), outcome.reason);
      assert.equal(outcome.modelName, 'MobileNetV2');
      assert.equal(outcome.modelVersion, 'nsfwjs@4.4.0');
      assert.equal(Object.keys(outcome.scores).length, 5);
    }
  } finally { server.closeAllConnections(); await new Promise(resolve => server.close(resolve)); }
});
