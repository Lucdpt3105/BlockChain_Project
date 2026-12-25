const { test } = require('node:test');
const assert = require('node:assert/strict');
const { ethers } = require('ethers');

test('two filters decode every supported event and ignore unrelated NFTs; startup is recoverable', async () => {
  const paths = ['../dist/config/prisma', '../dist/config/blockchain', '../dist/modules/artworks/chainSync', '../dist/listeners/blockchainListener'].map(require.resolve);
  const previous = paths.map(id => [id, require.cache[id]]);
  const oldEnabled = process.env.BLOCKCHAIN_LISTENER_ENABLED;
  const nftAddress = '0x1111111111111111111111111111111111111111';
  const otherAddress = '0x2222222222222222222222222222222222222222';
  const nftInterface = new ethers.Interface(require('../src/contracts/ArtNFT.json').abi);
  const marketInterface = new ethers.Interface(require('../src/contracts/ArtMarketplace.json').abi);
  const subscriptions = [];
  const synced = [];
  const txHash = '0x' + 'a'.repeat(64);
  let fail = true;
  let lookups = 0;
  require.cache[paths[0]] = { exports: { prisma: { artwork: { findUnique: async ({ where }) => {
    lookups++;
    return { id: String(where.tokenId), metadataIpfsCid: 'ipfs://metadata' };
  } } } } };
  require.cache[paths[1]] = { exports: {
    getArtNFTContract: () => ({ target: nftAddress, interface: nftInterface, tokenURI: async id => id === 99 ? 'ipfs://foreign' : 'ipfs://metadata' }),
    getArtMarketplaceContract: () => ({ target: otherAddress, interface: marketInterface }),
    provider: {
      pollingInterval: 60000,
      on: async (filter, listener) => { subscriptions.push({ filter, listener }); if (fail && subscriptions.length === 2) throw new Error('registration failed'); },
      off: async filter => { const index = subscriptions.findIndex(s => s.filter === filter); if (index >= 0) subscriptions.splice(index, 1); },
    },
  } };
  require.cache[paths[2]] = { exports: {
    verifiedReceipt: async hash => { assert.equal(hash, txHash); return { hash }; },
    reconcileArtwork: async (id, receipt) => { assert.equal(receipt.hash, txHash); synced.push(id); },
  } };
  delete require.cache[paths[3]];
  try {
    const { startBlockchainListener } = require(paths[3]);
    delete process.env.BLOCKCHAIN_LISTENER_ENABLED;
    await startBlockchainListener();
    assert.equal(subscriptions.length, 0, 'on-demand mode is the default');
    process.env.BLOCKCHAIN_LISTENER_ENABLED = 'false';
    await startBlockchainListener();
    assert.equal(subscriptions.length, 0);
    process.env.BLOCKCHAIN_LISTENER_ENABLED = 'true';
    await startBlockchainListener();
    assert.equal(subscriptions.length, 0, 'partial subscriptions are cleaned up');
    fail = false;
    await Promise.all([startBlockchainListener(), startBlockchainListener()]);
    assert.equal(subscriptions.length, 2);
    assert.equal(subscriptions[0].filter.topics[0].length, 4);
    const emitMarket = (name, values) => subscriptions[0].listener({ ...marketInterface.encodeEventLog(marketInterface.getEvent(name), values), transactionHash: txHash });
    emitMarket('ItemListed', [otherAddress, nftAddress, 1, 10]);
    emitMarket('ItemSold', [otherAddress, otherAddress, nftAddress, 2, 10]);
    emitMarket('ItemCanceled', [otherAddress, nftAddress, 3]);
    emitMarket('ListingPriceUpdated', [otherAddress, nftAddress, 4, 20]);
    emitMarket('ItemListed', [otherAddress, otherAddress, 8, 10]);
    emitMarket('ItemSold', [otherAddress, otherAddress, otherAddress, 9, 10]);
    const emitTransfer = tokenId => subscriptions[1].listener({ ...nftInterface.encodeEventLog(nftInterface.getEvent('Transfer'), [otherAddress, otherAddress, tokenId]), transactionHash: txHash });
    emitTransfer(5);
    emitTransfer(99);
    await new Promise(resolve => setImmediate(resolve));
    assert.deepEqual(synced.sort(), ['1', '2', '3', '4', '5']);
    assert.equal(lookups, 6, 'foreign NFT contracts never trigger DB or RPC reads');
  } finally {
    for (const [id, value] of previous) { if (value) require.cache[id] = value; else delete require.cache[id]; }
    if (oldEnabled === undefined) delete process.env.BLOCKCHAIN_LISTENER_ENABLED;
    else process.env.BLOCKCHAIN_LISTENER_ENABLED = oldEnabled;
  }
});
