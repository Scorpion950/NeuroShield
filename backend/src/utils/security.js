const { createHash } = require('crypto');

function hashApiKey(rawKey) {
  return createHash('sha256').update(String(rawKey)).digest('hex');
}

function maskApiKey(prefix, last4) {
  const safePrefix = prefix || 'ns-';
  const safeLast4 = last4 || '••••';
  return `${safePrefix}••••••••••••••${safeLast4}`;
}

function parsePositiveInt(value, fallback, min = 1, max = 500) {
  const parsed = Number.parseInt(value, 10);
  if (!Number.isFinite(parsed) || Number.isNaN(parsed)) return fallback;
  return Math.max(min, Math.min(max, parsed));
}

function safeJsonParse(value, fallback = {}) {
  if (value === null || value === undefined || value === '') return fallback;
  if (typeof value === 'object') return value;
  try {
    const parsed = JSON.parse(value);
    return parsed ?? fallback;
  } catch {
    return fallback;
  }
}

function sanitizePromptText(value, maxLen = 500) {
  if (typeof value !== 'string') return '';
  return value
    .replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F\u007F]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim()
    .slice(0, maxLen);
}

function redactSensitiveData(value) {
  if (typeof value !== 'string') return '';
  return value
    .replace(/Bearer\s+[A-Za-z0-9._~+/-]+=*/gi, 'Bearer [REDACTED]')
    .replace(/\bns-[A-Za-z0-9_-]{16,}\b/g, '[REDACTED_API_KEY]')
    .replace(/\b(password|passwd|pwd|secret|token|api[_-]?key|authorization|cookie)\s*[:=]\s*([^\s,;]+)/gi, '$1=[REDACTED]');
}

module.exports = {
  hashApiKey,
  maskApiKey,
  parsePositiveInt,
  safeJsonParse,
  sanitizePromptText,
  redactSensitiveData,
};
