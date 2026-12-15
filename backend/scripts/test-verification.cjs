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
const schema = `verification_test_${randomUUID().replaceAll('-', '')}`;
const db = new URL(process.env.DATABASE_URL);
db.searchParams.set('schema', schema);
process.env.DATABASE_URL = db.toString();
process.env.JWT_SECRET = randomUUID() + randomUUID();
process.env.STORAGE_MODE = 'local';
process.env.NODE_ENV = 'test';
process.env.PINATA_API_KEY = '';
process.env.PINATA_SECRET_API_KEY = '';
process.env.CLIENT_URL = 'http://127.0.0.1:3000';
const uploadDir = fs.mkdtempSync(path.join(os.tmpdir(), 'artmarket-verification-test-'));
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
  // Only replace inference in the isolated integration suite; fingerprinting,
  // ownership, persistence and HTTP publication remain real.
  require('../dist/modules/artworks/contentModeration').moderateContent = async () => ({
    status: modelStatus, scores: { Drawing: 0, Neutral: 1, Sexy: 0, Hentai: 0, Porn: 0 },
    explicitScore: 0, reason: 'test inference', checkedAt: new Date(),
    modelName: 'test', modelVersion: 'test', policyVersion: 'test'
  });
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
    assert.match(schema, /^verification_test_[a-f0-9]{32}$/);
    await prisma.$executeRawUnsafe(`DROP SCHEMA "${schema}" CASCADE`);
    await prisma.$disconnect();
  }
  process.chdir(backendRoot);
  const target = path.resolve(uploadDir);
  assert.equal(path.dirname(target), path.resolve(os.tmpdir()));
  assert.ok(path.basename(target).startsWith('artmarket-verification-test-'));
  fs.rmSync(target, { recursive: true, force: true });
});


let modelStatus = 'PASSED';
let bytes, verification, published;
function form(image, fields = {}) {
  const body = new FormData(); body.append('image', new Blob([image], { type: 'image/png' }), 'image.png');
  for (const [key, value] of Object.entries(fields)) body.append(key, value);
  return body;
}
async function check(image = bytes, token = memberToken) {
  return (await request('/artworks/verifications/check', { method: 'POST', token, body: form(image) }, 201)).verification;
}
function upload(image, id, mode = 'exhibit') { return { method: 'POST', token: memberToken, body: form(image, { title: 'Verified art', mode, price: '0.1', ...(id ? { verificationId: id } : {}) }) }; }
test('valid image passes, private preview requires ownership, altered file is denied', async () => {
  bytes = await require('sharp')(Buffer.from('<svg width="128" height="128"><rect width="128" height="128" fill="white"/><circle cx="30" cy="40" r="20" fill="blue"/><rect x="70" y="80" width="30" height="40" fill="black"/></svg>')).png().toBuffer();
  verification = await check(); assert.equal(verification.status, 'PASSED');
  await request(`/artworks/verifications/${verification.id}/preview`, { token: null }, 401);
  await request(`/artworks/verifications/${verification.id}`, { token: require('../dist/modules/auth/auth.service').accessTokenFor(secondAdmin) }, 404);
  const changed = await require('sharp')(bytes).resize(64).png().toBuffer();
  await request('/artworks/upload', upload(changed, verification.id), 409);
  await request('/artworks/upload', { ...upload(bytes, verification.id), token: adminToken }, 403);
});
test('simultaneous publication admits only one copy, repeat check detects exact and resized copies', async () => {
  const second = await check();
  const { createVerifiedArtwork } = require('../dist/modules/artworks/publicationVerification');
  const data = { title: 'Race', price: '0', status: 'DRAFT', artistId: member.id, ownerId: member.id, originalIpfsCid: 'ipfs://test', metadataIpfsCid: 'ipfs://test-meta', thumbnailUrl: '/test.webp' };
  const results = await Promise.allSettled([createVerifiedArtwork(verification.id, data), createVerifiedArtwork(second.id, data)]);
  assert.equal(results.filter(r => r.status === 'fulfilled').length, 1);
  published = results.find(r => r.status === 'fulfilled').value;
  assert.equal((await check()).result, 'EXACT_DUPLICATE');
  const similar = await check(await require('sharp')(bytes).resize(256).png().toBuffer());
  assert.ok(['HIGH_SIMILARITY', 'POTENTIAL_DUPLICATE'].includes(similar.result));
  await request('/artworks/upload', upload(bytes), 403);
});
test('flagged, blocked and failed inference cannot publish either mode or reach storage', async () => {
  const pinata = require('../dist/config/pinata');
  const original = pinata.uploadFileToIPFS; let calls = 0;
  pinata.uploadFileToIPFS = async () => { calls++; throw new Error('Storage must not be reached'); };
  try {
    for (const status of ['FLAGGED', 'BLOCKED', 'FAILED']) {
      modelStatus = status;
      const result = await check();
      for (const mode of ['exhibit', 'mint']) await request('/artworks/upload', upload(bytes, result.id, mode), status === 'FAILED' ? 503 : 403);
      if (status === 'FAILED') await request(`/artworks/verifications/${result.id}/review`, { method: 'POST', body: { decision: 'APPROVED', reason: 'Cannot override failure' } }, 400);
    }
    assert.equal(calls, 0);
  } finally { pinata.uploadFileToIPFS = original; modelStatus = 'PASSED'; }
});
test('manual review requires declaration and admin, binds approval to original, allows publication', async () => {
  const result = await check();
  await request(`/artworks/verifications/${result.id}/review`, { method: 'POST', body: { decision: 'APPROVED', reason: 'Reviewed license' } }, 400);
  await request(`/artworks/verifications/${result.id}/review-request`, { method: 'POST', token: memberToken, body: { declaration: true } });
  await request(`/artworks/verifications/${result.id}/review`, { method: 'POST', token: memberToken, body: { decision: 'APPROVED', reason: 'Reviewed license' } }, 403);
  await request(`/artworks/verifications/${result.id}/review`, { method: 'POST', body: { decision: 'APPROVED', reason: 'Reviewed license' } });
  const item = (await request('/artworks/upload', upload(bytes, result.id), 201)).artwork;
  assert.equal(item.status, 'DRAFT'); assert.equal(item.tokenId, null);
  await request(`/artworks/${item.id}/prepare-mint`, { method: 'POST', token: memberToken });
  assert.equal(await prisma.moderationDecision.count({ where: { verificationId: result.id } }), 1);
});
test('expired approval and unchecked legacy artwork cannot be minted', async () => {
  await prisma.artworkVerification.updateMany({ where: { artworkId: published.id }, data: { expiresAt: new Date(0) } });
  const bound = await prisma.artworkVerification.findUnique({ where: { artworkId: published.id } });
  await request('/artworks/upload', upload(bytes, bound.id), 403);
  const legacy = await prisma.artwork.create({ data: { title: 'Legacy', price: '0', status: 'DRAFT', artistId: member.id, ownerId: member.id, originalIpfsCid: 'ipfs://legacy', metadataIpfsCid: 'ipfs://legacy-meta', thumbnailUrl: '/test.webp' } });
  await request(`/artworks/${legacy.id}/prepare-mint`, { method: 'POST', token: memberToken }, 403);
});
test('NSFW thresholds and invalid scores are handled deterministically', () => {
  const { decideModeration } = require('../dist/modules/artworks/contentModeration');
  assert.equal(decideModeration({ Drawing: 0, Neutral: 1, Sexy: 0, Hentai: 0, Porn: 0 }).status, 'PASSED');
  assert.equal(decideModeration({ Drawing: 0, Neutral: .2, Sexy: .7, Hentai: 0, Porn: .1 }).status, 'FLAGGED');
  assert.equal(decideModeration({ Drawing: 0, Neutral: .1, Sexy: 0, Hentai: .4, Porn: .5 }).status, 'BLOCKED');
  assert.throws(() => decideModeration({ Drawing: NaN, Neutral: 0, Sexy: 0, Hentai: 0, Porn: 0 }));
});

test('browser blocks duplicates and supports admin approval and resume', { skip: process.env.VERIFICATION_UI_CHECK !== '1', timeout: 120000 }, async () => {
  await require('./test-verification-ui.cjs')({ prisma, base, bytes });
});
