// Unit and route regression checks for detection, IP validation, incidents, and alerts.
const { test } = require('node:test');
const assert = require('node:assert/strict');
const bcrypt = require('bcryptjs');

process.env.ADMIN_USERNAME = 'yash';
process.env.JWT_SECRET = 'isolated-test-secret-not-for-production-12345';

const { detectSQLInjection, detectXSS } = require('../src/detection/sqlInjection');
const { redactSensitiveData, sanitizePromptText } = require('../src/utils/security');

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
