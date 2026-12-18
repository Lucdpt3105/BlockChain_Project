const assert = require('node:assert/strict');
const { test } = require('node:test');
const { spawnSync } = require('node:child_process');
const { randomUUID } = require('node:crypto');
const fs = require('node:fs');
const path = require('node:path');
const os = require('node:os');

test('exhibition seed creates display records and preserves edits on rerun', async () => {
  if (!process.env.DATABASE_URL) require('./local-config.cjs');
  const schema = `exhibition_test_${randomUUID().replaceAll('-', '')}`;
  const db = new URL(process.env.DATABASE_URL);
  db.searchParams.set('schema', schema);
  process.env.DATABASE_URL = db.toString();
  process.env.NODE_ENV = 'test';
  process.env.STORAGE_MODE = 'local';
  process.env.PINATA_API_KEY = '';
  process.env.PINATA_SECRET_API_KEY = '';
  process.env.VERIFICATION_PYTHON = path.resolve(__dirname, '../.venv-verification', process.platform === 'win32' ? 'Scripts/python.exe' : 'bin/python');
  const cwd = process.cwd();
  const temp = fs.mkdtempSync(path.join(os.tmpdir(), 'exhibition-test-'));
  let prisma;
  try {
    const pushed = spawnSync(process.execPath, [require.resolve('prisma/build/index.js'), 'db', 'push', '--skip-generate'], { cwd: path.resolve(__dirname, '..'), env: process.env, encoding: 'utf8' });
    assert.equal(pushed.status, 0, pushed.stderr);
    process.chdir(temp);
    prisma = require('../dist/config/prisma').prisma;
    const { seedExhibition } = require('../dist/seed/exhibition');
    await assert.rejects(() => seedExhibition(201), /integer/);
    process.env.NODE_ENV = 'production';
    await assert.rejects(() => seedExhibition(1), /Pinata/);
    process.env.NODE_ENV = 'test';
    assert.deepEqual(await seedExhibition(2), { created: 2, skipped: 0 });
    const artworks = await prisma.artwork.findMany({ include: { fingerprint: true, artist: true } });
    assert.equal(artworks.length, 2);
    for (const artwork of artworks) {
      assert.equal(artwork.status, 'DRAFT');
      assert.equal(artwork.tokenId, null);
      assert.equal(artwork.price.toString(), '0');
      assert.equal(artwork.artistId, artwork.ownerId);
      assert.equal(artwork.artist.walletAddress, null);
      assert.equal(artwork.artist.email, null);
      assert.equal(artwork.artist.passwordHash, null);
      assert.equal(artwork.artist.role, 'USER');
      assert.ok(artwork.collectionId && artwork.categoryId && artwork.fingerprint);
      for (const uri of [artwork.originalIpfsCid, artwork.thumbnailUrl, artwork.metadataIpfsCid]) {
        assert.ok(fs.existsSync(path.join(temp, new URL(uri).pathname)));
      }
    }
    const edited = await prisma.artwork.update({ where: { id: artworks[0].id }, data: { title: 'Admin edited', archivedAt: new Date() } });
    assert.deepEqual(await seedExhibition(2), { created: 0, skipped: 2 });
    assert.deepEqual(await prisma.artwork.findUnique({ where: { id: edited.id } }), edited);
    assert.equal(await prisma.artwork.count(), 2);
    assert.equal(await prisma.transaction.count(), 0);
    assert.equal(await prisma.seedRun.count(), 0);
    assert.equal(await prisma.artworkVerification.count(), 0);
  } finally {
    if (prisma) {
      await prisma.$executeRawUnsafe(`DROP SCHEMA "${schema}" CASCADE`);
      await prisma.$disconnect();
    }
    process.chdir(cwd);
    fs.rmSync(temp, { recursive: true, force: true });
  }
});
