<a id="readme-top"></a>

<div align="center">
  <a href="https://github.com/Scorpion950/NeuroShield">
    <picture>
      <source media="(prefers-color-scheme: dark)" srcset="frontend/public/neuroshield-wordmark-dark.svg" />
      <source media="(prefers-color-scheme: light)" srcset="frontend/public/neuroshield-wordmark-light.svg" />
      <img src="frontend/public/neuroshield-wordmark-light.svg" alt="NeuroShield logo" width="240" height="44" />
    </picture>
  </a>

  <h3 align="center">Application Security Monitoring &amp; Incident Operations Console</h3>

  <p align="center">
    An application security monitoring platform that collects structured application telemetry over HTTP, evaluates incoming events against rule-based detectors, delivers live alerts via Server-Sent Events, and supports incident triage through an owner-authenticated React console backed by PostgreSQL.
    <br />
    <a href="docs/API.md"><strong>Explore the API Reference »</strong></a>
    <br />
    <br />
    <a href="#screenshots">View Screenshots</a>
    &middot;
    <a href="https://github.com/Scorpion950/NeuroShield/issues">Report Bug</a>
    &middot;
    <a href="https://github.com/Scorpion950/NeuroShield/issues">Request Feature</a>
  </p>

  <p align="center">
    <img src="https://img.shields.io/badge/React-18-152849?style=flat-square&logo=react&logoColor=white" alt="React 18" />
    <img src="https://img.shields.io/badge/Vite-5-6486B5?style=flat-square&logo=vite&logoColor=white" alt="Vite 5" />
    <img src="https://img.shields.io/badge/Node.js-20%2B-152849?style=flat-square&logo=node.js&logoColor=white" alt="Node.js 20+" />
    <img src="https://img.shields.io/badge/Express-4-6486B5?style=flat-square&logo=express&logoColor=white" alt="Express 4" />
    <img src="https://img.shields.io/badge/PostgreSQL-pg-152849?style=flat-square&logo=postgresql&logoColor=white" alt="PostgreSQL" />
    <img src="https://img.shields.io/badge/Real--Time-SSE-0D1B30?style=flat-square" alt="Server-Sent Events" />
    <img src="https://img.shields.io/badge/Charts-Recharts-6486B5?style=flat-square" alt="Recharts" />
    <img src="https://img.shields.io/badge/AI-Gemini%202.5%20Flash-152849?style=flat-square&logo=google&logoColor=white" alt="Google Gemini API" />
    <img src="https://img.shields.io/badge/Deploy-Vercel-0D1B30?style=flat-square&logo=vercel&logoColor=white" alt="Vercel" />
  </p>
</div>

<details>
  <summary>Table of Contents</summary>
  <ol>
    <li><a href="#about-neuroshield">About NeuroShield</a></li>
    <li><a href="#key-features">Key Features</a></li>
    <li><a href="#screenshots">Screenshots</a></li>
    <li><a href="#system-architecture">System Architecture</a></li>
    <li><a href="#security-event-lifecycle">Security Event Lifecycle</a></li>
    <li><a href="#technical-highlights">Technical Highlights</a></li>
    <li><a href="#technology-stack">Technology Stack</a></li>
    <li><a href="#repository-structure">Repository Structure</a></li>
    <li><a href="#getting-started">Getting Started</a></li>
    <li><a href="#environment-variables">Environment Variables</a></li>
    <li><a href="#owner-login-configuration">Owner Login Configuration</a></li>
    <li><a href="#running-the-application">Running the Application</a></li>
    <li><a href="#application-integration-guide">Application Integration Guide</a></li>
    <li><a href="#api-reference">API Reference</a></li>
    <li><a href="#minibank-laboratory">MiniBank Laboratory</a></li>
    <li><a href="#security-design-and-limitations">Security Design and Limitations</a></li>
    <li><a href="#testing-and-verification">Testing and Verification</a></li>
    <li><a href="#vercel-deployment">Vercel Deployment</a></li>
    <li><a href="#roadmap">Roadmap</a></li>
    <li><a href="#contributing">Contributing</a></li>
    <li><a href="#author">Author</a></li>
    <li><a href="#license">License</a></li>
    <li><a href="#acknowledgments">Acknowledgments</a></li>
  </ol>
</details>

---

## About NeuroShield

[![NeuroShield Public Landing Page](docs/assets/screenshots/landing-hero.png)](docs/assets/screenshots/landing-hero.png)

General application logging focuses on unstructured text records for debugging crashes or tracing latency. Once a service handles authentication, administrative routes, or user inputs, plain stdout logs are rarely correlated across time windows, source IP addresses, or request payloads unless an operator manually queries them.

NeuroShield narrows that gap with a full-stack application security monitoring pipeline designed for practical portfolio engineering and self-hosted workspace supervision. Monitored backends submit structured HTTP/application events authenticated with per-application `X-API-Key` credentials. Every incoming log is normalized, inspected by eight deterministic security rules (brute force, suspicious logins, SQL injection, XSS, unauthorized admin path access, privilege escalation parameters, high request rates, and abnormal user traversal), deduplicated into PostgreSQL alert records, and pushed immediately to open browser sessions via Server-Sent Events (SSE).

An owner-only console gives the administrator tools to triage alert status, correlate alerts into trackable incidents, manage SHA-256 hashed ingestion keys, inspect analytics trends, consult deterministic security reports and the optional Gemini-backed assistant, maintain an application-queryable IP blocklist, and run controlled attack simulations inside the built-in **MiniBank** laboratory.

> **Scope note:** NeuroShield is a portfolio and engineering monitoring platform. It is not an enterprise-certified SIEM/SOAR product or a drop-in replacement for commercial cloud WAF or network firewall appliances.

<p align="right">(<a href="#readme-top">back to top</a>)</p>

---

## Key Features

### Security Monitoring

- **Structured Log & Batch Ingestion**: Accepts single JSON events (`POST /api/ingest/log`), batches up to `100` logs (`POST /api/ingest/batch`), and pre-classified events (`POST /api/ingest/event`).
- **Rule-Based Threat Detection** (`backend/src/detection/` & `threatDetection.js`):
  - **Brute-force detection**: Tracks failed (`400`/`401`/`403`) `POST` requests to `/login`, `/auth`, or `/signin` routes per IP across a 5-minute window (alerts at `>= 5` attempts; severity scales `medium` / `high` / `critical`).
  - **Suspicious login indicators**: Flags successful `/login` events with combined indicators (flagged countries, new device + new location, VPN, or Tor metadata flags).
  - **SQL injection & XSS matching**: URL-decodes payloads safely (`safeDecodeURIComponent`) and evaluates 8 SQL injection patterns and 5 XSS patterns.
  - **Unauthorized admin access & privilege escalation**: Flags `401`/`403` hits against 12 privileged path prefixes (`/admin`, `/api/admin`, `/management`, etc.) and 12 privilege-elevation parameter indicators (`role=admin`, `isAdmin=true`, `sudo`, etc.).
  - **Rate-spike & behavioral monitoring**: Tracks per-IP request rates (`>= 50` requests per minute per app) and per-user traversal signals (multi-IP + high rate / many endpoints / after-hours metadata).
- **Active Alert Deduplication**: Merges repeated matches sharing `(attack_type, ip_address)` while `status = 'active'` rather than flooding the feed with duplicate cards.

### Security Operations Console

- **Dashboard & Live Feed**: Displays 24h KPI counters, hourly severity curves, distribution charts, and live alert arrival notifications synchronized via SSE (`GET /api/events/stream`).
- **Alert Triage & Bulk Operations**: Filter alerts by severity, status, attack type, application, search text, or date window; transition states (`active` -> `investigating` -> `resolved` / `false_positive`); or delete individual/bulk records with synchronized count updates.
- **Incident History**: Create incidents linked to up to `50` alert IDs, update investigation notes, assign owners, and maintain an append-only JSON audit timeline (`open` -> `investigating` -> `resolved` -> `closed`).
- **Threat Analytics**: Interactive time-range (`1h`, `6h`, `24h`, `7d`) and category filters rendered via Recharts, with client-side formula-safe CSV export.

### Application and API Key Management

- **Connected Applications**: Full CRUD registration (`web`, `api`, `mobile`, `banking`, `ecommerce`, `saas`, `other`), active/inactive status toggle, and automatic key deactivation when an app is disabled or deleted.
- **One-Time Plaintext Credentials**: Generates `ns-` prefixed `randomBytes(30)` tokens stored strictly as SHA-256 hashes (`key_hash`) alongside `key_prefix` and `key_last4`. Plaintext values are displayed only at creation or atomic rotation.
- **Credential Lifecycle**: Non-noisy verification via `GET /api/ingest/verify`, optional expiration timestamps, `last_used` tracking, atomic key rotation, revocation, reactivation, and deletion.

### AI-Assisted Security Analysis

- **Deterministic Per-Alert Guidance**: Every generated alert receives immediate remediation explanations and checklists derived deterministically from matching rule evidence (`AI_TEMPLATES`) without adding external API latency to ingestion.
- **Persistent Security Assistant**: A responsive conversation workspace with safe Markdown, code/response copying, history, retries, and explicitly approved long-term memory. The owner-only `/api/assistant` endpoints store conversations and memory in PostgreSQL. Gemini failures preserve the question and offer retry; deterministic detection reports remain available separately.

### IP Attribution and Blocklist Records

- **Conservative IP Normalization**: Strips `[IPv6]:port` wrappers, zone indices, and dotted/hex IPv4-mapped IPv6 prefixes (`::ffff:...`) while refusing to fabricate fake fallback IPs (`null` -> `'unknown'` display).
- **Spoof-Resistant Proxy Chains**: Parses `X-Forwarded-For` from right to left across trusted private/loopback/CGNAT hops only when `VERCEL` runtime or `TRUST_PROXY=1` is enabled and the immediate socket peer is a trusted proxy.
- **Application-Level Blocklist**: Persists temporary (with `expires_at`) or permanent IP block records in PostgreSQL. External applications enforce blocks by polling `GET /api/blocked-ips/check/:ip` using their `X-API-Key`.

### User Interface and Motion

- **Public Website**: Editorial light UI featuring a responsive CSS Grid navbar, animated particle wave backdrop, progressive-masked wireframe globe, interactive operations console preview, single-slide directional workflows carousel, circular capability orbit animation, custom SVG eclipse footer visual, and native disclosure FAQs.
- **Console UX & Accessibility**: Dark charcoal operations layout with collapsible sidebar, mobile drawer, focus restoration, error banners, confirmation dialogs, and `prefers-reduced-motion: reduce` support.

<p align="right">(<a href="#readme-top">back to top</a>)</p>

---

## Screenshots

> **Demo Data Notice:** All authenticated console screenshots below were captured from the live React frontend and Express backend running against an isolated synthetic demonstration dataset using RFC 5737 test IP ranges (`198.51.100.0/24`, `203.0.113.0/24`, `192.0.2.0/24`) and masked placeholder key prefixes. No private accounts, real secrets, or production records are exposed.

<table>
  <tr>
    <td width="50%" align="center">
      <a href="docs/assets/screenshots/console-dashboard.png">
        <img src="docs/assets/screenshots/console-dashboard.png" alt="Security Dashboard" />
      </a>
      <br />
      <strong>Security Dashboard</strong> — Live KPIs, 24h timeline, attack breakdown, and stream indicator
    </td>
    <td width="50%" align="center">
      <a href="docs/assets/screenshots/console-live-alerts.png">
        <img src="docs/assets/screenshots/console-live-alerts.png" alt="Live Alerts Feed" />
      </a>
      <br />
      <strong>Live Alerts</strong> — Triage actions, severity tags, synthetic IP badges, and filters
    </td>
  </tr>
  <tr>
    <td width="50%" align="center">
      <a href="docs/assets/screenshots/console-threat-analytics.png">
        <img src="docs/assets/screenshots/console-threat-analytics.png" alt="Threat Analytics" />
      </a>
      <br />
      <strong>Threat Analytics</strong> — Time-window filtering, Recharts breakdowns, and CSV export
    </td>
    <td width="50%" align="center">
      <a href="docs/assets/screenshots/console-ai-insights.png">
        <img src="docs/assets/screenshots/console-ai-insights.png" alt="Security Insights and Assistant" />
      </a>
      <br />
      <strong>Security Insights &amp; Assistant</strong> — 24h posture summary, investigation view, and chat drawer
    </td>
  </tr>
</table>

<details>
  <summary>Additional console, workflow, and mobile screenshots (9 images)</summary>
  <br />
  <table>
    <tr>
      <td width="50%" align="center">
        <a href="docs/assets/screenshots/landing-workflows.png"><img src="docs/assets/screenshots/landing-workflows.png" alt="Security Workflows Carousel" /></a>
        <br /><strong>Public Landing Workflows Carousel</strong>
      </td>
      <td width="50%" align="center">
        <a href="docs/assets/screenshots/console-applications.png"><img src="docs/assets/screenshots/console-applications.png" alt="Connected Applications" /></a>
        <br /><strong>Connected Applications</strong>
      </td>
    </tr>
    <tr>
      <td width="50%" align="center">
        <a href="docs/assets/screenshots/console-api-keys.png"><img src="docs/assets/screenshots/console-api-keys.png" alt="API Keys" /></a>
        <br /><strong>SHA-256 Hashed API Keys</strong>
      </td>
      <td width="50%" align="center">
        <a href="docs/assets/screenshots/console-incidents.png"><img src="docs/assets/screenshots/console-incidents.png" alt="Incident History" /></a>
        <br /><strong>Incident History &amp; Lifecycle</strong>
      </td>
    </tr>
    <tr>
      <td width="50%" align="center">
        <a href="docs/assets/screenshots/console-blocked-ips.png"><img src="docs/assets/screenshots/console-blocked-ips.png" alt="Blocked IPs" /></a>
        <br /><strong>Blocked IPs &amp; Lookup Verifier</strong>
      </td>
      <td width="50%" align="center">
        <a href="docs/assets/screenshots/console-minibank.png"><img src="docs/assets/screenshots/console-minibank.png" alt="MiniBank Security Lab" /></a>
        <br /><strong>MiniBank Security Lab</strong>
      </td>
    </tr>
    <tr>
      <td width="50%" align="center">
        <a href="docs/assets/screenshots/mobile-landing.png"><img src="docs/assets/screenshots/mobile-landing.png" alt="Mobile Landing Hero" width="280" /></a>
        <br /><strong>Mobile Landing Hero (390px)</strong>
      </td>
      <td width="50%" align="center">
        <a href="docs/assets/screenshots/mobile-dashboard.png"><img src="docs/assets/screenshots/mobile-dashboard.png" alt="Mobile Dashboard" width="280" /></a>
        <br /><strong>Mobile Console Dashboard (390px)</strong>
      </td>
    </tr>
  </table>
</details>

<p align="right">(<a href="#readme-top">back to top</a>)</p>

---

## System Architecture

```mermaid
flowchart TB
    subgraph External["Telemetry Producers"]
        App["Monitored Applications (Backend / Middleware)"]
        MiniBankExt["Standalone MiniBank App (minibank/ :5001)"]
    end

    subgraph VercelEdge["Vercel / HTTP Entry Point"]
        Static["React + Vite SPA (frontend/dist)"]
        ApiEntry["Serverless Rewrite (/api/* -> api/index.js)"]
    end

    subgraph Backend["Express Application (backend/src/server.js)"]
        Middleware["Auth (Owner JWT) · API Key Auth · Rate Limiters"]
        IngestRouter["Ingestion Router (/api/ingest/*)"]
        Engine["Rule Detection Engine (8 Detectors)"]
        ConsoleRouters["Alerts, Incidents, Apps, Keys, Blocked IPs, Insights, MiniBank"]
        AI["AI Processor (Deterministic Templates + Gemini 2.5 Flash)"]
        SSE["In-Process SSE Registry (sseClients Set)"]
    end

    subgraph Data["Persistent Storage & External AI"]
        PG[("PostgreSQL (users, applications, api_keys, logs, alerts, incidents, blocked_ips)")]
        Gemini["Google Gemini API (Optional)"]
    end

    App -->|"POST /api/ingest/log (X-API-Key)\nGET /api/blocked-ips/check/:ip"| ApiEntry
    MiniBankExt -->|"Axios X-API-Key"| ApiEntry
    Static -->|"REST JSON + Fetch SSE (/api/*)"| ApiEntry
    ApiEntry --> Middleware
    Middleware --> IngestRouter
    Middleware --> ConsoleRouters
    Middleware --> SSE

    IngestRouter --> Engine
    Engine --> AI
    Engine --> PG
    Engine -->|"Broadcast new_alert / stats_update"| SSE
    ConsoleRouters --> PG
    ConsoleRouters --> AI
    AI -->|"When GEMINI_API_KEY set"| Gemini
    SSE -.->|"text/event-stream"| Static
```

### Component Responsibilities

- **Frontend (`frontend/`)**: React 18 SPA bundled with Vite 5. Public marketing/architecture views render at `/`, owner sign-in renders at `/login`, and authenticated operations views (`Dashboard`, `LiveAlerts`, `ThreatAnalytics`, `AIInsights`, `Applications`, `IncidentHistory`, `BlockedIPs`, `MiniBank`, `APIKeys`, `Settings`) synchronize state through `AlertContext` (`fetch` SSE reader with exponential backoff and a 60s deleted-ID filter).
- **Vercel Entrypoint (`api/index.js` & `vercel.json`)**: Re-exports the Express app cleanly for Vercel's Node serverless runtime while rewriting `/api/(.*)` to `/api/index.js` and falling back all frontend routes to `/index.html`.
- **Backend Core (`backend/src/`)**: Handles PostgreSQL initialization and additive schema migrations (`database.js`), enforces owner-only JWT session versioning (`auth.js`), validates SHA-256 `X-API-Key` hashes (`apiKeyAuth.js`), runs rule-based detectors (`threatDetection.js`), and serves all dashboard/incident/key endpoints.
- **Standalone MiniBank (`minibank/`)**: Optional separate Express service on port `5001` whose request middleware (`logForwarder.js`) forwards live HTTP requests and synthetic attack payloads to NeuroShield over `/api/ingest/log`.

<p align="right">(<a href="#readme-top">back to top</a>)</p>

---

## Security Event Lifecycle

```mermaid
sequenceDiagram
    participant App as Monitored Backend
    participant Auth as apiKeyAuth Middleware
    participant Ingest as Ingest Router & Engine
    participant DB as PostgreSQL
    participant SSE as SSE Stream Clients
    participant Console as Owner Console

    App->>Auth: POST /api/ingest/log (Header: X-API-Key)
    Auth->>DB: Lookup SHA-256(key), active app, expiry
    alt Invalid, Expired, Revoked, or Inactive App
        Auth-->>App: 401 / 403 Rejected
    else Valid Key
        Auth->>DB: UPDATE api_keys SET last_used = NOW()
        Auth->>Ingest: Forward normalized request + sourceApp
        Ingest->>Ingest: Validate payload, extract/normalize IP
        Ingest->>DB: INSERT INTO logs (...)
        Ingest->>Ingest: Run 8 rule detectors (SQLi, XSS, Brute Force, etc.)
        opt Threat Detected
            Ingest->>DB: Upsert active alert or INSERT new alert + rule explanation
            Ingest->>DB: Increment applications alert counters
            Ingest-->>SSE: Emit new_alert event
            SSE-->>Console: Live feed notification + badge update
        end
        Ingest-->>App: 200 OK { logId, threats_detected, alerts }
        Console->>DB: Triage alert -> PATCH /api/alerts/:id/status
        Console->>DB: Escalate to Incident / Record IP on blocked_ips
    end
```

1. **Key Authentication**: `apiKeyAuth` rejects requests missing `X-API-Key` with `401`, and malformed (`not starting with ns-`), unmatched, expired, revoked, retired-user, or inactive-application credentials with `403`.
2. **Validation & IP Attribution**: `ingest.js` validates `message` (`1–20000` chars) and `status_code` (`100–599`), normalizes any app-reported `ip_address`, records the ingestion request's resolved peer IP metadata, and marks simulation flags (`is_simulated`).
3. **Rule Evaluation & Deduplication**: `processLog()` evaluates stateless signature rules (SQLi, XSS, unauthorized admin path, privilege escalation, suspicious login) and sliding per-process maps (`requestWindows`, `excessWindowMap`, `userActivityMap`). Repeat triggers for the same active `(attack_type, ip_address)` update existing alert metadata rather than creating duplicate rows.
4. **Live Delivery & Operator Triage**: New or updated alerts trigger SSE broadcasts to authenticated browser readers (`AlertContext.jsx`), where operators can mark alerts `investigating`, `resolved`, or `false_positive`, link them into an `incidents` record, or add the normalized IP to `blocked_ips`.

<p align="right">(<a href="#readme-top">back to top</a>)</p>

---

## Technical Highlights

| Topic | Problem &amp; Implementation Approach | Tradeoffs &amp; Scope |
| --- | --- | --- |
| **Hashed API Key Storage &amp; Migration** | Plaintext database storage exposes ingestion keys on any DB read. `api_keys` stores `key_hash` (SHA-256), `key_prefix`, and `key_last4`. Plaintext returns once at creation/rotation; `migrateLegacyApiKeys()` hashes and nulls legacy plaintext rows inside an advisory transaction lock on startup. | Compromises in plaintext-only display mean lost keys must be rotated (`POST /api/apikeys/:id/rotate`) rather than recovered. |
| **Owner-Only Password Session Versioning** | Changing a password without invalidating active JWTs leaves compromised sessions open until expiry. JWTs embed `version = sha256(passwordHash)` checked in `authMiddleware` on every request; `PUT /api/auth/password` and `reset-owner.js` invalidate prior tokens immediately. | Checks DB `users` row per authenticated console call (negligible for single-owner traffic; simplifies token revocation without Redis). |
| **Spoof-Resistant IP Extraction** | Naively reading `req.headers['x-forwarded-for'][0]` lets attackers forge source IPs. `extractClientIp()` walks headers right-to-left skipping private/loopback/CGNAT hops only when `VERCEL` or `TRUST_PROXY=1` with a trusted immediate socket peer is confirmed. | Cannot bypass commercial proxies/VPNs; an upstream proxy stripping/altering headers limits attribution to what the proxy forwards. |
| **SSE Sync Without Stale Resurrection** | Deleting alerts concurrently with background refreshes can cause deleted items to reappear in React state. `AlertContext` keeps a 60s `deletedIdsRef` tombstone map, `alerts.js` broadcasts `alerts_deleted` SSE events and recalculates `applications` alert counters on DELETE, and `Dashboard` uses sequence guards (`reqSeqRef`). | Per-process `sseClients` works for single-node hosts; serverless instances (`Vercel`) drop idle streams across cold starts, mitigated by `refreshIntervalSec` polling. |
| **Prompt-Injection Defenses on Gemini Chat** | Telemetry titles and URLs come from untrusted attackers. `aiProcessor.js` strips ASCII control chars, redacts `Bearer` tokens/`ns-` keys/`password=` pairs (`redactSensitiveData`), separates fresh telemetry, approved memory and conversation history from trusted instructions, and constrains Gemini to advisory responses with a 12s timeout. | Provider failures return an explicit error and preserve the question for retry; deterministic detection reports remain available. |

<p align="right">(<a href="#readme-top">back to top</a>)</p>

---

## Technology Stack

| Layer | Technology | Verified Responsibility |
| --- | --- | --- |
| Frontend | React `18.2`, React Router `6.22`, Vite `5.2` | Public landing site, owner console SPA routing, dev `/api` proxy |
| Visualization &amp; UI | Recharts `2.12`, Lucide React `0.376`, React Hot Toast `2.4` | Interactive security timelines/charts, consistent vector icons, live notifications |
| Backend Runtime | Node.js `20+` (verified on `24.20.0`), Express `4.18` | REST API, rule engine, SSE live feed, owner session middleware |
| Database | PostgreSQL via `pg` `8.21` | Relational schema, parameterized queries, transactional key creation/rotation, advisory startup locks |
| Security Controls | `bcryptjs` `2.4`, `jsonwebtoken` `9.0`, `express-rate-limit` `7.2`, Node `crypto` / `net` | Password hashing (cost 12), versioned JWT auth, route rate limiters, SHA-256 keys, CIDR/IPv6 normalization |
| AI Integration | `@google/generative-ai` `0.24` (`gemini-2.5-flash`) | Persistent contextual chat with explicit provider failures |
| Demo Client &amp; Hosting | Express + Axios (`minibank/`), Vercel (`vercel.json` + `api/index.js`) | Standalone simulation emitter, static asset build (`frontend/dist`) + Node serverless rewrite |

<p align="right">(<a href="#readme-top">back to top</a>)</p>

---

## Repository Structure

```text
NeuroShield/
├── api/
│   └── index.js                 # Vercel serverless entry point re-exporting Express app
├── backend/
│   ├── scripts/
│   │   └── reset-owner.js       # CLI owner password reset & session invalidation tool
│   ├── src/
│   │   ├── config/
│   │   │   ├── config.js        # Thresholds, owner username, JWT, attack constants
│   │   │   └── database.js      # pg.Pool setup, schema creation, migrations, seeders
│   │   ├── detection/
│   │   │   ├── anomalyDetection.js  # Admin access, privilege escalation, behavioral rules
│   │   │   ├── bruteForce.js        # Brute-force, suspicious login, high-rate windows
│   │   │   └── sqlInjection.js      # URI-safe SQL injection & XSS pattern matching
│   │   ├── middleware/
│   │   │   ├── apiKeyAuth.js    # X-API-Key SHA-256 verification & expiry check
│   │   │   ├── auth.js          # JWT verification + sessionVersion check
│   │   │   └── rateLimiter.js   # API (400/15m), Login (10/15m), Ingest (300/1m) limiters
│   │   ├── routes/              # alerts, apikeys, applications, auth, blockedIps, dashboard, incidents, ingest, insights, minibank
│   │   ├── services/
│   │   │   ├── aiProcessor.js   # Deterministic templates + optional Gemini 2.5 Flash chat
│   │   │   └── threatDetection.js # Log persistence, rule orchestration, deduplication, SSE broadcast
│   │   ├── utils/
│   │   │   └── security.js      # Key hashing/masking, IP normalization, redaction, sanitization
│   │   └── server.js            # Express app bootstrap, CORS, headers, health & SSE endpoints
│   ├── tests/
│   │   ├── owner-keys.test.js       # Isolated tests for owner auth & SHA-256 key lifecycle
│   │   └── security-workflows.test.js # SQLi/XSS, redaction, IP extraction, alert delete & SSE tests
│   ├── .env.example
│   └── package.json
├── docs/
│   ├── API.md                   # Complete endpoint & payload specification
│   └── assets/
│       └── screenshots/         # Verified landing & demo console screenshots
├── frontend/
│   ├── public/                  # Static NeuroShield SVG wordmarks, app icon, favicon
│   ├── src/
│   │   ├── api/client.js        # Axios instance (baseURL: '/api') & typed API helpers
│   │   ├── components/          # Charts, AlertCards, BrandLogo, Landing animations/carousel, Sidebar, Navbar
│   │   ├── context/             # AuthContext & AlertContext (SSE stream client)
│   │   ├── pages/               # Home, Login, Dashboard, LiveAlerts, ThreatAnalytics, AIInsights, Incidents, BlockedIPs, APIKeys, Applications, MiniBank, Settings
│   │   ├── App.jsx
│   │   ├── design.css
│   │   ├── index.css
│   │   └── main.jsx
│   ├── index.html
│   ├── package.json
│   └── vite.config.js           # Proxies /api/* -> http://localhost:5000 in development
├── minibank/                    # Optional standalone Express demo service forwarding logs on port 5001
│   ├── public/
│   ├── src/
│   ├── .env.example
│   └── package.json
├── .env.example
├── .gitignore
├── package.json                 # Root scripts (dev, start, build, vercel-build, install:all)
├── vercel.json                  # Build config + /api/* & SPA fallback rewrites
└── README.md
```

**Why root `api/index.js` exists**: Vercel automatically deploys serverless functions inside a root `api/` folder. Because backend source files live in `backend/`, `api/index.js` simply exports `require('../backend/src/server.js')` while `vercel.json` routes `/api/(.*)` traffic there cleanly alongside the Vite bundle in `frontend/dist/`.

<p align="right">(<a href="#readme-top">back to top</a>)</p>

---

## Getting Started

### Prerequisites

- **Node.js `20+`** (verified locally on `v24.20.0`) and **npm** (`12.0.2`).
- **PostgreSQL 14+** running locally (`postgresql://...`) or a hosted Neon PostgreSQL connection string (`DATABASE_URL`).
- **Google Gemini API key** (optional; required only for live LLM replies in the chat assistant).

### Installation

1. Clone the repository:

   ```bash
   git clone https://github.com/Scorpion950/NeuroShield.git
   cd NeuroShield
   ```

2. Install lockfile-pinned dependencies for root, backend, and frontend:

   ```bash
   npm ci
   npm ci --prefix backend
   npm ci --prefix frontend
   ```

   *(Optional)* If running the standalone `minibank/` demo service separately:

   ```bash
   npm ci --prefix minibank
   ```

3. Create your local environment file from the template:

   - **macOS / Linux:**
     ```bash
     cp backend/.env.example backend/.env
     ```
   - **Windows PowerShell:**
     ```powershell
     Copy-Item backend\.env.example backend\.env
     ```

4. Generate a strong `JWT_SECRET` (at least `32` characters):

   ```bash
   node -e "console.log(require('crypto').randomBytes(32).toString('hex'))"
   ```

5. Populate `backend/.env` with your `DATABASE_URL`, `JWT_SECRET`, `ADMIN_USERNAME`, initial `ADMIN_PASSWORD` (`12–72` UTF-8 bytes), and optional `GEMINI_API_KEY`. On first boot against a new PostgreSQL database, `initializeDatabase()` automatically creates tables, indexes, the owner user, and the internal MiniBank demo entry.

<p align="right">(<a href="#readme-top">back to top</a>)</p>

---

## Environment Variables

Confirmed directly from `backend/src/`, `minibank/src/`, `.env.example`, and `backend/.env.example`:

| Variable | Required | Default / Example | Location | Purpose |
| --- | --- | --- | --- | --- |
| `DATABASE_URL` | **Yes** | `postgresql://postgres:password@localhost:5432/neuroshield` | `backend/.env` / Vercel | PostgreSQL connection string (auto-enables SSL on `neon.tech` hosts unless `sslmode=` is set) |
| `JWT_SECRET` | **Yes** (Prod) | 32+ char hex secret | `backend/.env` / Vercel | Signs JWT tokens (`>= 32` chars enforced when `NODE_ENV=production`; ephemeral random bytes in dev if omitted) |
| `ADMIN_USERNAME` | Recommended | `yash` | `backend/.env` / Vercel | Single owner username allowed to sign in (`OWNER_USERNAME`) |
| `ADMIN_PASSWORD` | First boot / Reset | `""` | `backend/.env` (temporary) | Initial owner password (`12–72` UTF-8 bytes); remove from `.env` once seeded or rotated |
| `JWT_EXPIRES_IN` | Optional | `24h` | `backend/.env` / Vercel | JWT token lifetime |
| `GEMINI_API_KEY` | Optional | `""` | `backend/.env` / Vercel | Enables assistant responses; omitted = saved messages with retryable configuration errors |
| `FRONTEND_URL` | Optional | `""` | `backend/.env` / Vercel | Additional allowed CORS origin in production |
| `TRUST_PROXY` | Optional | `""` | `backend/.env` | Set `1` behind a local/Docker reverse proxy (`loopback, linklocal, uniquelocal`) |
| `PORT` | Optional | `5000` | `backend/.env` | HTTP listening port for standalone Node backend |
| `NODE_ENV` | Optional | `development` | `backend/.env` / Vercel | Enables strict `JWT_SECRET` enforcement & static dist serving in `production` |
| `MINIBANK_URL` | Optional | `http://localhost:5001` | `backend/.env` | Reference URL stored in config (`config.MINIBANK_URL`) |
| `MINIBANK_API_KEY` | Optional | `ns-...` (32+ chars) | `backend/.env` & `minibank/.env` | Shared ingestion key synced to `key-minibank-001` for standalone MiniBank forwarding |
| `MINIBANK_PORT` | Optional | `5001` | `minibank/.env` | Port for standalone MiniBank demo server |
| `NEUROSHIELD_URL` | Optional | `http://localhost:5000` | `minibank/.env` | Target NeuroShield API URL for standalone MiniBank log forwarding |
| `LOG_FORWARDER_DEBUG` | Optional | `false` | `minibank/.env` | Logs axios forwarding errors in standalone MiniBank |

> Note: The React frontend communicates via relative `/api` paths (`client.js`), so no frontend `VITE_*` environment variables are needed.

<p align="right">(<a href="#readme-top">back to top</a>)</p>

---

## Owner Login Configuration

NeuroShield operates strictly in **owner-only** mode (`backend/src/config/database.js` `seedAdmins()`, `backend/src/middleware/auth.js`):

1. **Username**: Configured via `ADMIN_USERNAME` (defaults to `yash` in `config.js` if unset).
2. **Initial Provisioning**: On first startup against an empty database, `ADMIN_PASSWORD` (`12–72` UTF-8 bytes) is required so `seedAdmins()` creates the `super_admin` owner account using `bcryptjs` (cost factor `12`).
3. **Existing Database Behavior & Warnings**:
   - Changing `ADMIN_PASSWORD` in `.env` alone does **not** overwrite an existing owner's password hash in PostgreSQL.
   - Startup `seedAdmins()` automatically sets `is_active = 0`, rewrites legacy non-owner usernames to `retired-<id>` with randomized password hashes, clears their email fields, and revokes any API keys not created by `OWNER_USERNAME` or `'system'`.
4. **Rotating or Resetting the Password**:
   - **Via Console (`Settings` -> `Password & Session Security`)**: Calls `PUT /api/auth/password`. Updating the bcrypt hash changes `sessionVersion` and invalidates every previously issued JWT immediately while keeping your active browser logged in with a fresh token.
   - **Via CLI (Locked out or existing DB reset)**: Stop the backend, set `ADMIN_PASSWORD` temporarily in `backend/.env` (or pass it in the environment), run:
     ```bash
     npm run reset-owner --prefix backend
     ```
     Then remove `ADMIN_PASSWORD` from `backend/.env` once completed.

In production (Vercel), set `ADMIN_USERNAME` permanently and `ADMIN_PASSWORD` during initial setup (removing/clearing `ADMIN_PASSWORD` afterwards does not lock out the seeded DB row). Any updates to Vercel environment variables require a new deployment before runtime serverless functions read the updated values.

<p align="right">(<a href="#readme-top">back to top</a>)</p>

---

## Running the Application

Run both the Express backend (`http://localhost:5000`) and Vite frontend (`http://localhost:5173`) concurrently from the repository root:

```bash
npm run dev
```

Or run components individually:

- **Backend only:** `npm run dev --prefix backend` (development) or `npm run start --prefix backend`
- **Frontend only:** `npm run dev --prefix frontend`
- **Production bundle build:** `npm run build`
- **Optional standalone MiniBank:** `npm run dev --prefix minibank` (listens on `http://localhost:5001`)

### Verify Backend Health

```bash
curl -s "http://localhost:5000/api/health"
```

Expected response (`200 OK`):

```json
{
  "status": "operational",
  "database": "connected",
  "platform": "NeuroShield",
  "version": "3.0.0",
  "timestamp": "2026-12-03T06:30:00.000Z"
}
```

Open `http://localhost:5173/` for the public landing page, or sign in via **Sign in** (`/login`) to open `/dashboard`.

### Common Troubleshooting

| Symptom | Likely Cause | Fix |
| --- | --- | --- |
| `503` on `/api/health` (`database: "unavailable"`) | PostgreSQL is not running or `DATABASE_URL` is invalid | Start PostgreSQL, verify `DATABASE_URL` in `backend/.env`, and restart backend |
| Startup error: `Set ADMIN_PASSWORD ... 12-72 bytes` | Empty database with missing initial `ADMIN_PASSWORD` | Set a temporary 12+ character `ADMIN_PASSWORD` in `backend/.env`, boot once, then clear it |
| Startup throws `JWT_SECRET must be configured` | Running with `NODE_ENV=production` and short/missing `JWT_SECRET` | Generate a `32+` char secret and set `JWT_SECRET` |
| `401` on login with valid password | `ADMIN_USERNAME` does not match the username entered | Sign in with the exact `ADMIN_USERNAME` value configured in `.env` |
| AI Assistant cannot respond | `GEMINI_API_KEY` unset, invalid, rate limited, or timed out (`12s`) | Check the key and `GEMINI_MODEL`, then retry the saved message |
| Port `5000` or `5173` already in use | Previous local server still running | Stop existing Node processes or override `PORT` (`backend/.env`) |

<p align="right">(<a href="#readme-top">back to top</a>)</p>

---

## Application Integration Guide

1. **Sign in** to the NeuroShield console and open **Applications** (`/applications`).
2. **Register an application** (`+ Register Application`). NeuroShield creates the application record and generates an initial `ns-...` ingestion key atomically.
3. **Save the key immediately** (the plaintext token is shown once; or issue/rotate additional keys anytime under **API Keys** `/apikeys`).
4. **Store the key securely** in your external application's backend environment (`process.env.NEUROSHIELD_API_KEY`) — never embed keys in browser bundles or query strings.
5. **Verify connectivity** without triggering test alerts or logs:

   ```bash
   curl -i "http://localhost:5000/api/ingest/verify" \
     -H "X-API-Key: ns-your-application-ingest-key"
   ```

6. **Submit structured telemetry** from your application backend:

   ```javascript
   // Safe server-side telemetry integration snippet (Node 18+ fetch)
   await fetch('http://localhost:5000/api/ingest/log', {
     method: 'POST',
     headers: {
       'Content-Type': 'application/json',
       'X-API-Key': process.env.NEUROSHIELD_API_KEY,
     },
     body: JSON.stringify({
       level: 'warn',
       message: 'Failed authentication attempt on synthetic test account',
       ip_address: '198.51.100.14',
       username: 'test.operator',
       endpoint: '/auth/login',
       method: 'POST',
       status_code: 401,
       metadata: { ip_source: 'reported_by_app' },
     }),
   });
   ```

7. **Enforce IP blocks in middleware** by querying `GET /api/blocked-ips/check/:ip` with the same `X-API-Key` header before serving sensitive routes.
8. **Revoke or rotate** compromised credentials in **API Keys** (`/apikeys`); revoked or expired keys immediately receive `403`.

<p align="right">(<a href="#readme-top">back to top</a>)</p>

---

## API Reference

The full specification covering request schemas, query filters, error codes, and sample payloads is documented in **[docs/API.md](docs/API.md)**.

| Functional Area | Base Prefix / Endpoints | Authentication |
| --- | --- | --- |
| Health | `GET /health`, `GET /api/health` | Public |
| Auth &amp; Settings | `/api/auth/login`, `/me`, `/password`, `/preferences` | `login` Public; rest Owner JWT |
| Applications | `GET`, `POST`, `PUT`, `DELETE` `/api/applications` | Owner JWT |
| API Keys | `GET`, `POST`, `PATCH /revoke\|/activate`, `POST /rotate`, `DELETE` `/api/apikeys` | Owner JWT |
| Event Ingestion | `GET /verify`, `POST /log`, `/batch`, `/event` under `/api/ingest` | Application `X-API-Key` |
| Alerts &amp; SSE | `GET`, `PATCH /:id/status`, `POST /bulk-action`, `DELETE` `/api/alerts`; `GET /api/events/stream` | Owner JWT |
| Dashboard | `GET /api/dashboard/stats`, `/recent-alerts`, `/system-health` | Owner JWT |
| Insights &amp; Trends | `GET /summary`, `/alert/:id`, `/trends`, `POST /chat` under `/api/insights` | Owner JWT |
| Incidents | `GET`, `POST`, `PATCH`, `DELETE` `/api/incidents` | Owner JWT |
| Blocked IPs | `GET`, `POST`, `DELETE` `/api/blocked-ips`; `GET /api/blocked-ips/check/:ip` | Owner JWT (`/check/:ip` allows `X-API-Key` or JWT) |
| MiniBank Simulator | `/api/minibank/*` (`/auth/*`, `/balance`, `/transfer`, `/transactions`, `/simulate/*`) | Owner JWT (Standalone app runs key-forwarded on `:5001`) |

<p align="right">(<a href="#readme-top">back to top</a>)</p>

---

## MiniBank Laboratory

NeuroShield ships an isolated demonstration application (**MiniBank**) specifically for testing and demonstrating detection workflows without targeting external or production systems:

- **Clear Simulation Boundaries**: MiniBank contains no real accounts, funds, or customer records. Synthetic scenarios pull source IP addresses exclusively from reserved **RFC 5737** documentation blocks (`192.0.2.0/24`, `198.51.100.0/24`, `203.0.113.0/24`) and set `metadata.is_simulated = true` (`ip_source: 'simulated_scenario'`). Live Alerts displays a visual **Simulated IP** badge on these events.
- **Two Ways to Run**:
  1. **Built-in Console Lab (`/minibank`)**: Authenticated directly in the UI via `POST /api/minibank/*`, pre-seeded as internal app `app-minibank-001`.
  2. **Standalone Express App (`minibank/`)**: Optional separate service forwarding real HTTP traffic and synthetic scenarios via `X-API-Key` (`MINIBANK_API_KEY`).
- **Implemented Demo Scenarios**: Brute Force (`1–50` failed attempts), SQL Injection (`1–20` test payloads), Suspicious Login (foreign country + Tor/VPN indicators), API Abuse (high-rate request burst), Unauthorized Admin Access (`403` admin probes), Privilege Escalation (role parameter tampering payloads), Abnormal Behavior (multi-IP endpoint sweep), and a combined **All Attacks** sequence.
- **Built-in Demo Fixtures**: Synthetic test accounts (`john.doe`, `jane.smith`, `bob.wilson`, `admin`) exist strictly inside the isolated mock MiniBank demo handlers for interactive form testing in `/minibank` — they have no access to NeuroShield's owner authentication (`users` table).

<p align="right">(<a href="#readme-top">back to top</a>)</p>

---

## Security Design and Limitations

### Implemented Protections

- Owner authentication hashed with `bcryptjs` (`cost = 12`) and bound to session-versioned JWT claims (`version = sha256(passwordHash)`).
- Application ingestion secrets stored strictly as SHA-256 `key_hash` digests with timing/lifecycle guards (`expires_at`, active parent app checks, owner scoping).
- Express rate limiters across general API (`400` / 15m), login failures (`10` / 15m), and log ingestion (`300` / 1m).
- Defensive HTTP response headers (`X-Content-Type-Options: nosniff`, `X-Frame-Options: DENY`, `Referrer-Policy`, `Permissions-Policy`) plus `Cache-Control: no-store` on `/api/*`.
- Strict CORS origin allowlist (`localhost` dev ports + configured `FRONTEND_URL`).
- Parameterized PostgreSQL queries throughout all routes and migrations (`$1, $2, ...` bindings).
- Secret redaction (`Bearer`, `ns-` keys, credential fields) and separate untrusted JSON context before Gemini prompt assembly.

### Current Architectural Limitations

- **Detection Coverage**: Signature matching and fixed rate thresholds can trigger false positives on unusual legitimate payloads and can be evaded by obfuscation techniques outside the 8 configured rule sets.
- **In-Process Detection Windows &amp; SSE**: `requestWindows`, `excessWindowMap`, `userActivityMap`, and `sseClients` reside in Node process memory. On horizontally scaled hosts or serverless runtimes (such as Vercel functions across cold starts), sliding counters and open SSE connections are not shared across instances. Persistent multi-instance deployments require an external store/pub-sub layer (e.g., Redis), which is not currently implemented.
- **Application-Level IP Blocklist**: Recording an IP in `blocked_ips` does **not** alter operating system or CDN firewall rules automatically; target applications must query `GET /api/blocked-ips/check/:ip` to enforce blocks.
- **Telemetry Integrity &amp; Proxy Attribution**: Client IP accuracy depends on monitored apps forwarding truthful event metadata or running behind non-spoofable proxies; VPNs, NAT, and Tor exit nodes limit identity attribution.
- **AI Guidance**: Gemini is advisory only and receives bounded fresh telemetry; deterministic detection rules govern real-time classification.

<p align="right">(<a href="#readme-top">back to top</a>)</p>

---

## Testing and Verification

| Check | Command | Environment / Scope |
| --- | --- | --- |
| Backend unit &amp; route tests | `npm test --prefix backend` | Uses Node built-in `node:test` runner (`owner-keys.test.js`, `security-workflows.test.js`) against real Express routers/middleware with an **in-memory mocked database adapter**; assistant tests also offer opt-in isolated PostgreSQL coverage. Covers owner auth, JWT invalidation, SHA-256 keys, SQLi/XSS `%`-decoding, secret redaction, IP extraction, blocked IP checks, incident pagination, and alert single/bulk deletion + SSE events (10 default tests; PostgreSQL integration is skipped unless explicitly configured). |
| Frontend production build | `npm run build --prefix frontend` | Compiles React + Vite production assets to `frontend/dist/`. |
| Live DB &amp; Console Verification | Manual (`npm run dev` + `GET /api/health`) | Live PostgreSQL migrations, SSE delivery, Recharts rendering, and responsive breakpoints (`320px–1920px`) are verified against a running PostgreSQL instance and browser. Automated integration tests against live Postgres and frontend Jest/Vitest specs are not yet configured. |

<p align="right">(<a href="#readme-top">back to top</a>)</p>

---

## Vercel Deployment

The repository is structured for unified deployment on Vercel (`vercel.json`):

- **Build command:** `npm run vercel-build` (`npm install` across `backend/` & `frontend/`, then builds `frontend/dist/`).
- **Output directory:** `frontend/dist`.
- **Rewrites:** `/api/(.*)` -> `/api/index.js`; `/.*` -> `/index.html` (SPA fallback).

### Deploying

1. Import `https://github.com/Scorpion950/NeuroShield` into Vercel (keep root directory `.` and use repository `vercel.json` defaults).
2. Configure environment variables in **Vercel Project Settings -> Environment Variables**:
   - Required: `DATABASE_URL` (e.g. Neon PostgreSQL), `JWT_SECRET` (`>= 32` characters), `ADMIN_USERNAME`, `FRONTEND_URL` (your assigned `https://...vercel.app` origin), and initial `ADMIN_PASSWORD` (for first boot against a fresh DB; clear/remove after the initial deploy seeds your owner row).
   - Optional: `GEMINI_API_KEY`, `MINIBANK_API_KEY`.
   - *Important:* Updating your local `.env` files never updates Vercel runtime configuration; changes made in Vercel's UI apply only after redeploying.
3. Verify the deployed commit & health:
   - Check the active deployment commit SHA in Vercel matches your intended branch commit.
   - Request `GET https://<your-deployment-domain>/api/health` and confirm `200 OK` (`database: "connected"`).
4. **Serverless Operational Caveat**: Vercel sets `VERCEL` at runtime so `trust proxy` and `x-vercel-forwarded-for` parsing activate automatically. However, because serverless functions are ephemeral, long-lived SSE connections (`GET /api/events/stream`) and per-process sliding counters will reset on cold starts; the frontend compensates with SSE reconnect backoff plus configurable polling intervals (`Settings`).

<p align="right">(<a href="#readme-top">back to top</a>)</p>

---

## Roadmap

### Already Implemented

- [x] PostgreSQL schema initialization, indexes, and automatic legacy plaintext API key hashing migration
- [x] Owner-only bcrypt authentication with session-versioned JWT revocation
- [x] 8 deterministic security detection rules with active-alert deduplication and SSE live broadcast
- [x] Scoped SHA-256 `X-API-Key` lifecycle (`create`, `verify`, `rotate`, `revoke`, `activate`, `delete`)
- [x] Incident CRUD lifecycle, alert correlation, Recharts analytics, CSV export, and Blocked IPs `/check/:ip` lookup
- [x] Gemini security assistant with PostgreSQL conversations, approved memory, bounded context, and retry-safe failures
- [x] Public landing page with responsive navigation, interactive console preview, and single-slide workflows carousel

### Partially Implemented / Architectural Tradeoffs

- [~] Real-time SSE and brute-force/rate sliding windows (functional in single-instance Node; requires shared Redis state for serverless or clustered deployments)
- [~] Automated testing (Express routers, key hashing, detection rules, and IP utils cover owner/security routes and assistant validation; assistant PostgreSQL integration is opt-in; automated React component coverage remains limited)

### Planned Improvements

- [ ] Shared Redis backend for multi-instance detection windows, rate limiters, and SSE pub/sub fan-out
- [ ] Broader PostgreSQL integration coverage and automated frontend Playwright CI workflow
- [ ] Exportable compliance/incident summary reports (PDF / JSON audit bundles)
- [ ] Webhook notification targets (Slack / Discord / generic signed webhooks) for `critical` alerts

<p align="right">(<a href="#readme-top">back to top</a>)</p>

---

## Persistent assistant and memory

The Security Assistant is available throughout the authenticated console. Desktop uses a 760px workspace with expansion; mobile uses the visual viewport with safe-area spacing. Closing it or changing pages keeps the active conversation. History supports reopening, renaming, deleting, and loading earlier messages. PostgreSQL stores the content; localStorage contains only the selected conversation ID. Markdown rendering rejects HTML, remote images and unsafe links, and scrolls code/tables internally.

Use **Memory settings ? Approve and save memory** to persist a preference or non-sensitive monitoring context. No telemetry, model output, or conversation is automatically converted into memory. Memories can be edited, individually deleted, or cleared after confirmation. Disabling memory prevents saves, edits and retrieval for subsequent requests; an already-running provider request cannot retract context already sent. Deleting a conversation leaves memory intact. Memory is capped at 100 entries of 500 characters; credential/log/score patterns are rejected conservatively. Do not enter secrets into chat or memory: redaction is defense in depth, not a guarantee for arbitrary text.

**Migration before deployment:** configure `DATABASE_URL` for the target database and run:

```bash
npm run migrate:assistant --prefix backend
```

`backend/src/config/assistantMigration.js` additively creates `assistant_settings`, `assistant_conversations`, `assistant_messages`, `assistant_memories`, and `assistant_usage`, including owner foreign keys, ordering/uniqueness indexes and PostgreSQL text search. It is idempotent, also runs during normal startup, and does not reset existing records. The standalone migration does not invoke owner seeding or unrelated migrations. The database role needs schema/table/index creation permission. Deploy after migration succeeds.

Keep `GEMINI_API_KEY` server-only. Optional `GEMINI_MODEL` defaults to the existing `gemini-2.5-flash`; verify model availability for your account when changing it. The existing `@google/generative-ai` SDK is retained (upstream deprecated); responses are non-streaming with a 12-second provider timeout. Errors and rate limits preserve messages for retry. PostgreSQL request IDs, per-conversation leases, and an eight-attempt/minute owner limit protect retries across Vercel instances. A terminated function's lease expires after 45 seconds. `/api/insights/chat` now returns 410 so stale clients refresh rather than submit browser-owned history.

Context includes the last 16 completed messages, a bounded 6,000-character extractive summary of older messages, at most eight approved memories ranked with PostgreSQL text search, and selected current evidence plus bounded recent telemetry. Original messages are preserved. Summaries are lossy conversation context, never a source of saved memories. Long technical messages may be truncated in model context. Telemetry takes precedence over remembered statements; MiniBank and documentation IP ranges are identified as synthetic. The model has no action tools.

Validation commands:

```bash
npm test --prefix backend
npm run build --prefix frontend
# Optional: set TEST_DATABASE_URL in the process environment, then:
node --test backend/tests/assistant.test.js
```

The opt-in integration test uses real PostgreSQL in a randomly named `assistant_test_*` schema, removes only that schema, and mocks Gemini and the owner session. Default tests cover validation, context isolation, unavailable-provider errors and unauthenticated routes alongside existing regressions. Live Gemini availability and response quality require a separate smoke test; browser fixtures do not establish live database persistence.

## Contributing

NeuroShield is primarily maintained as an individual engineering portfolio project, though bug reports and constructive pull requests are welcome:

1. Open an issue at [GitHub Issues](https://github.com/Scorpion950/NeuroShield/issues) to discuss bugs or proposed improvements.
2. Create a feature branch (`git checkout -b fix/short-description`).
3. Ensure backend tests and frontend build pass cleanly before opening a pull request:
   ```bash
   npm test --prefix backend
   npm run build --prefix frontend
   ```
4. Never include `.env` files, credentials, or local database dumps in commits.

<p align="right">(<a href="#readme-top">back to top</a>)</p>

---

## Author

**Yash Anant Gaikwad**

- GitHub: [@Scorpion950](https://github.com/Scorpion950)
- Repository: [Scorpion950/NeuroShield](https://github.com/Scorpion950/NeuroShield)

<p align="right">(<a href="#readme-top">back to top</a>)</p>

---

## License

No `LICENSE` file is currently included in this repository. All rights remain reserved by the author unless an explicit open-source license file is added.

<p align="right">(<a href="#readme-top">back to top</a>)</p>

---

## Acknowledgments

- [Best-README-Template](https://github.com/othneildrew/Best-README-Template) — Documentation layout structure
- [React](https://react.dev/) &amp; [Vite](https://vite.dev/) — Frontend UI architecture and build toolchain
- [Express](https://expressjs.com/) &amp; [node-postgres (`pg`)](https://node-postgres.com/) — Backend API and PostgreSQL persistence layer
- [Recharts](https://recharts.org/) &amp; [Lucide](https://lucide.dev/) — Telemetry visualization and iconography
- [Google Gemini API (`@google/generative-ai`)](https://ai.google.dev/) — Optional LLM-assisted security chat analysis

<p align="right">(<a href="#readme-top">back to top</a>)</p>
