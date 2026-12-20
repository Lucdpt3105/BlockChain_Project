const { test } = require("node:test");
const assert = require("node:assert/strict");
const { ethers } = require("ethers");
const transfer = import("../src/utils/ethTransfer.js");
const navigation = import("../src/utils/navigation.js");
const sender = "0x1111111111111111111111111111111111111111";
const recipient = "0x2222222222222222222222222222222222222222";
const hash = `0x${"a".repeat(64)}`;

function wallet(overrides = {}) {
  const calls = [];
  return { calls, request: async request => {
    calls.push(request);
    if (overrides[request.method]) return overrides[request.method](request, calls);
    return ({ eth_accounts: [sender], eth_chainId: "0xaa36a7", eth_estimateGas: "0x5208", eth_gasPrice: "0x3b9aca00", eth_getBalance: ethers.utils.parseEther("0.05").toHexString(), eth_sendTransaction: hash })[request.method];
  } };
}

test("collection query and detail route have distinct active navigation", async () => {
  const { primaryNavSection } = await navigation;
  assert.equal(primaryNavSection("/collections", "collections"), "collections");
  assert.equal(primaryNavSection("/collections", "all"), "explore");
  assert.equal(primaryNavSection("/collections", null), "explore");
  assert.equal(primaryNavSection("/collections/example", null), "collections");
  assert.equal(primaryNavSection("/profile/collections", null), "collections");
  assert.equal(primaryNavSection("/profile/collections/new", null), "collections");
  assert.equal(primaryNavSection("/profile/collections/example", null), "collections");
  assert.equal(primaryNavSection("/profile/personal", null), null);
  assert.equal(primaryNavSection("/dashboard/collection", null), "mine");
});

test("validates address and ETH as exact wei without floating point", async () => {
  const { validateTransfer } = await transfer;
  assert.equal(validateTransfer(recipient, "0.000000000000000001").value.toString(), "1");
  for (const [to, amount] of [["bad", "0.005"], [ethers.constants.AddressZero, "0.005"], [recipient, "0"], [recipient, "-1"], [recipient, "1e-3"], [recipient, "0.0000000000000000001"]]) assert.throws(() => validateTransfer(to, amount));
});

test("sends once to the specified recipient, with exact amount and Sepolia chain ID", async () => {
  const { sendSepoliaEth } = await transfer;
  const injected = wallet();
  assert.equal(await sendSepoliaEth(injected, { sender, recipient, amount: "0.005" }), hash);
  const sends = injected.calls.filter(call => call.method === "eth_sendTransaction");
  assert.equal(sends.length, 1);
  assert.equal(sends[0].params[0].from, sender);
  assert.equal(sends[0].params[0].to.toLowerCase(), recipient);
  assert.equal(sends[0].params[0].chainId, "0xaa36a7");
  assert.equal(ethers.BigNumber.from(sends[0].params[0].value).toString(), "5000000000000000");
});

test("blocks insufficient gas funds, wrong chain, changed sender and changes during preflight", async () => {
  const { sendSepoliaEth } = await transfer;
  const scenarios = [
    { eth_getBalance: () => ethers.utils.parseEther("0.005").toHexString() },
    { eth_chainId: () => "0x1" },
    { eth_accounts: () => [recipient] },
    { eth_chainId: (_request, calls) => calls.filter(call => call.method === "eth_chainId").length > 1 ? "0x1" : "0xaa36a7" },
    { eth_accounts: (_request, calls) => [calls.filter(call => call.method === "eth_accounts").length > 1 ? recipient : sender] },
  ];
  for (const overrides of scenarios) {
    const injected = wallet(overrides);
    await assert.rejects(sendSepoliaEth(injected, { sender, recipient, amount: "0.005" }));
    assert.ok(!injected.calls.some(call => call.method === "eth_sendTransaction"));
  }
});

test("wallet rejection surfaces without retrying the transaction", async () => {
  const { sendSepoliaEth, transferError } = await transfer;
  const injected = wallet({ eth_sendTransaction: () => { throw { code: 4001 }; } });
  await assert.rejects(sendSepoliaEth(injected, { sender, recipient, amount: "0.005" }), error => /đã hủy/.test(transferError(error)));
  assert.equal(injected.calls.filter(call => call.method === "eth_sendTransaction").length, 1);
});
