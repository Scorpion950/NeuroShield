const express = require('express');
const { sendLog } = require('../services/logForwarder');
const { extractClientIp } = require('../utils/ip');
const router = express.Router();

// GET /api/balance
router.get('/balance', (req, res) => {
  const clientIpInfo = extractClientIp(req);
  const ip = clientIpInfo.ip;
  const { account } = req.query;

  if (account && /('|"|;|--|UNION|SELECT|DROP|OR\s+1=1)/i.test(account)) {
    sendLog({
      level: 'error',
      message: `SQL injection attempt detected in /api/balance from IP ${ip || 'unknown'}`,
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
    });
    return res.status(400).json({ success: false, message: 'Invalid account parameter.' });
  }

  res.json({ success: true, balance: 15000, account: account || 'ACC-001', currency: 'USD' });
});

// POST /api/transfer
router.post('/transfer', (req, res) => {
  const { from, to, amount, memo } = req.body || {};
  const clientIpInfo = extractClientIp(req);
  const ip = clientIpInfo.ip;

  const payloadStr = JSON.stringify({ from, to, amount, memo });
  if (/('|"|;|--|UNION|SELECT|DROP|INSERT|DELETE|UPDATE)/i.test(payloadStr)) {
    sendLog({
      level: 'error',
      message: `SQL injection attempt in transfer endpoint from IP ${ip || 'unknown'}`,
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
    });
    return res.status(400).json({ success: false, message: 'Invalid transfer data.' });
  }

  res.json({ success: true, transactionId: 'TXN-' + Date.now(), amount, status: 'completed' });
});

// GET /api/transactions
router.get('/transactions', (req, res) => {
  res.json({
    success: true,
    transactions: [
      { id: 'TXN-001', type: 'credit', amount: 5000, date: new Date().toISOString() },
      { id: 'TXN-002', type: 'debit', amount: 200, date: new Date().toISOString() },
    ],
  });
});

module.exports = router;
