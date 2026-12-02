const express = require('express');
const { query, queryOne, execute } = require('../config/database');
const { authMiddleware } = require('../middleware/auth');
const { parsePositiveInt, safeJsonParse } = require('../utils/security');
const { broadcastEvent } = require('../services/threatDetection');

const router = express.Router();
const VALID_STATUSES = new Set(['active', 'investigating', 'resolved', 'false_positive']);

async function syncAppCountersForAlertRows(rows) {
  const appIds = [...new Set((rows || []).map((r) => r?.source_app_id).filter(Boolean))];
  for (const appId of appIds) {
    await execute(
      `UPDATE applications
       SET total_alerts = (SELECT COUNT(*)::int FROM alerts WHERE source_app_id = $1),
           critical_alerts = (SELECT COUNT(*)::int FROM alerts WHERE source_app_id = $1 AND severity = 'critical')
       WHERE id = $1`,
      [appId]
    ).catch(() => {});
  }
}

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
    broadcastEvent('alerts_updated', { ids: [req.params.id], status });
    return res.json({ success: true, message: 'Alert status updated.', id: req.params.id, status });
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

    const uniqueIds = [...new Set(ids)];
    const placeholders = uniqueIds.map((_, i) => `$${i + 1}`).join(',');
    let affectedCount = 0;

    if (action === 'update_status') {
      if (!VALID_STATUSES.has(status)) {
        return res.status(400).json({ success: false, message: 'Valid target status required for update_status.' });
      }
      let result;
      if (status === 'resolved') {
        result = await execute(
          `UPDATE alerts SET status = $${uniqueIds.length + 1}, is_false_positive = 0, updated_at = NOW(), resolved_at = NOW(), resolved_by = $${uniqueIds.length + 2} WHERE id IN (${placeholders})`,
          [...uniqueIds, status, req.user.username]
        );
      } else {
        result = await execute(
          `UPDATE alerts SET status = $${uniqueIds.length + 1}, is_false_positive = 0, updated_at = NOW(), resolved_at = NULL, resolved_by = NULL WHERE id IN (${placeholders})`,
          [...uniqueIds, status]
        );
      }
      affectedCount = result.rowCount || 0;
      if (affectedCount > 0) {
        broadcastEvent('alerts_updated', { ids: uniqueIds, status });
      }
    } else if (action === 'delete') {
      const existingRows = await query(
        `SELECT id, source_app_id, severity FROM alerts WHERE id IN (${placeholders})`,
        uniqueIds
      ).catch(() => []);
      const result = await execute(`DELETE FROM alerts WHERE id IN (${placeholders})`, uniqueIds);
      affectedCount = result.rowCount || 0;
      if (affectedCount === 0) {
        return res.status(404).json({ success: false, message: 'No matching alerts found to delete.' });
      }
      await syncAppCountersForAlertRows(existingRows);
      broadcastEvent('alerts_deleted', { ids: uniqueIds });
    } else if (action === 'mark_false_positive') {
      const result = await execute(
        `UPDATE alerts SET is_false_positive = 1, status = 'false_positive', updated_at = NOW() WHERE id IN (${placeholders})`,
        uniqueIds
      );
      affectedCount = result.rowCount || 0;
      if (affectedCount > 0) {
        broadcastEvent('alerts_updated', { ids: uniqueIds, status: 'false_positive' });
      }
    } else {
      return res.status(400).json({ success: false, message: 'Invalid bulk action.' });
    }

    return res.json({
      success: true,
      message: `Applied "${action}" to ${affectedCount} alert(s).`,
      deletedIds: action === 'delete' ? uniqueIds : [],
      affectedCount,
    });
  } catch (err) {
    console.error('[Alerts] Bulk action error:', err.message);
    return res.status(500).json({ success: false, message: 'Bulk action failed.' });
  }
});

// DELETE /api/alerts/:id
router.delete('/:id', authMiddleware, async (req, res) => {
  try {
    const existing = await queryOne('SELECT id, source_app_id, severity FROM alerts WHERE id = $1', [req.params.id]);
    const result = await execute('DELETE FROM alerts WHERE id = $1', [req.params.id]);
    if (!result.rowCount) {
      return res.status(404).json({ success: false, message: 'Alert not found.' });
    }
    await syncAppCountersForAlertRows(existing ? [existing] : []);
    broadcastEvent('alerts_deleted', { ids: [req.params.id] });
    return res.json({ success: true, message: 'Alert deleted.', deletedIds: [req.params.id] });
  } catch (err) {
    console.error('[Alerts] DELETE error:', err.message);
    return res.status(500).json({ success: false, message: 'Failed to delete alert.' });
  }
});

module.exports = router;
