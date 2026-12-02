// Isolated HTTP regression tests. Uses an in-memory database adapter; no live database or real keys.
const { test } = require('node:test');
const assert = require('node:assert/strict');
const bcrypt = require('bcryptjs');
process.env.ADMIN_USERNAME = 'yash';
process.env.JWT_SECRET = 'isolated-test-secret-not-for-production-12345';
process.env.GEMINI_API_KEY = '';

const dbPath = require.resolve('../src/config/database');
const owner = {
  id: 'owner',
  username: 'yash',
  password: bcrypt.hashSync('test-owner-password', 4),
  email: null,
  role: 'super_admin',
  is_active: 1,
  preferences: '{}',
};
const other = {
  id: 'other',
  username: 'former-admin',
  password: bcrypt.hashSync('test-other-password', 4),
  role: 'super_admin',
  is_active: 1,
  preferences: '{}',
};
const apps = new Map([['app-one', { id: 'app-one', name: 'Test application', status: 'active', is_internal: 0 }]]);
const keys = new Map();
const logs = [];

const normalize = (s) => s.replace(/\s+/g, ' ').trim();
const mockPool = {
  async connect() {
    return {
      async query(sql, args = []) {
        sql = normalize(sql);
        if (sql === 'BEGIN' || sql === 'COMMIT' || sql === 'ROLLBACK') return { rows: [], rowCount: 0 };
        if (sql.startsWith('UPDATE api_keys SET is_active = 0')) {
          let count = 0;
          if (sql.includes('WHERE id = $1')) {
            const k = keys.get(args[0]);
            if (k) { k.is_active = 0; count = 1; }
          } else if (sql.includes('WHERE application_id = $1')) {
            for (const k of keys.values()) {
              if (k.application_id === args[0]) { k.is_active = 0; count++; }
            }
          }
          return { rows: [], rowCount: count };
        }
        if (sql.startsWith('INSERT INTO api_keys')) {
          const [id, key_hash, key_prefix, key_last4, name, application_id, created_by, expires_at] = args;
          keys.set(id, {
            id,
            key_value: null,
            key_hash,
            key_prefix,
            key_last4,
            name,
            application_id,
            created_by,
            expires_at: expires_at || null,
            permissions: 'ingest',
            is_active: 1,
          });
          return { rows: [], rowCount: 1 };
        }
        if (sql.startsWith('DELETE FROM applications')) {
          return { rows: [], rowCount: apps.delete(args[0]) ? 1 : 0 };
        }
        throw Error('Unexpected tx query: ' + sql);
      },
      release() {},
    };
  },
};

const adapter = {
  getPool: () => mockPool,
  async queryOne(sql, args = []) {
    sql = normalize(sql);
    if (sql.includes('FROM users WHERE username')) return [owner, other].find((u) => u.username === args[0] && u.is_active) || null;
    if (sql.includes('FROM users WHERE id')) return [owner, other].find((u) => u.id === args[0]) || null;
    if (sql.includes('SELECT preferences FROM users')) return { preferences: owner.preferences };
    if (sql.includes('INNER JOIN applications')) {
      const k = [...keys.values()].find(
        (item) =>
          item.key_hash === args[0] &&
          item.is_active === 1 &&
          item.permissions === 'ingest' &&
          (item.created_by === args[1] || item.created_by === 'system')
      );
      const a = k && apps.get(k.application_id);
      return a ? { ...k, app_id: a.id, app_name: a.name, app_status: a.status } : null;
    }
    if (sql.includes('FROM applications WHERE id')) {
      const a = apps.get(args[0]);
      return a && (!sql.includes("status = 'active'") || a.status === 'active') ? a : null;
    }
    if (sql.includes('FROM api_keys ak LEFT JOIN applications')) {
      const k = keys.get(args[0]);
      if (!k) return null;
      const a = apps.get(k.application_id);
      return { ...k, app_status: a?.status || null };
    }
    if (sql.includes('FROM api_keys WHERE id')) return keys.get(args[0]) || null;
    throw Error('Unexpected queryOne: ' + sql);
  },
  async query(sql, args = []) {
    sql = normalize(sql);
    if (sql.includes('FROM api_keys ak')) {
      assert.equal(args.length, 1);
      assert.ok(sql.includes('$1'));
      return [...keys.values()].map((k) => ({
        id: k.id,
        name: k.name,
        key_prefix: k.key_prefix,
        key_last4: k.key_last4,
        application_id: k.application_id,
        created_at: k.created_at,
        last_used: k.last_used,
        expires_at: k.expires_at,
        is_active: k.is_active,
        permissions: k.permissions,
        app_name: apps.get(k.application_id)?.name,
        can_activate: k.created_by === args[0],
      }));
    }
    throw Error('Unexpected query: ' + sql);
  },
  async execute(sql, args = []) {
    sql = normalize(sql);
    if (sql.startsWith('INSERT INTO api_keys')) {
      const [id, key_hash, key_prefix, key_last4, name, application_id, created_by, expires_at] = args;
      keys.set(id, {
        id,
        key_value: null,
        key_hash,
        key_prefix,
        key_last4,
        name,
        application_id,
        created_by,
        expires_at: expires_at || null,
        permissions: 'ingest',
        is_active: 1,
      });
      return { rowCount: 1 };
    }
    if (sql.includes('UPDATE api_keys SET last_used')) {
      keys.get(args[0]).last_used = new Date().toISOString();
      return { rowCount: 1 };
    }
    if (sql.includes('UPDATE api_keys SET is_active = 0')) {
      const k = keys.get(args[0]);
      if (!k) return { rowCount: 0 };
      k.is_active = 0;
      return { rowCount: 1 };
    }
    if (sql.includes('UPDATE api_keys SET is_active = 1')) {
      const k = keys.get(args[0]);
      if (!k || k.created_by !== args[1] || apps.get(k.application_id)?.status !== 'active') return { rowCount: 0 };
      if (k.expires_at && new Date(k.expires_at).getTime() <= Date.now()) return { rowCount: 0 };
      k.is_active = 1;
      return { rowCount: 1 };
    }
    if (sql.startsWith('DELETE FROM api_keys')) return { rowCount: keys.delete(args[0]) ? 1 : 0 };
    if (sql.startsWith('INSERT INTO logs')) { logs.push(args); return { rowCount: 1 }; }
    if (sql.startsWith('UPDATE users SET password =')) { owner.password = args[0]; return { rowCount: 1 }; }
    if (sql.startsWith('UPDATE users SET preferences =')) { owner.preferences = args[0]; return { rowCount: 1 }; }
    if (sql.startsWith('UPDATE applications SET last_seen') || sql.startsWith('UPDATE users SET last_login')) return { rowCount: 1 };
    throw Error('Unexpected execute: ' + sql);
  },
};

require.cache[dbPath] = { id: dbPath, filename: dbPath, loaded: true, exports: adapter };
const express = require('express');
const app = express();
app.use(express.json());
app.use('/api/auth', require('../src/routes/auth'));
app.use('/api/apikeys', require('../src/routes/apikeys'));
app.use('/api/ingest', require('../src/routes/ingest'));

test('owner authentication, hashed API keys, rotation, and ingestion lifecycle', async () => {
  const server = app.listen(0, '127.0.0.1');
  await new Promise((r) => server.once('listening', r));
  const base = `http://127.0.0.1:${server.address().port}/api`;
  let token;

  async function call(path, { method = 'GET', body, key, auth = true } = {}) {
    const headers = { 'Content-Type': 'application/json' };
    if (auth && token) headers.Authorization = `Bearer ${token}`;
    if (key) headers['X-API-Key'] = key;
    const response = await fetch(base + path, {
      method,
      headers,
      body: body === undefined ? undefined : JSON.stringify(body),
    });
    return [response.status, await response.json()];
  }

  try {
    // Unauthenticated rejected
    assert.equal((await call('/apikeys'))[0], 401);
    // Former admin rejected
    assert.equal((await call('/auth/login', { method: 'POST', body: { username: 'former-admin', password: 'test-other-password' } }))[0], 401);

    // Owner login succeeds
    const login = await call('/auth/login', { method: 'POST', body: { username: 'yash', password: 'test-owner-password' } });
    assert.equal(login[0], 200);
    token = login[1].token;
    assert.equal((await call('/auth/me'))[1].user.username, 'yash');
    assert.equal((await call('/auth/users', { method: 'POST', body: { username: 'another' } }))[0], 403);

    // Create hashed key; list must NOT expose raw key_value
    const issued = await call('/apikeys', { method: 'POST', body: { name: 'Integration test', application_id: 'app-one' } });
    assert.equal(issued[0], 201);
    const k = issued[1].key;
    assert.match(k.key_value, /^ns-[A-Za-z0-9_-]{40}$/);
    assert.equal(keys.get(k.id).key_value, null);
    assert.ok(keys.get(k.id).key_hash);

    const list = await call('/apikeys');
    assert.equal(list[0], 200);
    assert.equal(list[1].apiKeys.length, 1);
    assert.equal(list[1].apiKeys[0].key_value, undefined);
    assert.ok(list[1].apiKeys[0].masked_key.startsWith('ns-'));

    // Verify missing, malformed, valid key
    assert.equal((await call('/ingest/verify', { auth: false }))[0], 401);
    assert.equal((await call('/ingest/verify', { key: 'wrong-format', auth: false }))[0], 403);
    assert.equal((await call('/ingest/verify', { key: 'ns-wrong-key-value-1234567890', auth: false }))[0], 403);

    const verify = await call('/ingest/verify', { key: k.key_value, auth: false });
    assert.equal(verify[0], 200);
    assert.equal(verify[1].application.id, 'app-one');
    assert.ok(keys.get(k.id).last_used);

    // Ingest log + invalid payload checks
    assert.equal((await call('/ingest/log', { method: 'POST', key: k.key_value, auth: false, body: { message: 'Application health check' } }))[0], 200);
    assert.equal((await call('/ingest/log', { method: 'POST', key: k.key_value, auth: false, body: { message: '' } }))[0], 400);
    assert.equal(logs.length, 1);

    // Rotate key: old key fails immediately, new key works
    const rotated = await call(`/apikeys/${k.id}/rotate`, { method: 'POST' });
    assert.equal(rotated[0], 201);
    const k2 = rotated[1].key;
    assert.notEqual(k2.key_value, k.key_value);
    assert.equal((await call('/ingest/verify', { key: k.key_value, auth: false }))[0], 403);
    assert.equal((await call('/ingest/verify', { key: k2.key_value, auth: false }))[0], 200);

    // Revoke & reactivate k2
    assert.equal((await call(`/apikeys/${k2.id}/revoke`, { method: 'PATCH' }))[0], 200);
    assert.equal((await call('/ingest/verify', { key: k2.key_value, auth: false }))[0], 403);
    assert.equal((await call(`/apikeys/${k2.id}/activate`, { method: 'PATCH' }))[0], 200);
    assert.equal((await call('/ingest/verify', { key: k2.key_value, auth: false }))[0], 200);

    // Inactive & deleted application rejects key
    apps.get('app-one').status = 'inactive';
    assert.equal((await call('/ingest/verify', { key: k2.key_value, auth: false }))[0], 403);
    apps.delete('app-one');
    assert.equal((await call('/ingest/verify', { key: k2.key_value, auth: false }))[0], 403);

    // Preferences + Password rotation invalidates old JWT while returning working new JWT
    const prefs = await call('/auth/preferences', { method: 'PUT', body: { notifyCritical: false, refreshIntervalSec: 60 } });
    assert.equal(prefs[0], 200);
    assert.equal(prefs[1].preferences.refreshIntervalSec, 60);

    const oldToken = token;
    const pwdChange = await call('/auth/password', {
      method: 'PUT',
      body: { currentPassword: 'test-owner-password', newPassword: 'new-strong-owner-password-99' },
    });
    assert.equal(pwdChange[0], 200);
    assert.ok(pwdChange[1].token);

    token = oldToken;
    assert.equal((await call('/auth/me'))[0], 401);
    token = pwdChange[1].token;
    assert.equal((await call('/auth/me'))[0], 200);

    console.log('Owner auth, hashed API key lifecycle, rotation, preferences, and password rotation passed.');
  } finally {
    await new Promise((r) => server.close(r));
  }
});
