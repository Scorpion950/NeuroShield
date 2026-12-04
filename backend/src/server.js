require('dotenv').config({ path: require('path').join(__dirname, '../.env') });
const express = require('express');
const cors = require('cors');
const path = require('path');
const { getPool, initializeDatabase, queryOne } = require('./config/database');
const { addSseClient, removeSseClient, closeAllSseClients } = require('./services/threatDetection');
const config = require('./config/config');
const { authMiddleware } = require('./middleware/auth');
const { apiLimiter, ingestLimiter } = require('./middleware/rateLimiter');

// Routes
const authRoutes = require('./routes/auth');
const alertsRoutes = require('./routes/alerts');
const applicationsRoutes = require('./routes/applications');
const apiKeysRoutes = require('./routes/apikeys');
const insightsRoutes = require('./routes/insights');
const dashboardRoutes = require('./routes/dashboard');
const ingestRoutes = require('./routes/ingest');
const incidentsRoutes = require('./routes/incidents');
const blockedIpsRoutes = require('./routes/blockedIps');
const minibankRoutes = require('./routes/minibank');

const app = express();

app.disable('x-powered-by');
if (process.env.VERCEL || process.env.VERCEL_ENV) {
  app.set('trust proxy', 1);
} else if (process.env.TRUST_PROXY === '1') {
  app.set('trust proxy', 'loopback, linklocal, uniquelocal');
}

const allowedOrigins = [
  'http://localhost:5173',
  'http://localhost:3000',
  'http://localhost:5001',
  ...(process.env.FRONTEND_URL ? [process.env.FRONTEND_URL] : []),
];

app.use(cors({ origin: allowedOrigins, credentials: true }));
app.use(express.json({ limit: '2mb' }));
app.use(express.urlencoded({ extended: true, limit: '2mb' }));

// Defensive HTTP security headers
app.use((req, res, next) => {
  res.setHeader('X-Content-Type-Options', 'nosniff');
  res.setHeader('X-Frame-Options', 'DENY');
  res.setHeader('Referrer-Policy', 'strict-origin-when-cross-origin');
  res.setHeader('Permissions-Policy', 'camera=(), microphone=(), geolocation=()');
  res.setHeader('X-DNS-Prefetch-Control', 'off');
  next();
});

// Request logging (dev only)
if (process.env.NODE_ENV !== 'production') {
  app.use((req, res, next) => {
    console.log(`[${new Date().toISOString()}] ${req.method} ${req.path}`);
    next();
  });
}

// Single readiness promise per process; fail closed and retry on later requests
let readiness;
function ready() {
  if (!readiness) {
    readiness = initializeDatabase().catch((err) => {
      readiness = null;
      throw err;
    });
  }
  return readiness;
}

async function handleHealthCheck(req, res) {
  try {
    await ready();
    await queryOne('SELECT 1 AS ok');
    return res.json({
      status: 'operational',
      database: 'connected',
      platform: 'NeuroShield',
      version: '3.0.0',
      timestamp: new Date().toISOString(),
    });
  } catch {
    return res.status(503).json({
      status: 'degraded',
      database: 'unavailable',
      platform: 'NeuroShield',
      version: '3.0.0',
      timestamp: new Date().toISOString(),
    });
  }
}

app.get('/health', handleHealthCheck);
app.get('/api/health', handleHealthCheck);

// Ensure dynamic API telemetry responses are never cached by browsers or proxies
app.use('/api', async (req, res, next) => {
  res.setHeader('Cache-Control', 'no-store, no-cache, must-revalidate, proxy-revalidate');
  res.setHeader('Pragma', 'no-cache');
  if (req.path === '/health') return next();
  try {
    await ready();
    return next();
  } catch (err) {
    console.error('[DB] Initialization failed:', err.message);
    return res.status(503).json({ success: false, message: 'Database unavailable. Check server configuration.' });
  }
});

// General API rate limit (excludes high-throughput ingestion and long-lived SSE stream)
app.use('/api', (req, res, next) => {
  if (req.path.startsWith('/ingest') || req.path === '/events/stream' || req.path === '/health') {
    return next();
  }
  return apiLimiter(req, res, next);
});

// API Routes
app.use('/api/auth', authRoutes);
app.use('/api/alerts', alertsRoutes);
app.use('/api/applications', applicationsRoutes);
app.use('/api/apikeys', apiKeysRoutes);
app.use('/api/insights', insightsRoutes);
app.use('/api/assistant', require('./routes/assistant'));
app.use('/api/dashboard', dashboardRoutes);
app.use('/api/ingest', ingestLimiter, ingestRoutes);
app.use('/api/incidents', incidentsRoutes);
app.use('/api/blocked-ips', blockedIpsRoutes);
app.use('/api/minibank', authMiddleware, minibankRoutes);

// SSE endpoint for real-time alert delivery
app.get('/api/events/stream', authMiddleware, (req, res) => {
  res.setHeader('Content-Type', 'text/event-stream');
  res.setHeader('Cache-Control', 'no-cache');
  res.setHeader('Connection', 'keep-alive');
  res.setHeader('X-Accel-Buffering', 'no');
  res.flushHeaders();

  res.write(
    `data: ${JSON.stringify({
      type: 'connected',
      data: { message: 'Connected to NeuroShield Live Feed', timestamp: new Date().toISOString() },
    })}\n\n`
  );

  addSseClient(res);

  const heartbeat = setInterval(() => {
    try {
      res.write(': heartbeat\n\n');
    } catch {
      clearInterval(heartbeat);
      removeSseClient(res);
    }
  }, 25000);

  req.on('close', () => {
    clearInterval(heartbeat);
    removeSseClient(res);
    if (!res.writableEnded) {
      res.end();
    }
  });
});

app.use('/api', (req, res) => {
  res.status(404).json({ success: false, message: 'API route not found.' });
});

// Serve frontend in production
if (process.env.NODE_ENV === 'production') {
  const frontendDist = path.join(__dirname, '../../frontend/dist');
  app.use(express.static(frontendDist));
  app.get('*', (req, res) => {
    res.sendFile(path.join(frontendDist, 'index.html'));
  });
}

// 404 handler
app.use((req, res) => {
  res.status(404).json({ success: false, message: `Route ${req.path} not found.` });
});

// Centralized error handler (never leaks stack traces or secrets)
app.use((err, req, res, next) => {
  if (err?.type === 'entity.parse.failed') {
    return res.status(400).json({ success: false, message: 'Malformed JSON request body.' });
  }
  console.error('[Server] Error:', err?.message || err);
  return res.status(500).json({ success: false, message: 'Internal server error.' });
});

const PORT = config.PORT || 5000;

if (process.env.VERCEL) {
  module.exports = app;
} else {
  let server;
  ready()
    .then(() => {
      server = app.listen(PORT, () => {
        console.log(`\nNeuroShield Platform running on port ${PORT}`);
        console.log(`SSE live feed at http://localhost:${PORT}/api/events/stream`);
        console.log(`API available at http://localhost:${PORT}/api\n`);
      });
    })
    .catch((err) => {
      console.error('\n[Server] Database initialization failed:', err.message);
      server = app.listen(PORT, () => {
        console.log(`NeuroShield running on port ${PORT} (database unavailable; API calls will return 503)`);
      });
    });

  const shutdown = (signal) => {
    console.log(`[Server] Received ${signal}, shutting down gracefully...`);
    closeAllSseClients();
    if (server) {
      server.close(() => {
        getPool().end().finally(() => process.exit(0));
      });
      setTimeout(() => process.exit(1), 5000).unref();
    } else {
      getPool().end().finally(() => process.exit(0));
    }
  };

  process.once('SIGTERM', () => shutdown('SIGTERM'));
  process.once('SIGINT', () => shutdown('SIGINT'));

  module.exports = app;
}
