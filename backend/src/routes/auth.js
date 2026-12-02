const express = require('express');
const bcrypt = require('bcryptjs');
const jwt = require('jsonwebtoken');
const { randomUUID: uuidv4 } = require('crypto');
const { query, queryOne, execute } = require('../config/database');
const { authMiddleware, superAdminOnly, sessionVersion } = require('../middleware/auth');
const { loginLimiter } = require('../middleware/rateLimiter');
const config = require('../config/config');

const router = express.Router();

// POST /api/auth/login
router.post('/login', loginLimiter, async (req, res) => {
  try {
    const { username, password } = req.body;
    if (typeof username !== 'string' || typeof password !== 'string' || !username || !password) {
      return res.status(400).json({ success: false, message: 'Username and password are required.' });
    }

    const user = await queryOne('SELECT * FROM users WHERE username = $1 AND is_active = 1', [username]);

    if (!user || user.username !== config.OWNER_USERNAME || user.role !== 'super_admin' || !bcrypt.compareSync(password, user.password)) {
      return res.status(401).json({ success: false, message: 'Invalid username or password.' });
    }

    const token = jwt.sign({ id: user.id, username: user.username, role: user.role, version: sessionVersion(user.password) }, config.JWT_SECRET, {
      expiresIn: config.JWT_EXPIRES_IN
    });

    execute('UPDATE users SET last_login = NOW() WHERE id = $1', [user.id]).catch(() => {});

    return res.json({
      success: true,
      message: 'Login successful',
      token,
      user: { id: user.id, username: user.username, email: user.email, role: user.role }
    });
  } catch (err) {
    console.error('[Auth] Login error:', err);
    return res.status(500).json({ success: false, message: 'Authentication temporarily unavailable.' });
  }
});

// GET /api/auth/me
router.get('/me', authMiddleware, (req, res) => {
  res.json({ success: true, user: req.user });
});

// PUT /api/auth/me - Members may update their own contact email, never their role.
router.put('/me', authMiddleware, async (req, res) => {
  try {
    if (typeof req.body.email !== 'string' || (req.body.email.trim() && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(req.body.email.trim()))) {
      return res.status(400).json({ success: false, message: 'Enter a valid email address.' });
    }
    const email = req.body.email.trim().slice(0, 254) || null;
    await execute('UPDATE users SET email = $1 WHERE id = $2', [email, req.user.id]);
    return res.json({ success: true, user: { ...req.user, email }, message: 'Profile updated.' });
  } catch {
    return res.status(500).json({ success: false, message: 'Failed to update profile.' });
  }
});

// Owner-only installation: no account-management API is exposed.
router.all(['/users', '/users/:id'], authMiddleware, (req, res) => {
  res.status(403).json({ success: false, message: 'This console is restricted to its configured owner.' });
});
module.exports = router;
