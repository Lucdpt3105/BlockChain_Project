const { test, before, after } = require('node:test');
const assert = require('node:assert/strict');
const { randomUUID } = require('node:crypto');
const SwaggerParser = require('@apidevtools/swagger-parser');
process.env.JWT_SECRET = randomUUID() + randomUUID();
// Use the real Express app and middleware; database I/O is an isolated adapter.
// These are HTTP integration tests, not evidence of a live PostgreSQL connection.
let databaseReady = true;
const id = require.resolve('../dist/config/prisma');
require.cache[id] = { id, filename: id, loaded: true, exports: { prisma: {
  $queryRaw: async () => { if (!databaseReady) throw new Error('offline'); return [{ '?column?': 1 }]; },
} } };
const app = require('../dist/app').default;
let server, base;
before(async () => {
  server = app.listen(0, '127.0.0.1');
  await new Promise(resolve => server.once('listening', resolve));
  base = `http://127.0.0.1:${server.address().port}`;
});
after(async () => { await new Promise(resolve => server.close(resolve)); });
const request = (path, options) => fetch(base + path, { ...options, signal: AbortSignal.timeout(10000) });

test('health returns service status over HTTP', async () => {
  const res = await request('/health');
  assert.equal(res.status, 200);
  const body = await res.json();
  assert.equal(body.status, 'ok');
  assert.ok(Number.isFinite(Date.parse(body.timestamp)));
});
test('readiness distinguishes database availability', async () => {
  assert.equal((await request('/ready')).status, 200);
  databaseReady = false;
  try { assert.equal((await request('/ready')).status, 503); }
  finally { databaseReady = true; }
});
test('Swagger document is valid OpenAPI and matches registered methods/paths', async () => {
  const res = await request('/api/openapi.json');
  assert.equal(res.status, 200);
  const spec = await res.json();
  await SwaggerParser.validate(structuredClone(spec));
  const routes = new Set();
  function walk(stack, prefix = '') {
    for (const layer of stack) {
      if (layer.route) {
        for (const method of Object.keys(layer.route.methods)) routes.add(`${method} ${prefix}${layer.route.path === '/' && prefix ? '' : layer.route.path}`);
      } else if (layer.name === 'router') {
        // Express 4 mount regex: extract the literal API mount prefix.
        const mount = (layer.regexp.source.match(/^\^((?:\\\/|[\w-])+)/)?.[1].replaceAll('\\/', '/') || '').replace(/\/$/, '');
        walk(layer.handle.stack, prefix + mount);
      }
    }
  }
  walk(app._router.stack);
  for (const [path, item] of Object.entries(spec.paths)) {
    for (const method of Object.keys(item)) {
      const expressPath = path.replace(/\{(\w+)\}/g, ':$1');
      assert.ok(routes.has(`${method} ${expressPath}`), `Unregistered documented route: ${method} ${path}`);
    }
  }
});
test('Swagger UI and scripts are served with a compatible CSP', async () => {
  const res = await request('/api/docs/');
  assert.equal(res.status, 200);
  assert.match(await res.text(), /swagger-ui/);
  assert.doesNotMatch(res.headers.get('content-security-policy'), /upgrade-insecure-requests/);
  for (const name of ['swagger-ui.css', 'swagger-ui-bundle.js', 'swagger-ui-init.js']) {
    const asset = await request(`/api/docs/${name}`);
    assert.equal(asset.status, 200, name);
  }
});
test('private API routes require authentication before any database action', async () => {
  for (const [path, method] of [
    ['/api/users/me', 'GET'], ['/api/artworks/mine', 'GET'],
    ['/api/collections/mine', 'GET'], ['/api/collections', 'POST'],
    ['/api/collections/example', 'PUT'], ['/api/collections/example', 'DELETE'],
    ['/api/assistant/quota', 'GET'], ['/api/assistant/chat', 'POST'], ['/api/admin/overview', 'GET'],
  ]) {
    const res = await request(path, { method });
    assert.equal(res.status, 401, `${method} ${path}`);
    assert.equal(typeof (await res.json()).error, 'string');
  }
});
test('Firebase exchange rejects missing ID token without calling Firebase', async () => {
  const res = await request('/api/auth/firebase/exchange', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: '{}' });
  assert.equal(res.status, 400);
  assert.equal(typeof (await res.json()).error, 'string');
});
test('unknown endpoints return JSON 404', async () => {
  const res = await request('/api/does-not-exist');
  assert.equal(res.status, 404);
  assert.equal(typeof (await res.json()).error, 'string');
});
