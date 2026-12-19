const { test } = require('node:test');
const assert = require('node:assert/strict');
const { createServer } = require('node:http');
const fs = require('node:fs');
const path = require('node:path');

test('API deadlines cover headers and body, preserving caller cancellation', async () => {
  const server = createServer((req, res) => {
    if (req.url.endsWith('/headers')) return;
    res.writeHead(200, { 'Content-Type': 'application/json' });
    if (req.url.endsWith('/body')) { res.write('{'); return; }
    res.end('{"ok":true}');
  });
  await new Promise(resolve => server.listen(0, '127.0.0.1', resolve));
  const previous = process.env.NEXT_PUBLIC_API_URL;
  process.env.NEXT_PUBLIC_API_URL = `http://127.0.0.1:${server.address().port}`;
  try {
    const source = fs.readFileSync(path.join(__dirname, '../src/utils/api.js'), 'utf8');
    const { api, canOptimizeAsset } = await import(`data:text/javascript;base64,${Buffer.from(source).toString('base64')}`);
    assert.equal(canOptimizeAsset('/uploads/thumbnail.webp'), true);
    assert.equal(canOptimizeAsset('https://gateway.pinata.cloud/ipfs/example'), true);
    assert.equal(canOptimizeAsset('https://images.example.com/cover.webp'), false);
    assert.deepEqual(await api('/ok'), { ok: true });
    await assert.rejects(api('/headers', { timeoutMs: 50 }), { name: 'TimeoutError' });
    await assert.rejects(api('/body', { timeoutMs: 50 }), { name: 'TimeoutError' });
    const controller = new AbortController(); controller.abort();
    await assert.rejects(api('/headers', { signal: controller.signal }), { name: 'AbortError' });
  } finally {
    if (previous === undefined) delete process.env.NEXT_PUBLIC_API_URL;
    else process.env.NEXT_PUBLIC_API_URL = previous;
    server.closeAllConnections();
    await new Promise(resolve => server.close(resolve));
  }
});
