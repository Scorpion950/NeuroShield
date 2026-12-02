const express = require('express');
const { randomUUID: uuidv4, randomBytes } = require('crypto');
const { query, queryOne, execute, getPool } = require('../config/database');
const { authMiddleware } = require('../middleware/auth');
const { hashApiKey, maskApiKey } = require('../utils/security');

const router = express.Router();

function generateApiKey() {
  return 'ns-' + randomBytes(30).toString('base64url');
}

function parseExpiration(expiresAt) {
  if (expiresAt === undefined || expiresAt === null || expiresAt === '') return null;
  const dt = new Date(expiresAt);
  if (Number.isNaN(dt.getTime())) {
    return { error: 'Invalid expiration timestamp.' };
  }
  if (dt.getTime() <= Date.now()) {
    return { error: 'Expiration timestamp must be in the future.' };
  }
  return { value: dt.toISOString() };
}

// GET /api/apikeys
router.get('/', authMiddleware, async (req, res) => {
  try {
    const rows = await query(
      `SELECT ak.id, ak.name, ak.key_prefix, ak.key_last4, ak.application_id, ak.created_at,
              ak.last_used, ak.expires_at, ak.is_active, ak.permissions,
              a.name as app_name, (ak.created_by = $1) as can_activate
       FROM api_keys ak
       LEFT JOIN applications a ON ak.application_id = a.id
       ORDER BY ak.created_at DESC`,
      [req.user.username]
    );

    const apiKeys = rows.map((row) => ({
      ...row,
      masked_key: maskApiKey(row.key_prefix, row.key_last4),
    }));

    return res.json({ success: true, apiKeys });
  } catch (err) {
    console.error('[APIKeys] GET error:', err.message);
    return res.status(500).json({ success: false, message: 'Failed to fetch API keys.' });
  }
});

// POST /api/apikeys
router.post('/', authMiddleware, async (req, res) => {
  try {
    const { name, application_id, expires_at } = req.body || {};
    if (typeof name !== 'string' || !name.trim() || name.trim().length > 120 || typeof application_id !== 'string' || !application_id) {
      return res.status(400).json({ success: false, message: 'Key name (1–120 chars) and active application ID are required.' });
    }

    const exp = parseExpiration(expires_at);
    if (exp?.error) {
      return res.status(400).json({ success: false, message: exp.error });
    }

    const app = await queryOne("SELECT id FROM applications WHERE id = $1 AND status = 'active'", [application_id]);
    if (!app) {
      return res.status(404).json({ success: false, message: 'Active application not found.' });
    }

    const id = 'key-' + uuidv4();
    const keyValue = generateApiKey();
    const keyHash = hashApiKey(keyValue);
    const keyPrefix = keyValue.slice(0, 7);
    const keyLast4 = keyValue.slice(-4);
    const expiresIso = exp?.value || null;

    await execute(
      `INSERT INTO api_keys (id, key_value, key_hash, key_prefix, key_last4, name, application_id, created_by, expires_at, permissions)
       VALUES ($1, NULL, $2, $3, $4, $5, $6, $7, $8, 'ingest')`,
      [id, keyHash, keyPrefix, keyLast4, name.trim(), application_id, req.user.username, expiresIso]
    );

    return res.status(201).json({
      success: true,
      message: 'API key generated. Save this credential now; it will not be displayed again.',
      key: {
        id,
        key_value: keyValue,
        masked_key: maskApiKey(keyPrefix, keyLast4),
        name: name.trim(),
        application_id,
        expires_at: expiresIso,
      },
    });
  } catch (err) {
    console.error('[APIKeys] POST error:', err.message);
    return res.status(500).json({ success: false, message: 'Failed to generate API key.' });
  }
});

// POST /api/apikeys/:id/rotate
router.post('/:id/rotate', authMiddleware, async (req, res) => {
  try {
    if (req.params.id === 'key-minibank-001') {
      return res.status(403).json({ success: false, message: 'Rotate the standalone MiniBank key via MINIBANK_API_KEY configuration.' });
    }

    const existing = await queryOne(
      `SELECT ak.id, ak.name, ak.application_id, ak.created_by, ak.expires_at, a.status as app_status
       FROM api_keys ak
       LEFT JOIN applications a ON ak.application_id = a.id
       WHERE ak.id = $1`,
      [req.params.id]
    );

    if (!existing) {
      return res.status(404).json({ success: false, message: 'API key not found.' });
    }
    if (existing.created_by !== req.user.username) {
      return res.status(403).json({ success: false, message: 'Cannot rotate keys issued by a retired account.' });
    }
    if (existing.app_status !== 'active') {
      return res.status(400).json({ success: false, message: 'Cannot rotate key for an inactive or deleted application.' });
    }

    const newId = 'key-' + uuidv4();
    const keyValue = generateApiKey();
    const keyHash = hashApiKey(keyValue);
    const keyPrefix = keyValue.slice(0, 7);
    const keyLast4 = keyValue.slice(-4);

    const conn = await getPool().connect();
    try {
      await conn.query('BEGIN');
      await conn.query('UPDATE api_keys SET is_active = 0 WHERE id = $1', [existing.id]);
      await conn.query(
        `INSERT INTO api_keys (id, key_value, key_hash, key_prefix, key_last4, name, application_id, created_by, expires_at, permissions)
         VALUES ($1, NULL, $2, $3, $4, $5, $6, $7, $8, 'ingest')`,
        [newId, keyHash, keyPrefix, keyLast4, existing.name, existing.application_id, req.user.username, existing.expires_at || null]
      );
      await conn.query('COMMIT');
    } catch (txErr) {
      await conn.query('ROLLBACK');
      throw txErr;
    } finally {
      conn.release();
    }

    return res.status(201).json({
      success: true,
      message: 'API key rotated. Previous credential has been revoked.',
      key: {
        id: newId,
        key_value: keyValue,
        masked_key: maskApiKey(keyPrefix, keyLast4),
        name: existing.name,
        application_id: existing.application_id,
        expires_at: existing.expires_at || null,
      },
    });
  } catch (err) {
    console.error('[APIKeys] Rotate error:', err.message);
    return res.status(500).json({ success: false, message: 'Failed to rotate API key.' });
  }
});

// PATCH /api/apikeys/:id/revoke
router.patch('/:id/revoke', authMiddleware, async (req, res) => {
  try {
    const result = await execute('UPDATE api_keys SET is_active = 0 WHERE id = $1', [req.params.id]);
    if (!result.rowCount) {
      return res.status(404).json({ success: false, message: 'API key not found.' });
    }
    return res.json({ success: true, message: 'API key revoked.' });
  } catch (err) {
    console.error('[APIKeys] Revoke error:', err.message);
    return res.status(500).json({ success: false, message: 'Failed to revoke API key.' });
  }
});

// PATCH /api/apikeys/:id/activate
router.patch('/:id/activate', authMiddleware, async (req, res) => {
  try {
    const result = await execute(
      `UPDATE api_keys
       SET is_active = 1
       WHERE id = $1
         AND id <> 'key-minibank-001'
         AND created_by = $2
         AND (expires_at IS NULL OR expires_at > NOW())
         AND application_id IN (SELECT id FROM applications WHERE status = 'active')`,
      [req.params.id, req.user.username]
    );
    if (!result.rowCount) {
      return res.status(404).json({
        success: false,
        message: 'Key could not be activated. Ensure the key is not expired, belongs to the current owner, and has an active application.',
      });
    }
    return res.json({ success: true, message: 'API key activated.' });
  } catch (err) {
    console.error('[APIKeys] Activate error:', err.message);
    return res.status(500).json({ success: false, message: 'Failed to activate API key.' });
  }
});

// DELETE /api/apikeys/:id
router.delete('/:id', authMiddleware, async (req, res) => {
  try {
    if (req.params.id === 'key-minibank-001') {
      return res.status(403).json({ success: false, message: 'Cannot delete internal MiniBank API key.' });
    }
    const result = await execute('DELETE FROM api_keys WHERE id = $1', [req.params.id]);
    if (!result.rowCount) {
      return res.status(404).json({ success: false, message: 'API key not found.' });
    }
    return res.json({ success: true, message: 'API key deleted.' });
  } catch (err) {
    console.error('[APIKeys] DELETE error:', err.message);
    return res.status(500).json({ success: false, message: 'Failed to delete API key.' });
  }
});

module.exports = router;
