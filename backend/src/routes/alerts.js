const express = require('express');
const { query, queryOne, execute } = require('../config/database');
const { authMiddleware } = require('../middleware/auth');
const { parsePositiveInt, safeJsonParse } = require('../utils/security');

const router = express.Router();
const VALID_STATUSES = new Set(['active', 'investigating', 'resolved', 'false_positive']);

// GET /api/alerts
router.get('/', authMiddleware, async (req, res) => {
  try {
    const { severity, status, attack_type, app, search, limit, offset, from, to } = req.query;

    const safeLimit = parsePositiveInt(limit, 50, 1, 200);
    const safeOffset = parsePositiveInt(offset, 0, 0, 100000);

    const conditions = ['1=1'];
    const params = [];
    let p = 1;

    if (severity) {
      conditions.push(`severity = $${p++}`);
      params.push(severity);
    }
    if (status) {
      conditions.push(`status = $${p++}`);
      params.push(status);
    }
    if (attack_type) {
      conditions.push(`attack_type = $${p++}`);
      params.push(attack_type);
    }
    if (app) {
      conditions.push(`(source_app = $${p} OR source_app_id = $${p})`);
      params.push(app);
      p++;
    }
    if (search) {
      conditions.push(`(title ILIKE $${p} OR description ILIKE $${p} OR ip_address ILIKE $${p} OR username ILIKE $${p})`);
      params.push(`%${search}%`);
      p++;
    }
    if (from && !Number.isNaN(new Date(from).getTime())) {
      conditions.push(`created_at >= $${p++}`);
      params.push(new Date(from).toISOString());
    }
    if (to && !Number.isNaN(new Date(to).getTime())) {
      conditions.push(`created_at <= $${p++}`);
      params.push(new Date(to).toISOString());
    }

    const whereClause = conditions.join(' AND ');
    const countResult = await queryOne(`SELECT COUNT(*) as count FROM alerts WHERE ${whereClause}`, params);

    const orderSql = `
      ORDER BY CASE status
        WHEN 'active' THEN 1 WHEN 'investigating' THEN 2
        WHEN 'resolved' THEN 3 WHEN 'false_positive' THEN 4 ELSE 5
      END ASC, created_at DESC
      LIMIT $${p++} OFFSET $${p++}
    `;

    const alerts = await query(`SELECT * FROM alerts WHERE ${whereClause} ${orderSql}`, [...params, safeLimit, safeOffset]);
    const parsedAlerts = alerts.map((a) => ({ ...a, metadata: safeJsonParse(a.metadata, {}) }));

    return res.json({ success: true, alerts: parsedAlerts, total: parseInt(countResult?.count || 0, 10) });
  } catch (err) {
    console.error('[Alerts] GET error:', err.message);
    return res.status(500).json({ success: false, message: 'Failed to fetch alerts.' });
  }
});

// GET /api/alerts/:id
router.get('/:id', authMiddleware, async (req, res) => {
  try {
    const alert = await queryOne('SELECT * FROM alerts WHERE id = $1', [req.params.id]);
    if (!alert) return res.status(404).json({ success: false, message: 'Alert not found.' });
    alert.metadata = safeJsonParse(alert.metadata, {});
    return res.json({ success: true, alert });
  } catch (err) {
    console.error('[Alerts] GET by id error:', err.message);
    return res.status(500).json({ success: false, message: 'Failed to fetch alert.' });
  }
});

// PATCH /api/alerts/:id/status
router.patch('/:id/status', authMiddleware, async (req, res) => {
  try {
    const { status } = req.body || {};
    if (!VALID_STATUSES.has(status)) {
      return res.status(400).json({ success: false, message: 'Invalid status.' });
    }

    let result;
    if (status === 'resolved') {
      result = await execute(
        'UPDATE alerts SET status = $1, is_false_positive = 0, updated_at = NOW(), resolved_at = NOW(), resolved_by = $2 WHERE id = $3',
        [status, req.user.username, req.params.id]
      );
    } else if (status === 'false_positive') {
      result = await execute(
        'UPDATE alerts SET status = $1, is_false_positive = 1, updated_at = NOW(), resolved_at = NULL, resolved_by = NULL WHERE id = $2',
        [status, req.params.id]
      );
    } else {
      result = await execute(
        'UPDATE alerts SET status = $1, is_false_positive = 0, updated_at = NOW(), resolved_at = NULL, resolved_by = NULL WHERE id = $2',
        [status, req.params.id]
      );
    }

    if (!result.rowCount) {
      return res.status(404).json({ success: false, message: 'Alert not found.' });
    }
    return res.json({ success: true, message: 'Alert status updated.' });
  } catch (err) {
    console.error('[Alerts] PATCH status error:', err.message);
    return res.status(500).json({ success: false, message: 'Failed to update alert.' });
  }
});

// POST /api/alerts/bulk-action
router.post('/bulk-action', authMiddleware, async (req, res) => {
  try {
    const { ids, action, status } = req.body || {};
    if (!Array.isArray(ids) || ids.length === 0 || ids.length > 200 || ids.some((id) => typeof id !== 'string' || !id)) {
      return res.status(400).json({ success: false, message: 'A non-empty array of valid alert IDs (max 200) is required.' });
    }

    const placeholders = ids.map((_, i) => `$${i + 1}`).join(',');

    if (action === 'update_status') {
      if (!VALID_STATUSES.has(status)) {
        return res.status(400).json({ success: false, message: 'Valid target status required for update_status.' });
      }
      if (status === 'resolved') {
        await execute(
          `UPDATE alerts SET status = $${ids.length + 1}, is_false_positive = 0, updated_at = NOW(), resolved_at = NOW(), resolved_by = $${ids.length + 2} WHERE id IN (${placeholders})`,
          [...ids, status, req.user.username]
        );
      } else {
        await execute(
          `UPDATE alerts SET status = $${ids.length + 1}, is_false_positive = 0, updated_at = NOW(), resolved_at = NULL, resolved_by = NULL WHERE id IN (${placeholders})`,
          [...ids, status]
        );
      }
    } else if (action === 'delete') {
      await execute(`DELETE FROM alerts WHERE id IN (${placeholders})`, ids);
    } else if (action === 'mark_false_positive') {
      await execute(
        `UPDATE alerts SET is_false_positive = 1, status = 'false_positive', updated_at = NOW() WHERE id IN (${placeholders})`,
        ids
      );
    } else {
      return res.status(400).json({ success: false, message: 'Invalid bulk action.' });
    }

    return res.json({ success: true, message: `Bulk action "${action}" applied to ${ids.length} alert(s).` });
  } catch (err) {
    console.error('[Alerts] Bulk action error:', err.message);
    return res.status(500).json({ success: false, message: 'Bulk action failed.' });
  }
});

// DELETE /api/alerts/:id
router.delete('/:id', authMiddleware, async (req, res) => {
  try {
    const result = await execute('DELETE FROM alerts WHERE id = $1', [req.params.id]);
    if (!result.rowCount) {
      return res.status(404).json({ success: false, message: 'Alert not found.' });
    }
    return res.json({ success: true, message: 'Alert deleted.' });
  } catch (err) {
    console.error('[Alerts] DELETE error:', err.message);
    return res.status(500).json({ success: false, message: 'Failed to delete alert.' });
  }
});

module.exports = router;
