const assert = require('node:assert/strict');
const { spawn } = require('node:child_process');
const path = require('node:path');
const fs = require('node:fs');
const net = require('node:net');

module.exports = async function checkVerificationUI({ prisma, base, bytes }) {
  const clientRoot = path.resolve(__dirname, '../../client');
  const { chromium, expect } = require(path.join(clientRoot, 'node_modules/@playwright/test'));
  const port = await new Promise(resolve => { const socket = net.createServer().listen(0, '127.0.0.1', () => { const port = socket.address().port; socket.close(() => resolve(port)); }); });
  const origin = `http://127.0.0.1:${port}`;
  const next = spawn(process.execPath, [path.join(clientRoot, 'node_modules/next/dist/bin/next'), 'start', '--hostname', '127.0.0.1', '--port', String(port)], {
    cwd: clientRoot, env: { ...process.env, NODE_ENV: 'production', BACKEND_API_URL: base }, windowsHide: true, stdio: 'pipe',
  });
  let nextOutput = '';
  next.stdout.on('data', chunk => { nextOutput += chunk; });
  next.stderr.on('data', chunk => { nextOutput += chunk; });
  let browser;
  try {
    let ready = false;
    for (let attempt = 0; attempt < 60; attempt++) {
      if (next.exitCode !== null) throw new Error(`Next exited: ${nextOutput}`);
      try { const response = await fetch(origin + '/admin'); if (response.ok) { ready = true; break; } } catch {}
      await new Promise(resolve => setTimeout(resolve, 500));
    }
    assert.ok(ready, 'Next.js must start');
    browser = await chromium.launch({ headless: true, ...(process.env.PLAYWRIGHT_CHANNEL ? { channel: process.env.PLAYWRIGHT_CHANNEL } : {}) });
    const context = await browser.newContext({ viewport: { width: 1440, height: 1000 } });
    // Point browser requests at the isolated API; the production rewrite manifest
    // may point to the developer's existing server. Server Actions use BACKEND_API_URL.
    await context.route('**/api/**', async route => {
      const url = new URL(route.request().url());
      const response = await route.fetch({ url: base + url.pathname + url.search });
      await route.fulfill({ response });
    });
    const page = await context.newPage();
    const errors = [];
    page.on('pageerror', error => errors.push(error.message));
    const user = await prisma.user.findFirst({ where: { role: 'ADMIN', accountStatus: 'ACTIVE' } });
    const { issueSession } = require('../dist/modules/auth/auth.service');
    const session = await issueSession(user);
    await context.addCookies([{ name: 'artmarket_refresh', value: session.refreshToken, url: origin, httpOnly: true, sameSite: 'Lax' }]);
    await page.goto(origin + '/create');
    await expect(page.getByLabel('Ảnh tác phẩm', { exact: true })).toBeVisible();
    await page.getByLabel('Ảnh tác phẩm', { exact: true }).setInputFiles({ name: 'duplicate.png', mimeType: 'image/png', buffer: bytes });
    await expect(page.getByText('Phát hiện file trùng lặp', { exact: true }).first()).toBeVisible({ timeout: 20000 });
    await expect(page.getByRole('button', { name: 'Đăng để trưng bày' })).toBeDisabled();
    await page.getByRole('button', { name: 'Tôi có quyền sử dụng — gửi xem xét' }).click();
    await expect(page.getByText('Đã gửi yêu cầu.', { exact: false })).toBeVisible();
    const check = await prisma.artworkVerification.findFirst({ where: { userId: user.id, declaredAt: { not: null }, verificationStatus: 'REVIEW_REQUIRED' }, orderBy: { createdAt: 'desc' } });
    assert.ok(check);
    await page.goto(origin + '/admin/moderation');
    await page.getByRole('button', { name: new RegExp(check.id.slice(0, 8)) }).click();
    await expect(page.getByAltText('Ảnh đang chờ kiểm duyệt, có thể chứa nội dung nhạy cảm')).toBeVisible();
    await page.getByLabel('Lý do quyết định').fill('Reviewed original evidence in UI test');
    await page.getByRole('button', { name: 'Phê duyệt', exact: true }).click();
    await expect(page.getByRole('button', { name: new RegExp(check.id.slice(0, 8)) })).toHaveCount(0);
    assert.equal((await prisma.artworkVerification.findUnique({ where: { id: check.id } })).verificationStatus, 'APPROVED');
    await page.goto(origin + '/create');
    await page.getByLabel('Ảnh tác phẩm', { exact: true }).setInputFiles({ name: 'duplicate.png', mimeType: 'image/png', buffer: bytes });
    await expect(page.getByText('Phát hiện file trùng lặp', { exact: true }).first()).toBeVisible({ timeout: 20000 });
    await page.getByLabel('Tiếp tục hồ sơ cũ (chọn sau khi chọn ảnh)').selectOption(check.id);
    await expect(page.getByText('Đã qua kiểm duyệt', { exact: true }).first()).toBeVisible();
    await expect(page.getByRole('button', { name: 'Đăng để trưng bày' })).toBeEnabled();
    await page.setViewportSize({ width: 390, height: 844 });
    assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth), 'Create form must fit mobile');
    assert.deepEqual(errors, []);
    await context.close();
  } finally {
    if (browser) await browser.close();
    next.kill();
    await new Promise(resolve => { if (next.exitCode !== null) resolve(); else next.once('exit', resolve); });
  }
};
