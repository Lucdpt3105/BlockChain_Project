const { chromium, expect } = require('@playwright/test');
const { createServer } = require('node:http');
const { spawn } = require('node:child_process');
const { once } = require('node:events');
const path = require('node:path');
const os = require('node:os');
const assert = require('node:assert/strict');

(async () => {
  const fixture = createServer((req, res) => {
    res.setHeader('Content-Type', 'application/json');
    if (req.url === '/api/auth/refresh') return res.end(JSON.stringify({ success: true, token: 'test-token', refreshToken: 'test-refresh', user: { id: 'test-account', username: 'Tester' } }));
    res.end(JSON.stringify({ artworks: [], collections: [] }));
  });
  fixture.listen(0, '127.0.0.1'); await once(fixture, 'listening');
  const webPort = Number(process.env.TEST_WEB_PORT || 3123);
  const origin = `http://127.0.0.1:${webPort}`;
  const web = spawn(process.execPath, [require.resolve('next/dist/bin/next'), 'start', '--hostname', '127.0.0.1', '--port', String(webPort)], {
    cwd: path.resolve(__dirname, '..'), env: { ...process.env, BACKEND_API_URL: `http://127.0.0.1:${fixture.address().port}` }, stdio: 'pipe', windowsHide: true,
  });
  let webLogs = ''; web.stdout.on('data', data => { webLogs += data; }); web.stderr.on('data', data => { webLogs += data; });
  let browser;
  try {
    for (let attempt = 0; ; attempt++) {
      if (web.exitCode !== null) throw new Error(`Test server exited: ${webLogs}`);
      try { if ((await fetch(origin)).ok) break; } catch {}
      if (attempt > 40) throw new Error(`Test server did not start: ${webLogs}`);
      await new Promise(resolve => setTimeout(resolve, 250));
    }
    browser = await chromium.launch({ headless: true });
    const guest = await browser.newPage();
    await guest.route('**/api/assistant/status', route => route.fulfill({ json: { available: false } }));
    await guest.goto(origin);
    await guest.getByRole('button', { name: 'Mở trợ lý' }).click();
    await expect(guest.getByText('Trợ lý tạm thời chưa sẵn sàng.', { exact: false })).toBeVisible();
    await expect(guest.locator('.assistant-suggestions button')).toHaveCount(3);
    await expect(guest.locator('.assistant-quota')).toContainText('Đăng nhập');
    await expect(guest.getByRole('button', { name: 'Gửi câu hỏi' })).toBeDisabled();

    const context = await browser.newContext({ viewport: { width: 390, height: 844 } });
    await context.addCookies([{ name: 'artmarket_refresh', value: 'test-refresh', url: origin, httpOnly: true }]);
    const page = await context.newPage();
    let remaining = 3;
    let outage = false;
    const resetsAt = new Date(Date.now() + 86400000).toISOString();
    const quota = () => ({ limit: 3, remaining, resetsAt: remaining < 3 ? resetsAt : null });
    const questions = [];
    await page.route('**/api/assistant/status', route => route.fulfill({ json: { available: true, provider: 'groq' } }));
    await page.route('**/api/assistant/quota', route => route.fulfill({ json: quota() }));
    await page.route('**/api/assistant/chat', route => {
      assert.equal(route.request().headers().authorization, 'Bearer test-token');
      questions.push(route.request().postDataJSON().message);
      if (outage) return route.fulfill({ status: 503, json: { error: 'Dịch vụ thử nghiệm đang bận; lượt chat chưa bị trừ.' } });
      remaining--;
      return route.fulfill({ json: { answer: `Câu trả lời ${questions.length}`, quota: quota(), citations: [] } });
    });
    await page.goto(origin);
    await page.getByRole('button', { name: 'Mở trợ lý' }).click();
    await expect(page.locator('.assistant-quota')).toContainText('Còn 3/3');
    await expect(page.locator('.assistant-suggestions button')).toHaveText(['NFT trên sàn này là gì?', 'Tôi tạo tác phẩm rồi mint thế nào?', 'Ảnh gốc lưu ở đâu?']);
    await page.getByRole('button', { name: 'NFT trên sàn này là gì?', exact: true }).click();
    await expect(page.locator('.assistant-quota')).toContainText('Còn 2/3');
    assert.equal(questions[0], 'NFT trên sàn này là gì?');
    for (const question of ['hello', 'Vì sao bầu trời có màu xanh?']) {
      await page.getByRole('textbox', { name: 'Câu hỏi cho trợ lý' }).fill(question);
      await page.getByRole('button', { name: 'Gửi câu hỏi' }).click();
      await expect(page.getByText(`Câu trả lời ${questions.length}`, { exact: true })).toBeVisible();
    }
    await expect(page.locator('.assistant-quota')).toContainText('Đã hết 3 lượt');
    await expect(page.getByRole('textbox', { name: 'Câu hỏi cho trợ lý' })).toBeDisabled();
    await page.reload();
    await page.getByRole('button', { name: 'Mở trợ lý' }).click();
    await expect(page.locator('.assistant-quota')).toContainText('Đã hết 3 lượt');
    await page.getByRole('button', { name: 'Đóng trợ lý', exact: true }).first().click();

    for (const width of [320, 390, 430, 767]) {
      await page.setViewportSize({ width, height: 844 });
      await page.locator('.guide-menu > summary').click();
      const layout = await page.evaluate(() => {
        const header = document.querySelector('.site-header').getBoundingClientRect();
        const menu = document.querySelector('.guide-dropdown').getBoundingClientRect();
        const items = [...document.querySelectorAll('.guide-dropdown > a, .guide-dropdown > button')];
        return { height: header.height, left: menu.left, right: menu.right, overflow: document.documentElement.scrollWidth > innerWidth, labels: items.map(item => item.querySelector('span').getBoundingClientRect().left), icons: items.map(item => item.querySelector('svg').getBoundingClientRect().left) };
      });
      await page.screenshot({ path: path.join(os.tmpdir(), `krypt-mobile-${width}.png`) });
      assert.ok(layout.height <= (width < 420 ? 96 : 60), `Header too tall at ${width}: ${layout.height}`);
      assert.ok(!layout.overflow && layout.left >= 0 && layout.right <= width, `Overflow at ${width}: ${JSON.stringify(layout)}`);
      assert.equal(layout.labels[0], layout.labels[1]);
      assert.equal(layout.icons[0], layout.icons[1]);
      if (width === 390) await page.screenshot({ path: path.join(os.tmpdir(), 'krypt-mobile-header.png') });
      await page.locator('.guide-menu > summary').click();
    }
    remaining = 3; outage = true;
    await page.reload();
    await page.getByRole('button', { name: 'Mở trợ lý' }).click();
    await expect(page.locator('.assistant-quota')).toContainText('Còn 3/3');
    await page.getByRole('button', { name: 'Ảnh gốc lưu ở đâu?', exact: true }).click();
    await expect(page.getByText('Dịch vụ thử nghiệm đang bận; lượt chat chưa bị trừ.')).toBeVisible();
    await expect(page.locator('.assistant-quota')).toContainText('Còn 3/3');
    console.log('Assistant UI: guest, suggestions, auth, quota, reload, outage; mobile header/menu at 320/390/430/767px: OK');
  } finally {
    if (browser) await browser.close();
    web.kill();
    fixture.closeAllConnections();
    await new Promise(resolve => fixture.close(resolve));
  }
})().catch(error => { console.error(error); process.exitCode = 1; });
