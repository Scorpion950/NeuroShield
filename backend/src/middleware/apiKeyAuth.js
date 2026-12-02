const { queryOne, execute } = require('../config/database');
const config = require('../config/config');
const { hashApiKey } = require('../utils/security');

async function apiKeyAuth(req, res, next) {
  try {
    const rawHeader = req.headers['x-api-key'];
    if (!rawHeader) {
      return res.status(401).json({ success: false, message: 'API key required. Include X-API-Key header.' });
    }
    if (typeof rawHeader !== 'string' || !rawHeader.trim() || rawHeader.length > 256) {
      return res.status(403).json({ success: false, message: 'Malformed API key.' });
    }

    const apiKey = rawHeader.trim();
    if (!apiKey.startsWith('ns-')) {
      return res.status(403).json({ success: false, message: 'Invalid or revoked API key.' });
    }

    const keyHash = hashApiKey(apiKey);

    const keyRecord = await queryOne(
      `SELECT ak.id, ak.name, ak.application_id, ak.created_by, ak.is_active, ak.expires_at, ak.permissions,
              a.name as app_name, a.id as app_id, a.status as app_status
       FROM api_keys ak
       INNER JOIN applications a ON ak.application_id = a.id
       WHERE ak.key_hash = $1
         AND ak.is_active = 1
         AND ak.permissions = 'ingest'
         AND (ak.created_by = $2 OR ak.created_by = 'system')`,
      [keyHash, config.OWNER_USERNAME]
    );

    if (!keyRecord) {
      return res.status(403).json({ success: false, message: 'Invalid or revoked API key.' });
    }

    if (keyRecord.expires_at && new Date(keyRecord.expires_at).getTime() <= Date.now()) {
      return res.status(403).json({ success: false, message: 'API key has expired.' });
    }

    if (keyRecord.app_status !== 'active') {
      return res.status(403).json({ success: false, message: 'Application is not active.' });
    }

    await execute('UPDATE api_keys SET last_used = NOW() WHERE id = $1', [keyRecord.id]);

    req.apiKey = keyRecord;
    req.sourceApp = { id: keyRecord.app_id, name: keyRecord.app_name };
    return next();
  } catch (err) {
    console.error('[APIKeyAuth] Error:', err.message);
    return res.status(500).json({ success: false, message: 'Authentication error.' });
  }
}

module.exports = { apiKeyAuth };
