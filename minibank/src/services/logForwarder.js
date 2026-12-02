const axios = require('axios');
const { extractClientIp } = require('../utils/ip');

const NEUROSHIELD_URL = process.env.NEUROSHIELD_URL || 'http://localhost:5000';
const MINIBANK_API_KEY = process.env.MINIBANK_API_KEY;

async function sendLog(logData) {
  if (!MINIBANK_API_KEY) return;
  try {
    await axios.post(`${NEUROSHIELD_URL}/api/ingest/log`, logData, {
      headers: { 'X-API-Key': MINIBANK_API_KEY, 'Content-Type': 'application/json' },
      timeout: 3000,
    });
  } catch (err) {
    if (process.env.LOG_FORWARDER_DEBUG) {
      console.error('[MiniBank LogForwarder] Failed to send log:', err.message);
    }
  }
}

function createRequestLogger() {
  return (req, res, next) => {
    const start = Date.now();
    const originalEnd = res.end.bind(res);
    const clientIpInfo = extractClientIp(req);

    res.end = function (...args) {
      const duration = Date.now() - start;
      const logData = {
        level: res.statusCode >= 400 ? 'warn' : 'info',
        message: `${req.method} ${req.path} ${res.statusCode} ${duration}ms`,
        ip_address: clientIpInfo.ip,
        username: req.body?.username || req.headers['x-user'] || null,
        endpoint: req.path,
        method: req.method,
        status_code: res.statusCode,
        payload: ['POST', 'PUT', 'PATCH'].includes(req.method) ? req.body : null,
        metadata: {
          duration_ms: duration,
          user_agent: req.headers['user-agent'],
          is_simulated: false,
          ip_source: clientIpInfo.ip ? clientIpInfo.source : 'unknown',
        },
      };
      sendLog(logData);
      return originalEnd(...args);
    };
    next();
  };
}

module.exports = { sendLog, createRequestLogger };
