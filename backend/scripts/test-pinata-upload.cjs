const assert = require('node:assert/strict');
const { test } = require('node:test');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');

test('Pinata uploads include filenames and close streams on success and rejection', async (t) => {
  const sdkPath = require.resolve('@pinata/sdk');
  const dotenvPath = require.resolve('dotenv/config');
  const configPath = require.resolve('../dist/config/pinata');
  const previousModules = [sdkPath, dotenvPath, configPath].map(id => [id, require.cache[id]]);
  const previousKey = process.env.PINATA_API_KEY;
  const previousSecret = process.env.PINATA_SECRET_API_KEY;
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'krypt-pinata-test-'));
  const filePath = path.join(dir, 'artwork.png');
  fs.writeFileSync(filePath, 'test-image-bytes');
  let upload;
  let calls = 0;
  require.cache[sdkPath] = { exports: class {
    pinFileToIPFS(stream, options) { calls++; return upload(stream, options); }
  } };
  require.cache[dotenvPath] = { exports: {} };
  delete require.cache[configPath];
  process.env.PINATA_API_KEY = 'test-key';
  process.env.PINATA_SECRET_API_KEY = 'test-secret';
  try {
    const { uploadFileToIPFS } = require(configPath);
    await t.test('preserves file contents and sends an explicit filename', async () => {
      let source;
      upload = async (stream, options) => {
        source = stream;
        assert.equal(options.pinataMetadata.name, 'Tranh nghệ thuật.png');
        const chunks = [];
        for await (const chunk of stream) chunks.push(chunk);
        assert.equal(Buffer.concat(chunks).toString(), 'test-image-bytes');
        return { IpfsHash: 'test-cid' };
      };
      assert.equal(await uploadFileToIPFS(filePath, 'Tranh nghệ thuật.png'), 'ipfs://test-cid');
      assert.equal(source.closed, true);
    });
    await t.test('closes the stream when SDK throws before consuming it', async () => {
      let source;
      const failure = new Error('SDK rejected upload');
      upload = (stream, options) => {
        source = stream;
        assert.equal(options.pinataMetadata.name, 'artwork.png');
        throw failure;
      };
      await assert.rejects(uploadFileToIPFS(filePath, ' '), error => error === failure);
      assert.equal(source.closed, true);
      assert.equal(source.destroyed, true);
    });
    await t.test('missing file rejects before calling SDK without an unhandled stream error', async () => {
      const before = calls;
      await assert.rejects(uploadFileToIPFS(path.join(dir, 'missing.png'), 'missing.png'), { code: 'ENOENT' });
      assert.equal(calls, before);
    });
  } finally {
    for (const [id, previous] of previousModules) {
      if (previous) require.cache[id] = previous;
      else delete require.cache[id];
    }
    if (previousKey === undefined) delete process.env.PINATA_API_KEY;
    else process.env.PINATA_API_KEY = previousKey;
    if (previousSecret === undefined) delete process.env.PINATA_SECRET_API_KEY;
    else process.env.PINATA_SECRET_API_KEY = previousSecret;
    fs.unlinkSync(filePath);
    fs.rmdirSync(dir);
  }
});
