const { test } = require('node:test');
const assert = require('node:assert/strict');
const express = require('express');
const { ethers } = require('ethers');

function stub(name, exports) {
  const id = require.resolve(name);
  require.cache[id] = { id, filename: id, loaded: true, exports };
}
const nftAddress = '0x1111111111111111111111111111111111111111';
const marketAddress = '0x2222222222222222222222222222222222222222';
const nftInterface = new ethers.Interface(require('../src/contracts/ArtNFT.json').abi);
const marketInterface = new ethers.Interface(require('../src/contracts/ArtMarketplace.json').abi);
const artwork = {
  id: 'listed-artwork', title: 'Tác phẩm demo', description: 'Mô tả', tokenId: 1, status: 'LISTED', archivedAt: null,
  price: '0.01', metadataIpfsCid: null, updatedAt: new Date('2026-12-18T00:00:00Z'),
  owner: { walletAddress: marketAddress }, artist: { walletAddress: nftAddress },
  seedRun: null, seedOperations: [], transactions: [{ txHash: 'sale', blockNumber: 10, price: '0.01', seller: { walletAddress: nftAddress }, buyer: { walletAddress: marketAddress }, createdAt: new Date() }],
};

test('public detail responds while RPC is hung; saved history, 404s and drafts still work', async () => {
  let rejectRpc;
  let rpcCalls = 0;
  let row = artwork;
  stub('../dist/config/prisma', { prisma: { artwork: { findUnique: async () => row } } });
  stub('../dist/config/blockchain', {
    ArtNFTConfig: { address: nftAddress, chainId: 11155111 },
    getArtNFTContract: () => ({ target: nftAddress, interface: nftInterface }),
    getArtMarketplaceContract: () => ({ target: marketAddress, interface: marketInterface }),
    provider: { getBlockNumber: () => { rpcCalls++; return new Promise((_, reject) => { rejectRpc = reject; }); } },
  });
  stub('../dist/modules/artworks/metadataReader', { readArtworkAttributes: async () => [{ name: 'Style', value: 'Digital' }] });
  const { ArtworksController } = require('../dist/modules/artworks/artworks.controller');
  const app = express();
  app.get('/artworks/:id', ArtworksController.getArtworkById);
  const server = app.listen(0, '127.0.0.1');
  await new Promise(resolve => server.once('listening', resolve));
  const url = `http://127.0.0.1:${server.address().port}/artworks/listed-artwork`;
  const request = () => fetch(url, { signal: AbortSignal.timeout(1500) });
  try {
    const responses = await Promise.all([request(), request(), request()]);
    for (const response of responses) {
      assert.equal(response.status, 200);
      const body = await response.json();
      assert.equal(body.artwork.title, artwork.title);
      assert.equal(body.artwork.historyStatus, 'loading');
      assert.equal(body.artwork.history[0].txHash, 'sale');
      assert.equal(body.artwork.attributes[0].value, 'Digital');
    }
    assert.equal(rpcCalls, 1, 'simultaneous visitors share one background history job');
    rejectRpc(new Error('Infura quota exhausted'));
    await new Promise(resolve => setImmediate(resolve));
    const unavailable = await (await request()).json();
    assert.equal(unavailable.artwork.historyStatus, 'unavailable');
    assert.equal(unavailable.artwork.history[0].txHash, 'sale');
    assert.equal(rpcCalls, 1, 'offline RPC is given a cooldown');
    row = { ...artwork, tokenId: null, status: 'DRAFT' };
    assert.equal((await (await request()).json()).artwork.historyStatus, 'ready');
    assert.equal(rpcCalls, 1);
    row = { ...artwork, archivedAt: new Date() };
    assert.equal((await request()).status, 404);
    row = { ...artwork, tokenId: null, status: 'PENDING' };
    assert.equal((await request()).status, 404);
    row = null;
    assert.equal((await request()).status, 404);
  } finally {
    rejectRpc?.(new Error('test cleanup'));
    server.closeAllConnections();
    await new Promise(resolve => server.close(resolve));
  }
});

test('background history starts with recent blocks, caps work and resumes without gaps', async () => {
  const historyPath = require.resolve('../dist/modules/artworks/chainHistory');
  delete require.cache[historyPath];
  const previousDeployment = process.env.DEPLOYMENT_BLOCK;
  const previousRange = process.env.RPC_LOG_BLOCK_RANGE;
  const realNow = Date.now;
  let now = realNow();
  Date.now = () => now;
  process.env.DEPLOYMENT_BLOCK = '0';
  process.env.RPC_LOG_BLOCK_RANGE = '5000';
  const ranges = [];
  const nft = {
    target: nftAddress, interface: nftInterface,
    filters: { Transfer: () => ({}) },
    queryFilter: async (_, from, to) => {
      ranges.push([from, to]);
      if (from > 19999 || to < 19999) return [];
      const encoded = nftInterface.encodeEventLog(nftInterface.getEvent('Transfer'), [ethers.ZeroAddress, marketAddress, 1]);
      return [new ethers.EventLog({ ...encoded, address: nftAddress, blockNumber: 19999, blockHash: '0x' + 'a'.repeat(64), transactionHash: '0x' + 'b'.repeat(64), transactionIndex: 0, index: 0, removed: false }, nftInterface, nftInterface.getEvent('Transfer'))];
    },
  };
  let head = 20000;
  let blockReads = 0;
  stub('../dist/config/blockchain', {
    getArtNFTContract: () => nft,
    getArtMarketplaceContract: () => ({ target: marketAddress, interface: marketInterface }),
    provider: {
      getBlockNumber: async () => head,
      getBlock: async () => { blockReads++; return { timestamp: 1700000000 }; },
      getLogs: async ({ fromBlock, toBlock }) => {
        if (fromBlock > 19999 || toBlock < 19999) return [];
        const encode = address => ({ ...marketInterface.encodeEventLog(marketInterface.getEvent('ItemListed'), [marketAddress, address, 1, ethers.parseEther('0.01')]), transactionHash: '0x' + 'c'.repeat(64), index: 1, blockNumber: 19999 });
        return [encode(nftAddress), encode(marketAddress)];
      },
    },
  });
  try {
    const { readArtworkChainHistory } = require(historyPath);
    const source = { ...artwork, transactions: [] };
    assert.equal(readArtworkChainHistory(source).status, 'loading');
    await new Promise(resolve => setImmediate(resolve));
    const recent = readArtworkChainHistory(source);
    assert.equal(recent.status, 'partial');
    assert.deepEqual(ranges, [[15001, 20000], [10001, 15000]]);
    assert.deepEqual(recent.history.map(item => item.kind).sort(), ['LIST', 'MINT']);
    assert.equal(blockReads, 1, 'same-block event timestamps are shared');
    now += 4000;
    readArtworkChainHistory(source);
    await new Promise(resolve => setImmediate(resolve));
    assert.deepEqual(ranges.slice(2), [[5001, 10000], [1, 5000]]);
    now += 4000;
    readArtworkChainHistory(source);
    await new Promise(resolve => setImmediate(resolve));
    assert.equal(readArtworkChainHistory(source).status, 'ready');
    assert.deepEqual(ranges.at(-1), [0, 0]);
    assert.equal(ranges.length, 5, 'a cached complete result does not repeat a full scan');
    head++;
    now += 31000;
    readArtworkChainHistory(source);
    await new Promise(resolve => setImmediate(resolve));
    assert.deepEqual(ranges.at(-1), [19988, 20001], 'new activity only refreshes the head and reorg overlap');
  } finally {
    Date.now = realNow;
    for (const [key, value] of [['DEPLOYMENT_BLOCK', previousDeployment], ['RPC_LOG_BLOCK_RANGE', previousRange]]) {
      if (value === undefined) delete process.env[key]; else process.env[key] = value;
    }
  }
});
