# NeuroShield 3.0

A private cybersecurity operations console for application log ingestion, rule-based threat detection, incident investigation and AI-assisted analysis. The public website explains the platform; the console is accessible to its configured owner only.

## Start locally

Requirements: Node.js 22 LTS, npm and a reachable PostgreSQL database (local or Neon). Install in a fresh extraction rather than copying Windows `node_modules` to Linux.

```bash
npm ci
npm ci --prefix backend
npm ci --prefix frontend
npm run dev
```

Before `npm run dev`, copy `backend/.env.example` to `backend/.env`. Restore the original **DATABASE_URL** and optional **GEMINI_API_KEY** and configure a fresh **JWT_SECRET** (generate with `node -e "console.log(require('crypto').randomBytes(32).toString('hex'))"`). Set `ADMIN_USERNAME=yash` and choose a private `ADMIN_PASSWORD` containing at least 12 characters, no more than 72 UTF-8 bytes. A new database creates the owner on first startup.

**Existing PostgreSQL database:** setting `ADMIN_PASSWORD` alone does not overwrite an existing account. Back up the database, stop the old application, set the intended new password in `backend/.env`, then run:

```bash
npm run reset-owner --prefix backend
```

This initializes/migrates the schema, updates the owner password and invalidates old console tokens. All other console accounts are disabled and their account names, emails and password hashes are replaced with retired identifiers and random hashes; keys issued by former accounts are disabled. Historical logs/alerts/incidents are retained, because rewriting evidence could destroy investigation context. A former name may still occur in historic log payloads. No production database was accessed when building this archive. Review the migration against a backup before running it. Keep `ADMIN_USERNAME=yash` configured after initialization; remove `ADMIN_PASSWORD` from the environment once reset/seed is complete. The provided archive contains no live secrets, Git history, SQLite snapshots or node_modules.

Open `http://localhost:5173/` for the public landing page. Click **Sign in**, then enter the configured owner credentials.

## Routes

| Route | Access / purpose |
| --- | --- |
| `/` | Public landing page: platform, workflows, integration, FAQ |
| `/login` | Owner sign-in |
| `/dashboard` | Protected overview |
| `/alerts` | Live security alerts |
| `/analytics` | Threat analytics |
| `/applications` | Application registration |
| `/insights` | AI-assisted analysis |
| `/incidents` | Incident history |
| `/blocked-ips` | Blocked IP records |
| `/minibank` | Protected simulated banking lab |
| `/apikeys` | Ingestion key management |
| `/settings` | Profile and preferences |

The landing page uses custom SVG geometry, pointer movement, scroll-linked movement, progressive section reveals, a horizontally scrollable workflow rail and native FAQ disclosure controls. Reduced-motion preferences are respected. The console uses navy surfaces and a common layout/typography system, with a mobile navigation drawer. The supplied reference video informed the composition and motion; no third-party website assets were copied. The linked [No AI Slop skill](https://github.com/petergyang/no-ai-slop/tree/main) informed direct product copy; it is an editing skill, not a UI framework.

## API keys: end-to-end setup

1. Sign in, visit Applications and register an application. The backend creates the application and its initial key in one database transaction.
2. Open API Keys. You can create another key for an active application, reveal/copy it, test its connection, revoke it and reactivate an eligible key.
3. Test a key without sending a log:

```bash
curl -i "http://localhost:5000/api/ingest/verify" -H "X-API-Key: YOUR_API_KEY"
```

4. Send a normal application health-check log:

```bash
curl -X POST "http://localhost:5000/api/ingest/log" \
  -H "X-API-Key: YOUR_API_KEY" \
  -H "Content-Type: application/json" \
  -d '{"level":"info","message":"Application health check"}'
```

Use your deployed HTTPS origin in production. A verification success identifies the linked application and updates last-used time without creating an alert or log. A valid key tied to an inactive/deleted application is rejected, as is a revoked key. Keys belonging to old administrators cannot be reactivated; generate fresh keys as the owner. A key is only for ingestion, not for logging into the console. Do not send it in URLs or frontend source code. The current schema still stores retrievable key values for the reveal feature; encrypting or hashing keys with one-time display is recommended before offering this service to other organizations.

## Optional standalone MiniBank

The in-console lab requires no external simulator key. The standalone `minibank/` application is intentionally simulated and should run only in a controlled development environment. To forward its logs, set a new `MINIBANK_API_KEY` beginning with `ns-` (at least 32 characters) in both `backend/.env` and `minibank/.env`. The old built-in public key is no longer seeded. Use a fresh random value, e.g. `node -e "console.log('ns-'+require('crypto').randomBytes(30).toString('base64url'))"`.

```bash
npm ci --prefix minibank
npm run dev --prefix minibank
```

## Deploy

Vercel configuration retains SPA fallback routing and `/api/*` forwarding. Set `DATABASE_URL`, `JWT_SECRET`, `ADMIN_USERNAME=yash` and optionally `GEMINI_API_KEY` in the deployment environment. Seed/reset the owner first using the procedure above against the intended database; then redeploy. On a dedicated server, build the frontend with `npm run build` and run the Express backend with `NODE_ENV=production`. Ensure API keys used by integrations point to the same deployment origin and database. The server waits for database readiness before serving API routes and returns a JSON 503 if initialization fails.

SSE alerts and detector counters currently use per-process state. Serverless instances cannot guarantee persistent cross-instance realtime events or shared rate/detection windows. For always-on security monitoring deploy the backend on a persistent service and add a shared event broker and shared state before horizontal scaling. Blocked IP records do not automatically enforce blocking in a third-party application; that application must use the authenticated check endpoint or another integration. The lab uses fake banking accounts and has no real funds.

## Verification

```bash
npm test --prefix backend
npm run build
```

The included isolated HTTP regression suite exercises real Express authentication, API key management and log ingestion handlers with a mock database adapter. It verifies owner-only sign-in, unauthorized access, key generation/listing, verification, ingestion, revoke/reactivate, missing/inactive applications, and invalidation after password reset. It does not validate PostgreSQL SQL execution. All backend and standalone JavaScript syntax and frontend JSX/imported Lucide icons were checked. The production Vite build could not run in the editing environment: the input ZIP supplied Windows-only Rollup/esbuild binaries and npm DNS/network access was unavailable. A test-only source bundle compiled with TypeScript and existing JS dependencies; the browser's local-server navigation was blocked. Live Neon, Gemini, deployed SSE and the final Vite production build must be verified after clean install.

### Manual release checks

- Open `/` signed out and signed in. Check navigation, pointer/scroll animation, carousel, FAQ, mobile menu and reduced-motion mode.
- Visit `/dashboard` signed out; confirm it redirects to `/login`. Sign in as `yash` and confirm dashboard opens. Confirm a former account and its existing token are rejected.
- Open all ten console routes on desktop and phone, then check mobile menu, charts, filters and settings save.
- Register an app and generate/copy a key; test it, ingest a normal log, revoke it, test rejection and reactivate it. Delete/deactivate the linked app and verify rejection again.
- Check deployment environment variables, DB readiness, alert stream, optional Gemini chat and standalone simulator forwarding.
