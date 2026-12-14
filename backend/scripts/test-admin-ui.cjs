const assert = require('node:assert/strict');
const { spawn } = require('node:child_process');
const path = require('node:path');
const fs = require('node:fs');
const net = require('node:net');

module.exports = async function checkAdminUI({ prisma, base }) {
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
    await page.goto(origin + '/admin');
    await expect(page.getByText('Đăng nhập bằng tài khoản quản trị để tiếp tục.')).toBeVisible();
    const user = await prisma.user.findFirst({ where: { role: 'ADMIN', accountStatus: 'ACTIVE' } });
    const { issueSession } = require('../dist/modules/auth/auth.service');
    const session = await issueSession(user);
    await context.addCookies([{ name: 'artmarket_refresh', value: session.refreshToken, url: origin, httpOnly: true, sameSite: 'Lax' }]);
    await page.reload();
    await expect(page.getByRole('heading', { name: 'Tổng quan quản trị' })).toBeVisible();
    await page.getByRole('link', { name: 'Danh mục', exact: true }).click();
    await page.getByRole('button', { name: 'Tạo danh mục' }).click();
    await page.getByLabel('Tên *', { exact: true }).fill('Danh mục giao diện');
    await page.getByLabel('Slug *', { exact: true }).fill('danh-muc-giao-dien');
    await page.getByLabel('Mô tả', { exact: true }).fill('Kiểm thử CRUD từ trình duyệt');
    await page.getByRole('button', { name: 'Lưu thay đổi' }).click();
    await expect(page.getByRole('dialog')).toHaveCount(0);
    await expect(page.getByText('Danh mục giao diện', { exact: true })).toBeVisible();
    await page.getByRole('button', { name: 'Sửa Danh mục giao diện', exact: true }).click();
    await page.getByLabel('Tên *', { exact: true }).fill('Danh mục đã sửa');
    await page.getByRole('button', { name: 'Lưu thay đổi' }).click();
    await expect(page.getByText('Danh mục đã sửa', { exact: true })).toBeVisible();
    await page.getByRole('button', { name: 'Xem Danh mục đã sửa', exact: true }).click();
    await expect(page.getByRole('dialog').getByText('Danh mục đã sửa', { exact: true })).toBeVisible();
    await page.keyboard.press('Escape');
    await page.getByRole('button', { name: 'Xóa Danh mục đã sửa', exact: true }).click();
    await page.getByRole('alertdialog').getByRole('button', { name: 'Xóa', exact: true }).click();
    await expect(page.getByRole('alertdialog')).toHaveCount(0);
    await expect(page.getByText('Danh mục đã sửa', { exact: true })).toHaveCount(0);
    assert.equal(await prisma.category.count({ where: { slug: 'danh-muc-giao-dien' } }), 0);

    await page.getByRole('link', { name: 'Tài khoản', exact: true }).click();
    await page.getByRole('button', { name: 'Tạo tài khoản' }).click();
    await page.getByLabel('Tên hiển thị *', { exact: true }).fill('Thành viên UI');
    await page.getByLabel('Địa chỉ ví Ethereum *', { exact: true }).fill('0x4444444444444444444444444444444444444444');
    await page.getByRole('button', { name: 'Lưu thay đổi' }).click();
    await expect(page.getByText('Thành viên UI', { exact: true })).toBeVisible();
    await page.getByRole('button', { name: 'Khóa Thành viên UI', exact: true }).click();
    await page.getByRole('alertdialog').getByRole('button', { name: 'Khóa tài khoản', exact: true }).click();
    await expect(page.getByRole('button', { name: 'Khôi phục Thành viên UI', exact: true })).toBeVisible();
    await page.getByRole('button', { name: 'Khôi phục Thành viên UI', exact: true }).click();
    await page.getByRole('alertdialog').getByRole('button', { name: 'Mở khóa', exact: true }).click();
    await expect(page.getByRole('button', { name: 'Khóa Thành viên UI', exact: true })).toBeVisible();
    await page.getByLabel('Tìm tài khoản').fill('khong-co-ket-qua');
    await page.getByRole('button', { name: 'Tìm kiếm', exact: true }).click();
    await expect(page.getByText('Chưa có tài khoản phù hợp')).toBeVisible();
    await page.getByRole('button', { name: 'Xóa bộ lọc', exact: true }).click();
    await expect(page.getByText('Thành viên UI', { exact: true })).toBeVisible();
    const artifacts = path.join(clientRoot, 'artifacts'); fs.mkdirSync(artifacts, { recursive: true });
    await page.screenshot({ path: path.join(artifacts, 'admin-desktop.png'), fullPage: true, animations: 'disabled' });
    await page.setViewportSize({ width: 390, height: 844 });
    await expect(page.getByRole('heading', { name: 'Tài khoản', exact: true })).toBeVisible();
    assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth), 'Mobile page must not overflow horizontally');
    await page.getByRole('button', { name: 'Tạo tài khoản' }).click();
    await expect(page.getByRole('dialog')).toBeVisible();
    assert.ok(await page.getByRole('dialog').evaluate(element => { const rect = element.getBoundingClientRect(); return rect.left >= 0 && rect.right <= window.innerWidth; }), 'Dialog fits mobile screen');
    await expect(page.getByRole('dialog')).toHaveCSS('opacity', '1');
    assert.notEqual(await page.getByRole('dialog').evaluate(element => getComputedStyle(element).backgroundColor), 'rgba(0, 0, 0, 0)', 'Dialog has an opaque background');
    await page.screenshot({ path: path.join(artifacts, 'admin-mobile.png'), fullPage: true, animations: 'disabled' });
    await page.keyboard.press('Escape');
    await page.getByRole('link', { name: 'Tác phẩm', exact: true }).click();
    await expect(page.getByRole('heading', { name: 'Tác phẩm', exact: true })).toBeVisible();
    await page.getByRole('button', { name: 'Sửa Edited title', exact: true }).click();
    await expect(page.getByLabel('Tiêu đề *', { exact: true })).toHaveValue('Edited title');
    await page.keyboard.press('Escape');
    await page.getByRole('link', { name: 'Bộ sưu tập', exact: true }).click();
    await expect(page.getByRole('heading', { name: 'Bộ sưu tập', exact: true })).toBeVisible();
    assert.deepEqual(errors, []);
    await context.close();
    const ordinary = await prisma.user.findFirst({ where: { role: 'USER', accountStatus: 'ACTIVE' } });
    const ordinarySession = await issueSession(ordinary);
    const memberContext = await browser.newContext();
    await memberContext.addCookies([{ name: 'artmarket_refresh', value: ordinarySession.refreshToken, url: origin, httpOnly: true, sameSite: 'Lax' }]);
    const memberPage = await memberContext.newPage();
    await memberPage.goto(origin + '/admin');
    await expect(memberPage.getByText('Tài khoản của bạn không có quyền quản trị.')).toBeVisible();
    await memberContext.close();
  } finally {
    if (browser) await browser.close();
    next.kill();
    await new Promise(resolve => { if (next.exitCode !== null) resolve(); else next.once('exit', resolve); });
  }
};
