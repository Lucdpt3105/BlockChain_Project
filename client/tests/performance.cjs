const { chromium } = require('@playwright/test');
const { createServer } = require('node:http');
const { spawn } = require('node:child_process');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const root = path.resolve(__dirname, '..');
const origin = 'http://127.0.0.1:3017';
const png = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+jRZkAAAAASUVORK5CYII=', 'base64');
const artwork = { id: 'fixture-art', title: 'Fixture artwork', thumbnailUrl: 'ipfs://fixture-thumb', originalIpfsCid: 'ipfs://fixture-original', status: 'DRAFT', price: '0', artistId: 'artist', ownerId: 'artist', artist: { id: 'artist', username: 'Artist' }, owner: { id: 'artist', username: 'Artist' }, category: { id: 'cat', name: 'Art' } };
const requests = [];
let likedFixture = false;
const backend = createServer((req, res) => {
  requests.push(req.url);
  const url = new URL(req.url, origin);
  res.setHeader('Content-Type', 'application/json');
  let data = { entries: [], likes: 0, comments: 0, followers: 0 };
  if (url.pathname === '/api/artworks') {
    const page = Number(url.searchParams.get('page') || 1);
    data = { artworks: Array.from({ length: 12 }, (_, i) => ({ ...artwork, id: i === 0 ? artwork.id : `art-${page}-${i}`, title: `Artwork ${page}-${i}` })), total: 25, pages: 3, page, categories: [{ id: 'cat', name: 'Art' }] };
  } else if (url.pathname === '/api/artworks/marketplace') data = { artworks: [artwork], total: 1, page: 1, pages: 1, filters: { categories: [], collections: [] } };
  else if (url.pathname === '/api/artworks/fixture-art') data = { artwork };
  else if (url.pathname === '/api/auth/refresh') data = { success: true, token: 'fixture-token', refreshToken: 'fixture-refresh', user: { id: 'viewer', username: 'Viewer' } };
  else if (url.pathname === '/api/social/me') data = { likedArtworkIds: likedFixture ? ['fixture-art'] : [], followedArtistIds: [] };
  else if (url.pathname === '/api/social/artworks/fixture-art/like') { likedFixture = req.method === 'PUT'; data = { liked: likedFixture, likes: likedFixture ? 1 : 0 }; }
  else if (url.pathname === '/api/social/me/likes') data = { artworks: likedFixture ? [artwork] : [], total: likedFixture ? 1 : 0, page: 1, pages: 1 };
  else if (url.pathname === '/api/assistant/status') data = { available: false };
  else if (url.pathname.includes('/auth/')) { res.statusCode = 401; data = { error: 'Guest' }; }
  res.end(JSON.stringify(data));
});
(async () => {
  await new Promise((resolve, reject) => { backend.once('error', reject); backend.listen(4002, '127.0.0.1', resolve); });
  const server = spawn(process.execPath, [require.resolve('next/dist/bin/next'), 'start', '--hostname', '127.0.0.1', '--port', '3017'], { cwd: root, env: { ...process.env, BACKEND_API_URL: 'http://127.0.0.1:4002' }, stdio: 'pipe', windowsHide: true });
  let serverLog = ''; server.stdout.on('data', chunk => serverLog += chunk); server.stderr.on('data', chunk => serverLog += chunk);
  let browser;
  try {
    for (let i = 0; i < 50; i++) {
      try { if ((await fetch(origin)).ok) break; } catch {}
      await new Promise(resolve => setTimeout(resolve, 200));
    }
    browser = await chromium.launch({ headless: true });
    const page = await browser.newPage({ viewport: { width: 1280, height: 900 } });
    await page.addInitScript(() => {
      window.renderMetrics = { longTasks: [], lcp: 0 };
      new PerformanceObserver(list => list.getEntries().forEach(entry => window.renderMetrics.longTasks.push(Math.round(entry.duration)))).observe({ type: 'longtask', buffered: true });
      new PerformanceObserver(list => list.getEntries().forEach(entry => window.renderMetrics.lcp = Math.round(entry.startTime))).observe({ type: 'largest-contentful-paint', buffered: true });
    });
    const errors = []; page.on('pageerror', error => errors.push(error.message));
    const imageRequests = [];
    let stall = false;
    let failImages = false;
    await page.route('**/*', async route => {
      const url = route.request().url();
      if (url.includes('fixture-thumb') || url.includes('fixture-original')) {
        imageRequests.push(url);
        if (failImages) return route.fulfill({ status: 503, body: "Unavailable" });
        if (stall && url.includes('gateway.pinata.cloud')) return;
        return route.fulfill({ status: 200, contentType: 'image/png', body: png });
      }
      return route.continue();
    });
    const cacheQuery = `/gallery?page=1&search=cache${Date.now()}`;
    await (await fetch(origin + cacheQuery)).text();
    const cacheRequests = requests.length;
    await (await fetch(origin + cacheQuery)).text();
    assert.equal(requests.length, cacheRequests, 'Public Gallery data should be cached across requests');
    await page.goto(`${origin}/gallery`);
    await page.getByRole('button', { name: 'Trang sau' }).waitFor();
    assert.equal(await page.locator('.gallery-item:visible').count(), 12);
    assert.equal(requests.filter(url => url === '/api/artworks').length, 0, 'Root provider must not fetch the entire list');
    const navigationStarted = Date.now();
    await page.getByRole('button', { name: 'Trang sau' }).click();
    await page.waitForURL('**/gallery?**page=2**');
    await page.getByText('Trang 2 / 3', { exact: true }).waitFor();
    console.log(`Fixture Gallery navigation: ${Date.now() - navigationStarted}ms`);
    fs.mkdirSync(path.join(root, 'artifacts'), { recursive: true });
    await page.screenshot({ path: path.join(root, 'artifacts/performance-gallery.png') });
    await page.setViewportSize({ width: 390, height: 844 });
    assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth), 'Gallery should fit a mobile viewport');
    await page.screenshot({ path: path.join(root, 'artifacts/performance-gallery-mobile.png') });
    await page.setViewportSize({ width: 1280, height: 900 });
    const search = `flower${Date.now()}`;
    await page.getByRole('textbox', { name: 'Tìm tác phẩm hoặc nghệ sĩ' }).fill(search);
    await page.waitForURL(`**/gallery?**search=${search}**`);
    assert.ok(requests.some(url => url.includes(`search=${search}`) && url.includes('page=1')));
    await page.goto(`${origin}/artworks/fixture-art`, { waitUntil: "domcontentloaded" });
    await page.locator('.nft-preview img:visible').waitFor();
    assert.ok(!imageRequests.some(url => url.includes('fixture-original')), 'Do not load original until zoom');
    await page.getByRole('button', { name: 'Xem ảnh kích thước lớn' }).click();
    await page.locator('.nft-lightbox img:visible').waitFor();
    await page.waitForFunction(() => document.querySelector('.nft-lightbox img')?.complete);
    assert.ok(imageRequests.some(url => url.includes('fixture-original')));
    await page.getByRole('button', { name: 'Đóng ảnh', exact: true }).click();
    stall = true;
    await page.goto(`${origin}/artworks/fixture-art`, { waitUntil: "domcontentloaded" });
    await page.locator('.nft-preview img:visible').waitFor();
    await page.waitForFunction(() => [...document.querySelectorAll('.nft-preview img')].some(img => img.src.includes('ipfs.io')));
    stall = false;
    failImages = true;
    await page.goto(`${origin}/artworks/fixture-art`, { waitUntil: "domcontentloaded" });
    await page.locator('.nft-preview:visible').getByText('Không tải được ảnh', { exact: true }).waitFor();
    failImages = false;
    await page.locator('.nft-preview:visible').getByRole('button', { name: 'Thử lại', exact: true }).click();
    await page.waitForFunction(() => [...document.querySelectorAll('.nft-preview .resilient-image')].some(element => element.getAttribute('aria-busy') === 'false' && element.querySelector('img')?.complete));
    const browserApi = [];
    page.on('request', request => { if (request.url().includes('/api/artworks/marketplace')) browserApi.push(request.url()); });
    await page.goto(`${origin}/collections?search=initial${Date.now()}`);
    await page.locator('.market-art-card:visible').waitFor();
    assert.equal(browserApi.length, 0, 'Collections must reuse the server result');
    await page.getByRole('button', { name: 'Đang mở bán', exact: true }).click();
    await page.waitForURL('**/collections?**tab=listed**');
    assert.equal(browserApi.length, 0, 'Filtered Collections must also reuse the server result');
    await page.goto(origin);
    const scriptsBeforeChat = await page.evaluate(() => performance.getEntriesByType('resource').filter(x => x.initiatorType === 'script').length);
    await page.getByRole('button', { name: 'Mở trợ lý' }).click();
    await page.getByText('Trợ lý tạm thời chưa sẵn sàng.', { exact: false }).waitFor();
    assert.equal(await page.getByRole('button', { name: 'Gửi câu hỏi' }).isEnabled(), false);
    await page.goto(`${origin}/collections?tab=liked`);
    await page.getByRole('heading', { name: 'Lưu lại tác phẩm bạn yêu thích' }).waitFor();
    await page.context().addCookies([{ name: 'artmarket_refresh', value: 'fixture-refresh', url: origin }]);
    await page.goto(`${origin}/gallery`);
    const heart = page.getByRole('button', { name: 'Thích Artwork 1-0', exact: true });
    await heart.click();
    await page.getByRole('button', { name: 'Bỏ thích Artwork 1-0', exact: true }).waitFor();
    const size = await page.getByRole('button', { name: 'Bỏ thích Artwork 1-0', exact: true }).boundingBox();
    assert.ok(size.width >= 44 && size.height >= 44);
    assert.ok((await page.getByRole('link', { name: 'Bình luận về Artwork 1-0', exact: true }).getAttribute('href')).endsWith('#comments'));
    await page.goto(`${origin}/collections?tab=liked`);
    await page.locator('.liked-results .market-art-card:visible').waitFor();
    await page.reload();
    await page.locator('.liked-results .market-art-card:visible').waitFor();
    await page.goto(`${origin}/gallery`);
    await page.getByRole('button', { name: 'Bỏ thích Artwork 1-0', exact: true }).click();
    await page.getByRole('button', { name: 'Thích Artwork 1-0', exact: true }).waitFor();
    await page.goto(`${origin}/collections?tab=liked`);
    await page.getByRole('heading', { name: 'Bạn chưa thích tác phẩm nào' }).waitFor();
    console.log('PASS: guest prompt, Gallery like/unlike, persisted liked tab after reload, 44px controls and comments link.');
    assert.deepEqual(errors, []);
    fs.mkdirSync(path.join(root, 'artifacts'), { recursive: true });
    await page.screenshot({ path: path.join(root, 'artifacts/performance-chat.png') });
    console.log('PASS: paginated navigation/search, no provider duplicate, thumbnail before zoom, stalled gateway fallback, lazy chat, no browser exceptions.');
    console.log('Scripts before opening chat:', scriptsBeforeChat);
    console.log(JSON.stringify(await page.evaluate(() => ({ ...window.renderMetrics, navigationMs: Math.round(performance.getEntriesByType('navigation')[0].domContentLoadedEventEnd), jsResources: performance.getEntriesByType('resource').filter(x => x.initiatorType === 'script').length })), null, 2));
  } catch (error) { console.error(serverLog.slice(-2000)); throw error; }
  finally { await browser?.close(); server.kill(); await new Promise(resolve => backend.close(resolve)); }
})().catch(error => { console.error(error); process.exitCode = 1; });

