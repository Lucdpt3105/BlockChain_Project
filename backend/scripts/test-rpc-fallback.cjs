const { test } = require('node:test');
const assert = require('node:assert/strict');
const { createServer } = require('node:http');
const { once } = require('node:events');
const { ethers } = require('ethers');
const { ThrottledRpcProvider } = require('../dist/config/rpcProvider');

const chainId = 11155111;
const payload = (method, params = []) => ({ id: 1, jsonrpc: '2.0', method, params });

async function fixture(handler) {
  const calls = [];
  const server = createServer(async (req, res) => {
    try {
      const chunks = [];
      for await (const chunk of req) chunks.push(chunk);
      const body = JSON.parse(Buffer.concat(chunks).toString());
      calls.push(body);
      const reply = await handler(body);
      res.writeHead(reply.status || 200, { 'content-type': 'application/json' });
      res.end(JSON.stringify({ jsonrpc: '2.0', id: body.id, ...reply.body }));
    } catch (error) { res.writeHead(500); res.end(JSON.stringify({ error: { message: error.message } })); }
  });
  server.listen(0, '127.0.0.1');
  await once(server, 'listening');
  return {
    url: `http://127.0.0.1:${server.address().port}`,
    calls,
    close: async () => { const closed = new Promise(resolve => server.close(resolve)); server.closeAllConnections(); await closed; },
  };
}

test('HTTP 402 falls back, cools down exhausted endpoint and reads more than 2000 blocks', async () => {
  const primary = await fixture(() => ({ status: 402, body: { error: { code: -33000, message: 'daily credit limit reached' } } }));
  const backup = await fixture(req => ({ body: { result: req.method === 'eth_chainId' ? '0xaa36a7' : req.method === 'eth_getLogs' ? [] : '0x123' } }));
  const provider = new ThrottledRpcProvider(primary.url, 0, { fallbackUrls: [backup.url], chainId });
  try {
    assert.equal((await provider._send(payload('eth_blockNumber')))[0].result, '0x123');
    assert.deepEqual((await provider._send(payload('eth_getLogs', [{ fromBlock: '0x0', toBlock: '0x1387', address: '0x1111111111111111111111111111111111111111' }])))[0].result, []);
    assert.equal(primary.calls.length, 1, 'exhausted primary is not called for every subsequent request');
    const logs = backup.calls.filter(req => req.method === 'eth_getLogs');
    assert.equal(logs.length, 1);
    assert.equal(Number(logs[0].params[0].toBlock) - Number(logs[0].params[0].fromBlock) + 1, 5000);
    assert.ok(backup.calls.some(req => req.method === 'eth_chainId'));
  } finally { provider.destroy(); await Promise.all([primary.close(), backup.close()]); }
});

test('adaptive ranges cover every block exactly once and remember endpoint limits', async () => {
  const accepted = [];
  let rejected = 0;
  const node = await fixture(req => {
    const { fromBlock, toBlock, ...filter } = req.params[0];
    const from = Number(fromBlock), to = Number(toBlock);
    assert.equal(filter.address, '0x1111111111111111111111111111111111111111');
    if (to - from + 1 > 1000) {
      rejected++;
      return { body: { error: { code: -32602, message: 'block range exceeds maximum 1000 blocks' } } };
    }
    accepted.push([from, to]);
    return { body: { result: [{ blockNumber: fromBlock }] } };
  });
  const provider = new ThrottledRpcProvider(node.url, 0);
  try {
    const request = payload('eth_getLogs', [{ fromBlock: '0x0', toBlock: '0x2710', address: '0x1111111111111111111111111111111111111111' }]);
    const result = await provider._send(request);
    assert.equal(accepted[0][0], 0);
    assert.equal(accepted.at(-1)[1], 10000);
    for (let i = 1; i < accepted.length; i++) assert.equal(accepted[i][0], accepted[i - 1][1] + 1);
    assert.equal(result[0].result.length, accepted.length);
    const firstRejections = rejected;
    assert.ok(firstRejections > 0);
    await provider._send(request);
    assert.equal(rejected, firstRejections, 'range cap is remembered for later requests');
  } finally { provider.destroy(); await node.close(); }
});

test('pruned history error 4444 retries the unchanged range on a history-capable fallback', async () => {
  const primary = await fixture(req => ({ body: req.method === 'eth_chainId' ? { result: '0xaa36a7' } : req.method === 'eth_blockNumber' ? { result: '0x123' } : { error: { code: 4444, message: 'pruned history unavailable' } } }));
  let backupPruned = false;
  const backup = await fixture(req => ({ body: req.method === 'eth_chainId' ? { result: '0xaa36a7' }
    : backupPruned ? { error: { code: 4444, message: 'pruned history unavailable' } } : { result: [{ blockNumber: '0xbc4135' }] } }));
  const request = payload('eth_getLogs', [{ address: '0x1111111111111111111111111111111111111111', fromBlock: '0xbc4135', toBlock: '0xbc54bc' }]);
  const provider = new ThrottledRpcProvider(primary.url, 0, { fallbackUrls: [backup.url], chainId });
  try {
    assert.equal((await provider._send(request))[0].result.length, 1);
    assert.equal(primary.calls.filter(req => req.method === 'eth_getLogs').length, 1);
    assert.deepEqual(backup.calls.find(req => req.method === 'eth_getLogs').params, request.params, 'pruned data is not fixed by shrinking the block range');
    assert.equal((await provider._send(payload('eth_blockNumber')))[0].result, '0x123', 'pruned historical logs do not disable the primary for current state');
    backupPruned = true;
    await assert.rejects(provider._send(request), /pruned history unavailable/);
  } finally { provider.destroy(); await Promise.all([primary.close(), backup.close()]); }
});

test('wrong-chain backup is skipped and application reverts never trigger fallback', async () => {
  let unavailable = false;
  const primary = await fixture(req => {
    if (req.method === 'eth_chainId') return { body: { result: '0xaa36a7' } };
    if (unavailable) return { status: 503, body: { error: { code: -32000, message: 'service unavailable' } } };
    return { body: { error: { code: 3, message: 'execution reverted: not owner', data: '0x' } } };
  });
  const wrong = await fixture(() => ({ body: { result: '0x1' } }));
  const backup = await fixture(req => ({ body: { result: req.method === 'eth_chainId' ? '0xaa36a7' : '0x456' } }));
  const provider = new ThrottledRpcProvider(primary.url, 0, { fallbackUrls: [wrong.url, backup.url], chainId });
  try {
    const result = await provider._send(payload('eth_call', [{}, 'latest']));
    assert.equal(result[0].error.code, 3);
    assert.equal(wrong.calls.length + backup.calls.length, 0);
    unavailable = true;
    assert.equal((await provider._send(payload('eth_blockNumber')))[0].result, '0x456');
    assert.deepEqual(wrong.calls.map(req => req.method), ['eth_chainId']);
  } finally { provider.destroy(); await Promise.all([primary.close(), wrong.close(), backup.close()]); }
});

test('JSON-RPC rate limits switch endpoints; blockHash log requests remain intact', async () => {
  const primary = await fixture(req => ({ body: req.method === 'eth_chainId' ? { result: '0xaa36a7' } : { error: { code: -32005, message: 'Too Many Requests' } } }));
  const filter = { blockHash: '0x' + '1'.repeat(64), address: '0x1111111111111111111111111111111111111111' };
  const backup = await fixture(req => {
    if (req.method === 'eth_chainId') return { body: { result: '0xaa36a7' } };
    assert.deepEqual(req.params[0], filter);
    return { body: { result: [] } };
  });
  const provider = new ThrottledRpcProvider(primary.url, 0, { fallbackUrls: [backup.url], chainId });
  try { assert.deepEqual((await provider._send(payload('eth_getLogs', [filter])))[0].result, []); }
  finally { provider.destroy(); await Promise.all([primary.close(), backup.close()]); }
});

test('all unavailable or wrong-chain endpoints fail closed', async () => {
  const primary = await fixture(() => ({ status: 402, body: { error: { message: 'quota exceeded' } } }));
  const wrong = await fixture(() => ({ body: { result: '0x1' } }));
  const provider = new ThrottledRpcProvider(primary.url, 0, { fallbackUrls: [wrong.url], chainId });
  try {
    await assert.rejects(provider._send(payload('eth_blockNumber')), /CHAIN_ID|unavailable|quota/i);
    const count = primary.calls.length + wrong.calls.length;
    await assert.rejects(provider._send(payload('eth_blockNumber')), /unavailable/i);
    assert.equal(primary.calls.length + wrong.calls.length, count);
  } finally { provider.destroy(); await Promise.all([primary.close(), wrong.close()]); }
});

test('live event subscription keeps working after endpoint failover without server-side filter IDs', async () => {
  const address = '0x1111111111111111111111111111111111111111';
  const topic = ethers.id('Demo(uint256)');
  const log = {
    address, topics: [topic], data: ethers.AbiCoder.defaultAbiCoder().encode(['uint256'], [42]),
    blockNumber: '0xb', blockHash: '0x' + 'a'.repeat(64), transactionHash: '0x' + 'b'.repeat(64),
    transactionIndex: '0x0', logIndex: '0x0', removed: false,
  };
  let unavailable = false;
  const primary = await fixture(req => {
    if (unavailable) return { status: 402, body: { error: { message: 'quota exceeded' } } };
    return { body: { result: req.method === 'eth_chainId' ? '0xaa36a7' : req.method === 'eth_getLogs' ? [] : '0xa' } };
  });
  const backup = await fixture(req => ({ body: { result: req.method === 'eth_chainId' ? '0xaa36a7' : req.method === 'eth_getLogs' ? [log] : '0xb' } }));
  const provider = new ThrottledRpcProvider(primary.url, 0, { fallbackUrls: [backup.url], chainId });
  provider.pollingInterval = 50;
  let timeout;
  try {
    const received = new Promise(resolve => provider.on({ address, topics: [topic] }, resolve));
    // Let the listener establish its initial block on the primary endpoint.
    await provider.getBlockNumber();
    await new Promise(resolve => setTimeout(resolve, 100));
    unavailable = true;
    const event = await Promise.race([received, new Promise((_, reject) => { timeout = setTimeout(() => reject(new Error('No event after fallback')), 4000); })]);
    assert.equal(event.transactionHash, log.transactionHash);
    assert.equal(Number(ethers.AbiCoder.defaultAbiCoder().decode(['uint256'], event.data)[0]), 42);
    assert.ok(backup.calls.some(req => req.method === 'eth_getLogs'));
    assert.ok([...primary.calls, ...backup.calls].every(req => !/Filter/.test(req.method)));
  } finally {
    clearTimeout(timeout);
    await provider.removeAllListeners();
    provider.destroy();
    await Promise.all([primary.close(), backup.close()]);
  }
});
