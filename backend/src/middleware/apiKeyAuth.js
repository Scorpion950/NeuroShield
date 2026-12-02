const { query, queryOne, execute } = require('../config/database');

async function apiKeyAuth(req, res, next) {
  try {
    const apiKey = req.headers['x-api-key'];
    if (!apiKey) {
      return res.status(401).json({ success: false, message: 'API key required. Include X-API-Key header.' });
    }

    const keyRecord = await queryOne(`
      SELECT ak.*, a.name as app_name, a.id as app_id, a.status as app_status
      FROM api_keys ak
      INNER JOIN applications a ON ak.application_id = a.id
      WHERE ak.key_value = $1 AND ak.is_active = 1 AND ak.permissions = 'ingest' AND (ak.created_by = $2 OR ak.created_by = 'system')
    `, [apiKey, require('../config/config').OWNER_USERNAME]);

    if (!keyRecord) {
      return res.status(403).json({ success: false, message: 'Invalid or revoked API key.' });
    }
    if (keyRecord.app_status !== 'active') {
      return res.status(403).json({ success: false, message: 'Application is not active.' });
    }

    // Update last used before confirming successful authentication.
    await execute('UPDATE api_keys SET last_used = NOW() WHERE id = $1', [keyRecord.id]);

    req.apiKey = keyRecord;
    req.sourceApp = { id: keyRecord.app_id, name: keyRecord.app_name };
    next();
  } catch (err) {
    console.error('[APIKeyAuth] Error:', err);
    return res.status(500).json({ success: false, message: 'Authentication error.' });
  }
}

module.exports = { apiKeyAuth };
