const express = require('express');
const { ingestLog } = require('../services/threatDetection');
const { extractClientIp } = require('../utils/security');
const router = express.Router();

// MiniBank isolated demo user database
const USERS = {
  'john.doe': { password: 'password123', role: 'user', balance: 15000, account: 'ACC-001' },
  'jane.smith': { password: 'securepass', role: 'user', balance: 8500, account: 'ACC-002' },
  'admin': { password: 'admin@minibank', role: 'admin', balance: 0, account: 'ACC-ADMIN' },
  'bob.wilson': { password: 'bob1234', role: 'user', balance: 22000, account: 'ACC-003' },
};

const MINIBANK_APP = { id: 'app-minibank-001', name: 'MiniBank' };

// RFC 5737 documentation/test-net ranges strictly for synthetic simulation scenarios
const SIMULATED_ATTACK_IPS = [
  '198.51.100.14',
  '198.51.100.42',
  '198.51.100.77',
  '203.0.113.19',
  '203.0.113.53',
  '203.0.113.88',
  '203.0.113.124',
  '192.0.2.31',
  '192.0.2.64',
  '192.0.2.98',
];

const ATTACK_USERNAMES = ['admin', 'root', 'administrator', 'john.doe', 'jane.smith', 'system', 'sa', 'postgres'];
const SQL_PAYLOADS = [
  "' OR 1=1 --",
  "'; DROP TABLE users; --",
  "' UNION SELECT username, password FROM users --",
  "admin'--",
  "1; EXEC xp_cmdshell('whoami')--",
];

function randomFrom(arr) {
  return arr[Math.floor(Math.random() * arr.length)];
}
function randomSimIp() {
  return randomFrom(SIMULATED_ATTACK_IPS);
}
function delay(ms) {
  return new Promise((r) => setTimeout(r, ms));
}

// ─── AUTH ───────────────────────────────────────────────────────────────
// POST /api/minibank/auth/login
router.post('/auth/login', async (req, res) => {
  const { username, password } = req.body || {};
  const clientIpInfo = extractClientIp(req);
  const ip = clientIpInfo.ip;
  const userAgent = req.headers['user-agent'] || '';

  if (!username || !password) {
    return res.status(400).json({ success: false, message: 'Username and password required.' });
  }

  const user = USERS[username];
  if (!user || user.password !== password) {
    await ingestLog(
      {
        level: 'warn',
        message: `Failed login attempt for user "${username}"`,
        ip_address: ip,
        username,
        endpoint: '/auth/login',
        method: 'POST',
        status_code: 401,
        payload: { username },
        metadata: {
          user_agent: userAgent,
          is_simulated: false,
          ip_source: clientIpInfo.ip ? clientIpInfo.source : 'unknown',
        },
      },
      MINIBANK_APP
    );
    return res.status(401).json({ success: false, message: 'Invalid credentials.' });
  }

  const token = Buffer.from(`${username}:${Date.now()}`).toString('base64');
  await ingestLog(
    {
      level: 'info',
      message: `Successful login for user "${username}"`,
      ip_address: ip,
      username,
      endpoint: '/auth/login',
      method: 'POST',
      status_code: 200,
      metadata: {
        user_agent: userAgent,
        role: user.role,
        is_simulated: false,
        ip_source: clientIpInfo.ip ? clientIpInfo.source : 'unknown',
      },
    },
    MINIBANK_APP
  );

  return res.json({
    success: true,
    message: 'Login successful',
    token,
    user: { username, role: user.role, account: user.account, balance: user.balance },
  });
});

// POST /api/minibank/auth/logout
router.post('/auth/logout', (req, res) => {
  res.json({ success: true, message: 'Logged out successfully.' });
});

// ─── BANKING API ─────────────────────────────────────────────────────────
// GET /api/minibank/balance
router.get('/balance', (req, res) => {
  const { account } = req.query;
  const clientIpInfo = extractClientIp(req);
  const ip = clientIpInfo.ip;

  if (account && /('|"|;|--|UNION|SELECT|DROP|OR\s+1=1)/i.test(account)) {
    ingestLog(
      {
        level: 'error',
        message: `SQL injection attempt in /balance from IP ${ip || 'unknown'}`,
        ip_address: ip,
        username: req.headers['x-user'] || 'anonymous',
        endpoint: '/api/balance',
        method: 'GET',
        status_code: 400,
        payload: { account },
        metadata: {
          injection_detected: true,
          is_simulated: false,
          ip_source: ip ? clientIpInfo.source : 'unknown',
        },
      },
      MINIBANK_APP
    ).catch(() => {});
    return res.status(400).json({ success: false, message: 'Invalid account parameter.' });
  }

  res.json({ success: true, balance: 15000, account: account || 'ACC-001', currency: 'USD' });
});

// POST /api/minibank/transfer
router.post('/transfer', (req, res) => {
  const { from, to, amount, memo } = req.body || {};
  const clientIpInfo = extractClientIp(req);
  const ip = clientIpInfo.ip;
  const payloadStr = JSON.stringify({ from, to, amount, memo });

  if (/('|"|;|--|UNION|SELECT|DROP|INSERT|DELETE|UPDATE)/i.test(payloadStr)) {
    ingestLog(
      {
        level: 'error',
        message: `SQL injection in transfer endpoint from IP ${ip || 'unknown'}`,
        ip_address: ip,
        username: req.headers['x-user'] || 'anonymous',
        endpoint: '/api/transfer',
        method: 'POST',
        status_code: 400,
        payload: req.body,
        metadata: {
          sql_injection: true,
          is_simulated: false,
          ip_source: ip ? clientIpInfo.source : 'unknown',
        },
      },
      MINIBANK_APP
    ).catch(() => {});
    return res.status(400).json({ success: false, message: 'Invalid transfer data.' });
  }

  res.json({ success: true, transactionId: 'TXN-' + Date.now(), amount, status: 'completed' });
});

// GET /api/minibank/transactions
router.get('/transactions', (req, res) => {
  res.json({
    success: true,
    transactions: [
      { id: 'TXN-001', type: 'credit', amount: 5000, description: 'Salary', date: new Date(Date.now() - 86400000).toISOString() },
      { id: 'TXN-002', type: 'debit', amount: 200, description: 'Utility Bill', date: new Date(Date.now() - 3600000).toISOString() },
      { id: 'TXN-003', type: 'credit', amount: 1500, description: 'Freelance', date: new Date().toISOString() },
    ],
  });
});

// ─── SYNTHETIC ATTACK SIMULATIONS ───────────────────────────────────────────
// POST /api/minibank/simulate/brute-force
router.post('/simulate/brute-force', async (req, res) => {
  const { attempts = 10, username = 'admin', interval_ms = 200 } = req.body || {};
  const ip = randomSimIp();
  const count = Math.min(Math.max(1, parseInt(attempts, 10) || 10), 50);

  res.json({ success: true, message: `Starting brute force: ${count} attempts on "${username}"`, ip, is_simulated: true });

  (async () => {
    for (let i = 0; i < count; i++) {
      await ingestLog(
        {
          level: 'warn',
          message: `Failed login attempt ${i + 1}/${count} for "${username}"`,
          ip_address: ip,
          username,
          endpoint: '/auth/login',
          method: 'POST',
          status_code: 401,
          payload: { username, password: `attempt_${i + 1}` },
          metadata: { attempt_number: i + 1, attack_type: 'brute_force', is_simulated: true, ip_source: 'simulated_scenario' },
        },
        MINIBANK_APP
      );
      await delay(parseInt(interval_ms, 10) || 200);
    }
  })();
});

// POST /api/minibank/simulate/sql-injection
router.post('/simulate/sql-injection', async (req, res) => {
  const { target_endpoint = '/api/balance', count = 5 } = req.body || {};
  const ip = randomSimIp();
  const attackCount = Math.min(Math.max(1, parseInt(count, 10) || 5), 20);

  res.json({ success: true, message: `Simulating ${attackCount} SQL injection attempts on ${target_endpoint}`, ip, is_simulated: true });

  (async () => {
    for (let i = 0; i < attackCount; i++) {
      const payload = SQL_PAYLOADS[i % SQL_PAYLOADS.length];
      await ingestLog(
        {
          level: 'error',
          message: `SQL injection payload in request to ${target_endpoint}`,
          ip_address: ip,
          username: randomFrom(ATTACK_USERNAMES),
          endpoint: target_endpoint,
          method: 'POST',
          status_code: 400,
          payload: { account: payload },
          metadata: { attack_type: 'sql_injection', payload_preview: payload.substring(0, 50), is_simulated: true, ip_source: 'simulated_scenario' },
        },
        MINIBANK_APP
      );
      await delay(300);
    }
  })();
});

// POST /api/minibank/simulate/suspicious-login
router.post('/simulate/suspicious-login', async (req, res) => {
  const { username = 'john.doe', country = 'RU', count = 3 } = req.body || {};
  const ip = randomSimIp();
  const loginCount = Math.min(Math.max(1, parseInt(count, 10) || 3), 10);

  res.json({ success: true, message: `Simulating ${loginCount} suspicious logins for "${username}" from ${country}`, ip, is_simulated: true });

  (async () => {
    for (let i = 0; i < loginCount; i++) {
      await ingestLog(
        {
          level: 'warn',
          message: `Suspicious login for "${username}" from ${country}`,
          ip_address: ip,
          username,
          endpoint: '/auth/login',
          method: 'POST',
          status_code: 200,
          metadata: { country, new_device: true, new_location: true, vpn: Math.random() > 0.5, tor: Math.random() > 0.8, is_simulated: true, ip_source: 'simulated_scenario' },
        },
        MINIBANK_APP
      );
      await delay(500);
    }
  })();
});

// POST /api/minibank/simulate/api-abuse
router.post('/simulate/api-abuse', async (req, res) => {
  const { requests = 60, endpoint = '/api/transactions' } = req.body || {};
  const ip = randomSimIp();
  const reqCount = Math.min(Math.max(1, parseInt(requests, 10) || 60), 200);

  res.json({ success: true, message: `Simulating API abuse: ${reqCount} requests to ${endpoint}`, ip, is_simulated: true });

  (async () => {
    for (let i = 0; i < reqCount; i++) {
      await ingestLog(
        {
          level: 'info',
          message: `API request ${i + 1}/${reqCount} to ${endpoint}`,
          ip_address: ip,
          username: 'bot_user',
          endpoint,
          method: 'GET',
          status_code: 200,
          metadata: { request_index: i + 1, automated: true, is_simulated: true, ip_source: 'simulated_scenario' },
        },
        MINIBANK_APP
      );
      await delay(50);
    }
  })();
});

// POST /api/minibank/simulate/unauthorized-admin
router.post('/simulate/unauthorized-admin', async (req, res) => {
  const { username = 'john.doe', count = 5 } = req.body || {};
  const ip = randomSimIp();
  const adminPaths = ['/admin/dashboard', '/admin/users', '/admin/settings', '/admin/logs', '/management/panel'];
  const attemptCount = Math.min(Math.max(1, parseInt(count, 10) || 5), 15);

  res.json({ success: true, message: `Simulating ${attemptCount} unauthorized admin access attempts for "${username}"`, ip, is_simulated: true });

  (async () => {
    for (let i = 0; i < attemptCount; i++) {
      const adminPath = adminPaths[i % adminPaths.length];
      await ingestLog(
        {
          level: 'error',
          message: `Unauthorized admin access attempt to "${adminPath}" by "${username}"`,
          ip_address: ip,
          username,
          endpoint: adminPath,
          method: 'GET',
          status_code: 403,
          metadata: { access_denied: true, is_simulated: true, ip_source: 'simulated_scenario' },
        },
        MINIBANK_APP
      );
      await delay(400);
    }
  })();
});

// POST /api/minibank/simulate/privilege-escalation
router.post('/simulate/privilege-escalation', async (req, res) => {
  const { username = 'bob.wilson' } = req.body || {};
  const ip = randomSimIp();

  res.json({ success: true, message: `Simulating privilege escalation by "${username}"`, ip, is_simulated: true });

  (async () => {
    const escalationPayloads = [
      { role: 'admin', isAdmin: true, username },
      { user_type: 'admin', escalate: true, grant_admin: 1 },
      { sudo: true, promote: 'superadmin', role: 'superadmin' },
      { change_role: 'admin', admin: '1', privilege: 'escalate' },
    ];
    for (const payload of escalationPayloads) {
      await ingestLog(
        {
          level: 'critical',
          message: `Privilege escalation attempt by "${username}"`,
          ip_address: ip,
          username,
          endpoint: '/api/users/profile',
          method: 'PUT',
          status_code: 403,
          payload,
          metadata: { privilege_escalation: true, target_role: 'admin', is_simulated: true, ip_source: 'simulated_scenario' },
        },
        MINIBANK_APP
      );
      await delay(300);
    }
  })();
});

// POST /api/minibank/simulate/abnormal-behavior
router.post('/simulate/abnormal-behavior', async (req, res) => {
  const { username = 'jane.smith', requests = 40 } = req.body || {};
  const ips = [randomSimIp(), randomSimIp(), randomSimIp()];
  const endpoints = ['/api/balance', '/api/transactions', '/api/transfer', '/admin', '/api/accounts', '/api/loans'];
  const reqCount = Math.min(Math.max(1, parseInt(requests, 10) || 40), 60);

  res.json({ success: true, message: `Simulating abnormal behavior for "${username}": ${reqCount} requests from multiple IPs`, ips, is_simulated: true });

  (async () => {
    for (let i = 0; i < reqCount; i++) {
      await ingestLog(
        {
          level: 'info',
          message: `Abnormal access: "${username}" accessing multiple endpoints`,
          ip_address: ips[i % ips.length],
          username,
          endpoint: endpoints[i % endpoints.length],
          method: i % 3 === 0 ? 'POST' : 'GET',
          status_code: 200,
          metadata: { after_hours: true, multiple_locations: true, automated_pattern: true, is_simulated: true, ip_source: 'simulated_scenario' },
        },
        MINIBANK_APP
      );
      await delay(100);
    }
  })();
});

// POST /api/minibank/simulate/all
router.post('/simulate/all', async (req, res) => {
  res.json({ success: true, message: 'Starting comprehensive attack simulation — all scenarios running sequentially', is_simulated: true });
  (async () => {
    const ip = randomSimIp();
    for (let i = 0; i < 8; i++) {
      await ingestLog(
        {
          level: 'warn',
          message: `Brute force attempt ${i + 1}`,
          ip_address: ip,
          username: 'admin',
          endpoint: '/auth/login',
          method: 'POST',
          status_code: 401,
          payload: { username: 'admin' },
          metadata: { is_simulated: true, ip_source: 'simulated_scenario' },
        },
        MINIBANK_APP
      );
      await delay(150);
    }
    await delay(1000);
    for (let i = 0; i < 3; i++) {
      await ingestLog(
        {
          level: 'error',
          message: 'SQL injection attempt',
          ip_address: randomSimIp(),
          username: 'anonymous',
          endpoint: '/api/balance',
          method: 'GET',
          status_code: 400,
          payload: { account: SQL_PAYLOADS[i] },
          metadata: { is_simulated: true, ip_source: 'simulated_scenario' },
        },
        MINIBANK_APP
      );
      await delay(300);
    }
    await delay(1000);
    await ingestLog(
      {
        level: 'critical',
        message: 'Privilege escalation by bob.wilson',
        ip_address: randomSimIp(),
        username: 'bob.wilson',
        endpoint: '/api/users/profile',
        method: 'PUT',
        status_code: 403,
        payload: { role: 'admin', isAdmin: true },
        metadata: { is_simulated: true, ip_source: 'simulated_scenario' },
      },
      MINIBANK_APP
    );
    await delay(1000);
    await ingestLog(
      {
        level: 'warn',
        message: 'Suspicious login from CN',
        ip_address: randomSimIp(),
        username: 'john.doe',
        endpoint: '/auth/login',
        method: 'POST',
        status_code: 200,
        metadata: { country: 'CN', new_device: true, tor: true, is_simulated: true, ip_source: 'simulated_scenario' },
      },
      MINIBANK_APP
    );
  })();
});

module.exports = router;
