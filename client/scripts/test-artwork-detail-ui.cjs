// Run after npm run build. Fixture API only; no wallet or blockchain requests.
const { chromium, expect } = require('@playwright/test');
const { createServer } = require('node:http');
const { spawn } = require('node:child_process');
const { once } = require('node:events');
const assert = require('node:assert/strict');

const picture = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+jJ1sAAAAASUVORK5CYII=', 'base64');
const address = '0x1111111111111111111111111111111111111111';
const mint = { kind: 'MINT', txHash: '0x' + 'a'.repeat(64), blockNumber: 10, price: null, fromAddress: null, toAddress: address, createdAt: '2026-12-18T00:00:00Z' };
const item = {
  id: 'demo', title: 'Tác phẩm vẫn tải khi RPC chậm', description: 'Nội dung và ảnh phải hiển thị trước lịch sử blockchain.',
  tokenId: 1, status: 'LISTED', price: '0.01', thumbnailUrl: '/fixture.png', originalIpfsCid: '/fixture.png',
  updatedAt: '2026-12-18T00:00:00Z', attributes: [{ name: 'Style', value: 'Digital' }],
  artist: { id: 'artist', username: 'Nghệ sĩ demo', walletAddress: address }, owner: { walletAddress: address },
  blockchain: { chainId: 11155111, contractAddress: address, mintTxHash: null },
};

(async () => {
  let detailCalls = 0;
  const fixture = createServer((req, res) => {
    const json = (body, status = 200) => { res.writeHead(status, { 'content-type': 'application/json' }); res.end(JSON.stringify(body)); };
    const path = new URL(req.url, 'http://fixture').pathname;
    if (path === '/fixture.png') { res.writeHead(200, { 'content-type': 'image/png' }); return res.end(picture); }
    if (path === '/api/artworks/demo') {
      detailCalls++;
      const ready = detailCalls > 1;
      return json({ artwork: { ...item, historyStatus: ready ? 'ready' : 'loading', history: ready ? [mint] : [], blockchain: { ...item.blockchain, mintTxHash: ready ? mint.txHash : null } } });
    }
    if (path === '/api/artworks/offline') return json({ artwork: { ...item, id: 'offline', historyStatus: 'unavailable', history: [mint] } });
    if (path === '/api/auth/refresh') return json({ error: 'Guest' }, 401);
    if (path.startsWith('/api/social/')) return json({ likes: 0, comments: 0, entries: [], followers: 0 });
    if (path.startsWith('/api/')) return json({ artworks: [], total: 0 });
    json({ error: 'not found' }, 404);
  });
  fixture.listen(0, '127.0.0.1'); await once(fixture, 'listening');
  const backend = `http://127.0.0.1:${fixture.address().port}`;
  const port = Number(process.env.TEST_WEB_PORT || 3139);
  const origin = `http://127.0.0.1:${port}`;
  const server = spawn(process.execPath, [require.resolve('next/dist/bin/next'), 'start', '--hostname', '127.0.0.1', '--port', String(port)], {
    windowsHide: true, stdio: 'pipe', env: { ...process.env, BACKEND_API_URL: backend },
  });
  let logs = '';
  server.stdout.on('data', chunk => { logs += chunk; });
  server.stderr.on('data', chunk => { logs += chunk; });
  let browser;
  try {
    for (let i = 0; ; i++) {
      try { if ((await fetch(origin)).ok) break; } catch {}
      if (i > 60 || server.exitCode !== null) throw new Error(logs || 'Test server did not start');
      await new Promise(resolve => setTimeout(resolve, 250));
    }
    browser = await chromium.launch({ headless: true });
    const page = await browser.newPage();
    await page.route('**/api/**', async route => {
      const url = new URL(route.request().url());
      if (url.pathname === '/api/artworks/offline') return route.fulfill({ status: 503, contentType: 'application/json', body: JSON.stringify({ error: 'RPC unavailable' }) });
      const response = await route.fetch({ url: `${backend}${url.pathname}${url.search}` });
      await route.fulfill({ response });
    });
    await page.route('**/fixture.png', route => route.fulfill({ contentType: 'image/png', body: picture }));
    const errors = [];
    page.on('pageerror', error => errors.push(error.message));
    await page.goto(`${origin}/artworks/demo`);
    await expect(page.getByRole('heading', { name: item.title, exact: true })).toBeVisible();
    await expect(page.getByText('0.01 ETH', { exact: true })).toBeVisible();
    await expect(page.getByRole('button', { name: 'Tải thêm lịch sử' })).toBeVisible();
    await expect(page.locator('#history tbody tr')).toHaveCount(1, { timeout: 12000 });
    await expect(page.locator('#history')).toContainText('Mint');
    await expect(page.getByRole('button', { name: 'Tải thêm lịch sử' })).toHaveCount(0);
    await expect(page.locator('#blockchain')).toContainText('Tx Mint');
    await page.goto(`${origin}/artworks/offline`);
    await expect(page.getByRole('heading', { name: item.title, exact: true })).toBeVisible();
    await page.waitForTimeout(5500); // First background refresh receives HTTP 503.
    await expect(page.getByRole('heading', { name: item.title, exact: true })).toBeVisible();
    await expect(page.locator('#history tbody tr')).toHaveCount(1);
    await expect(page.locator('.nft-detail-error')).toHaveCount(0);
    assert.deepEqual(errors, []);
    console.log('PASS: artwork loads before chain history, receives history/mint hash later, and survives failed background refresh.');
  } finally {
    await browser?.close();
    server.kill();
    fixture.closeAllConnections();
    await new Promise(resolve => fixture.close(resolve));
  }
})().catch(error => { console.error(error); process.exitCode = 1; });
