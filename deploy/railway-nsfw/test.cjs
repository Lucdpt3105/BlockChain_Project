const { test } = require('node:test');
const assert = require('node:assert/strict');
const { once } = require('node:events');
const { createServer } = require('./server.cjs');
const secret = 'test-only-secret-with-at-least-32-characters';
const rgb = Buffer.alloc(224 * 224 * 3);

test('service authenticates, bounds payload, rejects concurrent work, and recovers after inference failure', async () => {
  let calls = 0;
  let release;
  let failure = false;
  const server = createServer({ secret, classify: async data => {
    assert.equal(data.length, rgb.length);
    calls++;
    if (failure) throw new Error('test failure');
    await new Promise(resolve => { release = resolve; });
    return { scores: { Neutral: 1 }, modelName: 'test' };
  } });
  server.listen(0, '127.0.0.1');
  await once(server, 'listening');
  const base = `http://127.0.0.1:${server.address().port}`;
  const post = (body = rgb, token = secret, type = 'application/octet-stream') => fetch(base + '/classify', {
    method: 'POST', headers: { Authorization: `Bearer ${token}`, 'Content-Type': type }, body,
  });
  try {
    assert.equal((await fetch(base + '/health')).status, 200);
    assert.equal((await post(rgb, 'wrong')).status, 401);
    assert.equal((await post(rgb, secret, 'application/json')).status, 415);
    assert.equal((await post(Buffer.alloc(3))).status, 400);
    assert.equal(calls, 0);
    const first = post();
    while (!release) await new Promise(resolve => setTimeout(resolve, 5));
    assert.equal((await post()).status, 503);
    release();
    assert.equal((await first).status, 200);
    failure = true;
    assert.equal((await post()).status, 503);
    assert.equal((await post()).status, 503);
    assert.equal(calls, 3);
  } finally { server.closeAllConnections(); await new Promise(resolve => server.close(resolve)); }
});
