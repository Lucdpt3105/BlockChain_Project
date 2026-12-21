const { test } = require('node:test');
const assert = require('node:assert/strict');
const { ethers } = require('ethers');
const { ThrottledRpcProvider, rpcPollingInterval } = require('../dist/config/rpcProvider');

test('polling defaults conserve remote credits and reject unsafe configuration', () => {
  const previous = process.env.RPC_POLLING_INTERVAL_MS;
  try {
    delete process.env.RPC_POLLING_INTERVAL_MS;
    assert.equal(rpcPollingInterval('https://rpc.example.test'), 60000);
    assert.equal(rpcPollingInterval('http://127.0.0.1:8545'), 15000);
    assert.equal(rpcPollingInterval('http://[::1]:8545'), 15000);
    process.env.RPC_POLLING_INTERVAL_MS = '120000';
    assert.equal(rpcPollingInterval('https://rpc.example.test'), 120000);
    for (const value of ['0', '-1', 'NaN', 'Infinity', '300001', '1000.5']) {
      process.env.RPC_POLLING_INTERVAL_MS = value;
      assert.throws(() => rpcPollingInterval('https://rpc.example.test'), /RPC_POLLING_INTERVAL_MS/);
    }
  } finally {
    if (previous === undefined) delete process.env.RPC_POLLING_INTERVAL_MS;
    else process.env.RPC_POLLING_INTERVAL_MS = previous;
  }
});

test('RPC queue retries gateway errors without ids and survives permanent failures', async () => {
  const original = ethers.JsonRpcProvider.prototype._send;
  const provider = new ThrottledRpcProvider('http://localhost:8545', 0);
  let calls = 0;
  let active = 0;
  let maximum = 0;
  ethers.JsonRpcProvider.prototype._send = async function(payload) {
    calls++;
    active++;
    maximum = Math.max(maximum, active);
    await new Promise(resolve => setTimeout(resolve, 5));
    active--;
    if (calls === 1) return [{ code: -32005, message: 'Too Many Requests' }];
    if (payload.method === 'revert') throw new Error('execution reverted');
    return [{ id: payload.id, result: '0x1' }];
  };
  try {
    const payload = { id: 1, jsonrpc: '2.0', method: 'eth_call', params: [] };
    const results = await Promise.all([provider._send(payload), provider._send({ ...payload, id: 2 })]);
    assert.equal(calls, 3);
    assert.equal(maximum, 1);
    assert.equal(results[0][0].result, '0x1');
    await assert.rejects(provider._send({ ...payload, method: 'revert' }), /execution reverted/);
    assert.equal(calls, 4);
    await provider._send(payload);
    assert.equal(calls, 5);
  } finally {
    ethers.JsonRpcProvider.prototype._send = original;
    provider.destroy();
  }
});
