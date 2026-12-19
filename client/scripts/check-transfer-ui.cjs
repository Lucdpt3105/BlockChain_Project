const assert = require("node:assert/strict");
const { resolve } = require("node:path");

module.exports = async function checkTransferUi(browser, screenshots) {
  const page = await browser.newPage({ viewport: { width: 1440, height: 1000 } });
  const errors = []; page.on("pageerror", error => errors.push(error.message));
  await page.addInitScript(() => {
    const listeners = {};
    window.mockWallet = { address: "0x1111111111111111111111111111111111111111", chain: "0xaa36a7", balance: "0xb1a2bc2ec50000", receipt: null, reject: false, sends: [], confirmed: false };
    window.ethereum = {
      isMetaMask: true,
      on: (name, callback) => { (listeners[name] ||= []).push(callback); },
      removeListener: (name, callback) => { listeners[name] = (listeners[name] || []).filter(item => item !== callback); },
      request: async ({ method, params }) => {
        const mock = window.mockWallet;
        if (method === "eth_chainId") return mock.chain;
        if (method === "net_version") return String(Number(mock.chain));
        if (method === "eth_accounts" || method === "eth_requestAccounts") return [mock.address];
        if (method === "eth_getBalance") return mock.balance;
        if (method === "eth_gasPrice") return "0x3b9aca00";
        if (method === "eth_estimateGas") return "0x5208";
        if (method === "eth_getTransactionReceipt") return mock.receipt;
        if (method === "wallet_switchEthereumChain") { mock.chain = params[0].chainId; (listeners.chainChanged || []).forEach(callback => callback(mock.chain)); return null; }
        if (method === "eth_sendTransaction") {
          mock.sends.push(params[0]);
          await new Promise(done => { mock.confirm = done; });
          if (mock.reject) throw { code: 4001, message: "User rejected" };
          return `0x${"a".repeat(64)}`;
        }
        throw new Error(`Unsupported fixture method: ${method}`);
      },
    };
  });
  try {
    await page.goto("http://127.0.0.1:3108/collections?tab=collections");
    const nav = page.getByRole("navigation", { name: "Điều hướng chính" });
    await page.waitForFunction(() => document.querySelector('a[aria-label="Bộ sưu tập"]')?.getAttribute("aria-current") === "page");
    assert.equal(await nav.getByRole("link", { name: "Khám phá", exact: true }).getAttribute("aria-current"), null);
    await nav.getByRole("link", { name: "Khám phá", exact: true }).click();
    await page.waitForFunction(() => document.querySelector('a[aria-label="Khám phá"]')?.getAttribute("aria-current") === "page");
    assert.equal(await nav.getByRole("link", { name: "Bộ sưu tập", exact: true }).getAttribute("aria-current"), null);
    await page.goBack();
    await page.waitForFunction(() => document.querySelector('a[aria-label="Bộ sưu tập"]')?.getAttribute("aria-current") === "page");
    await page.locator(".guide-menu summary").click();
    await page.getByRole("button", { name: /Chuyển ETH/ }).click();
    const dialog = page.getByRole("dialog", { name: "Chuyển ETH", exact: true });
    await dialog.waitFor();
    await dialog.getByText("0.05 SepoliaETH", { exact: true }).waitFor();
    await dialog.getByLabel("Đến ví (Recipient)").fill("0x1111111111111111111111111111111111111111");
    await dialog.getByText(/Địa chỉ nhận trùng ví gửi/).waitFor();
    await dialog.getByLabel("Đến ví (Recipient)").fill("0x2222222222222222222222222222222222222222");
    await dialog.getByRole("button", { name: "0.002", exact: true }).click();
    assert.equal(await dialog.getByLabel("Số lượng (ETH)").inputValue(), "0.002");
    await page.setViewportSize({ width: 390, height: 844 });
    await page.screenshot({ path: resolve(screenshots, "transfer-mobile.png") });
    assert.ok(await dialog.evaluate(node => node.getBoundingClientRect().width <= innerWidth));
    await page.setViewportSize({ width: 1440, height: 1000 });
    await page.screenshot({ path: resolve(screenshots, "transfer-desktop.png") });
    await dialog.getByRole("button", { name: "Gửi ETH", exact: true }).click();
    await dialog.getByText("Đang chờ xác nhận trong MetaMask", { exact: true }).waitFor();
    await page.waitForFunction(() => typeof window.mockWallet.confirm === "function");
    await page.evaluate(() => window.mockWallet.confirm());
    await dialog.getByText("Đang xử lý trên mạng", { exact: true }).waitFor();
    assert.equal(await dialog.getByText("Thành công", { exact: true }).count(), 0);
    assert.equal(await dialog.getByRole("link", { name: /Etherscan Sepolia/ }).getAttribute("href"), `https://sepolia.etherscan.io/tx/0x${"a".repeat(64)}`);
    await page.evaluate(() => { window.mockWallet.receipt = { status: "0x1" }; });
    await dialog.getByText("Thành công", { exact: true }).waitFor();
    assert.equal(await page.evaluate(() => window.mockWallet.sends.length), 1);
    const sent = await page.evaluate(() => window.mockWallet.sends[0]);
    assert.equal(BigInt(sent.value), 2000000000000000n);
    assert.equal(sent.chainId, "0xaa36a7");
    await page.screenshot({ path: resolve(screenshots, "transfer-success.png") });

    await dialog.getByRole("button", { name: "Giao dịch mới" }).click();
    await dialog.getByLabel("Đến ví (Recipient)").fill("not-an-address");
    await dialog.getByRole("button", { name: "Gửi ETH", exact: true }).click();
    await dialog.getByRole("alert").filter({ hasText: /địa chỉ ví nhận hợp lệ/ }).waitFor();
    assert.equal(await page.evaluate(() => window.mockWallet.sends.length), 1);
    await dialog.getByLabel("Đến ví (Recipient)").fill("0x2222222222222222222222222222222222222222");
    await page.evaluate(() => { window.mockWallet.reject = true; });
    await dialog.getByRole("button", { name: "Gửi ETH", exact: true }).click();
    await page.waitForFunction(() => window.mockWallet.sends.length === 2);
    await page.evaluate(() => window.mockWallet.confirm());
    await dialog.getByRole("alert").filter({ hasText: /đã hủy xác nhận/ }).waitFor();
    assert.deepEqual(errors, []);
    console.log("PASS: collection indicator on query navigation/back, dropdown, transfer form/mobile, wallet confirmation → pending → confirmed, rejection; only mock wallet used.");
  } finally { await page.close(); }
};
