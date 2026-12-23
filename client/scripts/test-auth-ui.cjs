// Uses the real Next app and Firebase SDK against fixtures. No provider login or real email is sent.
const { chromium, expect } = require('@playwright/test');
const assert = require('node:assert/strict');
const { createServer } = require('node:http');
const { spawn } = require('node:child_process');
const { once } = require('node:events');
const fs = require('node:fs');
const path = require('node:path');
const { ethers } = require('ethers');
const { FacebookAuthProvider } = require('firebase/auth');
const { chainId } = require('../src/contracts/ArtNFT.json');
const ticket = 't'.repeat(43);
const email = 'artist@example.com';
const now = Math.floor(Date.now() / 1000);
const jwtPart = value => Buffer.from(JSON.stringify(value)).toString('base64url');
const idToken = `${jwtPart({ alg: 'RS256', typ: 'JWT' })}.${jwtPart({ sub: 'fixture-user', user_id: 'fixture-user', email, email_verified: true, auth_time: now, iat: now, exp: now + 3600, firebase: { sign_in_provider: 'password' } })}.fixture-signature`;

(async () => {
  let completed = 0, walletVerifications = 0, emailsSent = 0, socialLinks = 0, discordEnabled = false;
  const fixture = createServer(async (req, res) => {
    const chunks = []; for await (const chunk of req) chunks.push(chunk);
    const body = chunks.length ? JSON.parse(Buffer.concat(chunks).toString()) : {};
    const json = (data, status = 200) => { res.writeHead(status, { 'Content-Type': 'application/json' }); res.end(JSON.stringify(data)); };
    if (req.url === '/api/auth/verify') {
      walletVerifications++;
      assert.match(body.signature, /^0x[0-9a-f]{130}$/i);
      return json(body.email ? { success: false, requiresEmailVerification: true, email: body.email, ticket } : { success: false, requiresEmail: true, error: 'Nhập email để xác thực tài khoản ví.' }, 202);
    }
    if (req.url === '/api/auth/email/prepare') {
      assert.equal(body.email, email);
      return json({ requiresEmailVerification: true, email, ticket }, 202);
    }
    if (req.url === '/api/auth/email/complete') {
      assert.equal(body.ticket, ticket); assert.equal(body.idToken, idToken); completed++;
      return json({ success: true, token: 'fixture-app-token', refreshToken: 'fixture-app-refresh', user: { id: 'fixture-account', email, username: 'Artist', role: 'USER' } });
    }
    if (req.url === '/api/auth/discord/authorize') return discordEnabled ? json({ url: `https://discord.com/oauth2/authorize?state=${body.state}` }) : json({ error: 'not configured' }, 503);
    if (req.url === '/api/auth/discord/exchange') return json({ customToken: 'fixture-discord-token' });
    return json({ success: false }, 401);
  });
  fixture.listen(0, '127.0.0.1'); await once(fixture, 'listening');
  const origin = 'http://127.0.0.1:3136';
  const web = spawn(process.execPath, [require.resolve('next/dist/bin/next'), 'start', '--hostname', '127.0.0.1', '--port', '3136'], {
    cwd: path.resolve(__dirname, '..'), env: { ...process.env, BACKEND_API_URL: `http://127.0.0.1:${fixture.address().port}` }, stdio: 'pipe', windowsHide: true,
  });
  let logs = ''; web.stdout.on('data', chunk => { logs += chunk; }); web.stderr.on('data', chunk => { logs += chunk; });
  let browser;
  try {
    for (let attempt = 0; ; attempt++) {
      if (web.exitCode !== null || attempt > 60) throw new Error(logs);
      try { if ((await fetch(`${origin}/login`)).ok) break; } catch {}
      await new Promise(resolve => setTimeout(resolve, 250));
    }
    browser = await chromium.launch({ headless: true });
    const context = await browser.newContext({ viewport: { width: 1280, height: 1000 } });
    const page = await context.newPage();
    const errors = []; page.on('pageerror', error => errors.push(error.message));
    await context.route('https://identitytoolkit.googleapis.com/**', route => {
      const url = route.request().url();
      const body = route.request().postDataJSON();
      let response;
      if (url.includes('accounts:resetPassword')) response = { email, requestType: 'VERIFY_EMAIL' };
      else if (url.includes('accounts:signUp')) response = { localId: 'fixture-user', email, idToken, refreshToken: 'fixture-refresh', expiresIn: '3600' };
      else if (url.includes('accounts:signInWithEmailLink')) response = { localId: 'fixture-user', email, idToken, refreshToken: 'fixture-refresh', expiresIn: '3600', isNewUser: false };
      else if (url.includes('accounts:lookup')) response = { users: [{ localId: 'fixture-user', email, emailVerified: true, providerUserInfo: [{ providerId: 'password', email, rawId: email }], createdAt: String(Date.now()), lastLoginAt: String(Date.now()) }] };
      else if (url.includes('accounts:signInWithIdp')) {
        assert.equal(completed, 1, 'Mailbox proof must reach the backend before linking can replace the Firebase token provider');
        assert.equal(body.idToken, idToken); socialLinks++;
        response = { localId: 'fixture-user', email, idToken, refreshToken: 'fixture-refresh', expiresIn: '3600', providerId: 'facebook.com' };
      }
      else if (url.includes('accounts:update')) response = { email, emailVerified: true, localId: 'fixture-user' };
      else throw new Error(`Unexpected Firebase call: ${new URL(url).pathname}`);
      return route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify(response) });
    });
    await context.route('https://securetoken.googleapis.com/**', route => route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify({ access_token: idToken, id_token: idToken, expires_in: '3600', refresh_token: 'fixture-refresh', user_id: 'fixture-user', token_type: 'Bearer' }) }));
    await context.route(`${origin}/api/**`, route => {
      const url = new URL(route.request().url());
      if (url.pathname === '/api/auth/nonce') return route.fulfill({ json: { nonce: 'FixtureNonce12345678' } });
      return route.fulfill({ json: { artworks: [], success: false } });
    });
    await context.route('**/api/auth/email/send', route => {
      assert.equal(route.request().method(), 'POST');
      assert.deepEqual(route.request().postDataJSON(), { email, ticket });
      emailsSent++;
      return route.fulfill({ json: { success: true } });
    });
    const wallet = ethers.Wallet.createRandom();
    await page.exposeFunction('signFixtureMessage', hex => wallet.signMessage(ethers.utils.arrayify(hex)));
    await page.addInitScript(({ address, chainId }) => {
      window.ethereum = { isMetaMask: true, on() {}, removeListener() {}, async request({ method, params }) {
        if (method === 'eth_accounts' || method === 'eth_requestAccounts') return [address];
        if (method === 'eth_chainId') return `0x${chainId.toString(16)}`;
        if (method === 'net_version') return String(chainId);
        if (method === 'personal_sign') return window.signFixtureMessage(params[0]);
        throw new Error(`Unsupported fixture wallet call: ${method}`);
      } };
    }, { address: wallet.address, chainId });
    const output = path.resolve(__dirname, '../../output/ui-review'); fs.mkdirSync(output, { recursive: true });
    for (const pathname of ['/login', '/register']) {
      await page.goto(origin + pathname);
      const grid = page.locator('.auth-provider-grid');
      await expect(grid.locator('button')).toHaveCount(4);
      for (const name of ['Ví MetaMask', 'Discord', 'Facebook', 'Google']) await expect(grid.getByRole('button', { name })).toBeVisible();
      const positions = await grid.locator('button').evaluateAll(nodes => nodes.map(node => { const r = node.getBoundingClientRect(); return { x: r.x, y: r.y, width: r.width }; }));
      assert.equal(positions[0].y, positions[1].y); assert.equal(positions[2].y, positions[3].y); assert.ok(positions[2].y > positions[0].y);
      await page.screenshot({ path: path.join(output, `auth-${pathname.slice(1)}-desktop.png`), fullPage: true });
    }
    await page.goto(`${origin}/login`);
    await page.getByRole('button', { name: 'Ví MetaMask' }).click();
    await expect(page.getByLabel('Email xác thực tài khoản ví')).toBeVisible();
    await page.getByLabel('Email xác thực tài khoản ví').fill(email);
    await page.getByRole('button', { name: 'Gửi liên kết xác thực' }).click();
    await expect(page).toHaveURL(/\/verify-email\?/);
    await expect(page.getByLabel('Email nhận liên kết')).toHaveValue(email);
    assert.equal(walletVerifications, 2); assert.equal(emailsSent, 1);
    await page.getByRole('button', { name: 'Gửi lại email xác thực' }).click();
    await expect(page.getByRole('status')).toContainText('Đã gửi lại liên kết');
    assert.equal(emailsSent, 2);
    await page.evaluate(value => sessionStorage.setItem('krypt_pending_social', JSON.stringify(value)), { email, credential: FacebookAuthProvider.credential('fixture-facebook-access').toJSON(), createdAt: Date.now() });
    const continuation = encodeURIComponent(`${origin}/verify-email?ticket=${ticket}`);
    await page.goto(`${origin}/verify-email?mode=signIn&oobCode=fixture-email-code&apiKey=fixture-key&continueUrl=${continuation}`);
    await expect(page).toHaveURL(`${origin}/profile`);
    assert.equal(completed, 1);
    assert.equal(socialLinks, 1);
    assert.equal(await page.evaluate(() => sessionStorage.getItem('krypt_pending_social')), null);
    assert.ok((await context.cookies()).some(cookie => cookie.name === 'artmarket_refresh' && cookie.httpOnly));
    await page.goto(`${origin}/verify-email?mode=verifyEmail&oobCode=fixture-verification-code`);
    await expect(page.getByRole('status')).toContainText('Email đã xác thực');
    assert.equal(completed, 1);
    await context.route('**/api/auth/send-verification', route => {
      assert.equal(route.request().method(), 'POST');
      assert.equal(route.request().headers().authorization, `Bearer ${idToken}`);
      return route.fulfill({ json: { success: true } });
    });
    await page.getByRole('button', { name: 'Gửi lại email xác thực' }).click();
    await expect(page.getByRole('status')).toContainText('Đã gửi lại liên kết');
    const resetMessage = 'Nếu địa chỉ email này có tài khoản ArtKrypt, bạn sẽ nhận được liên kết đặt lại mật khẩu.';
    await context.route('**/api/auth/send-password-reset', route => {
      assert.equal(route.request().method(), 'POST');
      assert.deepEqual(route.request().postDataJSON(), { email });
      return route.fulfill({ status: 202, json: { success: true, message: resetMessage } });
    });
    await page.goto(`${origin}/forgot-password`);
    await page.getByLabel('Địa chỉ email').fill(email);
    await page.getByRole('button', { name: 'Gửi liên kết' }).click();
    await expect(page.getByRole('status')).toHaveText(resetMessage);
    await page.goto(`${origin}/verify-email?mode=resetPassword&oobCode=password-code`);
    await expect(page).toHaveURL(`${origin}/reset-password?oobCode=password-code`);
    await page.goto(`${origin}/auth/discord/callback?state=invalid&code=invalid`);
    await expect(page).toHaveURL(/authError=discord_cancelled/);
    await page.getByRole('button', { name: 'Discord', exact: true }).click();
    await expect(page).toHaveURL(/authError=discord_unavailable/);
    discordEnabled = true;
    const start = await context.request.get(`${origin}/auth/discord/start`, { maxRedirects: 0 });
    const state = new URL(start.headers().location).searchParams.get('state');
    assert.ok(state); assert.ok((await context.cookies()).find(cookie => cookie.name === 'artmarket_discord_state' && cookie.httpOnly && cookie.path === '/auth/discord'));
    const callback = await context.request.get(`${origin}/auth/discord/callback?code=fixture-code&state=${state}`, { maxRedirects: 0 });
    assert.equal(new URL(callback.headers().location).search, '?discord=complete');
    assert.equal((await context.cookies()).some(cookie => cookie.name === 'artmarket_discord_state'), false);
    assert.ok((await context.cookies()).find(cookie => cookie.name === 'artmarket_discord_token' && cookie.httpOnly));
    const replay = await context.request.get(`${origin}/auth/discord/callback?code=fixture-code&state=${state}`, { maxRedirects: 0 });
    assert.match(replay.headers().location, /discord_cancelled/);
    await page.setViewportSize({ width: 390, height: 844 });
    for (const pathname of ['/login', '/register']) {
      await page.goto(origin + pathname);
      await expect(page.locator('.auth-provider-grid button')).toHaveCount(4);
      assert.equal(await page.evaluate(() => document.documentElement.scrollWidth > window.innerWidth), false);
      await page.screenshot({ path: path.join(output, `auth-${pathname.slice(1)}-mobile.png`), fullPage: true });
    }
    await page.goto(`${origin}/register`);
    await page.getByLabel('Tên hiển thị').fill('Fixture Artist');
    await page.getByLabel('Địa chỉ email').fill(email);
    await page.getByLabel('Mật khẩu', { exact: true }).fill('FixturePass1!');
    await page.getByLabel('Xác nhận mật khẩu').fill('FixturePass1!');
    await page.getByRole('checkbox').check();
    await page.getByRole('button', { name: 'Tạo tài khoản →' }).click();
    await expect(page).toHaveURL(/\/verify-email\?/);
    assert.equal(emailsSent, 3);
    assert.deepEqual(errors, []);
    console.log('Auth UI passed: registration and wallet email delivery, resend, email-link auto-login, verification callbacks, and Discord checks.');
  } finally {
    if (browser) await browser.close();
    web.kill(); fixture.closeAllConnections(); await new Promise(resolve => fixture.close(resolve));
  }
})().catch(error => { console.error(error); process.exitCode = 1; });
