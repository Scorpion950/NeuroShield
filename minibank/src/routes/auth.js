const express = require('express');
const { sendLog } = require('../services/logForwarder');
const { extractClientIp } = require('../utils/ip');
const router = express.Router();

const USERS = {
  'john.doe': { password: 'password123', role: 'user', balance: 15000, account: 'ACC-001' },
  'jane.smith': { password: 'securepass', role: 'user', balance: 8500, account: 'ACC-002' },
  'admin': { password: 'admin@minibank', role: 'admin', balance: 0, account: 'ACC-ADMIN' },
  'bob.wilson': { password: 'bob1234', role: 'user', balance: 22000, account: 'ACC-003' },
};

// POST /auth/login
router.post('/login', async (req, res) => {
  const { username, password } = req.body || {};
  const clientIpInfo = extractClientIp(req);
  const ip = clientIpInfo.ip;
  const userAgent = req.headers['user-agent'] || '';

  if (!username || !password) {
    return res.status(400).json({ success: false, message: 'Username and password required.' });
  }

  const user = USERS[username];
  if (!user || user.password !== password) {
    await sendLog({
      level: 'warn',
      message: `Failed login attempt for user "${username}" from IP ${ip || 'unknown'}`,
      ip_address: ip,
      username,
      endpoint: '/auth/login',
      method: 'POST',
      status_code: 401,
      payload: { username },
      metadata: {
        user_agent: userAgent,
        is_simulated: false,
        ip_source: ip ? clientIpInfo.source : 'unknown',
      },
    });
    return res.status(401).json({ success: false, message: 'Invalid credentials.' });
  }

  const token = Buffer.from(`${username}:${Date.now()}`).toString('base64');
  await sendLog({
    level: 'info',
    message: `Successful login for user "${username}" from IP ${ip || 'unknown'}`,
    ip_address: ip,
    username,
    endpoint: '/auth/login',
    method: 'POST',
    status_code: 200,
    metadata: {
      user_agent: userAgent,
      role: user.role,
      is_simulated: false,
      ip_source: ip ? clientIpInfo.source : 'unknown',
    },
  });

  return res.json({
    success: true,
    message: 'Login successful',
    token,
    user: { username, role: user.role, account: user.account },
  });
});

// POST /auth/logout
router.post('/logout', (req, res) => {
  res.json({ success: true, message: 'Logged out successfully.' });
});

module.exports = router;
