const express = require('express');
const { randomUUID: uuidv4 } = require('crypto');
const { query, queryOne, execute } = require('../config/database');
const { authMiddleware } = require('../middleware/auth');
const { apiKeyAuth } = require('../middleware/apiKeyAuth');
const { normalizeIp } = require('../utils/security');

const router = express.Router();

function isValidIpTarget(ip) {
  return Boolean(normalizeIp(ip));
}

// Allow either API key (for external middleware) or authenticated owner JWT (for console verification)
function ownerOrApiKeyAuth(req, res, next) {
  if (req.headers['x-api-key']) {
    return apiKeyAuth(req, res, next);
  }
  return authMiddleware(req, res, next);
}

// GET /api/blocked-ips
router.get('/', authMiddleware, async (req, res) => {
  try {
    // Expire overdue blocks automatically before returning state
    await execute('UPDATE blocked_ips SET is_active = 0 WHERE is_active = 1 AND expires_at IS NOT NULL AND expires_at <= NOW()');

    const { active, app } = req.query;
    const conditions = ['1=1'];
    const params = [];
    let p = 1;

    if (active === 'true' || active === 'false') {
      conditions.push(`is_active = $${p++}`);
      params.push(active === 'true' ? 1 : 0);
    }
    if (app) {
      conditions.push(`(source_app = $${p} OR application_id = $${p})`);
      params.push(app);
      p++;
    }

    const ips = await query(`SELECT * FROM blocked_ips WHERE ${conditions.join(' AND ')} ORDER BY created_at DESC`, params);
    return res.json({ success: true, blocked_ips: ips, total: ips.length });
  } catch (err) {
    console.error('[BlockedIPs] GET error:', err.message);
    return res.status(500).json({ success: false, message: 'Failed to fetch blocked IPs.' });
  }
});

// POST /api/blocked-ips
router.post('/', authMiddleware, async (req, res) => {
  try {
    const { ip_address, reason, alert_id, application_id, source_app, expires_at } = req.body || {};
    if (!ip_address || typeof ip_address !== 'string') {
      return res.status(400).json({ success: false, message: 'ip_address is required.' });
    }

    const normalizedIp = normalizeIp(ip_address);
    if (!normalizedIp) {
      return res.status(400).json({ success: false, message: 'Invalid IPv4 or IPv6 address format.' });
    }

    let safeExpiresAt = null;
    if (expires_at) {
      const parsedDate = new Date(expires_at);
      if (Number.isNaN(parsedDate.getTime())) {
        return res.status(400).json({ success: false, message: 'Invalid expires_at date.' });
      }
      if (parsedDate.getTime() <= Date.now()) {
        return res.status(400).json({ success: false, message: 'Expiration timestamp must be in the future.' });
      }
      safeExpiresAt = parsedDate.toISOString();
    }

    let resolvedAppId = typeof application_id === 'string' && application_id ? application_id : null;
    let resolvedSourceApp = typeof source_app === 'string' && source_app.trim() ? source_app.trim().slice(0, 120) : null;

    if (resolvedAppId && !resolvedSourceApp) {
      const appRow = await queryOne('SELECT name FROM applications WHERE id = $1', [resolvedAppId]);
      if (appRow) resolvedSourceApp = appRow.name;
    }

    const safeReason = typeof reason === 'string' && reason.trim() ? reason.trim().slice(0, 300) : 'Manual block';

    const existing = await queryOne('SELECT * FROM blocked_ips WHERE ip_address = $1', [normalizedIp]);
    if (existing) {
      if (existing.is_active && (!existing.expires_at || new Date(existing.expires_at).getTime() > Date.now())) {
        return res.status(409).json({ success: false, message: `IP ${normalizedIp} is already actively blocked.` });
      }
      await execute(
        `UPDATE blocked_ips
         SET is_active = 1, reason = $1, blocked_by = $2, alert_id = $3,
             application_id = $4, source_app = $5, expires_at = $6, created_at = NOW()
         WHERE ip_address = $7`,
        [safeReason, req.user.username, alert_id || null, resolvedAppId, resolvedSourceApp, safeExpiresAt, normalizedIp]
      );
      const updated = await queryOne('SELECT * FROM blocked_ips WHERE ip_address = $1', [normalizedIp]);
      return res.json({ success: true, message: `IP ${normalizedIp} has been re-blocked.`, blocked_ip: updated });
    }

    const id = uuidv4();
    await execute(
      `INSERT INTO blocked_ips (id, ip_address, reason, blocked_by, alert_id, application_id, source_app, expires_at, is_active)
       VALUES ($1, $2, $3, $4, $5, $6, $7, $8, 1)`,
      [id, normalizedIp, safeReason, req.user.username, alert_id || null, resolvedAppId, resolvedSourceApp, safeExpiresAt]
    );
    const blockedIp = await queryOne('SELECT * FROM blocked_ips WHERE id = $1', [id]);
    return res.status(201).json({ success: true, message: `IP ${normalizedIp} has been recorded on the blocklist.`, blocked_ip: blockedIp });
  } catch (err) {
    console.error('[BlockedIPs] POST error:', err.message);
    return res.status(500).json({ success: false, message: 'Failed to block IP.' });
  }
});

// DELETE /api/blocked-ips/:id
router.delete('/:id', authMiddleware, async (req, res) => {
  try {
    const entry = await queryOne('SELECT * FROM blocked_ips WHERE id = $1', [req.params.id]);
    if (!entry) return res.status(404).json({ success: false, message: 'Blocked IP entry not found.' });
    await execute('UPDATE blocked_ips SET is_active = 0 WHERE id = $1', [req.params.id]);
    return res.json({ success: true, message: `IP ${entry.ip_address} has been unblocked.` });
  } catch (err) {
    console.error('[BlockedIPs] DELETE error:', err.message);
    return res.status(500).json({ success: false, message: 'Failed to unblock IP.' });
  }
});

// GET /api/blocked-ips/check/:ip
router.get('/check/:ip', ownerOrApiKeyAuth, async (req, res) => {
  try {
    let rawParam = req.params.ip || '';
    try {
      rawParam = decodeURIComponent(rawParam);
    } catch {
      return res.status(400).json({ success: false, message: 'Invalid IP encoding.' });
    }
    const ipParam = normalizeIp(rawParam);
    if (!ipParam) {
      return res.status(400).json({ success: false, message: 'Invalid IP address.' });
    }

    const entry = await queryOne('SELECT * FROM blocked_ips WHERE ip_address = $1 AND is_active = 1', [ipParam]);
    if (entry) {
      if (entry.expires_at && new Date(entry.expires_at).getTime() <= Date.now()) {
        await execute('UPDATE blocked_ips SET is_active = 0 WHERE id = $1', [entry.id]);
        return res.json({ blocked: false });
      }
      return res.json({
        blocked: true,
        since: entry.created_at,
        reason: entry.reason,
        source_app: entry.source_app || null,
        expires_at: entry.expires_at || null,
      });
    }
    return res.json({ blocked: false });
  } catch (err) {
    console.error('[BlockedIPs] Check error:', err.message);
    return res.status(500).json({ success: false, message: 'Check failed.' });
  }
});

module.exports = router;
