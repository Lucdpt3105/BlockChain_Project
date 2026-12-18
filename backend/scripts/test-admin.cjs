const assert = require('node:assert/strict');
const { test, before, after } = require('node:test');
const { spawnSync } = require('node:child_process');
const { randomUUID } = require('node:crypto');
const fs = require('node:fs');
const path = require('node:path');
const os = require('node:os');

// Every run uses a new PostgreSQL schema and a new upload directory, never app data.
if (!process.env.DATABASE_URL) require('./local-config.cjs');
const backendRoot = path.resolve(__dirname, '..');
const schema = `admin_test_${randomUUID().replaceAll('-', '')}`;
const db = new URL(process.env.DATABASE_URL);
db.searchParams.set('schema', schema);
process.env.DATABASE_URL = db.toString();
process.env.JWT_SECRET = randomUUID() + randomUUID();
process.env.STORAGE_MODE = 'local';
process.env.NODE_ENV = 'test';
process.env.PINATA_API_KEY = '';
process.env.PINATA_SECRET_API_KEY = '';
process.env.CLIENT_URL = 'http://127.0.0.1:3000';
const uploadDir = fs.mkdtempSync(path.join(os.tmpdir(), 'artmarket-admin-test-'));
let prisma, server, base, admin, member, secondAdmin, adminToken, memberToken;
let category, collection, artwork, createdUser;

async function request(route, { token = adminToken, method = 'GET', body } = {}, expected = 200) {
  const form = body instanceof FormData;
  const response = await fetch(base + '/api' + route, {
    method, headers: { ...(token ? { Authorization: `Bearer ${token}` } : {}), ...(body && !form ? { 'Content-Type': 'application/json' } : {}) },
    body: body ? form ? body : JSON.stringify(body) : undefined,
  });
  const result = await response.json().catch(() => ({}));
  assert.equal(response.status, expected, `${method} ${route}: ${JSON.stringify(result)}`);
  return result;
}

before(async () => {
  const pushed = spawnSync(process.execPath, [require.resolve('prisma/build/index.js'), 'db', 'push', '--skip-generate'], { cwd: backendRoot, env: process.env, encoding: 'utf8' });
  if (pushed.status !== 0) throw new Error('Could not initialize isolated test schema.');
  process.chdir(uploadDir);
  prisma = require('../dist/config/prisma').prisma;
  const { accessTokenFor } = require('../dist/modules/auth/auth.service');
  admin = await prisma.user.create({ data: { username: 'Test Admin', role: 'ADMIN', walletAddress: '0x1111111111111111111111111111111111111111' } });
  secondAdmin = await prisma.user.create({ data: { username: 'Second Admin', role: 'ADMIN' } });
  member = await prisma.user.create({ data: { username: 'Test Member', walletAddress: '0x2222222222222222222222222222222222222222' } });
  adminToken = accessTokenFor(admin); memberToken = accessTokenFor(member);
  // CRUD fixtures use synthetic token IDs; chain validity is covered by contract
  // tests. Keep this isolated suite independent of the developer's live RPC.
  require('../dist/modules/artworks/chainVisible').currentMintedArtworkIds = async () =>
    (await prisma.artwork.findMany({ where: { tokenId: { not: null }, archivedAt: null }, select: { id: true } })).map(item => item.id);
  const express = require('express');
  const app = express(); app.use(express.json());
  app.use('/api/admin', require('../dist/modules/admin/admin.routes').default);
  app.use('/api/artworks', require('../dist/modules/artworks/artworks.routes').default);
  app.use('/api/collections', require('../dist/modules/collections/collections.routes').default);
  app.use('/api/users', require('../dist/modules/users/users.routes').default);
  app.use('/api/auth', require('../dist/modules/auth/auth.routes').default);
  app.use((error, _req, res, _next) => res.status(400).json({ error: error.message }));
  server = await new Promise(resolve => { const instance = app.listen(0, '127.0.0.1', () => resolve(instance)); });
  base = `http://127.0.0.1:${server.address().port}`;
});

after(async () => {
  if (server) await new Promise(resolve => server.close(resolve));
  if (prisma) {
    assert.match(schema, /^admin_test_[a-f0-9]{32}$/);
    await prisma.$executeRawUnsafe(`DROP SCHEMA "${schema}" CASCADE`);
    await prisma.$disconnect();
  }
  process.chdir(backendRoot);
  const target = path.resolve(uploadDir);
  assert.equal(path.dirname(target), path.resolve(os.tmpdir()));
  assert.ok(path.basename(target).startsWith('artmarket-admin-test-'));
  fs.rmSync(target, { recursive: true, force: true });
});

test('every admin resource rejects guests and ordinary users for all CRUD verbs', async () => {
  for (const kind of ['users', 'artworks', 'categories', 'collections']) {
    for (const [method, suffix] of [['GET', ''], ['POST', ''], ['GET', '/missing'], [kind === 'users' || kind === 'artworks' ? 'PATCH' : 'PUT', '/missing'], ['DELETE', '/missing']]) {
      await request(`/admin/${kind}${suffix}`, { token: null, method }, 401);
      await request(`/admin/${kind}${suffix}`, { token: memberToken, method }, 403);
    }
  }
  await request('/admin/artworks/missing/restore', { token: memberToken, method: 'POST' }, 403);
});

test('category CRUD validates slug, duplicate conflicts and missing records', async () => {
  await request('/admin/categories', { method: 'POST', body: { name: 'Bad', slug: 'Bad slug' } }, 400);
  category = (await request('/admin/categories', { method: 'POST', body: { name: 'Photography', slug: 'photography' } }, 201)).record;
  assert.equal((await request(`/admin/categories/${category.id}`)).record.name, 'Photography');
  await request('/admin/categories', { method: 'POST', body: { name: 'Duplicate', slug: category.slug } }, 409);
  await request(`/admin/categories/${category.id}`, { method: 'PUT', body: { name: 'Nature', slug: 'nature', description: 'Updated category' } });
  assert.equal((await request('/admin/categories?search=nature')).total, 1);
  await request('/admin/categories/missing', {}, 404);
});

test('admin manages another owner collection; user ownership remains enforced', async () => {
  collection = await prisma.collection.create({ data: { name: 'Member collection', ownerId: member.id } });
  await request(`/collections/${collection.id}`, { token: require('../dist/modules/auth/auth.service').accessTokenFor(secondAdmin), method: 'PUT', body: { name: 'Admin updated' } });
  await request(`/admin/collections/${collection.id}`, { method: 'PUT', body: { name: 'Edited collection', description: 'Admin moderation' } });
  assert.equal((await request(`/admin/collections/${collection.id}`)).record.owner.id, member.id);
  const own = (await request('/admin/collections', { method: 'POST', body: { name: 'Admin collection' } }, 201)).record;
  await request(`/collections/${own.id}`, { token: memberToken, method: 'PUT', body: { name: 'Unauthorized' } }, 403);
  await request(`/collections/${own.id}`, { token: memberToken, method: 'DELETE' }, 403);
  await request(`/admin/collections/${own.id}`, { method: 'DELETE' }, 204);
});

test('admin uploads artwork; validates display edits and rejects chain-field tampering', async () => {
  const sharp = require('sharp');
  const png = await sharp({ create: { width: 64, height: 64, channels: 3, background: '#635bff' } }).png().toBuffer();
  const form = new FormData(); form.append('image', new Blob([png], { type: 'image/png' }), 'admin-test.png');
  form.append('title', 'Admin artwork'); form.append('description', 'Created by admin'); form.append('price', '0.01');
  artwork = (await request('/admin/artworks', { method: 'POST', body: form }, 201)).artwork;
  assert.equal(artwork.artistId, admin.id); assert.equal(artwork.tokenId, null);
  assert.equal((await request(`/admin/artworks/${artwork.id}`)).record.title, 'Admin artwork');
  await request(`/artworks/${artwork.id}`, { token: null }, 404);
  await request(`/admin/artworks/${artwork.id}`, { method: 'PATCH', body: { title: 'Edited title', categoryId: category.id } });
  for (const body of [{ price: '1' }, { tokenId: 99 }, { ownerId: member.id }, { status: 'SOLD' }, { metadataIpfsCid: 'fake' }, { archivedAt: null }]) {
    await request(`/admin/artworks/${artwork.id}`, { method: 'PATCH', body }, 400);
  }
  await request(`/admin/artworks/${artwork.id}`, { method: 'PATCH', body: { categoryId: randomUUID() } }, 400);
  await request(`/admin/artworks/${artwork.id}`, { method: 'PATCH', body: { collectionId: collection.id } }, 400);
  const own = await prisma.collection.create({ data: { name: 'Artwork collection', ownerId: admin.id } });
  await request(`/admin/artworks/${artwork.id}`, { method: 'PATCH', body: { collectionId: own.id } });
});

test('archival removes artwork from all public views without deleting NFT history', async () => {
  await prisma.artwork.update({ where: { id: artwork.id }, data: { tokenId: 7, status: 'LISTED' } });
  const tx = await prisma.transaction.create({ data: { txHash: '0x' + 'a'.repeat(64), artworkId: artwork.id, sellerId: admin.id, buyerId: member.id, price: '0.01' } });
  assert.equal((await request('/artworks/marketplace', { token: null })).total, 1);
  await request(`/admin/artworks/${artwork.id}`, { method: 'DELETE' }, 204);
  assert.equal((await request('/artworks/marketplace', { token: null })).total, 0);
  assert.equal((await request('/artworks/marketplace?sort=recent_sale', { token: null })).total, 0);
  assert.equal((await request('/artworks', { token: null })).count, 0);
  await request(`/artworks/${artwork.id}`, { token: null }, 404);
  const profile = (await request(`/users/${admin.walletAddress}`, { token: null })).user;
  assert.equal(profile.createdArtworks.length, 0); assert.equal(profile.ownedArtworks.length, 0);
  const stored = await prisma.artwork.findUnique({ where: { id: artwork.id } });
  assert.equal((await request(`/collections/${stored.collectionId}`, { token: null })).collection.artworks.length, 0);
  assert.equal((await request('/collections', { token: null })).collections.find(item => item.id === stored.collectionId).artworkCount, 0);
  assert.equal((await prisma.transaction.findUnique({ where: { id: tx.id } })).artworkId, artwork.id);
  assert.equal(stored.tokenId, 7); assert.equal(stored.status, 'LISTED');
  await request(`/admin/artworks/${artwork.id}/restore`, { method: 'POST' });
  assert.equal((await request('/artworks/marketplace', { token: null })).total, 1);
  await request('/admin/artworks/missing', { method: 'DELETE' }, 404);
});

test('email-only users can exhibit artwork without wallet or gas', async () => {
  const { accessTokenFor } = require('../dist/modules/auth/auth.service');
  const token = accessTokenFor(secondAdmin);
  const png = await require('sharp')(Buffer.from('<svg width="96" height="96"><rect width="96" height="96" fill="white"/><circle cx="24" cy="35" r="22" fill="black"/><rect x="55" y="65" width="35" height="20" fill="blue"/></svg>')).png().toBuffer();
  const form = new FormData();
  form.append('image', new Blob([png], { type: 'image/png' }), 'exhibition.png');
  form.append('title', 'Exhibition without wallet'); form.append('mode', 'exhibit');
  const item = (await request('/artworks/upload', { method: 'POST', token, body: form }, 201)).artwork;
  assert.equal(item.tokenId, null); assert.equal(item.status, 'DRAFT'); assert.equal(Number(item.price), 0);
  assert.ok((await request('/artworks', { token: null })).artworks.some(row => row.id === item.id));
  assert.equal((await request('/artworks/marketplace?search=Exhibition', { token: null })).total, 1);
  assert.equal((await request('/artworks/marketplace?search=Exhibition&nftOnly=1', { token: null })).total, 0);
  const exhibitCollection = await prisma.collection.create({ data: { name: 'Exhibition only', ownerId: secondAdmin.id } });
  await prisma.artwork.update({ where: { id: item.id }, data: { collectionId: exhibitCollection.id } });
  assert.equal((await request('/collections?search=Exhibition only', { token: null })).total, 1);
  assert.equal((await request('/collections?search=Exhibition only&nftOnly=1', { token: null })).total, 0);
  assert.equal((await request(`/collections/${exhibitCollection.id}?nftOnly=1`, { token: null })).collection.artworks.length, 0);
  await request(`/artworks/${item.id}/prepare-mint`, { method: 'POST', token }, 403);
  await request(`/admin/artworks/${item.id}`, { method: 'DELETE' }, 204);
  assert.equal((await request('/artworks/marketplace?search=Exhibition', { token: null })).total, 0);
  await prisma.artwork.delete({ where: { id: item.id } });
  await prisma.collection.delete({ where: { id: exhibitCollection.id } });
});

test('deleting category and collection detaches rather than deletes artworks', async () => {
  const stored = await prisma.artwork.findUnique({ where: { id: artwork.id } });
  await request(`/admin/categories/${category.id}`, { method: 'DELETE' }, 204);
  await request(`/admin/collections/${stored.collectionId}`, { method: 'DELETE' }, 204);
  const kept = await prisma.artwork.findUnique({ where: { id: artwork.id } });
  assert.equal(kept.categoryId, null); assert.equal(kept.collectionId, null); assert.equal(kept.tokenId, 7);
});

test('user create/read/update rejects duplicate wallets and identity takeover fields', async () => {
  createdUser = (await request('/admin/users', { method: 'POST', body: { username: 'Created User', walletAddress: '0x3333333333333333333333333333333333333333' } }, 201)).record;
  assert.equal(createdUser.role, 'USER');
  assert.equal((await request(`/admin/users/${createdUser.id}`)).record.username, 'Created User');
  await request('/admin/users', { method: 'POST', body: { username: 'Duplicate', walletAddress: createdUser.walletAddress } }, 409);
  await request('/admin/users', { method: 'POST', body: { username: 'Zero wallet', walletAddress: '0x' + '0'.repeat(40) } }, 400);
  await request(`/admin/users/${createdUser.id}`, { method: 'PATCH', body: { username: 'Edited User', bio: 'Updated bio' } });
  for (const body of [{ email: 'takeover@example.com' }, { passwordHash: 'fake' }, { firebaseUid: 'fake' }, { walletAddress: admin.walletAddress }, { accountStatus: 'UNKNOWN' }]) {
    await request(`/admin/users/${createdUser.id}`, { method: 'PATCH', body }, 400);
  }
  const result = await request('/admin/users?search=Edited'); assert.equal(result.total, 1);
  for (const key of ['passwordHash', 'firebaseUid', 'authVersion', 'refreshTokens']) assert.equal(key in result.rows[0], false);
});

test('disable revokes access and refresh tokens; restore never resurrects old sessions', async () => {
  const { issueSession, accessTokenFor } = require('../dist/modules/auth/auth.service');
  const session = await issueSession(await prisma.user.findUnique({ where: { id: createdUser.id } }));
  await request('/users/me', { token: session.token });
  await request(`/admin/users/${createdUser.id}`, { method: 'DELETE' }, 204);
  await request('/users/me', { token: session.token }, 401);
  await request('/auth/refresh', { token: null, method: 'POST', body: { refreshToken: session.refreshToken } }, 401);
  await request(`/admin/users/${createdUser.id}`, { method: 'PATCH', body: { accountStatus: 'ACTIVE' } });
  await request('/users/me', { token: session.token }, 401);
  const restored = await prisma.user.findUnique({ where: { id: createdUser.id } });
  await request('/users/me', { token: accessTokenFor(restored) });
  await request('/admin/users/missing', { method: 'DELETE' }, 404);
});

test('self lock/demotion is blocked; role changes invalidate existing privileges', async () => {
  await request(`/admin/users/${admin.id}`, { method: 'DELETE' }, 409);
  await request(`/admin/users/${admin.id}`, { method: 'PATCH', body: { role: 'USER' } }, 409);
  const { accessTokenFor } = require('../dist/modules/auth/auth.service');
  const old = accessTokenFor(secondAdmin);
  await request(`/admin/users/${secondAdmin.id}`, { method: 'PATCH', body: { role: 'USER' } });
  await request('/admin/overview', { token: old }, 401);
  const demoted = await prisma.user.findUnique({ where: { id: secondAdmin.id } });
  await request('/admin/overview', { token: accessTokenFor(demoted) }, 403);
});

test('concurrent admin demotions preserve an active administrator', async () => {
  const other = await prisma.user.update({ where: { id: secondAdmin.id }, data: { role: 'ADMIN' } });
  const token = require('../dist/modules/auth/auth.service').accessTokenFor(other);
  const results = await Promise.all([
    fetch(`${base}/api/admin/users/${other.id}`, { method: 'PATCH', headers: { Authorization: `Bearer ${adminToken}`, 'Content-Type': 'application/json' }, body: JSON.stringify({ role: 'USER' }) }),
    fetch(`${base}/api/admin/users/${admin.id}`, { method: 'PATCH', headers: { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' }, body: JSON.stringify({ role: 'USER' }) }),
  ]);
  assert.equal(results.filter(result => result.status === 200).length, 1);
  assert.equal(await prisma.user.count({ where: { role: 'ADMIN', accountStatus: 'ACTIVE' } }), 1);
  const remaining = await prisma.user.findFirst({ where: { role: 'ADMIN', accountStatus: 'ACTIVE' } });
  adminToken = require('../dist/modules/auth/auth.service').accessTokenFor(remaining);
});

test('pagination, filters, and overview return bounded consistent results', async () => {
  for (const query of ['page=1.5', 'limit=51', 'page=-1', 'status=unknown']) await request(`/admin/users?${query}`, {}, 400);
  const page = await request('/admin/users?limit=1&page=2'); assert.equal(page.rows.length, 1); assert.equal(page.pages, 4);
  const admins = await request('/admin/users?status=ADMIN'); assert.equal(admins.total, 1);
  const overview = await request('/admin/overview'); assert.equal(overview.counts.users, 4); assert.equal(overview.counts.artworks, 1);
});

test('browser CRUD, account moderation, access gates and responsive layouts', { skip: process.env.ADMIN_UI_CHECK !== '1', timeout: 120000 }, async () => {
  await require('./test-admin-ui.cjs')({ prisma, base });
});
