const { test } = require('node:test');
const assert = require('node:assert/strict');
const { randomUUID } = require('node:crypto');
const { chromium } = require('../../client/node_modules/@playwright/test');
process.env.JWT_SECRET = randomUUID() + randomUUID();
process.env.DATABASE_URL = 'postgresql://unused:unused@127.0.0.1:1/unused';
process.env.NODE_ENV = 'test';

test('Swagger browser: load documentation and Execute health against real HTTP app', { timeout: 60000 }, async () => {
  const app = require('../dist/app').default;
  const server = app.listen(0, '127.0.0.1');
  let browser;
  try {
    await new Promise(resolve => server.once('listening', resolve));
    browser = await chromium.launch({ headless: true });
    const page = await browser.newPage({ viewport: { width: 1440, height: 1700 } });
    const errors = [];
    page.on('pageerror', error => errors.push(error.message));
    await page.goto(`http://127.0.0.1:${server.address().port}/api/docs/`);
    await page.getByRole('heading', { name: 'KRYPT API', exact: false }).waitFor();
    const health = page.locator('#operations-System-get__health');
    await health.click();
    await health.getByRole('button', { name: 'Try it out', exact: true }).click();
    const response = page.waitForResponse(res => res.url().endsWith('/health') && res.request().method() === 'GET');
    await health.getByRole('button', { name: 'Execute', exact: true }).click();
    const result = await response;
    assert.equal(result.status(), 200);
    assert.equal((await result.json()).status, 'ok');
    await health.locator('.live-responses-table').waitFor();
    assert.match(await health.locator('.live-responses-table').innerText(), /200/);
    assert.deepEqual(errors, []);
    if (process.env.SWAGGER_SCREENSHOT) await health.screenshot({ path: process.env.SWAGGER_SCREENSHOT });
  } finally {
    if (browser) await browser.close();
    await new Promise(resolve => server.close(resolve));
    await require('../dist/config/prisma').prisma.$disconnect();
  }
});
