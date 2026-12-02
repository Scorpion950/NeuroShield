const { Pool } = require('pg');
const bcrypt = require('bcryptjs');
const { randomUUID } = require('crypto');
const config = require('./config');

let pool;

function getPool() {
  if (!pool) {
    pool = new Pool({
      connectionString: process.env.DATABASE_URL,
      // Hosted PostgreSQL URLs should include sslmode=require (Neon provides this).
      connectionTimeoutMillis: 8000,
      ...(process.env.DATABASE_URL?.includes('neon.tech') && !process.env.DATABASE_URL.includes('sslmode=') ? { ssl: { rejectUnauthorized: true } } : {})
    });
    pool.on('error', (err) => {
      console.error('[DB] Unexpected pool error:', err.message);
    });
  }
  return pool;
}

// Helper: run a query and return all rows
async function query(sql, params = []) {
  const client = getPool();
  const result = await client.query(sql, params);
  return result.rows;
}

// Helper: run a query and return the first row
async function queryOne(sql, params = []) {
  const rows = await query(sql, params);
  return rows[0] || null;
}

// Helper: run an INSERT/UPDATE/DELETE and return rowCount
async function execute(sql, params = []) {
  const client = getPool();
  const result = await client.query(sql, params);
  return result;
}

async function initializeDatabase() {
  const client = getPool();

  await client.query(`
    CREATE TABLE IF NOT EXISTS users (
      id TEXT PRIMARY KEY,
      username TEXT UNIQUE NOT NULL,
      password TEXT NOT NULL,
      email TEXT,
      role TEXT DEFAULT 'admin',
      created_by TEXT,
      created_at TIMESTAMPTZ DEFAULT NOW(),
      last_login TIMESTAMPTZ,
      is_active INTEGER DEFAULT 1
    )
  `);

  await client.query(`
    CREATE TABLE IF NOT EXISTS applications (
      id TEXT PRIMARY KEY,
      name TEXT NOT NULL,
      description TEXT,
      url TEXT,
      type TEXT DEFAULT 'web',
      status TEXT DEFAULT 'active',
      created_at TIMESTAMPTZ DEFAULT NOW(),
      last_seen TIMESTAMPTZ,
      total_alerts INTEGER DEFAULT 0,
      critical_alerts INTEGER DEFAULT 0,
      is_internal INTEGER DEFAULT 0
    )
  `);

  await client.query(`
    CREATE TABLE IF NOT EXISTS api_keys (
      id TEXT PRIMARY KEY,
      key_value TEXT UNIQUE NOT NULL,
      name TEXT NOT NULL,
      application_id TEXT,
      created_by TEXT,
      created_at TIMESTAMPTZ DEFAULT NOW(),
      last_used TIMESTAMPTZ,
      is_active INTEGER DEFAULT 1,
      permissions TEXT DEFAULT 'ingest'
    )
  `);

  await client.query(`
    CREATE TABLE IF NOT EXISTS alerts (
      id TEXT PRIMARY KEY,
      title TEXT NOT NULL,
      description TEXT,
      severity TEXT NOT NULL,
      attack_type TEXT NOT NULL,
      source_app TEXT,
      source_app_id TEXT,
      ip_address TEXT,
      username TEXT,
      endpoint TEXT,
      raw_log TEXT,
      ai_explanation TEXT,
      ai_recommendation TEXT,
      status TEXT DEFAULT 'active',
      is_false_positive INTEGER DEFAULT 0,
      created_at TIMESTAMPTZ DEFAULT NOW(),
      updated_at TIMESTAMPTZ DEFAULT NOW(),
      resolved_at TIMESTAMPTZ,
      resolved_by TEXT,
      metadata TEXT
    )
  `);

  await client.query(`
    CREATE TABLE IF NOT EXISTS incidents (
      id TEXT PRIMARY KEY,
      title TEXT NOT NULL,
      description TEXT,
      severity TEXT NOT NULL,
      status TEXT DEFAULT 'open',
      alert_ids TEXT,
      assigned_to TEXT,
      created_at TIMESTAMPTZ DEFAULT NOW(),
      updated_at TIMESTAMPTZ DEFAULT NOW(),
      resolved_at TIMESTAMPTZ,
      timeline TEXT,
      notes TEXT
    )
  `);

  await client.query(`
    CREATE TABLE IF NOT EXISTS logs (
      id TEXT PRIMARY KEY,
      application_id TEXT,
      source_app TEXT,
      level TEXT DEFAULT 'info',
      message TEXT NOT NULL,
      ip_address TEXT,
      username TEXT,
      endpoint TEXT,
      method TEXT,
      status_code INTEGER,
      payload TEXT,
      created_at TIMESTAMPTZ DEFAULT NOW(),
      processed INTEGER DEFAULT 0,
      alert_id TEXT
    )
  `);

  await client.query(`
    CREATE TABLE IF NOT EXISTS system_stats (
      id SERIAL PRIMARY KEY,
      metric TEXT NOT NULL,
      value REAL NOT NULL,
      recorded_at TIMESTAMPTZ DEFAULT NOW()
    )
  `);

  await client.query(`
    CREATE TABLE IF NOT EXISTS blocked_ips (
      id TEXT PRIMARY KEY,
      ip_address TEXT UNIQUE NOT NULL,
      reason TEXT,
      blocked_by TEXT,
      alert_id TEXT,
      created_at TIMESTAMPTZ DEFAULT NOW(),
      expires_at TIMESTAMPTZ,
      is_active INTEGER DEFAULT 1
    )
  `);

  await seedAdmins();
  await seedMiniBank();

  console.log('[DB] PostgreSQL database initialized successfully');
}

async function seedAdmins() {
  const username = config.OWNER_USERNAME;
  const password = process.env.ADMIN_PASSWORD;
  const conn = await getPool().connect();
  try {
    await conn.query('BEGIN');
    await conn.query("SELECT pg_advisory_xact_lock(857311)");
    const existing = (await conn.query('SELECT id FROM users WHERE username = $1', [username])).rows[0];
    if (!existing) {
      if (!password || password.length < 12 || Buffer.byteLength(password) > 72) throw new Error('Set ADMIN_PASSWORD to a strong password of 12–72 bytes to initialize the owner.');
      await conn.query("INSERT INTO users (id, username, password, role, created_by) VALUES ($1,$2,$3,'super_admin','system')", [randomUUID(), username, bcrypt.hashSync(password, 12)]);
    } else {
      await conn.query("UPDATE users SET role = 'super_admin', is_active = 1 WHERE id = $1", [existing.id]);
    }
    // Preserve historical evidence while removing all other console access.
    await conn.query('UPDATE users SET is_active = 0 WHERE username <> $1 AND is_active <> 0', [username]);
    // Remove the disabled accounts' profile labels and credentials from the account table.
    // Their IDs are kept so historical incident references are not lost.
    const previous = (await conn.query("SELECT id FROM users WHERE username <> $1 AND username NOT LIKE 'retired-%'", [username])).rows;
    for (const row of previous) {
      await conn.query("UPDATE users SET username=$1, email=NULL, password=$2, is_active=0 WHERE id=$3", ['retired-'+row.id, bcrypt.hashSync(randomUUID(), 10), row.id]);
    }
    await conn.query("UPDATE api_keys SET is_active = 0 WHERE (created_by IS NULL OR (created_by <> $1 AND created_by <> 'system')) AND is_active <> 0", [username]);
    await conn.query('COMMIT');
  } catch (err) { await conn.query('ROLLBACK'); throw err; }
  finally { conn.release(); }
}

async function seedMiniBank() {
  const existing = await queryOne("SELECT id FROM applications WHERE id = 'app-minibank-001'");
  if (!existing) {
    await execute(
      `INSERT INTO applications (id, name, description, url, type, status, is_internal) VALUES ($1, $2, $3, $4, $5, $6, $7) ON CONFLICT (id) DO NOTHING`,
      ['app-minibank-001', 'MiniBank', 'Simulated Banking Application - Internal Demo', '/minibank', 'banking', 'active', 1]
    );
    console.log('[DB] MiniBank application registered');
  }

  const configuredKey = process.env.MINIBANK_API_KEY;
  // The standalone simulator is optional; never seed a publicly known credential.
  if (configuredKey && configuredKey.length >= 32 && configuredKey.startsWith('ns-')) {
    await execute(`INSERT INTO api_keys (id, key_value, name, application_id, created_by, is_active, permissions)
      VALUES ('key-minibank-001', $1, 'MiniBank Internal Key', 'app-minibank-001', 'system', 1, 'ingest')
      ON CONFLICT (id) DO UPDATE SET key_value = EXCLUDED.key_value, is_active = CASE WHEN api_keys.key_value = EXCLUDED.key_value THEN api_keys.is_active ELSE 1 END`, [configuredKey]);
  } else {
    await execute("UPDATE api_keys SET is_active = 0 WHERE id = 'key-minibank-001'");
  }
}

module.exports = { getPool, initializeDatabase, query, queryOne, execute };
