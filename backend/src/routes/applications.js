const express = require('express');
const { randomUUID: uuidv4, randomBytes } = require('crypto');
const { query, queryOne, getPool } = require('../config/database');
const { authMiddleware } = require('../middleware/auth');
const { hashApiKey, maskApiKey } = require('../utils/security');

const router = express.Router();
const VALID_TYPES = new Set(['web', 'api', 'mobile', 'banking', 'ecommerce', 'saas', 'other']);
const VALID_STATUSES = new Set(['active', 'inactive']);

// GET /api/applications
router.get('/', authMiddleware, async (req, res) => {
  try {
    const [apps, keys, recentAlerts] = await Promise.all([
      query('SELECT * FROM applications ORDER BY created_at DESC'),
      query('SELECT id, name, key_prefix, key_last4, application_id, is_active, created_at, last_used, expires_at FROM api_keys ORDER BY created_at DESC'),
      query(
        `SELECT id, title, severity, source_app_id, created_at
         FROM (
           SELECT id, title, severity, source_app_id, created_at,
                  ROW_NUMBER() OVER (PARTITION BY source_app_id ORDER BY created_at DESC) as rn
           FROM alerts
           WHERE source_app_id IS NOT NULL
         ) ranked
         WHERE rn <= 5`
      ),
    ]);

    const keysByApp = new Map();
    for (const k of keys) {
      const list = keysByApp.get(k.application_id) || [];
      list.push({ ...k, masked_key: maskApiKey(k.key_prefix, k.key_last4) });
      keysByApp.set(k.application_id, list);
    }

    const alertsByApp = new Map();
    for (const a of recentAlerts) {
      const list = alertsByApp.get(a.source_app_id) || [];
      list.push({ id: a.id, title: a.title, severity: a.severity, created_at: a.created_at });
      alertsByApp.set(a.source_app_id, list);
    }

    const enriched = apps.map((app) => ({
      ...app,
      api_keys: keysByApp.get(app.id) || [],
      recent_alerts: alertsByApp.get(app.id) || [],
    }));

    return res.json({ success: true, applications: enriched });
  } catch (err) {
    console.error('[Applications] GET error:', err.message);
    return res.status(500).json({ success: false, message: 'Failed to fetch applications.' });
  }
});

// GET /api/applications/:id
router.get('/:id', authMiddleware, async (req, res) => {
  try {
    const app = await queryOne('SELECT * FROM applications WHERE id = $1', [req.params.id]);
    if (!app) {
      return res.status(404).json({ success: false, message: 'Application not found.' });
    }
    const [keys, alerts] = await Promise.all([
      query('SELECT id, name, key_prefix, key_last4, is_active, created_at, last_used, expires_at FROM api_keys WHERE application_id = $1 ORDER BY created_at DESC', [app.id]),
      query('SELECT * FROM alerts WHERE source_app_id = $1 ORDER BY created_at DESC LIMIT 20', [app.id]),
    ]);

    return res.json({
      success: true,
      application: {
        ...app,
        api_keys: keys.map((k) => ({ ...k, masked_key: maskApiKey(k.key_prefix, k.key_last4) })),
        alerts,
      },
    });
  } catch (err) {
    console.error('[Applications] GET by id error:', err.message);
    return res.status(500).json({ success: false, message: 'Failed to fetch application.' });
  }
});

// POST /api/applications
router.post('/', authMiddleware, async (req, res) => {
  try {
    const { name, description, url, type } = req.body || {};
    if (typeof name !== 'string' || !name.trim() || name.trim().length > 120) {
      return res.status(400).json({ success: false, message: 'Application name required (1–120 characters).' });
    }

    const safeType = typeof type === 'string' && VALID_TYPES.has(type) ? type : 'web';
    const safeDesc = typeof description === 'string' ? description.trim().slice(0, 500) : '';
    const safeUrl = typeof url === 'string' ? url.trim().slice(0, 500) : '';

    const id = 'app-' + uuidv4();
    const rawKey = 'ns-' + randomBytes(30).toString('base64url');
    const keyHash = hashApiKey(rawKey);
    const keyPrefix = rawKey.slice(0, 7);
    const keyLast4 = rawKey.slice(-4);
    const key = {
      id: 'key-' + uuidv4(),
      name: name.trim() + ' Default Key',
      key_value: rawKey,
      masked_key: maskApiKey(keyPrefix, keyLast4),
      application_id: id,
    };

    const conn = await getPool().connect();
    try {
      await conn.query('BEGIN');
      await conn.query(
        `INSERT INTO applications (id, name, description, url, type, status)
         VALUES ($1, $2, $3, $4, $5, 'active')`,
        [id, name.trim(), safeDesc, safeUrl, safeType]
      );
      await conn.query(
        `INSERT INTO api_keys (id, key_value, key_hash, key_prefix, key_last4, name, application_id, created_by, permissions)
         VALUES ($1, NULL, $2, $3, $4, $5, $6, $7, 'ingest')`,
        [key.id, keyHash, keyPrefix, keyLast4, key.name, id, req.user.username]
      );
      await conn.query('COMMIT');
    } catch (error) {
      await conn.query('ROLLBACK');
      throw error;
    } finally {
      conn.release();
    }

    return res.status(201).json({ success: true, message: 'Application registered.', applicationId: id, key });
  } catch (err) {
    console.error('[Applications] POST error:', err.message);
    return res.status(500).json({ success: false, message: 'Failed to register application.' });
  }
});

// PUT /api/applications/:id
router.put('/:id', authMiddleware, async (req, res) => {
  try {
    const existing = await queryOne('SELECT * FROM applications WHERE id = $1', [req.params.id]);
    if (!existing) {
      return res.status(404).json({ success: false, message: 'Application not found.' });
    }

    const { name, description, url, type, status } = req.body || {};
    const nextName = name !== undefined ? String(name).trim() : existing.name;
    if (!nextName || nextName.length > 120) {
      return res.status(400).json({ success: false, message: 'Application name must be 1–120 characters.' });
    }

    const nextStatus = status !== undefined ? String(status).toLowerCase() : existing.status;
    if (!VALID_STATUSES.has(nextStatus)) {
      return res.status(400).json({ success: false, message: 'Invalid status (expected active or inactive).' });
    }
    if (existing.is_internal && nextStatus !== 'active') {
      return res.status(403).json({ success: false, message: 'Built-in MiniBank application cannot be deactivated.' });
    }

    const nextType = type !== undefined && VALID_TYPES.has(type) ? type : existing.type;
    const nextDesc = description !== undefined ? String(description).trim().slice(0, 500) : existing.description;
    const nextUrl = url !== undefined ? String(url).trim().slice(0, 500) : existing.url;

    const conn = await getPool().connect();
    let updated;
    try {
      await conn.query('BEGIN');
      await conn.query(
        'UPDATE applications SET name = $1, description = $2, url = $3, type = $4, status = $5 WHERE id = $6',
        [nextName, nextDesc, nextUrl, nextType, nextStatus, req.params.id]
      );
      if (nextStatus === 'inactive') {
        await conn.query('UPDATE api_keys SET is_active = 0 WHERE application_id = $1 AND is_active <> 0', [req.params.id]);
      }
      updated = (await conn.query('SELECT * FROM applications WHERE id = $1', [req.params.id])).rows[0];
      await conn.query('COMMIT');
    } catch (err) {
      await conn.query('ROLLBACK');
      throw err;
    } finally {
      conn.release();
    }

    return res.json({ success: true, message: 'Application updated.', application: updated });
  } catch (err) {
    console.error('[Applications] PUT error:', err.message);
    return res.status(500).json({ success: false, message: 'Failed to update application.' });
  }
});

// DELETE /api/applications/:id
router.delete('/:id', authMiddleware, async (req, res) => {
  try {
    if (req.params.id === 'app-minibank-001') {
      return res.status(403).json({ success: false, message: 'The built-in demo cannot be removed.' });
    }

    const conn = await getPool().connect();
    try {
      await conn.query('BEGIN');
      await conn.query('UPDATE api_keys SET is_active = 0 WHERE application_id = $1', [req.params.id]);
      const result = await conn.query('DELETE FROM applications WHERE id = $1', [req.params.id]);
      if (!result.rowCount) {
        await conn.query('ROLLBACK');
        return res.status(404).json({ success: false, message: 'Application not found.' });
      }
      await conn.query('COMMIT');
    } catch (err) {
      await conn.query('ROLLBACK');
      throw err;
    } finally {
      conn.release();
    }

    return res.json({ success: true, message: 'Application removed and associated API keys deactivated.' });
  } catch (err) {
    console.error('[Applications] DELETE error:', err.message);
    return res.status(500).json({ success: false, message: 'Failed to remove application.' });
  }
});

module.exports = router;
