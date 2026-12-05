# FarmShare AI
**Share Equipment. Empower Farmers. Grow Together.**

FarmShare AI is a full-stack, AI-powered community agricultural equipment sharing ecosystem connecting small and marginal farmers with local agricultural machinery owners across Tamil Nadu.

---

## Core Capabilities
- **8 Equipment Categories (28 Demo Listings)**: Land Preparation, Sowing & Planting, Irrigation, Crop Protection, Harvesting, Post-Harvesting, Transportation, and Small Farming Tools.
- **Role-Based Dashboards**:
  - **Farmer**: Location-based discovery, AI matching, booking tracker, booking history, ratings & reviews, and Tamil Voice AI.
  - **Equipment Owner**: Fleet CRUD with image upload, availability date blocking, booking request accept/reject/complete, and monthly revenue analytics.
  - **Admin**: Owner verification approvals, reported listing moderation, user & equipment management, and category distribution analytics.
- **AI Equipment Matching Engine (`POST /api/ai/match`)**: Scores database-verified machinery (`0–100`) using crop fit, farming activity, specifications/acres, Haversine distance, date availability, budget, and condition—using Google Gemini (`gemini-4-hydrogen`) with a deterministic fallback.
- **What Equipment Do I Need? (`POST /api/ai/activity-plan`)**: Generates sequenced required/optional equipment recommendations and budget estimates per farming activity.
- **Farm Voice AI (`POST /api/ai/voice`)**: Tamil (`ta-IN`) and English (`en-IN`) speech/text natural-language equipment discovery and booking guidance.
- **Accessible Map & List Discovery**: Interactive Leaflet + OpenStreetMap discovery paired with a keyboard-friendly **List view** alternative and **Low-Data Mode** across Thanjavur, Trichy, Madurai, Coimbatore, Salem, Erode, and Chennai.

---

## Architecture Overview (`/server` & `/src`)

```text
+-------------------------------------------------------------------------+
|                        Client (React 19 + Vite)                         |
|  src/App.tsx (Skip link, <main id="main">, Auth/Equipment Modal host)   |
|  ├── src/lib/{api.ts, useFocusTrap.ts}                                  |
|  └── src/components/                                                    |
|      ├── Navbar.tsx, AuthModal.tsx, EquipmentModal.tsx                  |
|      ├── MarketplaceView.tsx ──(React.lazy)──▶ EquipmentMap.tsx (Leaflet)
|      ├── AiMatcherView.tsx, ActivityGuideView.tsx, FarmVoiceAssistant   |
|      └── RoleDashboardView.tsx (React.lazy switch)                      |
|          └── dashboard/{FarmerDashboard, OwnerDashboard (Recharts),     |
|                         AdminDashboard, StatCard, BookingTable}         |
+------------------------------------+------------------------------------+
                                     │ HTTPS / REST JSON (/api/*)
                                     ▼
+-------------------------------------------------------------------------+
|                   Server (Express + TypeScript, port 3000)              |
|  server.ts (mounts Vite dev middlewares or serves dist/ in production)  |
|  └── server/app.ts                                                      |
|      ├── middleware/security.ts (Helmet CSP, CORS, rate-limit cleanup)  |
|      ├── middleware/errorHandler.ts (AppError, validateBody, asyncWrap) |
|      ├── auth.ts (1d JWT, async bcryptjs hash/compare, RBAC guards)     |
|      ├── db.ts (SQLite + WAL + Haversine UDF + composite indexes)       |
|      ├── ai.ts (Gemini gemini-4-hydrogen + batched N+1-free fallback)   |
|      └── routes/                                                        |
|          ├── auth.routes.ts     (register, login 5/min, gated demo)     |
|          ├── equipment.routes.ts(categories, catalog, upload magic-byte)|
|          ├── bookings.routes.ts (conflicts, FSM transitions, reviews)   |
|          ├── owner.routes.ts    (fleet KPIs, revenue chart series)      |
|          ├── admin.routes.ts    (verifications, reports, moderation)    |
|          └── ai.routes.ts       (match, activity-plan, bilingual voice) |
+-------------------------------------------------------------------------+
```

---

## Quick Start (Live Full-Stack Runtime)

```bash
npm install
npm run dev
```

Open `http://localhost:3000`.

### Production Build & Start
```bash
npm run build
npm start
```
(`npm start` runs `NODE_ENV=production tsx server.ts`.)

---

## Environment Variables & Security Notes (`.env.example`)
- `GEMINI_API_KEY` — Google Gemini API key (server-side only; falls back cleanly to deterministic scoring & Tamil/English keyword intelligence when unset).
- `FARMSHARE_DB_PATH` — Optional SQLite path override (defaults to `./farmshare.db`; isolated in `os.tmpdir()` during tests).
- `JWT_SECRET` — **Mandatory in `NODE_ENV=production` (minimum 32 characters)**; auto-generates an ephemeral secret only in local development/test. Tokens expire after **1 day (`1d`)**.
- `ALLOWED_ORIGINS` — Optional comma-separated list of trusted CORS origins.
- `ENABLE_DEMO_LOGIN` — Set to `"true"` to enable `GET /api/auth/demo-accounts` and `POST /api/auth/demo-login`. Defaults to enabled only when `NODE_ENV !== "production"`; returns `404` when disabled.
- `ENABLE_DEMO_ADMIN` — Set to `"true"` to allow `demo-login` (and demo account listing) for seeded admin accounts. Disabled by default even in development.
- `ADMIN_PASSCODE` — Optional passcode for platform admin setup.

### Security Hardening Highlights
- **Authentication & Rate Limiting**: Passwords use async `bcryptjs` hashing/comparison (`hash`/`compare`, 10 salt rounds). `POST /api/auth/login` enforces a strict `5 req/min` limiter keyed by `IP + normalized email`, and `createRateLimiter` periodically sweeps expired buckets to prevent unbounded memory growth.
- **Helmet CSP**: Enforces `Content-Security-Policy` (`default-src 'self'`, `img-src 'self' data: blob: https://*.tile.openstreetmap.org`, `style-src 'self' 'unsafe-inline'`, `connect-src 'self'` (+ WebSocket in Vite dev), `script-src 'self'` (+ `'unsafe-inline'` only in Vite dev mode)).
- **Upload Verification**: `POST /api/upload` inspects magic-byte signatures for JPEG, PNG, and WebP rather than trusting file extensions or MIME headers.
- **Strict State Transitions & RBAC**: Bookings validate ownership and finite-state transitions (`Pending -> Accepted | Rejected | Cancelled`, `Accepted -> Completed | Cancelled`), block self-booking (`400`) and overlapping reservations/blocked dates (`409`), and restrict reviews strictly to `Completed` bookings (`POST /api/reviews`).

---

## Automated Testing & CI

```bash
npm run lint           # TypeScript strict type-check (tsc --noEmit)
npm run lint:eslint    # ESLint + typescript-eslint + React Hooks rules
npm test               # Vitest API, security, and React + vitest-axe tests
npm run test:coverage  # V8 coverage report across server/ (thresholds: 80% lines, 70% branches)
npm run test:e2e       # Playwright Chromium end-to-end & keyboard-only workflow tests
```

- **Continuous Integration (`.github/workflows/ci.yml`)**: Runs on every push to `main`/`master` and every pull request (`npm install` -> `npm run lint && npm run lint:eslint` -> `npm run test:coverage` -> `npm run build`).
- **Accessibility Verification**: Component suites (`AuthModal`, `Navbar`, `MarketplaceView`, `EquipmentModal`) run `vitest-axe` automated checks, and Playwright tests verify keyboard-only navigation (skip link, `List view`, modal focus trapping, and `Escape` focus restoration).

---

## API Documentation Summary

| Endpoint | Method | Auth | Description |
| :--- | :--- | :--- | :--- |
| `/api/health` | `GET` | Public | API health status check |
| `/api/auth/register` | `POST` | Public | Register a Farmer or Equipment Owner |
| `/api/auth/login` | `POST` | Public | Authenticate with email & password (5/min per IP+email) |
| `/api/auth/demo-accounts` | `GET` | Gated | List demo accounts (`404` if demo disabled; excludes admin unless `ENABLE_DEMO_ADMIN=true`) |
| `/api/auth/demo-login` | `POST` | Gated | Sign into a demo account (`404` if disabled; blocks admin unless `ENABLE_DEMO_ADMIN=true`) |
| `/api/auth/me` | `GET` | Bearer | Fetch current user & profile |
| `/api/auth/profile` | `PUT` | Bearer | Update farmer or owner profile |
| `/api/notifications` | `GET` | Bearer | Fetch recent user notifications |
| `/api/notifications/read` | `PATCH` | Bearer | Mark notifications as read |
| `/api/categories` | `GET` | Public | List all 8 equipment categories |
| `/api/equipment` | `GET` | Public | Search, filter, and distance-sort listings |
| `/api/equipment/:id` | `GET` | Public | Equipment details, blocked/booked dates, reviews |
| `/api/equipment` | `POST` | Owner/Admin | Create new equipment listing |
| `/api/equipment/:id` | `PUT/DELETE` | Owner/Admin | Update or delete owned listing |
| `/api/equipment/:id/availability` | `POST` | Owner/Admin | Block or unblock unavailable dates |
| `/api/upload` | `POST` | Owner/Admin | Upload equipment image (magic-byte validated JPEG/PNG/WebP, 5 MB max) |
| `/api/bookings` | `GET` | Bearer | List role-scoped bookings (Farmer/Owner see own; Admin sees all) |
| `/api/bookings/:id` | `GET` | Bearer | Inspect single booking (participant or Admin only) |
| `/api/bookings` | `POST` | Farmer/Admin | Submit booking with conflict & self-booking prevention |
| `/api/bookings/:id/status` | `PATCH` | Role-checked | Accept, Reject, Complete (Owner/Admin) or Cancel (Farmer/Owner/Admin) |
| `/api/reviews` | `POST` | Farmer | Submit 1–5 star review (strictly after booking status is `Completed`) |
| `/api/reports` | `POST` | Bearer | Report a listing issue to Admin |
| `/api/owner/overview` | `GET` | Owner/Admin | Owner KPIs, fleet, bookings, monthly chart |
| `/api/admin/overview` | `GET` | Admin | Platform totals, verifications, reports, analytics |
| `/api/admin/verifications/:ownerUserId` | `PATCH` | Admin | Approve or reject owner verification |
| `/api/admin/reports/:id` | `PATCH` | Admin | Resolve/dismiss report or flag equipment |
| `/api/admin/users/:id/status` | `PATCH` | Admin | Activate or deactivate non-admin user accounts |
| `/api/admin/equipment/:id/status` | `PATCH` | Admin | Set listing status (`active`, `paused`, or `flagged`) |
| `/api/ai/match` | `POST` | Public | AI Equipment Matching Engine (`0–100` scores) |
| `/api/ai/activity-plan` | `POST` | Public | "What Equipment Do I Need?" sequence planner |
| `/api/ai/voice` | `POST` | Public | Farm Voice AI (Tamil & English assistant) |

---

## Design Decisions
- **Single-Runtime Express + TypeScript Backend**: Consolidated API, static serving, and Vite dev middleware into `server.ts` + modular `server/routes/*` (removing the duplicate Python FastAPI reference) so schema, validation, and security controls stay single-sourced.
- **SQLite with Composite Indexes & Batched AI Availability**: Kept zero-dependency SQLite (`better-sqlite3`) with Haversine UDF and composite indexes on `bookings`, `equipment_availability`, `equipment`, and `notifications`; `recommendEquipment` batches date availability into `Set` lookups and parses JSON fields once per row to eliminate N+1 queries.
- **Deterministic AI Fallback**: `server/ai.ts` wraps Google Gemini (`gemini-4-hydrogen`) around a 7-factor deterministic agronomy scorer and bilingual Tamil/English keyword parser so core search, planning, and voice workflows remain reliable even without an API key or on unstable rural connections.
- **Code-Splitting Heavy UI Chunks**: `RoleDashboardView` (Recharts analytics) and `EquipmentMap` (Leaflet tiles) load on demand via `React.lazy` and `<Suspense>`, keeping initial marketplace load lightweight while offering an accessible **List view** and **Low-Data Mode** for low-bandwidth devices.
