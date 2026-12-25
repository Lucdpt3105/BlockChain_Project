const { test } = require('node:test');
const assert = require('node:assert/strict');

test('production and development against a remote chain read visibility without RPC or reconciliation', async () => {
  const paths = ['../dist/config/prisma', '../dist/config/blockchain', '../dist/modules/artworks/chainSync', '../dist/modules/artworks/chainVisible'].map(require.resolve);
  const previous = paths.map(id => [id, require.cache[id]]);
  const oldEnv = { NODE_ENV: process.env.NODE_ENV, CHAIN_ID: process.env.CHAIN_ID, RPC_URL: process.env.RPC_URL };
  process.env.NODE_ENV = 'production';
  process.env.CHAIN_ID = '11155111';
  let query;
  require.cache[paths[0]] = { exports: { prisma: { artwork: { findMany: async args => { query = args; return [{ id: 'confirmed' }]; } } } } };
  require.cache[paths[1]] = { exports: { getArtNFTContract() { throw new Error('Unexpected RPC'); } } };
  require.cache[paths[2]] = { exports: { reconcileArtwork() { throw new Error('Unexpected reconciliation'); } } };
  delete require.cache[paths[3]];
  try {
    const { currentMintedArtworkIds } = require(paths[3]);
    assert.deepEqual(await currentMintedArtworkIds(), ['confirmed']);
    assert.deepEqual(query.where.tokenId, { not: null });
    assert.equal(query.where.archivedAt, null);
    assert.deepEqual(query.where.OR, [{ seedRunId: null }, { seedRun: { chainId: 11155111 } }]);
    process.env.NODE_ENV = 'development';
    process.env.RPC_URL = 'https://rpc.example.test';
    assert.deepEqual(await currentMintedArtworkIds(), ['confirmed']);
    process.env.CHAIN_ID = 'invalid';
    await assert.rejects(currentMintedArtworkIds(), /CHAIN_ID/);
  } finally {
    for (const [id, value] of previous) { if (value) require.cache[id] = value; else delete require.cache[id]; }
    for (const [key, value] of Object.entries(oldEnv)) { if (value === undefined) delete process.env[key]; else process.env[key] = value; }
  }
});
