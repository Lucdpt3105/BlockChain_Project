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
