const jwt = require('jsonwebtoken');
const { createHash } = require('crypto');
const sessionVersion = passwordHash => createHash('sha256').update(passwordHash).digest('hex');
const { queryOne } = require('../config/database');
const config = require('../config/config');

async function authMiddleware(req, res, next) {
  try {
    const authHeader = req.headers.authorization;
    if (!authHeader || !authHeader.startsWith('Bearer ')) {
      return res.status(401).json({ success: false, message: 'Access denied. No token provided.' });
    }
    const token = authHeader.split(' ')[1];
    const decoded = jwt.verify(token, config.JWT_SECRET);
    const user = await queryOne('SELECT id, username, email, role, is_active, password FROM users WHERE id = $1', [decoded.id]);
    if (!user || !user.is_active || user.username !== config.OWNER_USERNAME || user.role !== 'super_admin' || decoded.version !== sessionVersion(user.password)) {
      return res.status(401).json({ success: false, message: 'Invalid or expired session.' });
    }
    const { password, ...safeUser } = user;
    req.user = safeUser;
    next();
  } catch (err) {
    return res.status(401).json({ success: false, message: 'Invalid or expired token.' });
  }
}

function superAdminOnly(req, res, next) {
  if (req.user && req.user.role === 'super_admin') return next();
  return res.status(403).json({ success: false, message: 'Super admin access required.' });
}

module.exports = { authMiddleware, superAdminOnly, sessionVersion };
