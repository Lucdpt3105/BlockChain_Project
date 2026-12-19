const { test } = require('node:test');
const assert = require('node:assert/strict');
const Module = require('node:module');
const express = require('express');
const jwt = require('jsonwebtoken');
const secret = 'fixture-secret-only-for-liked-artworks-tests';
const queries = [];
const prisma = {
  user: { findUnique: async ({ where }) => ({ id: where.id, role: 'USER', walletAddress: null, accountStatus: 'ACTIVE', authVersion: 0 }) },
  artworkLike: {
    count: async ({ where }) => { queries.push(where); return where.userId === 'alice' ? 13 : 0; },
    findMany: async args => { queries.push(args); return args.where.userId === 'alice' ? [{ artwork: { id: 'liked-display', tokenId: null, status: 'DRAFT' } }] : []; },
  },
};
const load = Module._load;
Module._load = function(name, parent, ...args) {
  if (name.endsWith('/config/prisma')) return { prisma };
  if (name.endsWith('/config/security')) return { jwtSecret: secret };
  return load.call(this, name, parent, ...args);
};
const router = require('../dist/modules/social/social.routes').default;
Module._load = load;
test('liked list requires authentication, scopes by session, supports display art and bounds pagination', async () => {
  const app = express(); app.use('/social', router);
  const server = app.listen(0, '127.0.0.1');
  await new Promise(resolve => server.once('listening', resolve));
  const url = `http://127.0.0.1:${server.address().port}/social/me/likes`;
  const headers = id => ({ Authorization: `Bearer ${jwt.sign({ userId: id }, secret)}` });
  try {
    assert.equal((await fetch(url)).status, 401);
    assert.equal(queries.length, 0);
    const response = await fetch(url + '?page=2&search=flower&userId=bob', { headers: headers('alice') });
    const result = await response.json();
    assert.equal(response.headers.get('cache-control'), 'private, no-store');
    assert.equal(result.artworks[0].tokenId, null); assert.equal(result.pages, 2);
    const query = queries.find(item => item.take);
    assert.equal(query.where.userId, 'alice'); assert.equal(query.skip, 12); assert.equal(query.take, 12);
    assert.equal(query.where.artwork.archivedAt, null);
    assert.deepEqual(query.where.artwork.OR[1], { status: 'DRAFT', tokenId: null });
    assert.equal(query.where.artwork.AND[0].OR[0].title.contains, 'flower');
    assert.deepEqual((await (await fetch(url + '?userId=alice', { headers: headers('bob') })).json()).artworks, []);
    assert.equal((await fetch(url + '?page=-1', { headers: headers('alice') })).status, 400);
  } finally { server.closeAllConnections(); await new Promise(resolve => server.close(resolve)); }
});
