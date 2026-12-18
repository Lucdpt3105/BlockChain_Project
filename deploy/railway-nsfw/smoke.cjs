// Synthetic input, loopback only. Also run in CI with Docker's 512 MB / 1 CPU limit.
const assert = require('node:assert/strict');
const { createServer } = require('./server.cjs');

(async () => {
  const secret = 'container-smoke-test-secret-at-least-32-characters';
  const server = createServer({ secret });
  await new Promise(resolve => server.listen(0, '127.0.0.1', resolve));
  try {
    for (let run = 1; run <= 3; run++) {
      const start = Date.now();
      const response = await fetch(`http://127.0.0.1:${server.address().port}/classify`, {
        method: 'POST', headers: { Authorization: `Bearer ${secret}`, 'Content-Type': 'application/octet-stream' },
        body: Buffer.alloc(224 * 224 * 3, 128),
      });
      const result = await response.json();
      assert.equal(response.status, 200);
      assert.equal(result.modelName, 'MobileNetV2');
      assert.equal(Object.keys(result.scores).length, 5);
      const values = Object.values(result.scores);
      assert.ok(values.every(value => Number.isFinite(value) && value >= 0 && value <= 1));
      assert.ok(Math.abs(values.reduce((sum, value) => sum + value, 0) - 1) < 0.02);
      console.log(JSON.stringify({ run, status: response.status, model: result.modelName,
        elapsedMs: Date.now() - start, rssMiB: Math.round(process.memoryUsage().rss / 1048576),
        peakRssMiB: Math.round(process.resourceUsage().maxRSS / 1024) }));
    }
  } finally { server.closeAllConnections(); await new Promise(resolve => server.close(resolve)); }
})().catch(error => { console.error(error); process.exitCode = 1; });
