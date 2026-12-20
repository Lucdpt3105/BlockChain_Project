const { test } = require('node:test');
const assert = require('node:assert/strict');
const { randomUUID } = require('node:crypto');
const { execFileSync } = require('node:child_process');
const path = require('node:path');

// Never load the project's .env database for this test. Default to the local Docker DB.
if (!process.env.DATABASE_URL) require('./local-config.cjs');
const url = new URL(process.env.DATABASE_URL);
if (!['localhost', '127.0.0.1', '[::1]'].includes(url.hostname)) throw new Error('API database tests require a loopback PostgreSQL URL.');
const schema = `api_test_${randomUUID().replaceAll('-', '')}`;
url.searchParams.set('schema', schema);
process.env.DATABASE_URL = url.toString();
process.env.JWT_SECRET = randomUUID() + randomUUID();
process.env.NODE_ENV = 'test';

test('collections HTTP integration with real PostgreSQL in a disposable schema', { timeout: 120000 }, async t => {
  const { PrismaClient } = require('@prisma/client');
  const prisma = new PrismaClient();
  let server;
  try {
    execFileSync(process.execPath, [require.resolve('prisma/build/index.js'), 'migrate', 'deploy'], {
      cwd: path.resolve(__dirname, '..'), env: process.env, stdio: 'pipe', timeout: 60000,
    });
    const app = require('../dist/app').default;
    server = app.listen(0, '127.0.0.1');
    await new Promise(resolve => server.once('listening', resolve));
    const base = `http://127.0.0.1:${server.address().port}`;
    const jwt = require('jsonwebtoken');
    const author = await prisma.user.create({ data: { username: 'API test author' } });
    const other = await prisma.user.create({ data: { username: 'API test other' } });
    const token = user => jwt.sign({ userId: user.id, role: user.role, authVersion: user.authVersion }, process.env.JWT_SECRET, { expiresIn: '5m' });
    const request = async (route, method = 'GET', body, user = author) => {
      const res = await fetch(base + route, {
        method, headers: { Authorization: `Bearer ${token(user)}`, ...(body ? { 'Content-Type': 'application/json' } : {}) },
        body: body ? JSON.stringify(body) : undefined, signal: AbortSignal.timeout(10000),
      });
      return { status: res.status, data: await res.json().catch(() => null) };
    };
    let collection;
    await t.test('readiness reaches PostgreSQL', async () => { assert.equal((await request('/ready')).status, 200); });
    await t.test('POST persists collection with authenticated owner', async () => {
      const result = await request('/api/collections', 'POST', { name: 'PostgreSQL API demo', description: 'Isolated test' });
      assert.equal(result.status, 201, JSON.stringify(result.data));
      collection = result.data.collection;
      assert.equal((await prisma.collection.findUniqueOrThrow({ where: { id: collection.id } })).ownerId, author.id);
    });
    await t.test('GET list and detail return persisted collection', async () => {
      const list = await request('/api/collections?search=PostgreSQL');
      assert.equal(list.status, 200);
      assert.equal(list.data.total, 1);
      const detail = await request(`/api/collections/${collection.id}`);
      assert.equal(detail.status, 200);
      assert.equal(detail.data.collection.name, collection.name);
    });
    await t.test('PUT rejects another USER with 403 and preserves data', async () => {
      assert.equal((await request(`/api/collections/${collection.id}`, 'PUT', { name: 'Unauthorized edit' }, other)).status, 403);
      assert.equal((await prisma.collection.findUniqueOrThrow({ where: { id: collection.id } })).name, collection.name);
    });
    await t.test('PUT validates input and persists owner update', async () => {
      assert.equal((await request(`/api/collections/${collection.id}`, 'PUT', { name: 'x' })).status, 400);
      assert.equal((await request(`/api/collections/${collection.id}`, 'PUT', { name: 'Updated collection' })).status, 200);
      assert.equal((await prisma.collection.findUniqueOrThrow({ where: { id: collection.id } })).name, 'Updated collection');
    });
    await t.test('DELETE ungroups an artwork without deleting it', async () => {
      const artwork = await prisma.artwork.create({ data: {
        title: 'Preserved exhibit', description: 'Test fixture', artistId: author.id, ownerId: author.id,
        collectionId: collection.id, status: 'DRAFT', price: '0', originalIpfsCid: 'ipfs://test-image', metadataIpfsCid: 'ipfs://test-metadata', thumbnailUrl: '/test.webp',
      } });
      assert.equal((await request(`/api/collections/${collection.id}`, 'DELETE')).status, 204);
      assert.equal((await prisma.artwork.findUniqueOrThrow({ where: { id: artwork.id } })).collectionId, null);
      assert.equal((await request(`/api/collections/${collection.id}`)).status, 404);
    });
  } finally {
    if (server) await new Promise(resolve => server.close(resolve));
    // schema is generated above, never supplied by the user or read from a shared schema.
    assert.match(schema, /^api_test_[a-f0-9]{32}$/);
    await prisma.$executeRawUnsafe(`DROP SCHEMA IF EXISTS "${schema}" CASCADE`);
    await prisma.$disconnect();
    const appPrisma = require.cache[require.resolve('../dist/config/prisma')]?.exports.prisma;
    if (appPrisma) await appPrisma.$disconnect();
  }
});
