const express = require('express');
const bcrypt = require('bcryptjs');
const jwt = require('jsonwebtoken');
const { queryOne, execute } = require('../config/database');
const { authMiddleware, sessionVersion } = require('../middleware/auth');
const { loginLimiter } = require('../middleware/rateLimiter');
const config = require('../config/config');
const { safeJsonParse } = require('../utils/security');

const router = express.Router();
const ALLOWED_REFRESH_INTERVALS = new Set([0, 15, 30, 60]);

function sanitizePreferences(raw) {
  const parsed = safeJsonParse(raw, {});
  return {
    notifyCritical: parsed.notifyCritical !== false,
    refreshIntervalSec: ALLOWED_REFRESH_INTERVALS.has(Number(parsed.refreshIntervalSec))
      ? Number(parsed.refreshIntervalSec)
      : 30,
  };
}

// POST /api/auth/login
router.post('/login', loginLimiter, async (req, res) => {
  try {
    const { username, password } = req.body || {};
    if (typeof username !== 'string' || typeof password !== 'string' || !username.trim() || !password) {
      return res.status(400).json({ success: false, message: 'Username and password are required.' });
    }

    const user = await queryOne('SELECT * FROM users WHERE username = $1 AND is_active = 1', [username.trim()]);

    if (
      !user ||
      user.username !== config.OWNER_USERNAME ||
      user.role !== 'super_admin' ||
      !bcrypt.compareSync(password, user.password)
    ) {
      return res.status(401).json({ success: false, message: 'Invalid username or password.' });
    }

    const token = jwt.sign(
      { id: user.id, username: user.username, role: user.role, version: sessionVersion(user.password) },
      config.JWT_SECRET,
      { expiresIn: config.JWT_EXPIRES_IN }
    );

    execute('UPDATE users SET last_login = NOW() WHERE id = $1', [user.id]).catch(() => {});

    return res.json({
      success: true,
      message: 'Login successful',
      token,
      user: {
        id: user.id,
        username: user.username,
        email: user.email,
        role: user.role,
        preferences: sanitizePreferences(user.preferences),
      },
    });
  } catch (err) {
    console.error('[Auth] Login error:', err.message);
    return res.status(500).json({ success: false, message: 'Authentication temporarily unavailable.' });
  }
});

// GET /api/auth/me
router.get('/me', authMiddleware, async (req, res) => {
  try {
    const row = await queryOne('SELECT preferences FROM users WHERE id = $1', [req.user.id]);
    return res.json({
      success: true,
      user: {
        ...req.user,
        preferences: sanitizePreferences(row?.preferences),
      },
    });
  } catch {
    return res.json({ success: true, user: req.user });
  }
});

// PUT /api/auth/me
router.put('/me', authMiddleware, async (req, res) => {
  try {
    const rawEmail = req.body?.email;
    if (typeof rawEmail !== 'string' || (rawEmail.trim() && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(rawEmail.trim()))) {
      return res.status(400).json({ success: false, message: 'Enter a valid email address.' });
    }
    const email = rawEmail.trim().slice(0, 254) || null;
    await execute('UPDATE users SET email = $1 WHERE id = $2', [email, req.user.id]);
    return res.json({ success: true, user: { ...req.user, email }, message: 'Profile updated.' });
  } catch {
    return res.status(500).json({ success: false, message: 'Failed to update profile.' });
  }
});

// PUT /api/auth/password - Rotate owner password and issue fresh JWT (invalidating older sessions)
router.put('/password', authMiddleware, async (req, res) => {
  try {
    const { currentPassword, newPassword } = req.body || {};
    if (typeof currentPassword !== 'string' || typeof newPassword !== 'string' || !currentPassword || !newPassword) {
      return res.status(400).json({ success: false, message: 'Current password and new password are required.' });
    }
    if (newPassword.length < 12 || Buffer.byteLength(newPassword, 'utf8') > 72) {
      return res.status(400).json({ success: false, message: 'New password must be 12 characters to 72 UTF-8 bytes.' });
    }
    if (currentPassword === newPassword) {
      return res.status(400).json({ success: false, message: 'New password must be different from your current password.' });
    }

    const user = await queryOne('SELECT id, username, role, password FROM users WHERE id = $1 AND is_active = 1', [req.user.id]);
    if (!user || !bcrypt.compareSync(currentPassword, user.password)) {
      return res.status(401).json({ success: false, message: 'Current password is incorrect.' });
    }

    const newHash = bcrypt.hashSync(newPassword, 12);
    await execute('UPDATE users SET password = $1 WHERE id = $2', [newHash, user.id]);

    const token = jwt.sign(
      { id: user.id, username: user.username, role: user.role, version: sessionVersion(newHash) },
      config.JWT_SECRET,
      { expiresIn: config.JWT_EXPIRES_IN }
    );

    return res.json({
      success: true,
      message: 'Password updated. All previous sessions have been invalidated.',
      token,
    });
  } catch (err) {
    console.error('[Auth] Password rotation error:', err.message);
    return res.status(500).json({ success: false, message: 'Failed to update password.' });
  }
});

// PUT /api/auth/preferences
router.put('/preferences', authMiddleware, async (req, res) => {
  try {
    const { notifyCritical, refreshIntervalSec } = req.body || {};
    const nextPrefs = {
      notifyCritical: notifyCritical !== false,
      refreshIntervalSec: ALLOWED_REFRESH_INTERVALS.has(Number(refreshIntervalSec))
        ? Number(refreshIntervalSec)
        : 30,
    };

    await execute('UPDATE users SET preferences = $1 WHERE id = $2', [JSON.stringify(nextPrefs), req.user.id]);
    return res.json({
      success: true,
      preferences: nextPrefs,
      message: 'Workspace preferences saved.',
    });
  } catch (err) {
    console.error('[Auth] Preferences update error:', err.message);
    return res.status(500).json({ success: false, message: 'Failed to save preferences.' });
  }
});

// Owner-only installation: no account-management API is exposed.
router.all(['/users', '/users/:id'], authMiddleware, (req, res) => {
  res.status(403).json({ success: false, message: 'This console is restricted to its configured owner.' });
});

module.exports = router;
