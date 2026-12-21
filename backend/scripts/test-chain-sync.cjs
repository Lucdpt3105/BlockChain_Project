const { test } = require('node:test');
const assert = require('node:assert/strict');
const { ethers } = require('ethers');

function stub(module, exports) {
  const id = require.resolve(module);
  require.cache[id] = { id, filename: id, loaded: true, exports };
}

test('confirmed receipt sync works with pruned history and preserves transaction validation and idempotency', async t => {
  const nftAddress = '0x1111111111111111111111111111111111111111';
  const marketAddress = '0x2222222222222222222222222222222222222222';
  const seller = '0x3333333333333333333333333333333333333333';
  const buyer = '0x4444444444444444444444444444444444444444';
  const nextBuyer = '0x5555555555555555555555555555555555555555';
  const nftInterface = new ethers.Interface(require('../src/contracts/ArtNFT.json').abi);
  const marketInterface = new ethers.Interface(require('../src/contracts/ArtMarketplace.json').abi);
  const hash = letter => '0x' + letter.repeat(64);
  const marketLog = (name, args) => ({ address: marketAddress, ...marketInterface.encodeEventLog(marketInterface.getEvent(name), args) });
  const nftLog = (name, args) => ({ address: nftAddress, ...nftInterface.encodeEventLog(nftInterface.getEvent(name), args) });
  const saleReceipt = (letter, from = seller, to = buyer) => ({
    hash: hash(letter), status: 1, blockNumber: 100, from: to,
    logs: [nftLog('Transfer', [from, to, 1]), marketLog('ItemSold', [to, from, nftAddress, 1, ethers.parseEther('0.25')])],
  });
  let records = new Map(), users = new Map();
  let artwork, owner, active, failCommit;
  const receipts = new Map();
  const ranges = [];
  const reset = () => {
    records = new Map(); users = new Map();
    artwork = { id: 'art', tokenId: 1, metadataIpfsCid: 'ipfs://demo', ownerId: seller, artistId: seller, status: 'LISTED' };
    owner = buyer; active = false; failCommit = false; ranges.length = 0;
  };
  const prisma = {
    artwork: { findUnique: async () => artwork, findUniqueOrThrow: async () => artwork },
    $transaction: async run => {
      const nextRecords = new Map(records), nextUsers = new Map(users);
      let updated = artwork;
      const result = await run({
        user: { upsert: async ({ where, create }) => {
          const user = nextUsers.get(where.walletAddress) || { id: where.walletAddress, ...create };
          nextUsers.set(where.walletAddress, user); return user;
        } },
        transaction: {
          upsert: async ({ where, create }) => {
            if (failCommit) throw new Error('database temporarily unavailable');
            if (!nextRecords.has(where.txHash)) nextRecords.set(where.txHash, create);
            return nextRecords.get(where.txHash);
          },
          count: async () => nextRecords.size,
        },
        artwork: { update: async ({ data }) => { updated = { ...artwork, ...data }; return updated; } },
      });
      records = nextRecords; users = nextUsers; artwork = updated;
      return result;
    },
  };
  stub('../dist/config/prisma', { prisma });
  stub('../dist/config/blockchain', {
    ArtNFTConfig: { address: nftAddress, chainId: 11155111 },
    provider: {
      send: async method => { assert.equal(method, 'eth_blockNumber'); return '0x78'; },
      getTransactionReceipt: async txHash => receipts.get(txHash),
    },
    getArtNFTContract: () => ({ target: nftAddress, interface: nftInterface, ownerOf: async () => owner }),
    getArtMarketplaceContract: () => ({
      target: marketAddress, interface: marketInterface,
      getListing: async () => ({ active, price: ethers.parseEther('0.25') }),
      filters: { ItemSold: () => ({}) },
      queryFilter: async (_, from, to) => { ranges.push([from, to]); throw new Error('pruned history unavailable'); },
    }),
  });
  const { reconcileArtwork } = require('../dist/modules/artworks/chainSync');
  const { ArtworksController } = require('../dist/modules/artworks/artworks.controller');
  const callSync = async (receipt, wallet = receipt.from) => {
    receipts.set(receipt.hash, receipt);
    const res = { statusCode: 200, status(code) { this.statusCode = code; return this; }, json(body) { this.body = body; } };
    await ArtworksController.syncTransaction({ params: { id: 'art' }, body: { txHash: receipt.hash }, user: { userId: wallet, walletAddress: wallet } }, res);
    return res;
  };
  const oldDeployment = process.env.DEPLOYMENT_BLOCK;
  process.env.DEPLOYMENT_BLOCK = '0';
  try {
    await t.test('API sync and retry record a confirmed sale without eth_getLogs', async () => {
      reset();
      const receipt = saleReceipt('a');
      const response = await callSync(receipt);
      assert.equal(response.statusCode, 200, JSON.stringify(response.body));
      assert.equal(response.body.artwork.ownerId, buyer);
      assert.equal(response.body.artwork.status, 'SOLD');
      assert.equal(records.get(receipt.hash).price, '0.25');
      assert.equal(records.get(receipt.hash).blockNumber, 100);
      assert.equal((await callSync(receipt)).statusCode, 200);
      assert.equal(records.size, 1, 'retry never duplicates a sale');
      owner = nextBuyer;
      await callSync(receipt);
      assert.equal(artwork.ownerId, nextBuyer, 'retrying an old receipt does not restore stale ownership');
      assert.deepEqual(ranges, []);
    });
    await t.test('different simultaneous receipts are each committed; identical retries are deduplicated', async () => {
      reset(); owner = nextBuyer;
      const first = saleReceipt('b'), second = saleReceipt('c', buyer, nextBuyer);
      const firstTask = reconcileArtwork('art', first);
      const secondTask = reconcileArtwork('art', second);
      assert.equal(reconcileArtwork('art', first), firstTask);
      await Promise.all([firstTask, secondTask]);
      assert.equal(records.size, 2);
      assert.ok(records.has(first.hash)); assert.ok(records.has(second.hash));
      assert.equal(artwork.ownerId, nextBuyer);
      assert.deepEqual(ranges, []);
    });
    await t.test('listing, price update, cancellation, mint and transfer receipts need no historical replay', async () => {
      for (const logs of [
        [marketLog('ItemListed', [seller, nftAddress, 1, 10])],
        [marketLog('ListingPriceUpdated', [seller, nftAddress, 1, 20])],
        [marketLog('ItemCanceled', [seller, nftAddress, 1])],
        [nftLog('ArtworkMinted', [1, seller, 'ipfs://demo']), nftLog('Transfer', [ethers.ZeroAddress, seller, 1])],
        [nftLog('Transfer', [seller, buyer, 1])],
      ]) {
        reset(); active = true;
        await reconcileArtwork('art', { ...saleReceipt('d'), logs });
        assert.equal(artwork.status, 'LISTED', 'status follows current chain state');
        assert.equal(records.size, 0);
        assert.deepEqual(ranges, []);
      }
    });
    await t.test('reverted, foreign-emitter, wrong-NFT, wrong-token and wrong-wallet receipts are rejected', async () => {
      reset();
      const receipt = saleReceipt('e');
      for (const bad of [
        { ...receipt, status: 0 },
        { ...receipt, logs: receipt.logs.map(log => ({ ...log, address: buyer })) },
        { ...receipt, logs: [marketLog('ItemSold', [buyer, seller, buyer, 1, 10])] },
        { ...receipt, logs: [marketLog('ItemSold', [buyer, seller, nftAddress, 2, 10])] },
      ]) await assert.rejects(reconcileArtwork('art', bad), /Receipt/);
      assert.equal((await callSync(receipt, seller)).statusCode, 400);
      assert.equal(records.size, 0);
      assert.deepEqual(ranges, []);
    });
    await t.test('a failed database commit can be retried with the same receipt', async () => {
      reset(); failCommit = true;
      const receipt = saleReceipt('f');
      await assert.rejects(reconcileArtwork('art', receipt), /database temporarily/);
      assert.equal(records.size, 0);
      failCommit = false;
      await reconcileArtwork('art', receipt);
      assert.equal(records.size, 1);
    });
    await t.test('receipt sync never advances the separate full-history replay cursor', async () => {
      reset();
      await reconcileArtwork('art', saleReceipt('a'));
      await assert.rejects(reconcileArtwork('art'), /pruned history/);
      assert.equal(ranges[0][0], 0, 'single receipt must not cause older sales to be skipped');
    });
  } finally {
    if (oldDeployment === undefined) delete process.env.DEPLOYMENT_BLOCK; else process.env.DEPLOYMENT_BLOCK = oldDeployment;
  }
});
