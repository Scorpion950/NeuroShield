const express = require('express');
const { query, queryOne } = require('../config/database');
const { authMiddleware } = require('../middleware/auth');
const { generateDailySummary, generateAIExplanation, generateChatResponse } = require('../services/aiProcessor');
const { parsePositiveInt, safeJsonParse } = require('../utils/security');

const router = express.Router();

// GET /api/insights/summary
router.get('/summary', authMiddleware, async (req, res) => {
  try {
    const cutoff = new Date(Date.now() - 24 * 60 * 60 * 1000).toISOString();

    const [alerts, topThreats, affectedApps] = await Promise.all([
      query('SELECT * FROM alerts WHERE created_at >= $1 ORDER BY created_at DESC', [cutoff]),
      query(
        `SELECT attack_type, COUNT(*) as count, MAX(severity) as max_severity
         FROM alerts WHERE created_at >= $1 GROUP BY attack_type ORDER BY count DESC LIMIT 5`,
        [cutoff]
      ),
      query(
        `SELECT source_app, COUNT(*) as alert_count
         FROM alerts WHERE created_at >= $1 GROUP BY source_app ORDER BY alert_count DESC`,
        [cutoff]
      ),
    ]);

    const summary = generateDailySummary(alerts);
    return res.json({
      success: true,
      summary,
      topThreats,
      affectedApps,
      alertCount: alerts.length,
      ai_configured: Boolean(process.env.GEMINI_API_KEY?.trim()),
    });
  } catch (err) {
    console.error('[Insights] Summary error:', err.message);
    return res.status(500).json({ success: false, message: 'Failed to generate summary.' });
  }
});

// GET /api/insights/alert/:id
router.get('/alert/:id', authMiddleware, async (req, res) => {
  try {
    const alert = await queryOne('SELECT * FROM alerts WHERE id = $1', [req.params.id]);
    if (!alert) return res.status(404).json({ success: false, message: 'Alert not found.' });

    alert.metadata = safeJsonParse(alert.metadata, {});
    const aiResult = generateAIExplanation(alert);

    const since24h = new Date(Date.now() - 24 * 60 * 60 * 1000).toISOString();
    const related = await query(
      'SELECT id, title, severity, created_at, attack_type FROM alerts WHERE (attack_type = $1 OR ip_address = $2) AND id != $3 AND created_at >= $4 ORDER BY created_at DESC LIMIT 5',
      [alert.attack_type, alert.ip_address || '', alert.id, since24h]
    );

    const timeline = [{ time: alert.created_at, event: 'Alert created', severity: alert.severity }];
    if (alert.updated_at && alert.updated_at !== alert.created_at) {
      timeline.push({ time: alert.updated_at, event: `Status changed to ${alert.status}` });
    }
    if (alert.resolved_at) {
      timeline.push({ time: alert.resolved_at, event: `Resolved by ${alert.resolved_by || 'owner'}` });
    }

    return res.json({ success: true, alert, aiAnalysis: aiResult, relatedAlerts: related, timeline });
  } catch (err) {
    console.error('[Insights] Alert insight error:', err.message);
    return res.status(500).json({ success: false, message: 'Failed to generate alert insight.' });
  }
});

// GET /api/insights/trends
router.get('/trends', authMiddleware, async (req, res) => {
  try {
    const safeHours = parsePositiveInt(req.query.hours, 24, 1, 720);
    const { app, severity, attack_type } = req.query;
    const since = new Date(Date.now() - safeHours * 60 * 60 * 1000).toISOString();

    const conditions = ['created_at >= $1'];
    const params = [since];
    let p = 2;

    if (app) {
      conditions.push(`(source_app = $${p} OR source_app_id = $${p})`);
      params.push(app);
      p++;
    }
    if (severity) {
      conditions.push(`severity = $${p++}`);
      params.push(severity);
    }
    if (attack_type) {
      conditions.push(`attack_type = $${p++}`);
      params.push(attack_type);
    }

    const where = conditions.join(' AND ');

    const [hourlyTrends, attackDistribution, severityDistribution, appDistribution] = await Promise.all([
      query(
        `SELECT date_trunc('hour', created_at) as hour,
                COUNT(*)::int as total,
                SUM(CASE WHEN severity = 'critical' THEN 1 ELSE 0 END)::int as critical,
                SUM(CASE WHEN severity = 'high' THEN 1 ELSE 0 END)::int as high,
                SUM(CASE WHEN severity = 'medium' THEN 1 ELSE 0 END)::int as medium,
                SUM(CASE WHEN severity = 'low' THEN 1 ELSE 0 END)::int as low
         FROM alerts WHERE ${where}
         GROUP BY hour ORDER BY hour ASC`,
        params
      ),
      query(`SELECT attack_type, COUNT(*)::int as count FROM alerts WHERE ${where} GROUP BY attack_type ORDER BY count DESC`, params),
      query(`SELECT severity, COUNT(*)::int as count FROM alerts WHERE ${where} GROUP BY severity`, params),
      query(`SELECT source_app, COUNT(*)::int as count FROM alerts WHERE ${where} GROUP BY source_app ORDER BY count DESC`, params),
    ]);

    return res.json({
      success: true,
      hours: safeHours,
      hourlyTrends,
      attackDistribution,
      severityDistribution,
      appDistribution,
    });
  } catch (err) {
    console.error('[Insights] Trends error:', err.message);
    return res.status(500).json({ success: false, message: 'Failed to fetch trends.' });
  }
});

// POST /api/insights/chat
router.post('/chat', authMiddleware, async (req, res) => {
  try {
    const { message, conversationHistory = [] } = req.body || {};
    if (typeof message !== 'string' || !message.trim()) {
      return res.status(400).json({ success: false, message: 'Message is required.' });
    }
    if (message.length > 2000) {
      return res.status(400).json({ success: false, message: 'Message must be 2000 characters or fewer.' });
    }

    const cutoff = new Date(Date.now() - 24 * 60 * 60 * 1000).toISOString();

    const [alerts, topThreats, suspiciousIPRows] = await Promise.all([
      query('SELECT * FROM alerts WHERE created_at >= $1 ORDER BY created_at DESC', [cutoff]),
      query(
        `SELECT attack_type, COUNT(*) as count, MAX(severity) as max_severity
         FROM alerts WHERE created_at >= $1 GROUP BY attack_type ORDER BY count DESC LIMIT 5`,
        [cutoff]
      ),
      query(
        `SELECT DISTINCT ip_address FROM alerts
         WHERE created_at >= $1 AND severity IN ('critical','high') AND ip_address IS NOT NULL LIMIT 10`,
        [cutoff]
      ),
    ]);

    const critical = alerts.filter((a) => a.severity === 'critical').length;
    const high = alerts.filter((a) => a.severity === 'high').length;
    const medium = alerts.filter((a) => a.severity === 'medium').length;
    const low = alerts.filter((a) => a.severity === 'low').length;
    const riskLevel = critical > 0 ? 'CRITICAL' : high > 3 ? 'HIGH' : high > 0 ? 'MEDIUM' : 'LOW';
    const suspiciousIPs = suspiciousIPRows.map((r) => r.ip_address);
    const recentAlerts = alerts.filter((a) => ['critical', 'high'].includes(a.severity)).slice(0, 10);

    const dbContext = {
      totalAlerts: alerts.length,
      critical,
      high,
      medium,
      low,
      riskLevel,
      topThreats,
      suspiciousIPs,
      recentAlerts,
    };

    const result = await generateChatResponse(message.trim(), conversationHistory, dbContext);
    return res.json({
      success: true,
      reply: result.reply,
      source: result.source,
      provider: result.provider,
      ai_configured: result.ai_configured,
      note: result.note || null,
    });
  } catch (err) {
    console.error('[Insights] Chat error:', err.message);
    return res.status(500).json({ success: false, message: 'Failed to generate chat response.' });
  }
});

module.exports = router;
