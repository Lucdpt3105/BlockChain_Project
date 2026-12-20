const assert = require('node:assert/strict');
const { test } = require('node:test');
const sharp = require('sharp');

test('Cloudinary avatar upload uses a signed user folder and returns CDN URL', async () => {
  const previousUrl = process.env.CLOUDINARY_URL;
  const previousFetch = global.fetch;
  process.env.CLOUDINARY_URL = 'cloudinary://demo-key:demo-secret@demo-cloud';
  const { uploadAvatar, listAvatars } = require('../dist/config/cloudinary');
  const userId = '9aa13e1d-2317-46be-a451-7734e8b037f3';
  const image = await sharp({ create: { width: 800, height: 500, channels: 3, background: '#3659a8' } }).png().toBuffer();
  try {
    global.fetch = async (url, options) => {
      if (options.method === 'POST') {
        assert.equal(new URL(url).hostname, 'api.cloudinary.com');
        assert.equal(options.body.get('folder'), `krypt/avatars/${userId}`);
        assert.ok(options.body.get('signature'));
        const file = options.body.get('file');
        assert.equal(file.type, 'image/webp');
        assert.equal((await sharp(Buffer.from(await file.arrayBuffer())).metadata()).width, 512);
        return { ok: true, json: async () => ({ secure_url: 'https://res.cloudinary.com/demo-cloud/image/upload/avatar.webp', public_id: `krypt/avatars/${userId}/one` }) };
      }
      assert.equal(new URL(url).searchParams.get('prefix'), `krypt/avatars/${userId}/`);
      assert.ok(options.headers.Authorization.startsWith('Basic '));
      return { ok: true, json: async () => ({ resources: [{ secure_url: 'https://res.cloudinary.com/demo-cloud/image/upload/avatar.webp', public_id: `krypt/avatars/${userId}/one` }] }) };
    };
    assert.equal(await uploadAvatar(userId, image), 'https://res.cloudinary.com/demo-cloud/image/upload/avatar.webp');
    assert.equal((await listAvatars(userId)).images.length, 1);
  } finally {
    global.fetch = previousFetch;
    if (previousUrl === undefined) delete process.env.CLOUDINARY_URL;
    else process.env.CLOUDINARY_URL = previousUrl;
  }
});

test('Cloudinary collection uploads use separate user/kind folders and handle failures', async () => {
  const previousUrl = process.env.CLOUDINARY_URL;
  const previousFetch = global.fetch;
  process.env.CLOUDINARY_URL = 'cloudinary://demo-key:demo-secret@demo-cloud';
  const { uploadCollectionImage } = require('../dist/config/cloudinary');
  const image = await sharp({ create: { width: 400, height: 400, channels: 3, background: '#3659a8' } }).webp().toBuffer();
  try {
    for (const kind of ['avatar', 'cover']) {
      const folder = `krypt/collections/author/${kind}`;
      global.fetch = async (url, options) => {
        assert.equal(new URL(url).hostname, 'api.cloudinary.com');
        assert.equal(options.body.get('folder'), folder);
        assert.ok(options.body.get('signature'));
        assert.equal(options.body.get('file').name, `collection-${kind}.webp`);
        return { ok: true, json: async () => ({ secure_url: `https://res.cloudinary.com/demo-cloud/image/upload/${kind}.webp`, public_id: `${folder}/one` }) };
      };
      assert.match(await uploadCollectionImage('author', kind, image), /res\.cloudinary\.com/);
    }
    global.fetch = async () => ({ ok: false, json: async () => ({ error: 'unavailable' }) });
    await assert.rejects(uploadCollectionImage('author', 'cover', image), /Cloudinary/);
    delete process.env.CLOUDINARY_URL;
    await assert.rejects(uploadCollectionImage('author', 'avatar', image), /chưa được cấu hình/);
  } finally {
    global.fetch = previousFetch;
    if (previousUrl === undefined) delete process.env.CLOUDINARY_URL;
    else process.env.CLOUDINARY_URL = previousUrl;
  }
});
