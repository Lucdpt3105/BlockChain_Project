// Run after npm run build. Uses a fixture backend; no database, wallet or paid APIs.
const { chromium, expect } = require('@playwright/test');
const { createServer } = require('node:http');
const { spawn } = require('node:child_process');
const { once } = require('node:events');
const assert = require('node:assert/strict');
const path = require('node:path');
const os = require('node:os');

const picture = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+jJ1sAAAAASUVORK5CYII=', 'base64');
const owner = { id: 'artist', username: 'Người sáng tác', createdAt: '2026-01-01T00:00:00Z' };
let collection;
let uploadedArtwork;
const artworks = [
  { id: 'sold', title: 'Đêm bên sông', tokenId: 7, status: 'SOLD', price: '0.1', ownerId: 'buyer', artistId: 'artist', collectionId: null, thumbnailUrl: '/uploads/fixture.png', artist: owner },
  { id: 'listed', title: 'Ánh sáng thành phố', tokenId: 8, status: 'LISTED', price: '0.2', ownerId: 'artist', artistId: 'artist', collectionId: null, thumbnailUrl: '/uploads/fixture.png', artist: owner },
];
const publicCollection = () => ({ ...collection, owner, artworks: artworks.filter(item => item.collectionId === collection.id) });
const management = () => ({ collection: publicCollection(), availableArtworks: artworks.filter(item => !item.collectionId) });

(async () => {
  const fixture = createServer(async (req, res) => {
    try {
      const url = new URL(req.url, 'http://fixture');
      const json = (value, status = 200) => { res.writeHead(status, { 'Content-Type': 'application/json' }); res.end(JSON.stringify(value)); };
      if (url.pathname.startsWith('/uploads/')) { res.writeHead(200, { 'Content-Type': 'image/png' }); return res.end(picture); }
      const chunks = []; for await (const chunk of req) chunks.push(chunk);
      const raw = Buffer.concat(chunks);
      const multipart = () => new Response(raw, { headers: { 'Content-Type': req.headers['content-type'] } }).formData();
      const body = raw.length && !req.headers['content-type']?.startsWith('multipart/') ? JSON.parse(raw.toString()) : {};
      if (url.pathname === '/api/auth/refresh') return json({ success: true, user: owner, token: 'fixture-token', refreshToken: 'fixture-refresh' });
      if (url.pathname === '/api/users/me') return json({ user: owner, counts: { owned: 0, created: 2, collections: collection ? 1 : 0 } });
      if (url.pathname === '/api/collections/mine') return json({ collections: collection ? [{ ...collection, _count: { artworks: publicCollection().artworks.length } }] : [] });
      if (url.pathname === '/api/collections/images') { const form = await multipart(); assert.ok(form.get('image').size); return json({ url: '/uploads/fixture.png' }, 201); }
      if (url.pathname === '/api/collections' && req.method === 'POST') { assert.equal(body.name, 'Sài Gòn về đêm'); collection = { ...body, id: 'night', ownerId: 'artist' }; return json({ collection }, 201); }
      if (url.pathname === '/api/collections' && req.method === 'GET') return json({ collections: collection ? [{ ...collection, owner, coverImage: collection.coverImageUrl, artworkCount: publicCollection().artworks.length }] : [], total: collection ? 1 : 0, pages: 1 });
      if (url.pathname === '/api/collections/forbidden/manage') return json({ error: 'Chỉ tác giả mới được quản lý bộ sưu tập này.' }, 403);
      if (url.pathname === '/api/collections/night/manage') return json(management());
      if (url.pathname === '/api/collections/night/artworks') { const item = artworks.find(item => item.id === body.artworkId); assert.ok(item); item.collectionId = req.method === 'DELETE' ? null : collection.id; return json({ success: true }); }
      if (url.pathname === '/api/collections/night' && req.method === 'PUT') { collection = { ...collection, ...body }; return json({ collection }); }
      if (url.pathname === '/api/collections/night' && req.method === 'DELETE') { collection = undefined; artworks.forEach(item => { item.collectionId = null; }); res.writeHead(204); return res.end(); }
      if (url.pathname === '/api/collections/night') return collection ? json({ collection: publicCollection() }) : json({ error: 'Not found' }, 404);
      if (url.pathname === '/api/artworks/verifications/mine') return json({ verifications: [] });
      if (url.pathname === '/api/artworks/verifications/check') return json({ verification: { id: 'verified', status: 'PASSED', result: 'UNIQUE', moderation: { status: 'PASSED' }, matches: [] } });
      if (url.pathname === '/api/artworks/upload') { const form = await multipart(); uploadedArtwork = Object.fromEntries([...form.entries()].filter(([key]) => key !== 'image')); return json({ success: true, artwork: { id: 'new-art' } }, 201); }
      if (url.pathname === '/api/artworks/mine' || url.pathname === '/api/artworks/marketplace' || url.pathname === '/api/artworks') return json({ artworks: [], pages: 1, total: 0, filters: { categories: [], collections: [] } });
      return json({ error: `Unhandled fixture request ${url.pathname}` }, 404);
    } catch (error) { res.writeHead(500); res.end(JSON.stringify({ error: error.message })); }
  });
  fixture.listen(0, '127.0.0.1'); await once(fixture, 'listening');
  const port = Number(process.env.TEST_WEB_PORT || 3124);
  const origin = `http://127.0.0.1:${port}`;
  const web = spawn(process.execPath, [require.resolve('next/dist/bin/next'), 'start', '--hostname', '127.0.0.1', '--port', String(port)], { cwd: path.resolve(__dirname, '..'), env: { ...process.env, BACKEND_API_URL: `http://127.0.0.1:${fixture.address().port}` }, stdio: 'pipe', windowsHide: true });
  let logs = ''; web.stdout.on('data', chunk => { logs += chunk; }); web.stderr.on('data', chunk => { logs += chunk; });
  let browser;
  try {
    for (let i = 0; ; i++) { if (web.exitCode !== null) throw new Error(logs); try { if ((await fetch(origin)).ok) break; } catch {} if (i > 40) throw new Error(logs); await new Promise(resolve => setTimeout(resolve, 250)); }
    browser = await chromium.launch({ headless: true });
    const guest = await browser.newPage(); await guest.goto(`${origin}/profile/collections`);
    await expect(guest.getByRole('link', { name: 'Đăng nhập', exact: true }).last()).toHaveAttribute('href', '/login?next=%2Fprofile%2Fcollections');
    const context = await browser.newContext({ viewport: { width: 1280, height: 900 } });
    // Next rewrites are baked into the production build; proxy browser API calls to this fixture.
    await context.route('**/api/**', async route => {
      const url = new URL(route.request().url());
      const response = await route.fetch({ url: `http://127.0.0.1:${fixture.address().port}${url.pathname}${url.search}` });
      await route.fulfill({ response });
    });
    await context.route('**/uploads/**', route => route.fulfill({ contentType: 'image/png', body: picture }));
    await context.route('**/_next/image?**', route => new URL(route.request().url()).searchParams.get('url')?.startsWith('/uploads/') ? route.fulfill({ contentType: 'image/png', body: picture }) : route.continue());
    await context.addCookies([{ name: 'artmarket_refresh', value: 'fixture-refresh', url: origin, httpOnly: true }]);
    const page = await context.newPage();
    const checkCollectionIndicator = async () => {
      const nav = page.getByRole('navigation', { name: 'Điều hướng chính' });
      await expect(nav.locator('a[aria-current="page"]')).toHaveCount(1);
      await expect(nav.getByRole('link', { name: 'Bộ sưu tập', exact: true })).toHaveAttribute('aria-current', 'page');
    };
    const errors = []; page.on('pageerror', error => errors.push(error.message));
    const checkOverflow = async () => assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth), `Horizontal overflow at ${page.url()}`);
    await page.goto(`${origin}/profile/collections`);
    await expect(page.getByRole('heading', { name: 'Bắt đầu bộ sưu tập đầu tiên' })).toBeVisible();
    await checkCollectionIndicator();
    await page.getByRole('button', { name: 'Tạo bộ sưu tập', exact: true }).click();
    await checkCollectionIndicator();
    await page.getByLabel('Tên bộ sưu tập', { exact: true }).fill('Sài Gòn về đêm');
    await page.getByLabel('Mô tả · tùy chọn', { exact: true }).fill('Câu chuyện của những ánh đèn.');
    for (const label of ['Ảnh đại diện · tùy chọn', 'Ảnh bìa · tùy chọn']) {
      await page.getByLabel(label, { exact: true }).setInputFiles({ name: 'cover.png', mimeType: 'image/png', buffer: picture });
      await expect(page.getByText('Đang tải ảnh lên…', { exact: true })).toHaveCount(0);
    }
    await page.getByRole('button', { name: 'Tạo bộ sưu tập mới', exact: true }).click();
    await page.waitForURL('**/profile/collections/night');
    await checkCollectionIndicator();
    await expect(page.getByRole('heading', { name: 'Quản lý bộ sưu tập', exact: true })).toBeVisible();
    assert.equal(collection.avatarUrl, '/uploads/fixture.png'); assert.equal(collection.coverImageUrl, '/uploads/fixture.png');
    for (const id of ['sold', 'listed']) {
      await page.getByLabel('Thêm tác phẩm đã đăng').selectOption(id);
      await page.getByRole('button', { name: 'Thêm tác phẩm', exact: true }).click();
      await expect(page.getByRole('status').filter({ hasText: 'Đã thêm tác phẩm' })).toBeVisible();
    }
    await expect(page.getByText('Đã mint · Đã đổi chủ sở hữu', { exact: true })).toBeVisible();
    await page.getByLabel('Tên bộ sưu tập', { exact: true }).fill('Sài Gòn về đêm — 2026');
    await page.getByRole('button', { name: 'Lưu thay đổi' }).click();
    await expect(page.getByText('Đã lưu bộ sưu tập.', { exact: true })).toBeVisible();
    await page.evaluate(() => scrollTo(0, 0));
    await page.screenshot({ path: path.join(os.tmpdir(), 'krypt-collections-desktop.png'), fullPage: true });
    for (const width of [320, 390]) { await page.setViewportSize({ width, height: 844 }); await checkOverflow(); }
    await page.evaluate(() => scrollTo(0, 0));
    await page.screenshot({ path: path.join(os.tmpdir(), 'krypt-collections-mobile.png'), fullPage: true });
    await page.goto(`${origin}/collections/night`);
    await expect(page.getByRole('heading', { name: 'Sài Gòn về đêm — 2026', exact: true })).toBeVisible();
    await expect(page.getByRole('link', { name: 'Quản lý bộ sưu tập', exact: true })).toBeVisible();
    await expect(page.locator('.market-art-card')).toHaveCount(2);
    await page.screenshot({ path: path.join(os.tmpdir(), 'krypt-collections-public.png'), fullPage: true });
    await page.getByRole('button', { name: 'Đang bán', exact: true }).click();
    await expect(page.locator('.market-art-card')).toHaveCount(1);
    await expect(page.locator('.market-art-card')).toContainText('Ánh sáng thành phố');
    await page.getByRole('button', { name: 'Tất cả', exact: true }).click();
    await page.getByRole('searchbox', { name: 'Tìm trong bộ sưu tập' }).fill('bên sông');
    await expect(page.locator('.market-art-card')).toHaveCount(1);
    await checkOverflow();
    const anonymous = await browser.newPage(); await anonymous.goto(`${origin}/collections/night`);
    await expect(anonymous.getByRole('heading', { name: 'Sài Gòn về đêm — 2026', exact: true })).toBeVisible();
    await expect(anonymous.getByRole('link', { name: 'Quản lý bộ sưu tập', exact: true })).toHaveCount(0);
    await page.goto(`${origin}/create`);
    await expect(page.getByLabel('Bộ sưu tập · tùy chọn')).toBeEnabled();
    await page.getByLabel('Bộ sưu tập · tùy chọn').selectOption('night');
    await page.getByLabel('Ảnh tác phẩm', { exact: true }).setInputFiles({ name: 'art.png', mimeType: 'image/png', buffer: picture });
    await expect(page.getByText('Đạt kiểm tra tác phẩm', { exact: true })).toBeVisible();
    await page.getByLabel('Tên tác phẩm', { exact: true }).fill('Tác phẩm trong bộ');
    await page.getByRole('button', { name: 'Đăng để trưng bày', exact: true }).click();
    await page.waitForURL('**/dashboard');
    assert.equal(uploadedArtwork.collectionId, 'night'); assert.equal(uploadedArtwork.mode, 'exhibit');
    await page.goto(`${origin}/profile/collections/forbidden`);
    await expect(page.getByRole('alert').filter({ hasText: 'Chỉ tác giả' })).toBeVisible();
    await expect(page.getByRole('button', { name: 'Lưu thay đổi' })).toHaveCount(0);
    await page.goto(`${origin}/profile/collections/night`);
    await page.getByRole('button', { name: 'Gỡ khỏi bộ', exact: true }).first().click();
    await expect(page.locator('.collection-member-list li')).toHaveCount(1);
    assert.equal(artworks.find(item => item.id === 'sold').ownerId, 'buyer');
    await page.getByRole('button', { name: 'Xóa bộ sưu tập', exact: true }).click();
    await page.getByRole('button', { name: 'Hủy xóa', exact: true }).click();
    assert.ok(collection);
    await page.getByRole('button', { name: 'Xóa bộ sưu tập', exact: true }).click();
    await page.getByRole('button', { name: 'Xác nhận xóa bộ sưu tập', exact: true }).click();
    await page.waitForURL('**/profile/collections');
    await expect(page.getByRole('heading', { name: 'Bắt đầu bộ sưu tập đầu tiên' })).toBeVisible();
    assert.equal(artworks.length, 2); assert.equal(artworks[0].tokenId, 7);
    assert.deepEqual(errors, []);
    console.log('Collections UI: create/images/edit/add/remove/delete, public filters, author permissions, upload selection and mobile layout: OK');
  } finally { if (browser) await browser.close(); web.kill(); fixture.closeAllConnections(); await new Promise(resolve => fixture.close(resolve)); }
})().catch(error => { console.error(error); process.exitCode = 1; });
