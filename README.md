# NeuroShield 3.0

A private cybersecurity operations console for application log ingestion, rule-based threat detection, incident investigation, IP blocklists, and AI-assisted security analysis. The public site introduces the platform; the operations console is restricted to its configured owner account.

## Start locally

Requirements: Node.js 20+ (verified on Node 24), npm, and a reachable PostgreSQL database (local PostgreSQL or Neon).

```bash
npm ci
npm ci --prefix backend
npm ci --prefix frontend
npm run dev
```

Before starting, copy `backend/.env.example` to `backend/.env`. Configure a valid **DATABASE_URL**, optional **GEMINI_API_KEY**, and a strong **JWT_SECRET** (at least 32 characters; e.g. `node -e "console.log(require('crypto').randomBytes(32).toString('hex'))"`). Set `ADMIN_USERNAME=yash` and an initial `ADMIN_PASSWORD` (12–72 UTF-8 bytes) before starting against a new database so the owner account is seeded cleanly.

### Rotating or resetting the owner password

- **Signed in via console:** Open **Settings** -> **Password & Session Security** (`PUT /api/auth/password`). Rotating the password updates the stored bcrypt hash and immediately invalidates all prior JWT sessions while issuing a fresh token for your active browser.
- **Via CLI (existing PostgreSQL database):** Stop the server, set `ADMIN_PASSWORD` temporarily in `backend/.env`, and run:

```bash
npm run reset-owner --prefix backend
```

This initializes/migrates the database schema cleanly, updates the owner password hash, invalidates prior sessions, and disables any legacy non-owner admin accounts while keeping historical alerts, logs, and incidents intact. Remove `ADMIN_PASSWORD` from `.env` once initialization/reset completes.

Open `http://localhost:5173/` for the public landing page, then click **Sign in** to access the operations console.

## Routes

| Route | Access / purpose |
| --- | --- |
| `/` | Public landing page: platform architecture, workflows, integration guide, FAQ |
| `/login` | Owner sign-in (`ADMIN_USERNAME`) |
| `/dashboard` | Security dashboard KPIs, timelines, system health, recent alerts |
| `/alerts` | Live SSE alert triage, filtering, inspection, bulk actions |
| `/analytics` | Threat analytics charts with time range, application, severity, attack filters & CSV export |
| `/applications` | Application CRUD registration, enable/disable toggle, and onboarding credentials |
| `/insights` | Security intelligence summaries and AI chat assistant (Gemini when configured, deterministic rule fallback otherwise) |
| `/incidents` | Full incident CRUD lifecycle, status triage, notes, and alert cross-linking |
| `/blocked-ips` | Blocked IP inventory with strict IP validation, live `/check/:ip` test, expiration, and unblock actions |
| `/minibank` | In-console simulated banking security lab and synthetic attack scenarios |
| `/apikeys` | SHA-256 hashed ingestion credential management (create, one-time reveal, verify, rotate, revoke, activate, delete) |
| `/settings` | Owner contact email, password rotation, and PostgreSQL-persisted workspace preferences |
| `*` | Custom 404 Not Found recovery view |

The landing page uses custom SVG vector geometry (`BrandLogo`, `RotatingGlobe`, `SecurityOrbit`), pointer parallax, scroll reveals, progressive sections, and accessible native disclosure FAQ controls with `prefers-reduced-motion` support. Console typography, surfaces, borders, confirmation modals, error banners, and SSE connection states follow one shared design system.

## API keys: end-to-end setup

1. Sign in, open **Applications**, and register an application. NeuroShield creates the application and issues an initial ingestion key transactionally.
2. Save the displayed `ns-...` key immediately. NeuroShield stores only a one-way **SHA-256 hash (`key_hash`)** plus a short display prefix and last 4 characters (`masked_key`) in PostgreSQL—plaintext keys cannot be retrieved after closing the creation or rotation modal.
3. Open **API Keys** to issue additional keys (with optional expiration), run a live check against `GET /api/ingest/verify` (`Verify key` / `Test connection`), `Rotate` a key cleanly (revoking the previous credential and issuing a new hash atomically), revoke/reactivate keys, or delete revoked keys.
4. Test a key without creating logs or alerts:

```bash
curl -i "http://localhost:5000/api/ingest/verify" -H "X-API-Key: YOUR_API_KEY"
```

5. Send an application health-check log:

```bash
curl -X POST "http://localhost:5000/api/ingest/log" \
  -H "X-API-Key: YOUR_API_KEY" \
  -H "Content-Type: application/json" \
  -d '{"level":"info","message":"Application health check"}'
```

Use your deployed HTTPS origin in production. Keys belonging to inactive applications, expired keys, revoked keys, or malformed tokens are rejected with `401`/`403`. Never expose ingestion keys in browser code or URL query strings.

## Optional standalone MiniBank

The in-console MiniBank lab uses simulated accounts and synthetic telemetry only. To run the standalone `minibank/` demo app locally in development and forward logs to NeuroShield, set a dedicated `MINIBANK_API_KEY` (`ns-...`, at least 32 characters) in both `backend/.env` and `minibank/.env`:

```bash
npm ci --prefix minibank
npm run dev --prefix minibank
```

## Health & Deployment

- **Health checks:** `GET /api/health` and `GET /health` test database initialization and execute `SELECT 1 AS ok`, returning `200` when operational or `503` when PostgreSQL is unavailable.
- **Vercel / Production:** `vercel.json` handles SPA fallback routing and `/api/*` rewrites. Set `DATABASE_URL`, `JWT_SECRET` (32+ chars), `ADMIN_USERNAME=yash`, and optionally `GEMINI_API_KEY` in the deployment environment. Build with `npm run build`.
- **Architecture note:** Real-time SSE client streams and sliding detection windows (`bruteForce`, `threatDetection` rate counters) run per Node process. Serverless cold starts or multiple horizontally scaled backend instances will not share sliding windows or SSE connections; deploy the Express backend as a persistent service (or add shared Redis/broker state) when scaling across multiple instances. Blocked IP records do not modify host firewalls automatically—target applications should query `GET /api/blocked-ips/check/:ip` using their `X-API-Key` (or authenticated console session).

## Verification & Tests

```bash
npm test --prefix backend
npm run build
```

- `npm test --prefix backend` runs `backend/tests/owner-keys.test.js` and `backend/tests/security-workflows.test.js` against real Express routers/middleware with a mocked database adapter (covering owner authentication, session invalidation on password rotation, SHA-256 key creation/masking/verification/rotation/revocation/deletion, SQLi `%`-encoding bypass protection, ingestion validation, strict IP validation & `/check/:ip`, and filtered incident pagination).
- `npm run build` runs Vite production bundling for `frontend/` into `frontend/dist/`.
- Verify live PostgreSQL connectivity via `GET /api/health` after starting `npm run dev` with your configured `backend/.env`.
