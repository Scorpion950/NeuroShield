const express = require('express');
const { randomUUID: uuidv4, randomBytes } = require('crypto');
const { query, queryOne, execute, getPool } = require('../config/database');
const { authMiddleware } = require('../middleware/auth');
const router = express.Router();

// GET /api/applications
router.get('/', authMiddleware, async (req, res) => {
  try {
    const apps = await query('SELECT * FROM applications ORDER BY created_at DESC');
    const withKeys = await Promise.all(apps.map(async app => {
      const keys = await query('SELECT id, name, is_active, created_at, last_used FROM api_keys WHERE application_id = $1', [app.id]);
      const recentAlerts = await query('SELECT id, title, severity, created_at FROM alerts WHERE source_app_id = $1 ORDER BY created_at DESC LIMIT 5', [app.id]);
      return { ...app, api_keys: keys, recent_alerts: recentAlerts };
    }));
    res.json({ success: true, applications: withKeys });
  } catch (err) {
    console.error('[Applications] GET error:', err);
    res.status(500).json({ success: false, message: 'Failed to fetch applications.' });
  }
});

// GET /api/applications/:id
router.get('/:id', authMiddleware, async (req, res) => {
  try {
    const app = await queryOne('SELECT * FROM applications WHERE id = $1', [req.params.id]);
    if (!app) return res.status(404).json({ success: false, message: 'Application not found.' });
    const keys = await query('SELECT id, name, is_active, created_at, last_used FROM api_keys WHERE application_id = $1', [app.id]);
    const alerts = await query('SELECT * FROM alerts WHERE source_app_id = $1 ORDER BY created_at DESC LIMIT 20', [app.id]);
    res.json({ success: true, application: { ...app, api_keys: keys, alerts } });
  } catch (err) {
    res.status(500).json({ success: false, message: 'Failed to fetch application.' });
  }
});

// POST /api/applications
router.post('/', authMiddleware, async (req, res) => {
  try {
    const { name, description, url, type } = req.body;
    if (typeof name !== 'string' || !name.trim() || name.length > 120) return res.status(400).json({ success: false, message: 'Application name required (max 120 characters).' });
    const id = 'app-' + uuidv4();
    const key = {id: 'key-' + uuidv4(), name: name.trim() + ' Default Key', key_value: 'ns-' + randomBytes(30).toString('base64url')};
    const conn = await getPool().connect();
    try {
      await conn.query('BEGIN');
      await conn.query(`INSERT INTO applications (id, name, description, url, type, status) VALUES ($1,$2,$3,$4,$5,'active')`, [id,name.trim(),description || '',url || '',type || 'web']);
      await conn.query(`INSERT INTO api_keys (id,key_value,name,application_id,created_by,permissions) VALUES ($1,$2,$3,$4,$5,'ingest')`, [key.id,key.key_value,key.name,id,req.user.username]);
      await conn.query('COMMIT');
    } catch (error) { await conn.query('ROLLBACK'); throw error; } finally { conn.release(); }
    res.status(201).json({ success: true, message: 'Application registered.', applicationId: id, key });
  } catch (err) {
    res.status(500).json({ success: false, message: 'Failed to register application.' });
  }
});

// PUT /api/applications/:id
router.put('/:id', authMiddleware, async (req, res) => {
  try {
    const { name, description, url, type, status } = req.body;
    await execute(
      'UPDATE applications SET name = $1, description = $2, url = $3, type = $4, status = $5 WHERE id = $6',
      [name, description, url, type, status, req.params.id]
    );
    res.json({ success: true, message: 'Application updated.' });
  } catch (err) {
    res.status(500).json({ success: false, message: 'Failed to update application.' });
  }
});

// DELETE /api/applications/:id
router.delete('/:id', authMiddleware, async (req, res) => {
  try {
    if (req.params.id === 'app-minibank-001') return res.status(403).json({ success: false, message: 'The built-in demo cannot be removed.' });
    await execute('UPDATE api_keys SET is_active = 0 WHERE application_id = $1', [req.params.id]);
    const result = await execute('DELETE FROM applications WHERE id = $1', [req.params.id]);
    if (!result.rowCount) return res.status(404).json({ success: false, message: 'Application not found.' });
    res.json({ success: true, message: 'Application removed.' });
  } catch (err) {
    res.status(500).json({ success: false, message: 'Failed to remove application.' });
  }
});

module.exports = router;
