const { test } = require('node:test');
const assert = require('node:assert/strict');
const express = require('express');
const jwt = require('jsonwebtoken');
const sharp = require('sharp');
sharp.cache({ files: 0 });
const fs = require('node:fs/promises');
const { randomUUID } = require('node:crypto');

// Exercise real routing, auth, validation and image conversion against an isolated adapter.
process.env.JWT_SECRET = randomUUID() + randomUUID();
const collections = new Map();
const artworks = new Map();
const matches = (row, where = {}) => Object.entries(where).every(([key, value]) => key === 'OR' ? value.some(part => matches(row, part)) : row[key] === value);
const db = {
  user: { findUnique: async ({ where }) => ({ id: where.id, role: 'USER', accountStatus: 'ACTIVE', authVersion: 0, walletAddress: null }) },
  collection: {
    async create({ data }) {
      if ([...collections.values()].some(row => row.ownerId === data.ownerId && row.name === data.name)) throw { code: 'P2002' };
      const row = { id: randomUUID(), ...data }; collections.set(row.id, row); return row;
    },
    async findUnique({ where, include }) { const row = collections.get(where.id); return row && include ? { ...row, owner: { username: 'Author' }, artworks: [...artworks.values()].filter(art => art.collectionId === row.id && !art.archivedAt && (art.tokenId != null || art.status === 'DRAFT')) } : row || null; },
    async findFirst({ where }) { return [...collections.values()].find(row => matches(row, where)) || null; },
    async findMany({ where }) { return [...collections.values()].filter(row => matches(row, where)).map(row => ({ ...row, _count: { artworks: [...artworks.values()].filter(art => art.collectionId === row.id).length } })); },
    async update({ where, data }) { const row = { ...collections.get(where.id), ...data }; collections.set(row.id, row); return row; },
    async delete({ where }) { collections.delete(where.id); for (const artwork of artworks.values()) if (artwork.collectionId === where.id) artwork.collectionId = null; },
  },
  artwork: {
    async findUnique({ where }) { return artworks.get(where.id) || null; },
    async findMany({ where }) { return [...artworks.values()].filter(row => matches(row, where)); },
    async updateMany({ where, data }) { let count = 0; for (const row of artworks.values()) if (matches(row, where)) { Object.assign(row, data); count++; } return { count }; },
  },
};
function stub(module, exports) { const id = require.resolve(module); require.cache[id] = { id, filename: id, loaded: true, exports }; }
stub('../dist/config/prisma', { prisma: db });
stub('../dist/modules/artworks/chainVisible', { currentMintedArtworkIds: async () => [] });
let cloudinaryUnavailable = false;
stub('../dist/config/cloudinary', { uploadCollectionImage: async (userId, kind, image) => {
  assert.equal(userId, 'artist');
  const meta = await sharp(image).metadata();
  assert.equal(meta.format, 'webp');
  assert.equal(meta.width, kind === 'cover' ? 1600 : 400);
  assert.equal(meta.height, kind === 'cover' ? 600 : 400);
  if (cloudinaryUnavailable) throw new Error('Cloudinary unavailable');
  return `https://res.cloudinary.com/demo/image/upload/collection-${kind}.webp`;
} });

test('collections enforce authorship, preserve sold NFTs, validate images and safely ungroup', async () => {
  const app = express(); app.use(express.json()); app.use('/collections', require('../dist/modules/collections/collections.routes').default);
  app.use((error, _req, res, _next) => res.status(error.code === 'LIMIT_FILE_SIZE' ? 413 : 500).json({ error: error.message }));
  const server = app.listen(0, '127.0.0.1'); await new Promise(resolve => server.once('listening', resolve));
  const base = `http://127.0.0.1:${server.address().port}/collections`;
  const token = id => jwt.sign({ userId: id, role: 'USER', authVersion: 0 }, process.env.JWT_SECRET);
  const request = async (path = '', { user = 'artist', method = 'GET', body } = {}, expected = 200) => {
    const form = body instanceof FormData;
    const response = await fetch(base + path, { method, headers: { ...(user ? { Authorization: `Bearer ${token(user)}` } : {}), ...(body && !form ? { 'Content-Type': 'application/json' } : {}) }, body: body ? form ? body : JSON.stringify(body) : undefined });
    const data = await response.json().catch(() => ({})); assert.equal(response.status, expected, JSON.stringify(data)); return data;
  };
  try {
    await request('', { user: null, method: 'POST', body: { name: 'Test' } }, 401);
    await request('', { method: 'POST', body: { name: 'a' } }, 400);
    await request('', { method: 'POST', body: { name: 'Unsafe image', avatarUrl: 'javascript:alert(1)' } }, 400);
    const collection = (await request('', { method: 'POST', body: { name: 'Night in Saigon', description: 'A story', ownerId: 'buyer' } }, 201)).collection;
    assert.equal(collection.ownerId, 'artist');
    await request('', { method: 'POST', body: { name: collection.name } }, 409);
    const other = (await request('', { user: 'buyer', method: 'POST', body: { name: 'Buyer collection' } }, 201)).collection;
    assert.equal((await request('/mine')).collections.length, 1);
    for (const [path, method] of [[`/${collection.id}/manage`, 'GET'], [`/${collection.id}`, 'PUT'], [`/${collection.id}`, 'DELETE']]) await request(path, { user: 'buyer', method, body: method === 'PUT' ? { name: 'Stolen' } : undefined }, 403);
    const original = { id: 'sold', title: 'Sold NFT', collectionId: null, artistId: 'artist', ownerId: 'buyer', tokenId: 7, status: 'SOLD', archivedAt: null };
    artworks.set(original.id, original);
    artworks.set('bought', { ...original, id: 'bought', artistId: 'buyer', ownerId: 'artist' });
    artworks.set('pending', { ...original, id: 'pending', artistId: 'artist', ownerId: 'artist', tokenId: null, status: 'PENDING', collectionId: collection.id });
    const body = { artworkId: 'sold' };
    await request(`/${collection.id}/artworks`, { user: 'buyer', method: 'POST', body }, 403);
    await request(`/${collection.id}/artworks`, { method: 'POST', body: { artworkId: 'bought' } }, 403);
    await request(`/${collection.id}/artworks`, { method: 'POST', body });
    assert.equal(original.ownerId, 'buyer'); assert.equal(original.tokenId, 7);
    const publicData = await request(`/${collection.id}`, { user: null });
    assert.deepEqual(publicData.collection.artworks.map(row => row.id), ['sold']);
    const managed = await request(`/${collection.id}/manage`);
    assert.equal(managed.collection.artworks.length, 2);
    assert.ok(!managed.availableArtworks.some(row => row.id === 'bought'));
    original.collectionId = other.id;
    await request(`/${collection.id}/artworks`, { method: 'POST', body }, 409);
    original.collectionId = collection.id;
    await request(`/${collection.id}/artworks`, { method: 'DELETE', body }, 204);
    assert.equal(original.collectionId, null); assert.equal(original.ownerId, 'buyer');
    await request(`/${collection.id}/artworks`, { method: 'POST', body });
    await request(`/${collection.id}`, { method: 'PUT', body: { name: 'Updated name', avatarUrl: 'ipfs://avatar', coverImageUrl: 'https://example.com/cover.webp', ownerId: 'buyer' } });
    assert.equal(collections.get(collection.id).ownerId, 'artist');
    assert.equal(collections.get(collection.id).avatarUrl, 'ipfs://avatar');
    const photo = new FormData(); photo.set('image', new Blob([await sharp({ create: { width: 20, height: 20, channels: 3, background: '#333' } }).png().toBuffer()], { type: 'image/png' }), 'cover.png');
    for (const kind of ['avatar', 'cover']) {
      photo.set('kind', kind);
      assert.equal((await request('/images', { method: 'POST', body: photo }, 201)).url, `https://res.cloudinary.com/demo/image/upload/collection-${kind}.webp`);
    }
    cloudinaryUnavailable = true;
    await request('/images', { method: 'POST', body: photo }, 503);
    cloudinaryUnavailable = false;
    const invalid = new FormData(); invalid.set('kind', 'cover'); invalid.set('image', new Blob(['invalid'], { type: 'image/png' }), 'fake.png');
    await request('/images', { method: 'POST', body: invalid }, 422);
    await request(`/${collection.id}`, { method: 'DELETE' }, 204);
    assert.equal(artworks.size, 3); assert.equal(original.collectionId, null); assert.equal(original.tokenId, 7); assert.equal(original.ownerId, 'buyer');
  } finally { server.closeAllConnections(); await new Promise(resolve => server.close(resolve)); }
});

test('publication saves only the selected author-owned collection for exhibits and mint preparation', async () => {
  const publications = [];
  const own = { id: 'upload-collection', name: 'Upload collection', ownerId: 'artist' };
  collections.set(own.id, own);
  class VerificationError extends Error {}
  stub('../dist/common/utils/imageProcessor', { processArtworkImage: async file => ({ thumbnailPath: file }) });
  stub('../dist/config/blockchain', {});
  stub('../dist/modules/artworks/chainSync', {});
  stub('../dist/modules/artworks/metadataReader', {});
  stub('../dist/modules/artworks/verification', { isMintEligible: () => true });
  stub('../dist/modules/artworks/publicationVerification', {
    VerificationError,
    checkPublication: async () => ({ id: 'verified' }),
    createVerifiedArtwork: async (_verification, data) => { publications.push(data); return { id: 'new', ...data }; },
  });
  stub('../dist/config/pinata', { uploadFileToIPFS: async () => 'ipfs://image', uploadJSONToIPFS: async () => 'ipfs://metadata' });
  const { ArtworksController } = require('../dist/modules/artworks/artworks.controller');
  async function publish(body) {
    const file = require('node:path').join(require('node:os').tmpdir(), `collection-publication-${randomUUID()}.png`);
    await fs.writeFile(file, 'fixture');
    const req = { user: { userId: 'artist', walletAddress: '0x1111111111111111111111111111111111111111' }, body: { title: 'Test artwork', price: '0.1', ...body }, file: { path: file, filename: 'art.png', originalname: 'art.png' } };
    const result = { statusCode: 200, status(code) { this.statusCode = code; return this; }, json(value) { this.data = value; return this; } };
    await ArtworksController.uploadAndPrepareMint(req, result);
    return result;
  }
  assert.equal((await publish({ mode: 'exhibit', collectionId: 'missing' })).statusCode, 403);
  assert.equal((await publish({ mode: 'mint', collectionId: 'missing' })).statusCode, 403);
  const other = [...collections.values()].find(row => row.ownerId !== 'artist');
  assert.equal((await publish({ mode: 'exhibit', collectionId: other.id })).statusCode, 403);
  for (const mode of ['exhibit', 'mint']) {
    const response = await publish({ mode, collectionId: own.id });
    assert.equal(response.statusCode, 201);
    assert.equal(publications.at(-1).collectionId, own.id);
    assert.equal(publications.at(-1).artistId, 'artist');
  }
  assert.equal((await publish({ mode: 'exhibit' })).statusCode, 201);
  assert.equal(publications.at(-1).collectionId, null);
});
