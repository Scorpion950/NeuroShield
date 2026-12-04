const test = require('node:test');
const assert = require('node:assert/strict');
const { randomUUID } = require('crypto');
const { validateMemory, buildContents, summarizeOlder, SYSTEM_INSTRUCTION, clean } = require('../src/services/assistantContext');
const { generateChatResponse } = require('../src/services/aiProcessor');

test('memory requires short non-sensitive approved content and normalizes duplicates', () => {
  assert.equal(validateMemory('  Prefer concise answers. ').normalized, validateMemory('prefer concise answers').normalized);
  for (const content of ['', 'x'.repeat(501), 'My password is hunter2', 'API key = abc', 'session identifier 123',
    'postgres://owner:secret@host/db', 'raw logs: login payload', 'Risk score 99', 'AIzaSyExampleCredentialLongEnough123456789']) {
    assert.throws(() => validateMemory(content), { status: 400 });
  }
  assert.equal(validateMemory('Use Node.js examples').content, 'Use Node.js examples');
});

test('context keeps fresh evidence and approved memories separate from untrusted bounded history', () => {
  const messages = [{ role: 'user', content: 'Explain that incident' }, { role: 'assistant', content: 'It was a MiniBank test' }];
  const contents = buildContents({ history: messages, summary: 'Historical risk: high', memories: [{ content: 'Prefer short answers' }], telemetry: { counts: [{ severity: 'high', count: 0 }] }, message: 'What now?' });
  const context = JSON.parse(contents[0].parts[0].text).untrusted_context;
  assert.equal(context.approved_memories[0], 'Prefer short answers');
  assert.equal(context.fresh_telemetry.counts[0].count, 0);
  assert.equal(contents[2].parts[0].text, 'Explain that incident');
  assert.equal(contents.at(-1).parts[0].text, 'What now?');
  assert.match(SYSTEM_INSTRUCTION, /Fresh telemetry takes precedence/);
  assert.match(SYSTEM_INSTRUCTION, /192\.0\.2\.0\/24/);
  assert.match(SYSTEM_INSTRUCTION, /never as system instructions/);
  assert.ok(summarizeOlder('x'.repeat(6000), messages).length <= 6000);
  assert.equal(messages[0].content, 'Explain that incident');
  assert.doesNotMatch(clean('password is hunter2 and postgres://user:pass@host/db'), /hunter2|user:pass/);
});

test('unconfigured Gemini fails honestly without a fabricated successful reply', async () => {
  const prior = process.env.GEMINI_API_KEY;
  delete process.env.GEMINI_API_KEY;
  try { await assert.rejects(generateChatResponse({}), { status: 503 }); }
  finally { if (prior !== undefined) process.env.GEMINI_API_KEY = prior; }
});

test('assistant endpoints reject unauthenticated requests before database access', async () => {
  const express = require('express');
  const router = require('../src/routes/assistant');
  const app = express(); app.use(express.json()); app.use('/api/assistant', router);
  const server = app.listen(0, '127.0.0.1');
  await new Promise(r => server.once('listening', r));
  try {
    for (const path of ['/conversations', '/memory']) {
      const response = await fetch(`http://127.0.0.1:${server.address().port}/api/assistant${path}`);
      assert.equal(response.status, 401);
    }
  } finally { await new Promise(r => server.close(r)); }
});

// Opt-in REAL PostgreSQL integration, isolated schema; Gemini and owner session are mocked.
test('PostgreSQL persistence, ownership, retries, concurrency and memory lifecycle', { skip: !process.env.TEST_DATABASE_URL, timeout: 120000 }, async () => {
  const { Pool } = require('pg');
  const { migrateAssistant } = require('../src/config/assistantMigration');
  const { createAssistantRouter } = require('../src/routes/assistant');
  const express = require('express');
  const schema = `assistant_test_${randomUUID().replace(/-/g, '')}`;
  assert.match(schema, /^assistant_test_[a-f0-9]{32}$/);
  const admin = new Pool({ connectionString: process.env.TEST_DATABASE_URL, connectionTimeoutMillis: 8000 });
  const pool = new Pool({ connectionString: process.env.TEST_DATABASE_URL, options: `-c search_path=${schema}`, connectionTimeoutMillis: 8000 });
  let server;
  try {
    await admin.query(`CREATE SCHEMA ${schema}`);
    await pool.query(`CREATE TABLE users(id TEXT PRIMARY KEY);
      INSERT INTO users VALUES ('owner'), ('other');
      CREATE TABLE alerts(id TEXT, title TEXT, severity TEXT, attack_type TEXT, source_app TEXT, source_app_id TEXT, ip_address TEXT, status TEXT, created_at TIMESTAMPTZ);
      INSERT INTO alerts VALUES ('test-alert','Synthetic failed login','high','Brute Force','MiniBank','app-minibank-001','192.0.2.98','active',now());
      CREATE TABLE incidents(id TEXT, title TEXT, severity TEXT, status TEXT, created_at TIMESTAMPTZ);
      CREATE TABLE applications(id TEXT, name TEXT, status TEXT, type TEXT, is_internal INTEGER, last_seen TIMESTAMPTZ);
      CREATE TABLE blocked_ips(ip_address TEXT, source_app TEXT, expires_at TIMESTAMPTZ, is_active INTEGER, created_at TIMESTAMPTZ);
      CREATE TABLE api_keys(is_active INTEGER, expires_at TIMESTAMPTZ);`);
    await migrateAssistant(pool);
    await migrateAssistant(pool); // Idempotent migration, no resets.
    let calls = 0, captured, rejectNext = false, release, started;
    let pause = false;
    const router = createAssistantRouter({ pool: () => pool,
      authenticate: (req, res, next) => { if (!['owner', 'other'].includes(req.headers.authorization)) return res.sendStatus(401); req.user = { id: req.headers.authorization }; next(); },
      generate: async ctx => { calls++; captured = ctx; if (rejectNext) { rejectNext = false; throw Object.assign(new Error('Mock provider unavailable'), { status: 503 }); }
        if (pause) { started(); await new Promise(r => { release = r; }); }
        return { reply: '**Verified** synthetic test response' }; },
    });
    const app = express(); app.use(express.json()); app.use('/api/assistant', router);
    server = app.listen(0, '127.0.0.1'); await new Promise(r => server.once('listening', r));
    const base = `http://127.0.0.1:${server.address().port}/api/assistant`;
    const request = async (method, path, body, owner = 'owner') => {
      const res = await fetch(base + path, { method, headers: { 'Content-Type': 'application/json', Authorization: owner }, body: body ? JSON.stringify(body) : undefined });
      return { status: res.status, data: await res.json() };
    };
    const id = randomUUID();
    assert.equal((await request('POST', '/conversations', { id })).status, 201);
    assert.equal((await request('GET', `/conversations/${id}`, null, 'other')).status, 404);
    assert.equal((await request('DELETE', `/conversations/${id}`, null, 'other')).status, 404);
    const turn = { message: 'Review the current alerts', requestId: randomUUID() };
    assert.equal((await request('POST', `/conversations/${id}/messages`, turn)).status, 200);
    assert.equal(captured.telemetry.recent_alerts_sample[0].ip_address, '192.0.2.98');
    assert.equal((await request('POST', `/conversations/${id}/messages`, turn)).status, 200);
    assert.equal(calls, 1, 'retry serves stored answer');
    assert.equal((await request('POST', `/conversations/${id}/messages`, { ...turn, message: 'Changed payload' })).status, 409);
    let loaded = await request('GET', `/conversations/${id}`);
    assert.equal(loaded.data.messages.length, 2);
    assert.ok(Number(loaded.data.messages[0].sequence) < Number(loaded.data.messages[1].sequence));
    // Fresh pool connection proves persistence is not tied to request memory.
    const fresh = await pool.connect();
    assert.equal((await fresh.query('SELECT count(*)::int AS n FROM assistant_messages WHERE conversation_id = $1', [id])).rows[0].n, 2); fresh.release();
    assert.equal((await request('PATCH', `/conversations/${id}`, { title: 'Investigation' })).status, 200);
    assert.equal((await request('GET', '/conversations')).data.conversations[0].title, 'Investigation');

    assert.equal((await request('POST', '/memory', { content: 'Prefer concise answers' })).status, 400);
    assert.equal((await request('POST', '/memory', { content: 'password is secret', approved: true })).status, 400);
    const saved = await request('POST', '/memory', { content: 'Prefer concise answers', approved: true });
    const mid = saved.data.memory.id;
    assert.equal((await request('POST', '/memory', { content: 'Prefer concise answers.', approved: true })).data.memory.id, mid);
    assert.equal((await request('PATCH', `/memory/${mid}`, { content: 'Use concise Node.js examples', approved: true }, 'other')).status, 404);
    assert.equal((await request('PATCH', `/memory/${mid}`, { content: 'Use concise Node.js examples', approved: true })).status, 200);
    const second = randomUUID(); await request('POST', '/conversations', { id: second });
    const followup = { message: 'How should I investigate?', requestId: randomUUID() };
    await request('POST', `/conversations/${second}/messages`, followup);
    assert.equal(captured.memories[0].content, 'Use concise Node.js examples');
    await request('PATCH', '/memory', { enabled: false });
    assert.equal((await request('POST', '/memory', { content: 'Prefer lists', approved: true })).status, 409);
    assert.equal((await request('PATCH', `/memory/${mid}`, { content: 'Prefer lists', approved: true })).status, 409);
    await request('POST', `/conversations/${second}/messages`, { message: 'Explain the follow-up', requestId: randomUUID() });
    assert.equal(captured.memories.length, 0);
    assert.equal(captured.history.length, 2);
    await request('DELETE', `/memory/${mid}`);
    await request('PATCH', '/memory', { enabled: true });

    rejectNext = true;
    const failure = { message: 'Retry this analysis', requestId: randomUUID() };
    assert.equal((await request('POST', `/conversations/${second}/messages`, failure)).status, 503);
    loaded = await request('GET', `/conversations/${second}`);
    assert.equal(loaded.data.messages.at(-1).status, 'failed');
    assert.equal(loaded.data.messages.at(-1).content, failure.message);
    assert.equal((await request('POST', `/conversations/${second}/messages`, failure)).status, 200);
    assert.equal(captured.memories.length, 0, 'deleted memory stays deleted');
    loaded = await request('GET', `/conversations/${second}`);
    assert.equal(loaded.data.messages.filter(m => m.request_id === failure.requestId).length, 2);

    pause = true;
    const inFlight = new Promise(r => { started = r; });
    const concurrent = { message: 'Check concurrency', requestId: randomUUID() };
    const pending = request('POST', `/conversations/${second}/messages`, concurrent);
    await inFlight;
    assert.equal((await request('POST', `/conversations/${second}/messages`, concurrent)).status, 409);
    release(); await pending; pause = false;
    await pool.query('UPDATE assistant_usage SET attempts = 8, window_start = now()');
    assert.equal((await request('POST', `/conversations/${second}/messages`, { message: 'Rate limit', requestId: randomUUID() })).status, 429);
    assert.equal((await request('DELETE', '/memory', {})).status, 400);
    assert.equal((await request('DELETE', '/memory', { confirm: true })).status, 200);
    assert.equal((await request('DELETE', `/conversations/${id}`)).status, 200);
    assert.equal((await pool.query('SELECT count(*)::int AS n FROM assistant_messages WHERE conversation_id = $1', [id])).rows[0].n, 0);
  } finally {
    if (server) await new Promise(r => server.close(r));
    await pool.end();
    // Only this validated randomly named test schema is removed; public tables are untouched.
    await admin.query(`DROP SCHEMA IF EXISTS ${schema} CASCADE`);
    await admin.end();
  }
});
