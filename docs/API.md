# NeuroShield API Reference

Complete HTTP and Server-Sent Events (SSE) reference derived directly from `backend/src/server.js`, `backend/src/routes/*.js`, and `minibank/src/routes/*.js`.

In local development (`npm run dev`), the Express API listens on `http://localhost:5000` and Vite proxies `/api/*` from `http://localhost:5173`. In production on Vercel, `vercel.json` rewrites `/api/(.*)` to `/api/index.js`.

## Authentication Modes

| Mode | Header | Scope |
| --- | --- | --- |
| Public | None | `GET /health`, `GET /api/health`, `POST /api/auth/login` |
| Owner JWT (`authMiddleware`) | `Authorization: Bearer <jwt>` | Console routes; requires active `super_admin` owner matching `ADMIN_USERNAME` and current `sessionVersion` |
| Application API Key (`apiKeyAuth`) | `X-API-Key: ns-...` | Ingestion endpoints; validates SHA-256 `key_hash`, expiration, `permissions = 'ingest'`, and active parent application |
| Owner JWT or API Key (`ownerOrApiKeyAuth`) | Either `X-API-Key` or `Authorization` | `GET /api/blocked-ips/check/:ip` |

Global rate limiting applies to `/api/*` (`400` requests / 15 min) excluding `/api/health`, `/api/events/stream`, and `/api/ingest/*` (which enforces `ingestLimiter`: `300` requests / 1 min). `POST /api/auth/login` enforces `loginLimiter` (`10` failed attempts / 15 min).

All `/api/*` responses include `Cache-Control: no-store, no-cache, must-revalidate, proxy-revalidate`.

---

## Health

| Method | Path | Auth | Description |
| --- | --- | --- | --- |
| `GET` | `/health` | Public | Verifies database initialization and executes `SELECT 1 AS ok`. Returns `200` (`status: "operational"`) or `503` (`status: "degraded"`). |
| `GET` | `/api/health` | Public | API-prefixed health check identical to `/health` (used in Vercel deployments where `/api/*` rewrites to serverless). |

---

## Authentication and Workspace Settings

Mounted at `/api/auth` (`backend/src/routes/auth.js`):

| Method | Path | Auth | Description |
| --- | --- | --- | --- |
| `POST` | `/api/auth/login` | Public (`loginLimiter`) | Authenticates `ADMIN_USERNAME` via bcrypt, issues signed JWT containing `version = sha256(passwordHash)`. |
| `GET` | `/api/auth/me` | Owner JWT | Returns current owner user metadata and sanitized preferences. |
| `PUT` | `/api/auth/me` | Owner JWT | Updates optional owner contact `email` (`<= 254` chars). |
| `PUT` | `/api/auth/password` | Owner JWT | Validates `currentPassword`, enforces `newPassword` (`12` chars to `72` UTF-8 bytes, different from current), updates bcrypt hash (cost 12), invalidates prior JWTs, and returns a new token. |
| `PUT` | `/api/auth/preferences` | Owner JWT | Persists `notifyCritical` (boolean) and `refreshIntervalSec` (`0`, `15`, `30`, or `60`) to `users.preferences`. |
| `ALL` | `/api/auth/users`, `/api/auth/users/:id` | Owner JWT | Always returns `403` (multi-user management is disabled in owner-only mode). |

---

## Applications

Mounted at `/api/applications` (`backend/src/routes/applications.js`):

| Method | Path | Auth | Description |
| --- | --- | --- | --- |
| `GET` | `/api/applications` | Owner JWT | Lists registered applications along with masked `api_keys` and up to `5` `recent_alerts` per app. |
| `GET` | `/api/applications/:id` | Owner JWT | Returns one application, its masked keys, and its `20` most recent alerts. |
| `POST` | `/api/applications` | Owner JWT | Registers an application (`name`, optional `description`, `url`, `type` in `web\|api\|mobile\|banking\|ecommerce\|saas\|other`) and transactionally creates an initial `ns-...` key returned once in plaintext (`201`). |
| `PUT` | `/api/applications/:id` | Owner JWT | Updates application fields (`name`, `description`, `url`, `type`, `status`). Setting `status: "inactive"` deactivates all keys for that application; built-in MiniBank (`is_internal = 1`) cannot be deactivated (`403`). |
| `DELETE` | `/api/applications/:id` | Owner JWT | Deactivates associated keys and deletes the application (blocked with `403` for `app-minibank-001`). |

---

## API Keys

Mounted at `/api/apikeys` (`backend/src/routes/apikeys.js`):

| Method | Path | Auth | Description |
| --- | --- | --- | --- |
| `GET` | `/api/apikeys` | Owner JWT | Lists all key metadata and `masked_key` (`prefix + •••••••••••••• + last4`), never plaintext values. |
| `POST` | `/api/apikeys` | Owner JWT | Generates a new scoped `ingest` key (`name`, `application_id`, optional future `expires_at`), storing only SHA-256 `key_hash` and returning plaintext `key_value` once (`201`). |
| `POST` | `/api/apikeys/:id/rotate` | Owner JWT | Atomically revokes the existing key and creates a new SHA-256 hashed key for the same active application, returning plaintext `key_value` once (`201`). Blocked (`403`) for `key-minibank-001`. |
| `PATCH` | `/api/apikeys/:id/revoke` | Owner JWT | Marks a key inactive (`is_active = 0`). |
| `PATCH` | `/api/apikeys/:id/activate` | Owner JWT | Re-enables a non-expired key belonging to an active application and owned by the current user (`403`/`404` otherwise; blocked for `key-minibank-001`). |
| `DELETE` | `/api/apikeys/:id` | Owner JWT | Permanently deletes a key record (blocked with `403` for `key-minibank-001`). |

---

## Event Ingestion

Mounted at `/api/ingest` (`backend/src/routes/ingest.js`) with `ingestLimiter` (`300` req / 1 min):

| Method | Path | Auth | Description |
| --- | --- | --- | --- |
| `GET` | `/api/ingest/verify` | Application API Key | Verifies the `X-API-Key` header without storing a log entry or generating alerts. |
| `POST` | `/api/ingest/log` | Application API Key | Ingests a structured log entry, runs all 8 rule detectors, persists alerts, generates deterministic explanations, and broadcasts SSE events. |
| `POST` | `/api/ingest/batch` | Application API Key | Accepts `{ logs: [...] }` (`1` to `100` entries), validates each entry, and processes sequentially. |
| `POST` | `/api/ingest/event` | Application API Key | Directly records a pre-classified security alert (`event_type`, `title`, `severity` in `critical\|high\|medium\|low`, optional `description`, `ip_address`, `username`, `endpoint`, `metadata`) and broadcasts it over SSE (`201`). |

### Verify Request & Response

```bash
curl -i "http://localhost:5000/api/ingest/verify" \
  -H "X-API-Key: ns-example-placeholder-key"
```

```json
{
  "success": true,
  "application": {
    "id": "app-checkout-002",
    "name": "Checkout Service"
  },
  "verified_at": "2026-12-03T06:00:00.000Z"
}
```

### Log Ingestion Request & Response

```bash
curl -X POST "http://localhost:5000/api/ingest/log" \
  -H "X-API-Key: ns-example-placeholder-key" \
  -H "Content-Type: application/json" \
  -d '{
    "level": "warn",
    "message": "Failed sign-in attempt for service account",
    "ip_address": "198.51.100.24",
    "username": "test.operator",
    "endpoint": "/auth/login",
    "method": "POST",
    "status_code": 401
  }'
```

**Log Schema Fields (`POST /api/ingest/log`)**:
- `message` (string, required, `1–20000` chars)
- `level` (optional: `debug`, `info`, `warn`, `warning`, `error`, `critical`; defaults to `info`)
- `ip_address` (optional IPv4/IPv6 string; normalized or recorded as `null` if invalid)
- `username` (optional string, truncated to `120` chars)
- `endpoint` (optional path string, truncated to `500` chars)
- `method` (optional HTTP method string, uppercased, truncated to `16` chars)
- `status_code` (optional integer `100–599`)
- `payload` (optional object or string evaluated by SQLi, XSS, and privilege escalation rules)
- `metadata` (optional JSON object; preserves `is_simulated` flag and `country`, `vpn`, `tor`, `new_device`, `new_location`, `after_hours` indicators)

```json
{
  "success": true,
  "message": "Log ingested successfully.",
  "logId": "9f18f2b0-0000-4000-8000-000000000001",
  "threats_detected": 0,
  "alerts": []
}
```

---

## Alerts and Real-Time Stream

Mounted at `/api/alerts` (`backend/src/routes/alerts.js`) plus `/api/events/stream` (`backend/src/server.js`):

| Method | Path | Auth | Description |
| --- | --- | --- | --- |
| `GET` | `/api/alerts` | Owner JWT | Paginated alert query supporting `severity`, `status`, `attack_type`, `app`, `search`, `from`, `to`, `limit` (`1–200`, default `50`), `offset`. Ordered `active -> investigating -> resolved -> false_positive`, then `created_at DESC`. |
| `GET` | `/api/alerts/:id` | Owner JWT | Retrieves a single alert with parsed `metadata`. |
| `PATCH` | `/api/alerts/:id/status` | Owner JWT | Transitions alert `status` (`active`, `investigating`, `resolved`, `false_positive`) and broadcasts SSE `alerts_updated`. |
| `POST` | `/api/alerts/bulk-action` | Owner JWT | Applies `update_status`, `delete`, or `mark_false_positive` across up to `200` alert IDs; recalculates app alert counts on deletion and broadcasts SSE `alerts_updated` or `alerts_deleted`. |
| `DELETE` | `/api/alerts/:id` | Owner JWT | Deletes a single alert, updates parent application alert counters, and broadcasts SSE `alerts_deleted`. |
| `GET` | `/api/events/stream` | Owner JWT | Persistent Server-Sent Events stream emitting `connected`, `new_alert`, `alerts_updated`, `alerts_deleted`, `stats_update`, and `25s` `: heartbeat` comments. |

---

## Dashboard

Mounted at `/api/dashboard` (`backend/src/routes/dashboard.js`):

| Method | Path | Auth | Description |
| --- | --- | --- | --- |
| `GET` | `/api/dashboard/stats` | Owner JWT | Returns 24h/today counts: `total_alerts_today`, `critical_threats`, `apps_monitored`, `ai_actions_taken`, `active_alerts`, `resolved_today`, `false_positives_today`, `logs_processed_today`, `blocked_ips_active`. |
| `GET` | `/api/dashboard/recent-alerts` | Owner JWT | Returns the `10` most recent alerts. |
| `GET` | `/api/dashboard/system-health` | Owner JWT | Reports `platform_status`, `detection_engine`, `ai_provider_configured`, `logs_per_minute`, `alerts_per_minute`, `active_apps`, totals, Node `uptime`, and `memory_usage` (MB). |

---

## Analytics and Insights

Mounted at `/api/insights` (`backend/src/routes/insights.js`):

| Method | Path | Auth | Description |
| --- | --- | --- | --- |
| `GET` | `/api/insights/summary` | Owner JWT | Generates a deterministic 24-hour posture summary, top categories, affected apps, and `ai_configured` status. |
| `GET` | `/api/insights/alert/:id` | Owner JWT | Returns deterministic remediation guidance, up to `5` related 24h alerts (same attack type or IP), and alert status timeline. |
| `GET` | `/api/insights/trends` | Owner JWT | Aggregates hourly severity trends, attack distribution, severity counts, and per-app counts over `hours` (`1–720`, default `24`), filterable by `app`, `severity`, `attack_type`. |
| `POST` | `/api/insights/chat` | Owner JWT | Answers natural-language telemetry questions (`message` `<= 2000` chars, last `10` history items) using Gemini (`gemini-2.5-flash`) with deterministic fallback rules when unconfigured/unavailable. |

---

## Incidents

Mounted at `/api/incidents` (`backend/src/routes/incidents.js`):

| Method | Path | Auth | Description |
| --- | --- | --- | --- |
| `GET` | `/api/incidents` | Owner JWT | Lists incidents filtered by `status` (`open\|investigating\|resolved\|closed`), `severity`, `search`, `from`, `to`, `limit` (`1–200`, default `20`), `offset`, plus status summary counts. |
| `POST` | `/api/incidents` | Owner JWT | Creates an incident (`title`, optional `description`, `severity`, `alert_ids` max `50`, `assigned_to`, `notes`) with initial audit timeline entry (`201`). |
| `PATCH` | `/api/incidents/:id` | Owner JWT | Updates `status`, `notes`, or `assigned_to` and appends timestamped entries to `timeline`. |
| `DELETE` | `/api/incidents/:id` | Owner JWT | Deletes an incident record. |

---

## Blocked IPs

Mounted at `/api/blocked-ips` (`backend/src/routes/blockedIps.js`):

| Method | Path | Auth | Description |
| --- | --- | --- | --- |
| `GET` | `/api/blocked-ips` | Owner JWT | Automatically expires overdue blocks, then lists entries filtered optionally by `active=true\|false` and `app`. |
| `POST` | `/api/blocked-ips` | Owner JWT | Normalizes and records an IPv4/IPv6 block entry (`ip_address`, optional `reason`, `alert_id`, `application_id`, `source_app`, future `expires_at`). Re-activates expired/unblocked records or returns `409` if already actively blocked. |
| `DELETE` | `/api/blocked-ips/:id` | Owner JWT | Deactivates a blocklist entry (`is_active = 0`). |
| `GET` | `/api/blocked-ips/check/:ip` | Owner JWT or API Key | Queries whether `:ip` is actively blocked (automatically deactivating expired rows). Designed for external proxy/middleware enforcement lookups. |

### Middleware Block Check Example

```bash
curl -s "http://localhost:5000/api/blocked-ips/check/203.0.113.53" \
  -H "X-API-Key: ns-example-placeholder-key"
```

```json
{
  "blocked": true,
  "since": "2026-12-03T05:00:00.000Z",
  "reason": "Repeated SQL injection probe",
  "source_app": "Checkout Service",
  "expires_at": "2026-12-10T05:00:00.000Z"
}
```

---

## MiniBank Laboratory Routes

### Built-In Console Simulator (`backend/src/routes/minibank.js`)

Mounted at `/api/minibank` behind `authMiddleware`:

| Method | Path | Description |
| --- | --- | --- |
| `POST` | `/api/minibank/auth/login` | Simulates login validation against isolated demo accounts (`john.doe`, `jane.smith`, `admin`, `bob.wilson`) and feeds logs to `ingestLog`. |
| `POST` | `/api/minibank/auth/logout` | Returns simulated logout confirmation. |
| `GET` | `/api/minibank/balance` | Evaluates `account` parameter for basic SQLi characters and returns mock balance data. |
| `POST` | `/api/minibank/transfer` | Evaluates transfer payload for SQLi patterns and returns a synthetic transaction ID. |
| `GET` | `/api/minibank/transactions` | Returns three sample mock transactions. |
| `POST` | `/api/minibank/simulate/brute-force` | Emits `1–50` synthetic failed login events (`is_simulated: true`) from RFC 5737 IPs. |
| `POST` | `/api/minibank/simulate/sql-injection` | Emits `1–20` synthetic SQLi payload events targeting `target_endpoint`. |
| `POST` | `/api/minibank/simulate/suspicious-login` | Emits `1–10` synthetic logins with foreign `country`, new device/location, and anonymized proxy flags. |
| `POST` | `/api/minibank/simulate/api-abuse` | Emits `1–200` rapid synthetic GET events (`delay(50ms)`). |
| `POST` | `/api/minibank/simulate/unauthorized-admin` | Emits `1–15` unauthorized `403` admin endpoint requests. |
| `POST` | `/api/minibank/simulate/privilege-escalation` | Emits `4` role-manipulation payloads (`role: 'admin'`, `isAdmin: true`, `sudo: true`, etc.). |
| `POST` | `/api/minibank/simulate/abnormal-behavior` | Emits `1–60` events across multiple RFC 5737 IPs, endpoints, and after-hours flags. |
| `POST` | `/api/minibank/simulate/all` | Runs a sequential composite demonstration across brute force, SQLi, privilege escalation, and suspicious login. |

### Optional Standalone MiniBank App (`minibank/`)

When running `npm run dev --prefix minibank` on port `5001` with a matching `MINIBANK_API_KEY`, requests are automatically forwarded via `POST /api/ingest/log`:
- `GET /health`
- `POST /auth/login`, `POST /auth/logout`
- `GET /api/balance`, `POST /api/transfer`, `GET /api/transactions`
- `GET /admin/dashboard`, `GET /admin/users`, `POST /admin/users/:username/promote`
- `POST /simulate/*` (`brute-force`, `sql-injection`, `suspicious-login`, `api-abuse`, `unauthorized-admin`, `privilege-escalation`, `abnormal-behavior`, `all`)
