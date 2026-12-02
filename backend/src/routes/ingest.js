const express = require('express');
const { randomUUID: uuidv4 } = require('crypto');
const { apiKeyAuth } = require('../middleware/apiKeyAuth');
const { ingestLog, broadcastAlert } = require('../services/threatDetection');
const { queryOne, execute } = require('../config/database');
const { generateAIExplanation } = require('../services/aiProcessor');
const { safeJsonParse, normalizeIp, extractClientIp } = require('../utils/security');

const router = express.Router();
const VALID_SEVERITIES = new Set(['critical', 'high', 'medium', 'low']);
const VALID_LEVELS = new Set(['debug', 'info', 'warn', 'warning', 'error', 'critical']);

function buildIngestMetadata(rawMeta, observerIpInfo, normalizedClientIp) {
  const baseMeta = rawMeta && typeof rawMeta === 'object' && !Array.isArray(rawMeta) ? { ...rawMeta } : {};
  const isSimulated = Boolean(baseMeta.is_simulated);
  return {
    ...baseMeta,
    is_simulated: isSimulated,
    ip_source: isSimulated ? 'simulated_scenario' : normalizedClientIp ? baseMeta.ip_source || 'reported_by_app' : 'unknown',
    ...(observerIpInfo?.ip ? { ingestion_source_ip: observerIpInfo.ip, ingestion_ip_origin: observerIpInfo.source } : {}),
  };
}

// GET /api/ingest/verify - Verify API key without creating a log or alert
router.get('/verify', apiKeyAuth, (req, res) => {
  res.json({
    success: true,
    application: req.sourceApp,
    verified_at: new Date().toISOString(),
  });
});

// POST /api/ingest/log
router.post('/log', apiKeyAuth, async (req, res) => {
  try {
    const { level, message, ip_address, username, endpoint, method, status_code, payload, metadata } = req.body || {};

    if (typeof message !== 'string' || !message.trim() || message.length > 20000) {
      return res.status(400).json({ success: false, message: 'Log message is required (1–20000 characters).' });
    }

    const normalizedLevel = typeof level === 'string' && VALID_LEVELS.has(level.toLowerCase()) ? level.toLowerCase() : 'info';
    const parsedStatus =
      status_code !== undefined && status_code !== null && status_code !== ''
        ? Number.parseInt(status_code, 10)
        : null;

    if (parsedStatus !== null && (!Number.isInteger(parsedStatus) || parsedStatus < 100 || parsedStatus > 599)) {
      return res.status(400).json({ success: false, message: 'Invalid status_code (expected HTTP status 100–599).' });
    }

    const observerIpInfo = extractClientIp(req);
    const normalizedClientIp = normalizeIp(ip_address);

    const logEntry = {
      level: normalizedLevel,
      message: message.trim(),
      ip_address: normalizedClientIp,
      username: typeof username === 'string' ? username.trim().slice(0, 120) : null,
      endpoint: typeof endpoint === 'string' ? endpoint.trim().slice(0, 500) : null,
      method: typeof method === 'string' ? method.trim().toUpperCase().slice(0, 16) : null,
      status_code: parsedStatus,
      payload,
      metadata: buildIngestMetadata(metadata, observerIpInfo, normalizedClientIp),
      source_app: req.sourceApp?.name,
      application_id: req.sourceApp?.id,
    };

    const result = await ingestLog(logEntry, req.sourceApp);

    return res.json({
      success: true,
      message: 'Log ingested successfully.',
      logId: result.logId,
      threats_detected: result.threats.length,
      alerts: result.threats.map((t) => ({ id: t.id, severity: t.severity, attack_type: t.attack_type })),
    });
  } catch (err) {
    console.error('[Ingest] Log error:', err.message);
    return res.status(500).json({ success: false, message: 'Failed to ingest log.' });
  }
});

// POST /api/ingest/batch
router.post('/batch', apiKeyAuth, async (req, res) => {
  try {
    const { logs } = req.body || {};
    if (!Array.isArray(logs) || logs.length === 0) {
      return res.status(400).json({ success: false, message: 'Logs array required.' });
    }
    if (logs.length > 100) {
      return res.status(400).json({ success: false, message: 'Maximum 100 logs per batch.' });
    }

    if (logs.some((log) => !log || typeof log.message !== 'string' || !log.message.trim() || log.message.length > 20000)) {
      return res.status(400).json({ success: false, message: 'Each log must include a valid message (1–20000 characters).' });
    }

    const observerIpInfo = extractClientIp(req);
    const results = [];
    let totalThreats = 0;

    for (const log of logs) {
      const normalizedClientIp = normalizeIp(log.ip_address);
      const logEntry = {
        ...log,
        message: log.message.trim(),
        level: typeof log.level === 'string' && VALID_LEVELS.has(log.level.toLowerCase()) ? log.level.toLowerCase() : 'info',
        ip_address: normalizedClientIp,
        username: typeof log.username === 'string' ? log.username.trim().slice(0, 120) : null,
        endpoint: typeof log.endpoint === 'string' ? log.endpoint.trim().slice(0, 500) : null,
        method: typeof log.method === 'string' ? log.method.trim().toUpperCase().slice(0, 16) : null,
        metadata: buildIngestMetadata(log.metadata, observerIpInfo, normalizedClientIp),
        source_app: req.sourceApp?.name,
        application_id: req.sourceApp?.id,
      };
      const result = await ingestLog(logEntry, req.sourceApp);
      results.push({ logId: result.logId, threats: result.threats.length });
      totalThreats += result.threats.length;
    }

    return res.json({
      success: true,
      message: `Batch ingested: ${logs.length} logs, ${totalThreats} threats detected.`,
      results,
      total_logs: logs.length,
      total_threats: totalThreats,
    });
  } catch (err) {
    console.error('[Ingest] Batch error:', err.message);
    return res.status(500).json({ success: false, message: 'Batch ingestion failed.' });
  }
});

// POST /api/ingest/event
router.post('/event', apiKeyAuth, async (req, res) => {
  try {
    const { event_type, severity = 'medium', title, description, ip_address, username, endpoint, metadata } = req.body || {};
    if (typeof event_type !== 'string' || !event_type.trim() || typeof title !== 'string' || !title.trim()) {
      return res.status(400).json({ success: false, message: 'event_type and title are required.' });
    }
    if (event_type.length > 120 || title.length > 240) {
      return res.status(400).json({ success: false, message: 'event_type or title exceeds maximum length.' });
    }

    const normalizedSeverity = String(severity).toLowerCase();
    if (!VALID_SEVERITIES.has(normalizedSeverity)) {
      return res.status(400).json({ success: false, message: 'Invalid severity (expected critical, high, medium, or low).' });
    }

    const observerIpInfo = extractClientIp(req);
    const normalizedClientIp = normalizeIp(ip_address);

    const alertId = uuidv4();
    const alertData = {
      id: alertId,
      title: title.trim(),
      description: typeof description === 'string' ? description.trim().slice(0, 4000) : '',
      severity: normalizedSeverity,
      attack_type: event_type.trim(),
      ip_address: normalizedClientIp,
      username: typeof username === 'string' ? username.trim().slice(0, 120) : null,
      endpoint: typeof endpoint === 'string' ? endpoint.trim().slice(0, 500) : null,
      source_app: req.sourceApp?.name,
      source_app_id: req.sourceApp?.id,
      created_at: new Date().toISOString(),
      metadata: buildIngestMetadata(metadata, observerIpInfo, normalizedClientIp),
    };

    const aiResult = generateAIExplanation(alertData);

    await execute(
      `INSERT INTO alerts (id, title, description, severity, attack_type, source_app, source_app_id,
        ip_address, username, endpoint, ai_explanation, ai_recommendation, status, metadata)
       VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12, 'active', $13)`,
      [
        alertId,
        alertData.title,
        alertData.description,
        alertData.severity,
        alertData.attack_type,
        req.sourceApp?.name,
        req.sourceApp?.id,
        alertData.ip_address,
        alertData.username,
        alertData.endpoint,
        aiResult.explanation,
        aiResult.recommendation,
        JSON.stringify(alertData.metadata),
      ]
    );

    if (req.sourceApp?.id) {
      const critExtra = normalizedSeverity === 'critical' ? ', critical_alerts = critical_alerts + 1' : '';
      await execute(
        `UPDATE applications SET total_alerts = total_alerts + 1, last_seen = NOW()${critExtra} WHERE id = $1`,
        [req.sourceApp.id]
      ).catch(() => {});
    }

    const fullAlert = await queryOne('SELECT * FROM alerts WHERE id = $1', [alertId]);
    if (fullAlert) {
      fullAlert.metadata = safeJsonParse(fullAlert.metadata, {});
    }
    broadcastAlert(fullAlert);

    return res.status(201).json({ success: true, message: 'Security event recorded.', alertId });
  } catch (err) {
    console.error('[Ingest] Event error:', err.message);
    return res.status(500).json({ success: false, message: 'Failed to record event.' });
  }
});

module.exports = router;
