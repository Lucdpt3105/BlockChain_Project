const { test } = require('node:test');
const assert = require('node:assert/strict');
const express = require('express');

// In-memory database adapter for HTTP contract tests; no credentials or paid AI calls.
const rows = [];
let serial = Promise.resolve();
let nextId = 0;
const db = {
  assistantRequest: {
    async findMany({ where }) { return rows.filter(row => row.userId === where.userId && row.createdAt > where.createdAt.gt).sort((a, b) => a.createdAt - b.createdAt); },
    async create({ data }) { const row = { id: String(++nextId), ...data }; rows.push(row); return row; },
    async deleteMany({ where }) { for (let i = rows.length - 1; i >= 0; i--) if (where.id ? rows[i].id === where.id : rows[i].userId === where.userId && rows[i].createdAt <= where.createdAt.lte) rows.splice(i, 1); },
  },
  async $transaction(fn) {
    let release;
    const previous = serial;
    serial = new Promise(resolve => { release = resolve; });
    let locked = false;
    try {
      return await fn({ ...db, $queryRaw: async (query) => { assert.match(query.join(''), /FOR UPDATE/); await previous; locked = true; return [{ id: 'account' }]; } });
    } finally { if (!locked) await previous; release(); }
  },
};
function stub(module, exports) { require.cache[require.resolve(module)] = { id: require.resolve(module), filename: require.resolve(module), loaded: true, exports }; }
stub('../dist/config/prisma', { prisma: db });
stub('../dist/common/middlewares/auth.middleware', {
  authMiddleware: (req, res, next) => { const userId = req.headers.authorization?.replace('Bearer ', ''); if (!userId) return res.status(401).json({ error: 'Login required' }); req.user = { userId }; next(); },
});
let failGroq = false;
let groqCalls = 0;
stub('../dist/modules/assistant/groq', {
  groqConfigured: () => true,
  groqReply: async () => { groqCalls++; if (failGroq) throw new Error('Simulated outage'); await new Promise(resolve => setTimeout(resolve, 10)); return { answer: 'Hello! Mình có thể giúp gì cho bạn?', citations: [] }; },
});

test('assistant enforces a rolling account quota, concurrency, refunds and Groq priority', async () => {
  // Local AI is configured too: requests must still go to Groq.
  process.env.AI_BOT_URL = 'http://127.0.0.1:1';
  process.env.AI_BOT_SHARED_SECRET = 'test-only';
  const app = express(); app.use(express.json()); app.use('/assistant', require('../dist/modules/assistant/assistant.routes').default);
  const server = app.listen(0, '127.0.0.1');
  await new Promise(resolve => server.once('listening', resolve));
  const base = `http://127.0.0.1:${server.address().port}/assistant`;
  const request = async (path, user, message) => {
    const response = await fetch(base + path, { method: message === undefined ? 'GET' : 'POST', headers: { ...(user ? { Authorization: `Bearer ${user}` } : {}), 'Content-Type': 'application/json' }, body: message === undefined ? undefined : JSON.stringify({ message }) });
    return { status: response.status, headers: response.headers, data: await response.json() };
  };
  try {
    assert.equal((await request('/status')).data.provider, 'groq');
    assert.equal((await request('/chat', null, 'hello')).status, 401);
    assert.equal((await request('/quota', null)).status, 401);
    assert.equal((await request('/chat', 'a', ' ')).status, 400);
    assert.equal((await request('/quota', 'a')).data.remaining, 3);
    const replies = await Promise.all(Array.from({ length: 5 }, () => request('/chat', 'a', 'hello')));
    assert.equal(replies.filter(reply => reply.status === 200).length, 3);
    assert.equal(replies.filter(reply => reply.status === 429).length, 2);
    assert.equal(groqCalls, 3);
    const blocked = await request('/chat', 'a', 'fourth');
    assert.equal(blocked.data.quota.remaining, 0);
    assert.ok(Number(blocked.headers.get('Retry-After')) > 0);
    // Re-reading status (as after reload or from another device) preserves account usage.
    assert.equal((await request('/quota', 'a')).data.remaining, 0);
    assert.equal((await request('/quota', 'b')).data.remaining, 3);
    const oldest = rows.filter(row => row.userId === 'a')[0];
    oldest.createdAt = new Date(Date.now() - 24 * 60 * 60 * 1000 - 1);
    assert.equal((await request('/quota', 'a')).data.remaining, 1);
    assert.equal((await request('/chat', 'a', 'renewed')).status, 200);
    assert.equal((await request('/chat', 'a', 'blocked again')).status, 429);
    failGroq = true;
    const originalError = console.error; console.error = () => {};
    try { assert.equal((await request('/chat', 'b', 'hello')).status, 503); }
    finally { console.error = originalError; }
    assert.equal((await request('/quota', 'b')).data.remaining, 3);
    failGroq = false;
    assert.equal((await request('/chat', 'b', 'hello')).data.quota.remaining, 2);
  } finally {
    server.closeAllConnections();
    await new Promise(resolve => server.close(resolve));
  }
});
