// Unit and route regression checks for detection, IP validation, incidents, and alerts.
const { test } = require('node:test');
const assert = require('node:assert/strict');
const bcrypt = require('bcryptjs');

process.env.ADMIN_USERNAME = 'yash';
process.env.JWT_SECRET = 'isolated-test-secret-not-for-production-12345';

const { detectSQLInjection, detectXSS } = require('../src/detection/sqlInjection');
const { redactSensitiveData, sanitizePromptText, normalizeIp, extractClientIp } = require('../src/utils/security');

test('SQLi and XSS detection handle malformed percent encoding safely', () => {
  const res = detectSQLInjection({
    payload: { q: "100% legit ' OR 1=1 --" },
    endpoint: '/api/search',
    method: 'POST',
  });
  assert.ok(res?.detected);
  assert.equal(res.attack_type, 'SQL Injection');

  const xssRes = detectXSS({
    payload: { comment: '50% <script>alert(1)</script>' },
    endpoint: '/api/comment',
    method: 'POST',
  });
  assert.ok(xssRes?.detected);
});

test('Prompt sanitization redacts secrets and control characters', () => {
  const input = 'Authorization: Bearer eyJhbGciOiJIUzI1NiJ9.abc ns-abcdefghijklmnopqrstuvwxyz1234 password=MySecret123\u0007';
  const cleaned = sanitizePromptText(redactSensitiveData(input), 300);
  assert.ok(!cleaned.includes('eyJhbGci'));
  assert.ok(!cleaned.includes('abcdefghijklmnopqrstuvwxyz'));
  assert.ok(!cleaned.includes('MySecret123'));
  assert.ok(cleaned.includes('[REDACTED]'));
});

test('Blocked IPs and Incidents routes enforce validation and filtered pagination', async () => {
  const dbPath = require.resolve('../src/config/database');
  const owner = {
    id: 'owner',
    username: 'yash',
    password: bcrypt.hashSync('test-owner-password', 4),
    role: 'super_admin',
    is_active: 1,
    preferences: '{}',
  };
  const blocked = new Map();
  const incidents = new Map([
    ['inc-1', { id: 'inc-1', title: 'Open case', description: '', severity: 'high', status: 'open', alert_ids: '[]', timeline: '[]', created_at: new Date().toISOString() }],
    ['inc-2', { id: 'inc-2', title: 'Closed case', description: '', severity: 'low', status: 'resolved', alert_ids: '[]', timeline: '[]', created_at: new Date().toISOString() }],
  ]);

  const normalize = (s) => s.replace(/\s+/g, ' ').trim();
  require.cache[dbPath] = {
    id: dbPath,
    filename: dbPath,
    loaded: true,
    exports: {
      getPool: () => ({ async connect() { throw new Error('unused'); } }),
      async queryOne(sql, args = []) {
        sql = normalize(sql);
        if (sql.includes('FROM users WHERE id')) return owner;
        if (sql.includes('FROM users WHERE username')) return owner;
        if (sql.includes('FROM blocked_ips WHERE ip_address = $1 AND is_active = 1')) {
          const entry = blocked.get(args[0]);
          return entry && entry.is_active === 1 ? entry : null;
        }
        if (sql.includes('FROM blocked_ips WHERE ip_address = $1')) return blocked.get(args[0]) || null;
        if (sql.includes('FROM blocked_ips WHERE id = $1')) return [...blocked.values()].find((b) => b.id === args[0]) || null;
        if (sql.includes('SELECT COUNT(*)::int as count FROM incidents')) {
          const all = [...incidents.values()];
          const filtered = sql.includes('status = $1') ? all.filter((i) => i.status === args[0]) : all;
          return { count: filtered.length };
        }
        if (sql.includes('FROM incidents WHERE id = $1')) return incidents.get(args[0]) || null;
        throw new Error('Unexpected queryOne: ' + sql);
      },
      async query(sql, args = []) {
        sql = normalize(sql);
        if (sql.includes('FROM blocked_ips WHERE')) return [...blocked.values()];
        if (sql.includes('FROM incidents WHERE')) {
          const all = [...incidents.values()];
          return sql.includes('status = $1') ? all.filter((i) => i.status === args[0]) : all;
        }
        if (sql.includes('SELECT status, COUNT(*)::int as count FROM incidents')) {
          return [{ status: 'open', count: 1 }, { status: 'resolved', count: 1 }];
        }
        throw new Error('Unexpected query: ' + sql);
      },
      async execute(sql, args = []) {
        sql = normalize(sql);
        if (sql.startsWith('UPDATE blocked_ips SET is_active = 0 WHERE is_active = 1')) return { rowCount: 0 };
        if (sql.startsWith('INSERT INTO blocked_ips')) {
          const [id, ip_address, reason, blocked_by, alert_id, application_id, source_app, expires_at] = args;
          blocked.set(ip_address, { id, ip_address, reason, blocked_by, alert_id, application_id, source_app, expires_at, is_active: 1, created_at: new Date().toISOString() });
          return { rowCount: 1 };
        }
        if (sql.startsWith('UPDATE blocked_ips SET is_active = 0 WHERE id =')) {
          const entry = [...blocked.values()].find((b) => b.id === args[0]);
          if (entry) { entry.is_active = 0; return { rowCount: 1 }; }
          return { rowCount: 0 };
        }
        if (sql.startsWith('INSERT INTO incidents')) {
          const [id, title, description, severity, alert_ids, assigned_to, timeline, notes] = args;
          incidents.set(id, { id, title, description, severity, status: 'open', alert_ids, assigned_to, timeline, notes, created_at: new Date().toISOString() });
          return { rowCount: 1 };
        }
        if (sql.startsWith('UPDATE incidents')) {
          const inc = incidents.get(args[4]);
          if (!inc) return { rowCount: 0 };
          inc.status = args[0]; inc.notes = args[1]; inc.assigned_to = args[2]; inc.timeline = args[3];
          return { rowCount: 1 };
        }
        if (sql.startsWith('DELETE FROM incidents')) return { rowCount: incidents.delete(args[0]) ? 1 : 0 };
        if (sql.startsWith('UPDATE users SET last_login')) return { rowCount: 1 };
        throw new Error('Unexpected execute: ' + sql);
      },
    },
  };

  delete require.cache[require.resolve('../src/middleware/auth')];
  delete require.cache[require.resolve('../src/routes/auth')];
  delete require.cache[require.resolve('../src/routes/blockedIps')];
  delete require.cache[require.resolve('../src/routes/incidents')];

  const express = require('express');
  const app = express();
  app.use(express.json());
  app.use('/api/auth', require('../src/routes/auth'));
  app.use('/api/blocked-ips', require('../src/routes/blockedIps'));
  app.use('/api/incidents', require('../src/routes/incidents'));

  const server = app.listen(0, '127.0.0.1');
  await new Promise((r) => server.once('listening', r));
  const base = `http://127.0.0.1:${server.address().port}/api`;

  try {
    const loginRes = await fetch(base + '/auth/login', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ username: 'yash', password: 'test-owner-password' }),
    });
    const { token } = await loginRes.json();
    const authHeaders = { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` };

    // Reject invalid octet IP 999.999.999.999
    const badIp = await fetch(base + '/blocked-ips', {
      method: 'POST',
      headers: authHeaders,
      body: JSON.stringify({ ip_address: '999.999.999.999', reason: 'invalid' }),
    });
    assert.equal(badIp.status, 400);

    // Block valid IPv4 + check status via JWT
    const okIp = await fetch(base + '/blocked-ips', {
      method: 'POST',
      headers: authHeaders,
      body: JSON.stringify({ ip_address: '203.0.113.42', reason: 'Test block', source_app: 'MiniBank' }),
    });
    assert.equal(okIp.status, 201);

    const checkIp = await fetch(base + '/blocked-ips/check/203.0.113.42', { headers: authHeaders });
    assert.equal(checkIp.status, 200);
    const checkJson = await checkIp.json();
    assert.equal(checkJson.blocked, true);
    assert.equal(checkJson.source_app, 'MiniBank');

    // Normalized IPv4-mapped IPv6 lookup matches the same blocked IP record
    const mappedCheck = await fetch(base + '/blocked-ips/check/' + encodeURIComponent('::ffff:203.0.113.42'), { headers: authHeaders });
    assert.equal(mappedCheck.status, 200);
    assert.equal((await mappedCheck.json()).blocked, true);

    // Filtered incident count matches filtered items (1, not 2)
    const filteredInc = await fetch(base + '/incidents?status=resolved', { headers: authHeaders });
    const filteredJson = await filteredInc.json();
    assert.equal(filteredJson.incidents.length, 1);
    assert.equal(filteredJson.total, 1);

    // Non-existent incident returns 404
    const missingInc = await fetch(base + '/incidents/non-existent', {
      method: 'PATCH',
      headers: authHeaders,
      body: JSON.stringify({ status: 'resolved' }),
    });
    assert.equal(missingInc.status, 404);
  } finally {
    await new Promise((r) => server.close(r));
  }
});

test('IP normalization and proxy validation resist header spoofing and unknown fallbacks', () => {
  assert.equal(normalizeIp('::ffff:198.51.100.10'), '198.51.100.10');
  assert.equal(normalizeIp('::ffff:c633:640a'), '198.51.100.10');
  assert.equal(normalizeIp('[2001:db8::1]:443'), '2001:db8::1');
  assert.equal(normalizeIp('203.0.113.9:51234'), '203.0.113.9');
  assert.equal(normalizeIp('fe80::1%eth0'), 'fe80::1');
  assert.equal(normalizeIp('not-an-ip'), null);
  assert.equal(normalizeIp('unknown'), null);

  // Untrusted direct connection must ignore client-supplied X-Forwarded-For
  const directReq = {
    socket: { remoteAddress: '198.51.100.50' },
    headers: { 'x-forwarded-for': '8.8.8.8, 1.1.1.1' },
    app: { get: () => false },
  };
  const directOut = extractClientIp(directReq, { isVercel: false, trustProxy: false });
  assert.equal(directOut.ip, '198.51.100.50');
  assert.equal(directOut.source, 'direct_socket');

  // Trusted reverse proxy walks right-to-left skipping internal proxy hops so spoofed leftmost IP is rejected
  const proxyReq = {
    socket: { remoteAddress: '127.0.0.1' },
    headers: { 'x-forwarded-for': '9.9.9.9, 198.51.100.75, 10.0.0.5' },
    app: { get: () => true },
  };
  const proxyOut = extractClientIp(proxyReq, { isVercel: false, trustProxy: true });
  assert.equal(proxyOut.ip, '198.51.100.75');
  assert.equal(proxyOut.source, 'trusted_proxy');

  // Malformed forwarding chain falls back to direct socket rather than trusting garbage
  const poisonedReq = {
    socket: { remoteAddress: '127.0.0.1' },
    headers: { 'x-forwarded-for': '9.9.9.9, bad-hop' },
    app: { get: () => true },
  };
  assert.equal(extractClientIp(poisonedReq, { isVercel: false, trustProxy: true }).ip, '127.0.0.1');

  // Missing remote address returns null (never fabricated 127.0.0.1)
  assert.deepEqual(extractClientIp({ socket: {}, headers: {} }, { isVercel: false, trustProxy: false }), {
    ip: null,
    source: 'unknown',
    proxyIp: null,
  });
});

test('Alert single & bulk deletion remove records and broadcast SSE alerts_deleted events', async () => {
  const dbPath = require.resolve('../src/config/database');
  const owner = {
    id: 'owner',
    username: 'yash',
    password: bcrypt.hashSync('test-owner-password', 4),
    role: 'super_admin',
    is_active: 1,
    preferences: '{}',
  };
  const alerts = new Map([
    ['a-1', { id: 'a-1', title: 'Alert 1', severity: 'high', status: 'active', source_app_id: 'app-1', metadata: '{}' }],
    ['a-2', { id: 'a-2', title: 'Alert 2', severity: 'medium', status: 'active', source_app_id: 'app-1', metadata: '{}' }],
    ['a-3', { id: 'a-3', title: 'Alert 3', severity: 'critical', status: 'active', source_app_id: 'app-1', metadata: '{}' }],
  ]);

  const normalize = (s) => s.replace(/\s+/g, ' ').trim();
  require.cache[dbPath] = {
    id: dbPath,
    filename: dbPath,
    loaded: true,
    exports: {
      getPool: () => ({ async connect() { throw new Error('unused'); } }),
      async queryOne(sql, args = []) {
        sql = normalize(sql);
        if (sql.includes('FROM users WHERE id')) return owner;
        if (sql.includes('FROM users WHERE username')) return owner;
        if (sql.includes('SELECT id, source_app_id, severity FROM alerts WHERE id = $1')) return alerts.get(args[0]) || null;
        if (sql.includes('SELECT COUNT(*) as count FROM alerts')) return { count: alerts.size };
        return null;
      },
      async query(sql, args = []) {
        sql = normalize(sql);
        if (sql.includes('SELECT id, source_app_id, severity FROM alerts WHERE id IN')) {
          return args.map((id) => alerts.get(id)).filter(Boolean);
        }
        if (sql.includes('FROM alerts WHERE')) return [...alerts.values()];
        return [];
      },
      async execute(sql, args = []) {
        sql = normalize(sql);
        if (sql.startsWith('DELETE FROM alerts WHERE id = $1')) {
          return { rowCount: alerts.delete(args[0]) ? 1 : 0 };
        }
        if (sql.startsWith('DELETE FROM alerts WHERE id IN')) {
          let count = 0;
          for (const id of args) {
            if (alerts.delete(id)) count += 1;
          }
          return { rowCount: count };
        }
        return { rowCount: 1 };
      },
    },
  };

  delete require.cache[require.resolve('../src/middleware/auth')];
  delete require.cache[require.resolve('../src/services/threatDetection')];
  delete require.cache[require.resolve('../src/middleware/auth')];
  delete require.cache[require.resolve('../src/routes/auth')];
  delete require.cache[require.resolve('../src/routes/alerts')];
  const { addSseClient, removeSseClient } = require('../src/services/threatDetection');

  const sseMessages = [];
  const mockSseClient = { write: (chunk) => sseMessages.push(chunk), end: () => {} };
  addSseClient(mockSseClient);

  const express = require('express');
  const app = express();
  app.use(express.json());
  app.use('/api/auth', require('../src/routes/auth'));
  app.use('/api/alerts', require('../src/routes/alerts'));

  const server = app.listen(0, '127.0.0.1');
  await new Promise((r) => server.once('listening', r));
  const base = `http://127.0.0.1:${server.address().port}/api`;

  try {
    const loginRes = await fetch(base + '/auth/login', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ username: 'yash', password: 'test-owner-password' }),
    });
    const { token } = await loginRes.json();
    const authHeaders = { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` };

    const delOne = await fetch(base + '/alerts/a-1', { method: 'DELETE', headers: authHeaders });
    assert.equal(delOne.status, 200);
    assert.equal((await delOne.json()).deletedIds[0], 'a-1');
    assert.equal(alerts.has('a-1'), false);

    const delBulk = await fetch(base + '/alerts/bulk-action', {
      method: 'POST',
      headers: authHeaders,
      body: JSON.stringify({ ids: ['a-2', 'a-3'], action: 'delete' }),
    });
    assert.equal(delBulk.status, 200);
    const bulkJson = await delBulk.json();
    assert.equal(bulkJson.affectedCount, 2);
    assert.equal(alerts.size, 0);

    // Missing bulk IDs return 404 rather than false success
    const delMissing = await fetch(base + '/alerts/bulk-action', {
      method: 'POST',
      headers: authHeaders,
      body: JSON.stringify({ ids: ['non-existent'], action: 'delete' }),
    });
    assert.equal(delMissing.status, 404);

    assert.ok(sseMessages.some((m) => m.includes('"type":"alerts_deleted"') && m.includes('a-1')));
    assert.ok(sseMessages.some((m) => m.includes('"type":"alerts_deleted"') && m.includes('a-2') && m.includes('a-3')));
  } finally {
    removeSseClient(mockSseClient);
    await new Promise((r) => server.close(r));
  }
});
