const assert = require('node:assert/strict');
const { test } = require('node:test');
const { spawnSync } = require('node:child_process');
const { randomUUID } = require('node:crypto');
const express = require('express');

test('gallery likes, comments and follows enforce account ownership', async () => {
  if (!process.env.DATABASE_URL) require('./local-config.cjs');
  const schema = `social_test_${randomUUID().replaceAll('-', '')}`;
  const url = new URL(process.env.DATABASE_URL);
  url.searchParams.set('schema', schema);
  process.env.DATABASE_URL = url.toString();
  process.env.JWT_SECRET = randomUUID() + randomUUID();
  process.env.NODE_ENV = 'test';
  const pushed = spawnSync(process.execPath, [require.resolve('prisma/build/index.js'), 'db', 'push', '--skip-generate'], { cwd: require('node:path').resolve(__dirname, '..'), env: process.env, encoding: 'utf8' });
  if (pushed.status !== 0) console.error("Schema push failed:", pushed.stdout, pushed.stderr);
  assert.equal(pushed.status, 0, pushed.stderr);
  const { prisma } = require('../dist/config/prisma');
  const { accessTokenFor } = require('../dist/modules/auth/auth.service');
  const app = express(); app.use(express.json()); app.use('/api/social', require('../dist/modules/social/social.routes').default);
  const server = app.listen(0, '127.0.0.1');
  await new Promise(resolve => server.once('listening', resolve));
  const base = `http://127.0.0.1:${server.address().port}/api/social`;
  async function request(path, token, method = 'GET', body, status = 200) {
    const response = await fetch(base + path, { method, headers: { ...(token ? { Authorization: `Bearer ${token}` } : {}), ...(body ? { 'Content-Type': 'application/json' } : {}) }, body: body && JSON.stringify(body) });
    const data = await response.json();
    assert.equal(response.status, status, JSON.stringify(data));
    return data;
  }
  try {
    const artist = await prisma.user.create({ data: { username: 'Artist' } });
    const viewer = await prisma.user.create({ data: { username: 'Viewer' } });
    const other = await prisma.user.create({ data: { username: 'Other' } });
    const artwork = await prisma.artwork.create({ data: { title: 'Display', price: '0', thumbnailUrl: 'https://example.com/preview.jpg', originalIpfsCid: 'https://example.com/original.jpg', artistId: artist.id, ownerId: artist.id, status: 'DRAFT' } });
    const hidden = await prisma.artwork.create({ data: { title: 'Hidden', price: '0', thumbnailUrl: 'https://example.com/x.jpg', originalIpfsCid: 'https://example.com/x.jpg', artistId: artist.id, ownerId: artist.id, status: 'PENDING' } });
    const viewerToken = accessTokenFor(viewer);
    const otherToken = accessTokenFor(other);
    await request(`/artworks/${artwork.id}/like`, null, 'PUT', null, 401);
    await request(`/artworks/${hidden.id}/like`, viewerToken, 'PUT', null, 404);
    await request(`/artworks/${artwork.id}/comments`, viewerToken, 'POST', { body: ' ' }, 400);
    assert.equal((await request(`/artworks/${artwork.id}/like`, viewerToken, 'PUT')).likes, 1);
    assert.equal((await request(`/artworks/${artwork.id}/like`, viewerToken, 'PUT')).likes, 1);
    const posted = await request(`/artworks/${artwork.id}/comments`, viewerToken, 'POST', { body: 'Wonderful work' }, 201);
    assert.equal((await request(`/artworks/${artwork.id}`)).entries[0].body, 'Wonderful work');
    await request(`/artworks/${artwork.id}/comments/${posted.comment.id}`, otherToken, 'DELETE', null, 403);
    await request(`/artworks/${artwork.id}/comments/${posted.comment.id}`, viewerToken, 'DELETE');
    assert.equal((await request(`/artworks/${artwork.id}`)).comments, 0);
    await request(`/artists/${viewer.id}/follow`, viewerToken, 'PUT', null, 400);
    assert.equal((await request(`/artists/${artist.id}/follow`, viewerToken, 'PUT')).followers, 1);
    assert.equal((await request(`/artists/${artist.id}/follow`, viewerToken, 'PUT')).followers, 1);
    assert.deepEqual((await request('/me', viewerToken)).followedArtistIds, [artist.id]);
    assert.equal((await request(`/artists/${artist.id}/follow`, viewerToken, 'DELETE')).followers, 0);
  } catch (error) { console.error("Social test failure:", error); throw error; } finally {
    server.closeAllConnections();
    await new Promise(resolve => server.close(resolve));
    await prisma.$executeRawUnsafe(`DROP SCHEMA "${schema}" CASCADE`);
    await prisma.$disconnect();
  }
});
