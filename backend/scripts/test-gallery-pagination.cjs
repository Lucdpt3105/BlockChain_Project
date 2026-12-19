const { test } = require('node:test');
const assert = require('node:assert/strict');
const Module = require('node:module');
const original = Module._load;
let query;
const prisma = { category: { findMany: async () => [{ id: 'cat', name: 'Art' }] }, artwork: {
  count: async () => 25,
  findMany: async args => { query = args; return [{ id: 'one' }]; },
} };
Module._load = function(name, parent, ...args) {
  if (parent?.filename.endsWith('artworks.controller.js')) {
    if (name.endsWith('/prisma')) return { prisma };
    if (name === './chainVisible') return { currentMintedArtworkIds: async () => ['minted'] };
    if (!['express', '@prisma/client', 'ethers', 'fs'].includes(name)) return {};
  }
  return original.call(this, name, parent, ...args);
};
const { ArtworksController } = require('../dist/modules/artworks/artworks.controller');
Module._load = original;
async function request(params) {
  let body, status;
  await ArtworksController.getArtworks({ query: params }, { status(code) { status = code; return this; }, json(value) { body = value; } });
  assert.equal(status, 200, JSON.stringify(body));
  return body;
}
test('Gallery pagination preserves publication restrictions and combines search/category/type', async () => {
  const result = await request({ page: '2', limit: '12', search: ' flower ', category: 'cat', kind: 'nft' });
  assert.equal(query.skip, 12); assert.equal(query.take, 12);
  assert.equal(query.where.archivedAt, null);
  assert.deepEqual(query.where.OR[0], { id: { in: ['minted'] } });
  assert.equal(query.where.categoryId, 'cat');
  assert.deepEqual(query.where.tokenId, { not: null });
  assert.equal(query.where.AND[0].OR[0].title.contains, 'flower');
  assert.equal(result.pages, 3); assert.equal(result.total, 25);
});
test('Legacy list stays compatible; invalid pagination is bounded', async () => {
  const legacy = await request({});
  assert.equal(query.take, undefined); assert.equal(legacy.pages, undefined);
  await request({ page: '-10', limit: '900' });
  assert.equal(query.skip, 0); assert.equal(query.take, 48);
});
