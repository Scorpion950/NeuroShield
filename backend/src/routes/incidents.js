const express = require('express');
const { randomUUID: uuidv4 } = require('crypto');
const { query, queryOne, execute } = require('../config/database');
const { authMiddleware } = require('../middleware/auth');
const { parsePositiveInt, safeJsonParse } = require('../utils/security');

const router = express.Router();
const VALID_SEVERITIES = new Set(['critical', 'high', 'medium', 'low']);
const VALID_STATUSES = new Set(['open', 'investigating', 'resolved', 'closed']);

// GET /api/incidents
router.get('/', authMiddleware, async (req, res) => {
  try {
    const { status, severity, search, from, to, limit, offset } = req.query;
    const safeLimit = parsePositiveInt(limit, 20, 1, 200);
    const safeOffset = parsePositiveInt(offset, 0, 0, 100000);

    const conditions = ['1=1'];
    const params = [];
    let p = 1;

    if (status && VALID_STATUSES.has(status)) {
      conditions.push(`status = $${p++}`);
      params.push(status);
    }
    if (severity && VALID_SEVERITIES.has(severity)) {
      conditions.push(`severity = $${p++}`);
      params.push(severity);
    }
    if (search && typeof search === 'string' && search.trim()) {
      conditions.push(`(title ILIKE $${p} OR description ILIKE $${p} OR notes ILIKE $${p})`);
      params.push(`%${search.trim()}%`);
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
    const [incidents, totalRow, summaryRows] = await Promise.all([
      query(
        `SELECT * FROM incidents WHERE ${whereClause} ORDER BY created_at DESC LIMIT $${p++} OFFSET $${p++}`,
        [...params, safeLimit, safeOffset]
      ),
      queryOne(`SELECT COUNT(*)::int as count FROM incidents WHERE ${whereClause}`, params),
      query('SELECT status, COUNT(*)::int as count FROM incidents GROUP BY status'),
    ]);

    const parsed = incidents.map((i) => ({
      ...i,
      alert_ids: safeJsonParse(i.alert_ids, []),
      timeline: safeJsonParse(i.timeline, []),
    }));

    const countsByStatus = { open: 0, investigating: 0, resolved: 0, closed: 0 };
    for (const row of summaryRows) {
      countsByStatus[row.status] = row.count;
    }

    return res.json({
      success: true,
      incidents: parsed,
      total: parseInt(totalRow?.count || 0, 10),
      summary: {
        total: Object.values(countsByStatus).reduce((sum, n) => sum + n, 0),
        ...countsByStatus,
      },
    });
  } catch (err) {
    console.error('[Incidents] GET error:', err.message);
    return res.status(500).json({ success: false, message: 'Failed to fetch incidents.' });
  }
});

// POST /api/incidents
router.post('/', authMiddleware, async (req, res) => {
  try {
    const { title, description, severity = 'medium', alert_ids = [], assigned_to, notes } = req.body || {};
    if (typeof title !== 'string' || !title.trim() || title.trim().length > 200) {
      return res.status(400).json({ success: false, message: 'Incident title (1–200 characters) is required.' });
    }
    if (!VALID_SEVERITIES.has(severity)) {
      return res.status(400).json({ success: false, message: 'Invalid severity (expected critical, high, medium, or low).' });
    }

    const safeAlertIds = Array.isArray(alert_ids)
      ? alert_ids.filter((id) => typeof id === 'string' && id.trim()).slice(0, 50)
      : [];

    const id = uuidv4();
    const timeline = [{ time: new Date().toISOString(), event: `Incident created by ${req.user.username}` }];

    await execute(
      `INSERT INTO incidents (id, title, description, severity, status, alert_ids, assigned_to, timeline, notes)
       VALUES ($1, $2, $3, $4, 'open', $5, $6, $7, $8)`,
      [
        id,
        title.trim(),
        typeof description === 'string' ? description.trim().slice(0, 2000) : '',
        severity,
        JSON.stringify(safeAlertIds),
        typeof assigned_to === 'string' && assigned_to.trim() ? assigned_to.trim().slice(0, 120) : req.user.username,
        JSON.stringify(timeline),
        typeof notes === 'string' ? notes.trim().slice(0, 4000) : null,
      ]
    );

    const created = await queryOne('SELECT * FROM incidents WHERE id = $1', [id]);
    if (created) {
      created.alert_ids = safeJsonParse(created.alert_ids, []);
      created.timeline = safeJsonParse(created.timeline, []);
    }

    return res.status(201).json({ success: true, message: 'Incident created.', incidentId: id, incident: created });
  } catch (err) {
    console.error('[Incidents] POST error:', err.message);
    return res.status(500).json({ success: false, message: 'Failed to create incident.' });
  }
});

// PATCH /api/incidents/:id
router.patch('/:id', authMiddleware, async (req, res) => {
  try {
    const { status, notes, assigned_to } = req.body || {};
    const incident = await queryOne('SELECT * FROM incidents WHERE id = $1', [req.params.id]);
    if (!incident) return res.status(404).json({ success: false, message: 'Incident not found.' });

    if (status !== undefined && !VALID_STATUSES.has(status)) {
      return res.status(400).json({ success: false, message: 'Invalid incident status.' });
    }

    const timeline = safeJsonParse(incident.timeline, []);
    const nextStatus = status !== undefined ? status : incident.status;
    if (status && status !== incident.status) {
      timeline.push({ time: new Date().toISOString(), event: `Status changed to "${status}" by ${req.user.username}` });
    }

    const nextNotes = notes !== undefined ? String(notes).trim().slice(0, 4000) : incident.notes;
    if (notes !== undefined && nextNotes !== (incident.notes || '') && (!status || status === incident.status)) {
      timeline.push({ time: new Date().toISOString(), event: `Investigation notes updated by ${req.user.username}` });
    }

    const nextAssigned = assigned_to !== undefined ? (String(assigned_to).trim().slice(0, 120) || null) : incident.assigned_to;

    const resolvedClause = nextStatus === 'resolved'
      ? ', resolved_at = COALESCE(resolved_at, NOW())'
      : ', resolved_at = NULL';

    await execute(
      `UPDATE incidents
       SET status = $1, notes = $2, assigned_to = $3, timeline = $4, updated_at = NOW()${resolvedClause}
       WHERE id = $5`,
      [nextStatus, nextNotes, nextAssigned, JSON.stringify(timeline), req.params.id]
    );

    const updated = await queryOne('SELECT * FROM incidents WHERE id = $1', [req.params.id]);
    if (updated) {
      updated.alert_ids = safeJsonParse(updated.alert_ids, []);
      updated.timeline = safeJsonParse(updated.timeline, []);
    }

    return res.json({ success: true, message: 'Incident updated.', incident: updated });
  } catch (err) {
    console.error('[Incidents] PATCH error:', err.message);
    return res.status(500).json({ success: false, message: 'Failed to update incident.' });
  }
});

// DELETE /api/incidents/:id
router.delete('/:id', authMiddleware, async (req, res) => {
  try {
    const result = await execute('DELETE FROM incidents WHERE id = $1', [req.params.id]);
    if (!result.rowCount) {
      return res.status(404).json({ success: false, message: 'Incident not found.' });
    }
    return res.json({ success: true, message: 'Incident deleted.' });
  } catch (err) {
    console.error('[Incidents] DELETE error:', err.message);
    return res.status(500).json({ success: false, message: 'Failed to delete incident.' });
  }
});

module.exports = router;
