const config = require('../config/config');
const { GoogleGenerativeAI } = require('@google/generative-ai');

const GEMINI_TIMEOUT_MS = 12000;

const AI_TEMPLATES = {
  [config.ATTACK_TYPES.BRUTE_FORCE]: (alert) => ({
    explanation: `**Deterministic Rule Match — Brute Force Attack**\n\nMultiple consecutive failed authentication attempts were detected from IP address **${alert.ip_address || 'Unknown'}**, matching an automated credential attack pattern.\n\n**Observed Pattern:** ${alert.metadata?.attempt_count || 'Multiple'} failed attempts within the configured threshold window.`,
    risk_assessment: `This detection is rated **${(alert.severity || 'medium').toUpperCase()}**. Successful brute-force attempts can lead to unauthorized account access.`,
    supporting_evidence: [
      `${alert.metadata?.attempt_count || 'Multiple'} failed login attempts detected`,
      `Source IP: ${alert.ip_address || 'Unknown'}`,
      `Target accounts: ${alert.metadata?.target_usernames?.join(', ') || alert.username || 'Unknown'}`,
      `Detection window: Last ${Math.round(config.THREAT_THRESHOLDS.BRUTE_FORCE_WINDOW_MS / 60000)} minutes`,
    ],
    recommendations: [
      `Block IP address ${alert.ip_address || 'source IP'} at your firewall or gateway if unauthorized`,
      'Enforce Multi-Factor Authentication (MFA) on exposed accounts',
      'Apply account lockout or progressive delays after repeated failures',
      'Enforce IP rate limiting on authentication endpoints',
      'Audit targeted accounts for unexpected successful logins',
    ],
    mitigation_priority: 'IMMEDIATE',
  }),

  [config.ATTACK_TYPES.SQL_INJECTION]: (alert) => ({
    explanation: `**Deterministic Rule Match — SQL Injection Attempt**\n\nA request to **${alert.endpoint || 'Unknown Endpoint'}** matched SQL injection signatures.\n\n**Observed Pattern:** SQL syntax operators or query manipulation fragments found in input data.`,
    risk_assessment: `This detection is rated **${(alert.severity || 'medium').toUpperCase()}**. Unmitigated SQL injection can expose or alter backend database records.`,
    supporting_evidence: [
      `Endpoint targeted: ${alert.endpoint || 'Unknown'}`,
      `${alert.metadata?.matched_patterns || 1} SQL signature(s) matched`,
      `Source IP: ${alert.ip_address || 'Unknown'}`,
      `HTTP method: ${alert.metadata?.method || 'Unknown'}`,
    ],
    recommendations: [
      'Use parameterized queries or prepared statements exclusively',
      'Validate and constrain all server-side request parameters',
      `Review and block IP address ${alert.ip_address || 'source IP'} if malicious`,
      `Audit endpoint ${alert.endpoint || 'affected route'} and inspect database logs`,
      'Enable WAF rules for SQL injection filtering',
    ],
    mitigation_priority: 'IMMEDIATE',
  }),

  [config.ATTACK_TYPES.SUSPICIOUS_LOGIN]: (alert) => ({
    explanation: `**Deterministic Rule Match — Suspicious Login**\n\nA successful login for **"${alert.username || 'Unknown'}"** matched anomaly flags: ${alert.metadata?.flags?.join(', ') || 'unusual indicators'}.`,
    risk_assessment: `This detection is rated **${(alert.severity || 'medium').toUpperCase()}**. Unusual origin or anonymizing proxy indicators may reflect compromised credentials.`,
    supporting_evidence: [
      `Source IP: ${alert.ip_address || 'Unknown'}`,
      `Flags: ${alert.metadata?.flags?.join(', ') || 'unusual location/device'}`,
      `Account: ${alert.username || 'Unknown'}`,
      `Country metadata: ${alert.metadata?.country || 'Unknown'}`,
    ],
    recommendations: [
      `Verify legitimacy with account owner "${alert.username || 'affected account'}"`,
      'Rotate credentials and invalidate active sessions if unauthorized',
      'Require MFA verification for new devices or locations',
      `Block IP ${alert.ip_address || 'source IP'} if unrecognized`,
    ],
    mitigation_priority: 'HIGH',
  }),

  [config.ATTACK_TYPES.UNAUTHORIZED_ACCESS]: (alert) => ({
    explanation: `**Deterministic Rule Match — Unauthorized Admin Access**\n\nAn unauthorized request targeted privileged endpoint **"${alert.endpoint || 'Admin Area'}"**.`,
    risk_assessment: `This detection is rated **${(alert.severity || 'high').toUpperCase()}**. Repeated probing against admin endpoints often precedes privilege abuse.`,
    supporting_evidence: [
      `Target endpoint: ${alert.endpoint || 'admin endpoint'}`,
      `HTTP status: ${alert.metadata?.status_code || '403'}`,
      `User: ${alert.username || 'Anonymous'}`,
      `Source IP: ${alert.ip_address || 'Unknown'}`,
    ],
    recommendations: [
      'Audit server-side role checks on all privileged routes',
      'Restrict admin endpoints by VPN or IP allowlist where feasible',
      `Review recent requests from IP ${alert.ip_address || 'source IP'}`,
    ],
    mitigation_priority: 'HIGH',
  }),

  [config.ATTACK_TYPES.PRIVILEGE_ESCALATION]: (alert) => ({
    explanation: `**Deterministic Rule Match — Privilege Escalation**\n\nParameters attempting role or permission elevation were detected for account **"${alert.username || 'Unknown'}"**.`,
    risk_assessment: 'This detection is rated **CRITICAL**. Successful privilege escalation grants administrative control.',
    supporting_evidence: [
      `Matched indicators: ${alert.metadata?.matched_indicators?.join(', ') || 'role modification'}`,
      `Target endpoint: ${alert.endpoint || 'Unknown'}`,
      `Account: ${alert.username || 'Unknown'}`,
      `Source IP: ${alert.ip_address || 'Unknown'}`,
    ],
    recommendations: [
      `Review and temporarily restrict account "${alert.username || 'affected account'}"`,
      'Ensure role and permission assignments ignore client-supplied fields',
      'Audit recent role changes in the database',
      `Block source IP ${alert.ip_address || 'source IP'} if unauthorized`,
    ],
    mitigation_priority: 'CRITICAL',
  }),

  [config.ATTACK_TYPES.EXCESSIVE_REQUESTS]: (alert) => ({
    explanation: `**Deterministic Rule Match — Excessive Request Rate**\n\nIP **${alert.ip_address || 'Unknown'}** generated ${alert.metadata?.request_count || 'high'} requests (~${alert.metadata?.requests_per_second || 'high'} req/s) within the rate window.`,
    risk_assessment: `This detection is rated **${(alert.severity || 'medium').toUpperCase()}**. High-volume traffic can degrade availability or indicate automated scraping.`,
    supporting_evidence: [
      `Observed requests: ${alert.metadata?.request_count || 'High'}`,
      `Estimated rate: ~${alert.metadata?.requests_per_second || 'High'} req/s`,
      `Source IP: ${alert.ip_address || 'Unknown'}`,
      `Target application: ${alert.source_app || 'Unknown'}`,
    ],
    recommendations: [
      `Apply edge rate limiting or block IP ${alert.ip_address || 'source IP'}`,
      'Inspect endpoint access patterns to separate automated bursts from legitimate traffic',
    ],
    mitigation_priority: 'HIGH',
  }),

  [config.ATTACK_TYPES.ABNORMAL_BEHAVIOR]: (alert) => ({
    explanation: `**Deterministic Rule Match — Abnormal Behavior**\n\nAccount **"${alert.username || 'Unknown'}"** triggered behavioral rules: ${alert.metadata?.flags?.join(', ') || 'unusual patterns'}.`,
    risk_assessment: `This detection is rated **${(alert.severity || 'medium').toUpperCase()}**. Multi-IP or rapid endpoint traversal can indicate session abuse.`,
    supporting_evidence: [
      `Unique source IPs: ${alert.metadata?.unique_ips || 'multiple'}`,
      `Distinct endpoints: ${alert.metadata?.unique_endpoints || 'multiple'}`,
      `Request rate: ${alert.metadata?.request_rate || 'High'}/min`,
      `Triggered flags: ${alert.metadata?.flags?.join(', ') || 'multiple'}`,
    ],
    recommendations: [
      `Verify activity with user "${alert.username || 'affected account'}"`,
      'Revoke active tokens and prompt re-authentication with MFA',
      'Review accessed endpoints for unexpected data reads',
    ],
    mitigation_priority: 'MEDIUM',
  }),
};

const DEFAULT_TEMPLATE = (alert) => ({
  explanation: `**Deterministic Rule Match — Security Event**\n\nA ${(alert.severity || 'medium').toLowerCase()} severity event was recorded from IP **${alert.ip_address || 'Unknown'}**. Category: **${alert.attack_type}**. ${alert.description || ''}`,
  risk_assessment: `Rated **${(alert.severity || 'medium').toUpperCase()}** based on rule classification.`,
  supporting_evidence: [
    `Event category: ${alert.attack_type}`,
    `Source IP: ${alert.ip_address || 'Unknown'}`,
    `Application: ${alert.source_app || 'Unknown'}`,
    `Timestamp: ${alert.created_at}`,
  ],
  recommendations: [
    'Review the full event metadata and application logs',
    'Block the source IP if the activity is unauthorized',
  ],
  mitigation_priority: alert.severity === 'critical' ? 'CRITICAL' : alert.severity === 'high' ? 'HIGH' : 'MEDIUM',
});

function generateAIExplanation(alert) {
  try {
    const template = AI_TEMPLATES[alert.attack_type] || DEFAULT_TEMPLATE;
    const analysis = template(alert);

    const synthetic = alert.source_app_id === 'app-minibank-001' || /minibank/i.test(alert.source_app || '') || /^(192\.0\.2\.|198\.51\.100\.|203\.0\.113\.|2001:db8:)/i.test(alert.ip_address || '');
    const limitation = synthetic ? '\n\n**Limitations:** This record belongs to MiniBank or a reserved documentation IP range. Treat it as synthetic/test evidence, not a confirmed real-world attacker. Apply recommendations only after verifying the environment.' : '';
    const explanation = `${analysis.explanation}\n\n**Risk Assessment:** ${analysis.risk_assessment}${limitation}`;
    const recommendation = `**Recommended Actions (Priority: ${analysis.mitigation_priority}):**\n${analysis.recommendations.map((r, i) => `${i + 1}. ${r}`).join('\n')}\n\n**Supporting Evidence:**\n${analysis.supporting_evidence.map((e) => `• ${e}`).join('\n')}`;

    return { explanation, recommendation, analysis, provider: 'deterministic' };
  } catch (err) {
    console.error('[AIProcessor] Template error:', err.message);
    return {
      explanation: `Security event detected: ${alert.title}. ${alert.description || ''}`,
      recommendation: 'Investigate the alert and apply appropriate remediation.',
      analysis: null,
      provider: 'deterministic',
    };
  }
}

function generateDailySummary(alerts) {
  const critical = alerts.filter((a) => a.severity === 'critical').length;
  const high = alerts.filter((a) => a.severity === 'high').length;
  const medium = alerts.filter((a) => a.severity === 'medium').length;
  const low = alerts.filter((a) => a.severity === 'low').length;

  const topAttacks = {};
  alerts.forEach((a) => {
    topAttacks[a.attack_type] = (topAttacks[a.attack_type] || 0) + 1;
  });
  const sortedAttacks = Object.entries(topAttacks).sort((a, b) => b[1] - a[1]).slice(0, 3);

  return {
    summary: `**24-Hour Deterministic Security Summary (${new Date().toLocaleDateString()})**\n\nTotal alerts in window: **${alerts.length}**\n• Critical: ${critical}\n• High: ${high}\n• Medium: ${medium}\n• Low: ${low}\n\n**Top Categories:**\n${sortedAttacks.map(([type, count]) => `• ${type}: ${count} incident(s)`).join('\n') || '• None recorded'}`,
    priority_action:
      critical > 0
        ? `Immediate review required: ${critical} critical alert(s) recorded`
        : high > 0
        ? `Review ${high} high-severity alert(s) promptly`
        : 'No critical or high alerts in the last 24 hours',
    risk_level: critical > 0 ? 'CRITICAL' : high > 3 ? 'HIGH' : high > 0 ? 'MEDIUM' : 'LOW',
    provider: 'deterministic',
  };
}

async function generateChatResponse(context) {
  const { SYSTEM_INSTRUCTION, buildContents } = require('./assistantContext');
  const apiKey = process.env.GEMINI_API_KEY?.trim();
  if (!apiKey) throw Object.assign(new Error('AI is not configured. Your message is saved; retry after configuration.'), { status: 503 });
  try {
    const model = new GoogleGenerativeAI(apiKey).getGenerativeModel({
      model: process.env.GEMINI_MODEL || 'gemini-2.5-flash',
      systemInstruction: SYSTEM_INSTRUCTION,
      generationConfig: { maxOutputTokens: 4096 },
    }, { timeout: GEMINI_TIMEOUT_MS });
    const result = await model.generateContent({ contents: buildContents(context) });
    const reply = result?.response?.text?.()?.trim();
    if (!reply) throw new Error('Empty or blocked response');
    return { reply: reply.slice(0, 32000), provider: 'gemini' };
  } catch (error) {
    const limited = error.status === 429;
    throw Object.assign(new Error(limited
      ? 'Gemini is rate limited. Your message is saved; retry shortly.'
      : 'Gemini could not respond. Your message is saved; please retry.'), { status: limited ? 429 : 503 });
  }
}

module.exports = { generateAIExplanation, generateDailySummary, generateChatResponse };
