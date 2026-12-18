const { test } = require('node:test');
const assert = require('node:assert/strict');
const { ethers } = require('ethers');
const { ThrottledRpcProvider } = require('../dist/config/rpcProvider');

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
