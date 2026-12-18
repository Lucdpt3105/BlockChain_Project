const assert = require('node:assert/strict');
const { test } = require('node:test');
const { ethers } = require('ethers');

test('receipt validation supports routed calls without trusting foreign event emitters', async (t) => {
  const blockchainPath = require.resolve('../dist/config/blockchain');
  const prismaPath = require.resolve('../dist/config/prisma');
  const syncPath = require.resolve('../dist/modules/artworks/chainSync');
  const previous = [blockchainPath, prismaPath, syncPath].map(id => [id, require.cache[id]]);
  const nftAddress = '0xf2B84ebb8F5764fB1eB7Dbc52B83354b8437780E';
  const router = '0xdb9B1e94B5b69Df7e401DDbedE43491141047dB3';
  const market = '0x9E825Bf1BaeB55Bc4de15e3ee9B2B8a1d6F39458';
  const artist = '0x0D7609279534469014c92b0546E71b7636650019';
  const hash = '0x' + 'a'.repeat(64);
  const nft = new ethers.Contract(nftAddress, require('../src/contracts/ArtNFT.json').abi);
  const event = nft.interface.encodeEventLog(nft.interface.getEvent('ArtworkMinted'), [1, artist, 'ipfs://test-metadata']);
  const log = { address: nftAddress, ...event };
  let receipt;
  let reads = 0;
  require.cache[blockchainPath] = { exports: { provider: { async getTransactionReceipt() { reads++; return receipt; } } } };
  require.cache[prismaPath] = { exports: { prisma: {} } };
  delete require.cache[syncPath];
  try {
    const { verifiedReceipt, parsedEvents } = require(syncPath);
    await t.test('accepts direct and routed successful mint receipts', async () => {
      for (const to of [nftAddress, router]) {
        receipt = { status: 1, from: artist, to, logs: [log] };
        assert.equal(await verifiedReceipt(hash, nftAddress), receipt);
        const minted = parsedEvents(receipt, nft)[0];
        assert.equal(minted.name, 'ArtworkMinted');
        assert.equal(minted.args.tokenId, 1n);
        assert.equal(minted.args.artist, artist);
        assert.equal(minted.args.tokenURI, 'ipfs://test-metadata');
      }
    });
    await t.test('rejects missing, reverted and foreign-only receipts', async () => {
      for (const candidate of [null, { status: 0, logs: [log] }, { status: 1, to: nftAddress, logs: [] }, { status: 1, to: nftAddress, logs: [{ ...log, address: router }] }]) {
        receipt = candidate;
        await assert.rejects(verifiedReceipt(hash, nftAddress), /sai contract/);
      }
    });
    await t.test('does not decode a copied mint event emitted by a different contract', () => {
      assert.deepEqual(parsedEvents({ logs: [{ ...log, address: router }] }, nft), []);
    });
    await t.test('allows either configured contract for transfer/marketplace sync', async () => {
      for (const address of [nftAddress, market]) {
        receipt = { status: 1, to: router, logs: [{ ...log, address }] };
        assert.equal(await verifiedReceipt(hash, [nftAddress, market]), receipt);
      }
    });
    await t.test('rejects malformed hashes without making an RPC request', async () => {
      const before = reads;
      await assert.rejects(verifiedReceipt('invalid', nftAddress), /Mã giao dịch/);
      assert.equal(reads, before);
    });
  } finally {
    for (const [id, value] of previous) {
      if (value) require.cache[id] = value;
      else delete require.cache[id];
    }
  }
});
