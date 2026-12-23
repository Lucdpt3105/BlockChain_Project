// Real controllers, SIWE signatures and session issuance, with isolated Firebase/Prisma adapters.
const { test, beforeEach } = require('node:test');
const assert = require('node:assert/strict');
const { randomUUID } = require('node:crypto');
const { Wallet } = require('ethers');
const { SiweMessage } = require('siwe');
const bcrypt = require('bcryptjs');
const { Resend } = require('resend');
process.env.JWT_SECRET = randomUUID() + randomUUID();
process.env.CLIENT_URL = 'http://127.0.0.1:3000';
process.env.CHAIN_ID = '31337';
process.env.RESEND_API_KEY = 'fixture-key';
const verifyLink = 'https://auth.example.com/action?mode=verifyEmail&oobCode=fixture';
const resetLink = 'https://auth.example.com/action?mode=resetPassword&oobCode=fixture';
const signInLink = 'https://auth.example.com/action?mode=signIn&oobCode=fixture';
let state;
const find = (table, where) => state[table].find(row => Object.entries(where).every(([key, value]) => row[key] === value)) || null;
const createUser = data => {
  const row = { id: randomUUID(), email: null, firebaseUid: null, walletAddress: null, walletLinkedAt: null, emailVerifiedAt: null, passwordHash: null, firebaseEmailEnabled: false, role: 'USER', accountStatus: 'ACTIVE', authVersion: 0, ...data };
  state.users.push(row); return row;
};
const prisma = {
  user: {
    findUnique: async ({ where }) => find('users', where),
    create: async ({ data }) => createUser(data),
    upsert: async ({ where, create }) => find('users', where) || createUser(create),
    update: async ({ where, data }) => Object.assign(find('users', where), data),
  },
  firebaseIdentity: {
    findUnique: async ({ where, include }) => { const row = find('identities', where); return row && { ...row, ...(include?.user ? { user: find('users', { id: row.userId }) } : {}) }; },
    create: async ({ data }) => { if (find('identities', { uid: data.uid })) throw Object.assign(new Error(), { code: 'P2002' }); state.identities.push({ ...data }); return data; },
    upsert: async ({ where, create }) => find('identities', where) || prisma.firebaseIdentity.create({ data: create }),
  },
  authToken: {
    create: async ({ data }) => { const row = { id: randomUUID(), createdAt: new Date(), usedAt: null, ...data }; state.tickets.push(row); return row; },
    findUnique: async ({ where, include }) => {
      const ticket = find('tickets', where);
      return ticket && (include?.user ? { ...ticket, user: find('users', { id: ticket.userId }) } : ticket);
    },
    deleteMany: async () => ({ count: 0 }),
    updateMany: async ({ where, data }) => { const row = state.tickets.find(row => row.id === where.id && row.usedAt === null && row.expiresAt > where.expiresAt.gt); if (!row) return { count: 0 }; Object.assign(row, data); return { count: 1 }; },
  },
  refreshToken: { deleteMany: async () => ({}), create: async ({ data }) => { state.refresh.push(data); return data; } },
  $transaction: async operation => {
    if (Array.isArray(operation)) return Promise.all(operation);
    const snapshot = structuredClone(state);
    try { return await operation(prisma); } catch (error) { state = snapshot; throw error; }
  },
};
const firebase = {
  verifyIdToken: async token => { if (!state.tokens[token]) throw Object.assign(new Error(), { code: 'auth/id-token-expired' }); return state.tokens[token]; },
  getUser: async uid => { if (!state.records[uid]) throw Object.assign(new Error(), { code: 'auth/user-not-found' }); return state.records[uid]; },
  getUserByEmail: async email => { const row = Object.values(state.records).find(row => row.email === email); if (!row) throw Object.assign(new Error(), { code: 'auth/user-not-found' }); return row; },
  createUser: async data => { state.records[data.uid] = data; return data; },
  createCustomToken: async (uid, claims) => { state.minted = { uid, claims }; return 'custom-token'; },
  generateEmailVerificationLink: async () => verifyLink,
  generateSignInWithEmailLink: async () => signInLink,
  generatePasswordResetLink: async email => { await firebase.getUserByEmail(email); return resetLink; },
};
for (const [module, exports] of [['../dist/config/prisma', { prisma }], ['../dist/config/firebase', { firebaseAuth: () => firebase }]]) {
  const id = require.resolve(module); require.cache[id] = { id, filename: id, loaded: true, exports };
}
const { FirebaseAuthController: controller } = require('../dist/modules/auth/firebase-auth.controller');
const { AuthEmailController } = require('../dist/modules/auth/auth-email.controller');
const { AuthController: walletController } = require('../dist/modules/auth/auth.controller');
const { EmailAuthController } = require('../dist/modules/auth/email-auth.controller');
const { DiscordAuthController } = require('../dist/modules/auth/discord-auth.controller');
beforeEach(() => { state = { users: [], identities: [], tickets: [], refresh: [], tokens: {}, records: {} }; });
async function call(handler, body, authorization) {
  const response = { statusCode: 200, headers: {}, status(code) { this.statusCode = code; return this; }, json(data) { this.body = data; return this; }, setHeader(key, value) { this.headers[key] = value; } };
  await handler({ body, get: name => name === 'Authorization' ? authorization : undefined }, response); return response;
}
function identity(provider, email = 'artist@example.com', uid = 'firebase-artist', verified = true, claims = {}) {
  const token = randomUUID().repeat(4);
  state.tokens[token] = { uid, email, email_verified: verified, auth_time: Math.floor(Date.now() / 1000), firebase: { sign_in_provider: provider }, ...claims };
  state.records[uid] = { uid, email, emailVerified: verified, displayName: 'Artist' };
  return token;
}
async function complete(ticket, email = 'artist@example.com', uid = 'firebase-artist') {
  return call(controller.completeEmail, { ticket, idToken: identity('password', email, uid) });
}
async function signedWallet(wallet, extra = {}) {
  const nonce = (await call(walletController.getNonce)).body.nonce;
  const message = new SiweMessage({ domain: '127.0.0.1:3000', address: wallet.address, statement: 'Sign in to KRYPT', uri: process.env.CLIENT_URL, version: '1', chainId: 31337, nonce }).prepareMessage();
  return call(walletController.verifySignature, { message, signature: await wallet.signMessage(message), intent: 'login', ...extra });
}

test('new Google and Facebook accounts are created but cannot receive sessions before email proof', async () => {
  for (const provider of ['google.com', 'facebook.com']) {
    const email = `${provider}@example.com`;
    const result = await call(controller.exchange, { idToken: identity(provider, email, provider), intent: 'login' });
    assert.equal(result.statusCode, 202); assert.equal(result.body.requiresEmailVerification, true);
    assert.equal(state.users.find(row => row.email === email).emailVerifiedAt, null);
    assert.equal(state.refresh.length, 0); assert.equal(result.body.token, undefined);
  }
});
test('matching legacy email links after mailbox proof and preserves account ID and password', async () => {
  const passwordHash = await bcrypt.hash('Password1!', 4);
  const existing = createUser({ email: 'artist@example.com', passwordHash, emailVerifiedAt: new Date() });
  const socialToken = identity('facebook.com');
  const pending = await call(controller.exchange, { idToken: socialToken, intent: 'login' });
  assert.equal(pending.statusCode, 202); assert.equal(state.users.length, 1);
  const verified = await complete(pending.body.ticket);
  assert.equal(verified.body.success, true); assert.ok(verified.body.token); assert.equal(verified.body.user.id, existing.id);
  assert.equal(state.users[0].id, existing.id); assert.equal(state.users[0].passwordHash, passwordHash);
  const loggedIn = await call(controller.exchange, { idToken: socialToken, intent: 'login' });
  assert.equal(loggedIn.statusCode, 200); assert.equal(loggedIn.body.user.id, existing.id); assert.ok(loggedIn.body.token);
  const legacy = await call(EmailAuthController.login, { email: existing.email, password: 'Password1!' });
  assert.equal(legacy.statusCode, 200); assert.equal(legacy.body.user.id, existing.id);
});
test('verification accepts each ticket once and issues a session after proof', async () => {
  const pending = await call(controller.exchange, { idToken: identity('google.com'), intent: 'login' });
  const done = await complete(pending.body.ticket);
  assert.equal(done.statusCode, 200); assert.equal(state.refresh.length, 1);
  assert.equal((await complete(pending.body.ticket)).statusCode, 400);
});
test('provider verification flags and another mailbox cannot complete an application email ticket', async () => {
  const socialToken = identity('google.com');
  const pending = await call(controller.exchange, { idToken: socialToken, intent: 'login' });
  assert.equal((await call(controller.completeEmail, { ticket: pending.body.ticket, idToken: socialToken })).statusCode, 403);
  assert.equal((await complete(pending.body.ticket, 'other@example.com', 'other')).statusCode, 403);
  assert.equal(state.tickets[0].usedAt, null); assert.equal(state.users[0].emailVerifiedAt, null);
});
test('expired tickets and stale sign-ins are rejected', async () => {
  const pending = await call(controller.prepareEmail, { email: 'artist@example.com' });
  const token = identity('password'); state.tokens[token].auth_time -= 120;
  assert.equal((await call(controller.completeEmail, { ticket: pending.body.ticket, idToken: token })).statusCode, 403);
  state.tickets[0].expiresAt = new Date(Date.now() - 1);
  assert.equal((await complete(pending.body.ticket)).statusCode, 400);
});
test('a second Firebase UID with the same verified email is linked without overwriting the original UID', async () => {
  const user = createUser({ firebaseUid: 'original-uid', email: 'artist@example.com', emailVerifiedAt: new Date(), firebaseEmailEnabled: true });
  const pending = await call(controller.exchange, { idToken: identity('google.com', user.email, 'google-uid'), intent: 'login' });
  assert.equal((await complete(pending.body.ticket, user.email, 'original-uid')).statusCode, 200);
  assert.equal(user.firebaseUid, 'original-uid');
  const login = await call(controller.exchange, { idToken: identity('google.com', user.email, 'google-uid'), intent: 'login' });
  assert.equal(login.body.user.id, user.id); assert.equal(state.users.length, 1);
});
test('new wallet asks for email, links to the existing email account after proof, then signs in', async () => {
  const wallet = Wallet.createRandom();
  assert.equal((await signedWallet(wallet)).body.requiresEmail, true);
  assert.equal(state.users.length, 0);
  const user = createUser({ email: 'artist@example.com', emailVerifiedAt: new Date() });
  const pending = await signedWallet(wallet, { email: user.email });
  assert.equal(pending.statusCode, 202); assert.equal(user.walletAddress, null);
  assert.equal((await complete(pending.body.ticket)).statusCode, 200);
  assert.equal(user.walletAddress, wallet.address.toLowerCase());
  const login = await signedWallet(wallet);
  assert.equal(login.statusCode, 200); assert.equal(login.body.user.id, user.id); assert.equal(state.users.length, 1);
});
test('wallet collision rolls back linking and does not consume the ticket', async () => {
  const wallet = Wallet.createRandom();
  const pending = await signedWallet(wallet, { email: 'artist@example.com' });
  createUser({ walletAddress: wallet.address.toLowerCase(), email: 'owner@example.com', emailVerifiedAt: new Date() });
  assert.equal((await complete(pending.body.ticket)).statusCode, 409);
  assert.equal(state.tickets[0].usedAt, null); assert.equal(state.identities.length, 0);
});
test('blocked accounts, unsupported custom identities and missing email cannot sign in', async () => {
  createUser({ firebaseUid: 'firebase-artist', email: 'artist@example.com', accountStatus: 'DISABLED' });
  assert.equal((await call(controller.exchange, { idToken: identity('google.com') })).statusCode, 403);
  assert.equal((await call(controller.exchange, { idToken: identity('custom') })).statusCode, 401);
  assert.equal((await call(controller.exchange, { idToken: identity('facebook.com', '', 'missing-email') })).statusCode, 422);
});
test('verified password registration still signs in after the Firebase email-verification link', async () => {
  const result = await call(controller.exchange, { idToken: identity('password'), intent: 'login' });
  assert.equal(result.statusCode, 200); assert.ok(result.body.token); assert.ok(result.body.user.emailVerifiedAt);
});
test('branded verification uses the authenticated Firebase email and escapes the fallback link', async t => {
  const generate = t.mock.method(firebase, 'generateEmailVerificationLink');
  const send = t.mock.method(Resend.prototype, 'post', async () => ({ data: { id: 'sent' }, error: null }));
  const verify = t.mock.method(firebase, 'verifyIdToken');
  assert.equal((await call(AuthEmailController.sendVerification, {})).statusCode, 401);
  assert.equal((await call(AuthEmailController.sendVerification, {}, 'Bearer expired')).statusCode, 401);

  const token = identity('password', 'artist@example.com', 'firebase-artist', false);
  const result = await call(AuthEmailController.sendVerification, { email: 'other@example.com' }, `Bearer ${token}`);
  assert.equal(result.statusCode, 200);
  assert.deepEqual(verify.mock.calls.at(-1).arguments, [token, true]);
  assert.deepEqual(generate.mock.calls[0].arguments, ['artist@example.com', { url: process.env.CLIENT_URL }]);
  const [path, email] = send.mock.calls[0].arguments;
  assert.equal(path, '/emails');
  assert.equal(email.to, 'artist@example.com');
  assert.match(email.html, /mode=verifyEmail&amp;oobCode=fixture/);
  assert.match(email.html, /src="cid:artkrypt-logo"/);
  assert.equal(email.attachments[0].content_id, 'artkrypt-logo');
  assert.equal(email.attachments[0].content_type, 'image/png');
  assert.equal(Buffer.from(email.attachments[0].content, 'base64').subarray(0, 8).toString('hex'), '89504e470d0a1a0a');
  assert.ok(email.text.includes(verifyLink));
});
test('branded password reset returns the same acknowledgement for known and unknown emails', async t => {
  const generate = t.mock.method(firebase, 'generatePasswordResetLink');
  const send = t.mock.method(Resend.prototype, 'post', async () => ({ data: { id: 'sent' }, error: null }));
  identity('password');
  assert.equal((await call(AuthEmailController.sendPasswordReset, { email: 'invalid' })).statusCode, 400);
  const known = await call(AuthEmailController.sendPasswordReset, { email: ' Artist@Example.com ' });
  const unknown = await call(AuthEmailController.sendPasswordReset, { email: 'unknown@example.com' });
  assert.equal(known.statusCode, 202);
  assert.equal(unknown.statusCode, 202);
  assert.deepEqual(unknown.body, known.body);
  assert.deepEqual(generate.mock.calls[0].arguments, ['artist@example.com', { url: `${process.env.CLIENT_URL}/login` }]);
  assert.equal(send.mock.callCount(), 1);
  assert.ok(send.mock.calls[0].arguments[1].text.includes(resetLink));
});
test('branded sign-in sends only to the active, unused identity ticket recipient', async t => {
  const generate = t.mock.method(firebase, 'generateSignInWithEmailLink');
  const send = t.mock.method(Resend.prototype, 'post', async () => ({ data: { id: 'sent' }, error: null }));
  const email = 'artist@example.com';
  const pending = await call(controller.prepareEmail, { email });
  const request = { email, ticket: pending.body.ticket };
  assert.equal((await call(AuthEmailController.sendIdentityVerification, { ...request, email: 'other@example.com' })).statusCode, 400);
  assert.equal((await call(AuthEmailController.sendIdentityVerification, { ...request, ticket: 't'.repeat(43) })).statusCode, 400);
  assert.equal(send.mock.callCount(), 0);

  assert.equal((await call(AuthEmailController.sendIdentityVerification, request)).statusCode, 200);
  assert.deepEqual(generate.mock.calls[0].arguments, [email, {
    url: `${process.env.CLIENT_URL}/verify-email?ticket=${request.ticket}`,
    handleCodeInApp: true,
  }]);
  assert.equal(send.mock.calls[0].arguments[1].to, email);
  assert.match(send.mock.calls[0].arguments[1].html, /Xác thực và đăng nhập/);
  assert.ok(send.mock.calls[0].arguments[1].text.includes(signInLink));
  assert.equal(state.tickets[0].usedAt, null);

  state.tickets[0].expiresAt = new Date(0);
  assert.equal((await call(AuthEmailController.sendIdentityVerification, request)).statusCode, 400);
  const second = await call(controller.prepareEmail, { email });
  assert.equal((await complete(second.body.ticket)).statusCode, 200);
  assert.equal((await call(AuthEmailController.sendIdentityVerification, { email, ticket: second.body.ticket })).statusCode, 400);
  assert.equal(generate.mock.callCount(), 1);
});
test('Discord uses authorization-code exchange, demands verified email and keeps tokens out of URLs', async () => {
  process.env.DISCORD_CLIENT_ID = 'discord-client'; process.env.DISCORD_CLIENT_SECRET = 'discord-secret';
  const authorize = await call(DiscordAuthController.authorize, { state: 'a'.repeat(43) });
  const url = new URL(authorize.body.url);
  assert.equal(url.searchParams.get('scope'), 'identify email');
  assert.equal(url.searchParams.get('redirect_uri'), 'http://127.0.0.1:3000/auth/discord/callback');
  const originalFetch = global.fetch; const requests = [];
  let verified = true;
  global.fetch = async (url, options) => {
    requests.push([url, options]);
    return { ok: true, json: async () => url.endsWith('/token') ? { access_token: 'discord-access' } : { id: '1234', email: 'artist@example.com', username: 'artist', verified } };
  };
  try {
    const result = await call(DiscordAuthController.exchange, { code: 'oauth-code' });
    assert.equal(result.statusCode, 200); assert.equal(result.body.customToken, 'custom-token');
    assert.equal(state.minted.claims.discordId, '1234');
    assert.equal(new URLSearchParams(requests[0][1].body).get('grant_type'), 'authorization_code');
    verified = false;
    assert.equal((await call(DiscordAuthController.exchange, { code: 'oauth-code' })).statusCode, 403);
  } finally { global.fetch = originalFetch; }
});
