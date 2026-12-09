# FarmShare AI

**Share Equipment. Empower Farmers. Grow Together.**

FarmShare AI is a full-stack, AI-powered community agricultural equipment sharing ecosystem connecting small and marginal farmers with verified local agricultural machinery owners across Tamil Nadu.

---

## Problem -> Solution -> Impact

- **Problem**: Small and marginal farmers (85%+ of holdings in Tamil Nadu) face seasonal labor shortages and prohibitive capital costs to purchase machinery (tractors, rice transplanters, combine harvesters, drone sprayers, solar pumps, and small tools), while local equipment owners frequently leave machinery idle outside short peak windows.
- **Solution**: FarmShare AI provides a district-aware, bilingual (Tamil & English) equipment marketplace backed by transparent hourly/daily pricing, real-time calendar conflict prevention with nearby same-category alternatives (`GET /api/equipment/:id/alternatives`), Pickup/Delivery fulfillment and intended-use tracking, contact-after-acceptance privacy (owner and farmer phone numbers revealed only after booking acceptance), Leaflet map + Low-Data rural browsing, an explainable 7-factor AI Equipment Matcher (`POST /api/ai/match`), an Activity Stage Mechanization Planner (`POST /api/ai/activity-plan`), and Farm Voice AI (`POST /api/ai/voice`).
- **Estimated Community Impact** _(illustrative operational estimates)_:
  - **Estimated 40–60% lower seasonal mechanization outlay** compared to owning or hiring unverified brokered machinery during peak paddy/sugarcane windows.
  - **Estimated 25–35% higher seasonal equipment utilization** for local agri-entrepreneurs and FPO custom-hiring centers via conflict-free multi-day/hourly scheduling, Pickup/Delivery coordination, and automatic nearby alternative suggestions on busy dates.
  - **Trusted community contact privacy & zero-connectivity-barrier access**: Phone numbers stay protected until a booking is accepted, while Low-Data Mode + deterministic Tamil/English fallback keep search, voice matching, and booking functional on 2G/3G networks and when external AI APIs are throttled.

---

## Live Demo & Screenshots

- **Live Preview**: [FarmShare AI Dev Preview](https://ais-dev-2mqcsnkbkzdrcitowctzie-714881716276.asia-southeast1.run.app)
- **Visual Walkthrough**:
  - **Marketplace Storefront & Onboarding Guide**: Hero banner with Thanjavur paddy imagery (`WebP` optimized), dismissible 3-step _How FarmShare AI Works_ guide, 8 machinery categories, district filter, Grid / Keyboard List / Leaflet Map views, and Low-Data Mode.
  - **Explainable AI Equipment Matcher**: Side-by-side 7-factor score breakdown (`Activity`, `Crop`, `Farm Fit`, `Proximity`, `Available`, `Budget`, `Condition`) with transparent `0–100` ranking.
  - **Farm Voice AI (தமிழ் & English)**: Bilingual voice/text assistant with no-mic keyboard fallback, visual playback captions, and direct equipment booking links.
  - **Role Dashboards**: Farmer booking tracker & ratings, Owner fleet & monthly revenue chart (with accessible HTML data table toggle), and Admin verification & moderation console.

---

## Features-to-Requirements Traceability

| Requirement                                 | Backend API / Service                                                                   | Frontend Component / UI Feature                                                  |
| :------------------------------------------ | :-------------------------------------------------------------------------------------- | :------------------------------------------------------------------------------- |
| **8 Agricultural Machinery Categories**     | `GET /api/categories`, `seed.ts` (28 listings)                                          | `MarketplaceView.tsx`, category filter chips                                     |
| **Location-Based Discovery & Maps**         | `GET /api/equipment` (`Haversine` UDF + geo indexes)                                    | `EquipmentMap.tsx` (Leaflet OSM), `MarketplaceEquipmentCard.tsx`                 |
| **Low-Data & Accessible List View**         | Paginated `equipmentService.ts`, WebP imagery, Brotli/Gzip                              | `MarketplaceView.tsx` Low-Data toggle & keyboard `List view`                     |
| **AI Equipment Matching (Gemini + Rule)**   | `POST /api/ai/match` (`server/ai.ts`, bounding-box prefilter)                           | `AiMatcherView.tsx` (7-factor explainable progress bars)                         |
| **Farming Activity Stage Planner**          | `POST /api/ai/activity-plan` (`server/ai.ts`)                                           | `ActivityGuideView.tsx` (step sequence + budget summary)                         |
| **Tamil & English Voice Assistant**         | `POST /api/ai/voice` (`server/ai.ts`, `ta-IN`/`en-IN`)                                  | `FarmVoiceAssistant.tsx` (Web Speech + text + visual captions)                   |
| **Conflict-Free Booking & Pickup/Delivery** | `POST /api/bookings` (atomic SQL tx, `fulfillment`, `delivery_village`, `intended_use`) | `EquipmentModal.tsx` (bilingual form), `FarmerDashboard.tsx`, `BookingTable.tsx` |
| **Unavailable-Date Nearby Alternatives**    | `GET /api/equipment/:id/alternatives`, `409` conflict `alternatives` payload            | `EquipmentModal.tsx` (`aria-live` bilingual _Similar equipment nearby_ panel)    |
| **Transparent Cost & Community Groups**     | `shared/costEstimator.ts`, `/api/group-bookings`, `GET /api/farmers/nearby`             | `CostEstimatorPanel.tsx`, `GroupBookingFields.tsx`, `FarmerGroupBookingsSection` |
| **Live Weather Farming Advisory**           | `GET /api/weather` (`weatherService.ts` + Open-Meteo proxy + fallback)                  | `WeatherContextBanner.tsx` (in Equipment Modal & Activity Planner)               |
| **Contact Privacy & Conditional Reveal**    | `GET /api/bookings`, `GET /api/bookings/:id`, phone stripped on public endpoints        | `FarmerDashboard.tsx` (`tel:` Call link only when `Accepted` / `Completed`)      |
| **Disputes, Doc Verification & Audit Logs** | `/api/disputes`, `/api/equipment/:id/verification`, `/api/admin/audit-logs`             | `FarmerDisputesSection`, `OwnerFleetTable` (RC Verify), `AdminDisputesAndAudit`  |
| **Owner Verification, Reviews & Admin**     | `owner.routes.ts`, `reviews.routes.ts`, `adminService.ts`                               | `OwnerDashboard.tsx`, `AdminDashboard.tsx` (approve, flag, toggle active)        |

---

## Architecture Overview (`/shared`, `/server` & `/src`)

```text
+-------------------------------------------------------------------------+
|                   Shared Domain Layer (/shared)                         |
|  shared/{constants.ts, types.ts, formatters.ts, costEstimator.ts}           |
+------------------------------------+------------------------------------+
                                     │
          +--------------------------+--------------------------+
          ▼                                                     ▼
+---------------------------------------+ +---------------------------------------+
|       Client (React 19 + Vite 8)      | |    Server (Express + TS, port 3000)   |
|  src/App.tsx (ErrorBoundary per view, | |  server.ts + server/app.ts            |
|    skip link, <main>, EN/தமிழ் toggle)| |  ├── routes/*.routes.ts (thin Zod)    |
|  ├── lib/{api.ts, formatters.ts,      | |  ├── middleware/{security,            |
|  │       useFocusTrap.ts}             | |  │     errorHandler, requestLogger}   |
|  └── components/                      | |  ├── auth.ts (1d JWT + Zod + bcrypt)  |
|      ├── ui/{Button, Badge, ...}      | |  ├── db.ts + dbMigrations.ts (SQLite) |
|      ├── marketplace/{Filters, ...}   | |  ├── lib/{cache.ts, imageMetadata}  |
|      ├── equipment/{CostEstimator,...}| |  ├── ai/{matching, matchingScoring,   |
|      ├── activity/, ai/, voice/, auth/| |  │     activityPlan, voice, gemini}   |
|      └── dashboard/{farmer/, admin/,  | |  ├── services/{auth, booking, group,  |
|          Owner*, StatCard}            | |  │     dispute, weather, audit, ...}  |
|                                       | |  └── seed/{categories, users, ...}    |
+---------------------------------------+ +---------------------------------------+
```

---

## Accessibility Statement

FarmShare AI is designed and continuously tested to conform with **WCAG 2.1 Level AA**:

- **Keyboard & Focus Management**: Skip-to-main-content link, logical heading order (`h1 -> h2 -> h3`), modal focus trapping (`useFocusTrap`), `Escape` focus restoration, and high-contrast `2px` `#14532D` focus-visible rings.
- **Bilingual Screen-Reader Support**: Global `EN / தமிழ்` header toggle synchronizes `<html lang="en|ta">`, Tamil machinery names carry explicit `lang="ta"` attributes, and async status/error regions announce via `aria-live="polite"` and `role="alert"`.
- **Chart Data Alternatives**: Every Recharts visualization (`OwnerRevenueChart`, `AdminDashboard` category chart) includes a screen-reader `<figcaption>` summary plus a toggleable `"View data table"` HTML table.
- **No-Mic Voice Assistant & Motion/Contrast Preferences**: `FarmVoiceAssistant` operates 100% via text input or sample prompts without requiring a microphone, shows visual captions during Text-to-Speech playback, and honors `prefers-reduced-motion: reduce` and `prefers-contrast: more`.
- **Automated Verification**: Component tests enforce `vitest-axe`, and Playwright end-to-end tests execute Chromium `@axe-core/playwright` (`wcag2a`, `wcag2aa`, `wcag21a`, `wcag21aa`) scans across every view and verify zero horizontal overflow down to `320px` viewports.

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
- `JWT_SECRET` — **Mandatory in `NODE_ENV=production` (minimum 32 characters)**; auto-generates an ephemeral secret only in local development/test. Tokens expire after **1 day (`1d`)** and support revocation via `token_version`.
- `ALLOWED_ORIGINS` — Optional comma-separated list of trusted CORS origins.
- `ENABLE_DEMO_LOGIN` — Set to `"true"` to enable `GET /api/auth/demo-accounts` and `POST /api/auth/demo-login`. Defaults to enabled only when `NODE_ENV !== "production"`; returns `404` when disabled.
- `ENABLE_DEMO_ADMIN` — Set to `"true"` to allow `demo-login` (and demo account listing) for seeded admin accounts. Disabled by default even in development.
- `ENABLE_PAYMENT_SANDBOX` — Set to `"true"` to enable simulated booking test references on `POST /api/bookings/:id/payment-sandbox`. Disabled by default (`403 PAYMENT_SANDBOX_DISABLED`); never accepts or stores real card data.
- `DISABLE_EXTERNAL_WEATHER` — Set to `"true"` to bypass external Open-Meteo requests and return the graceful unavailable advisory response immediately (useful in air-gapped CI/tests).
- `ADMIN_PASSCODE` — Optional passcode for platform admin setup.

### Database Migrations & Rollback Safety

- Schema upgrades run idempotently through `schema_migrations` in `server/dbMigrations.ts` inside SQLite transactions. Back up `farmshare.db` (`sqlite3 farmshare.db ".backup farmshare.bak.db"`) before production upgrades; restoring the snapshot cleanly rolls back schema additions.

### Security Hardening Highlights

- **Authentication, Revocation & Lockout**: Passwords use async `bcryptjs` hashing/comparison (10 rounds). `users.token_version` invalidates prior sessions on `POST /api/auth/logout-all`, password change, or admin deactivation. `login_lockouts` enforces a 15-minute `429` lockout after 10 failed login attempts.
- **Persistent SQLite Rate Limiting**: `rate_limits` stores request counters across restarts; `POST /api/auth/login` enforces `5 req/min` per IP + normalized email.
- **Helmet CSP & Sensitive Caching**: Enforces `style-src 'self'` (plus `style-src-attr 'unsafe-inline'` for Leaflet positioning), `Permissions-Policy`, `Cross-Origin-Embedder-Policy`, and `Cache-Control: no-store` on `/api/auth` and `/api/bookings`.
- **Upload Verification & EXIF Stripping**: `POST /api/upload` checks magic bytes for JPEG, PNG, and WebP and strips EXIF/APP/tEXt metadata chunks before saving.

---

## Automated Testing & CI

```bash
npm run lint           # TypeScript strict type-check (tsc --noEmit)
npm run lint:eslint    # ESLint (recommendedTypeChecked + jsx-a11y/recommended)
npm run format:check   # Prettier code style verification
npm test               # Vitest API, security, cache, and React + vitest-axe tests
npm run test:coverage  # V8 coverage report across server/ (thresholds: 90% lines, 80% branches)
npm run test:e2e       # Playwright Chromium E2E, keyboard nav, and @axe-core/playwright audits
```

- **Continuous Integration (`.github/workflows/ci.yml`)**: Runs `npm ci` -> `npm audit --omit=dev --audit-level=high` -> `npm run lint && npm run lint:eslint && npm run format:check` -> `npm run test:coverage` (uploads `coverage/` artifact) -> `npm run build` -> `npm run test:e2e`.

---

## API Documentation Summary

| Endpoint                                | Method       | Auth         | Description                                                                                    |
| :-------------------------------------- | :----------- | :----------- | :--------------------------------------------------------------------------------------------- |
| `/api/health`                           | `GET`        | Public       | API health status check                                                                        |
| `/api/auth/register`                    | `POST`       | Public       | Register a Farmer or Equipment Owner                                                           |
| `/api/auth/login`                       | `POST`       | Public       | Authenticate with email & password (5/min + 10-fail lockout)                                   |
| `/api/auth/logout-all`                  | `POST`       | Bearer       | Bump `token_version` to revoke all active JWT sessions                                         |
| `/api/auth/change-password`             | `POST`       | Bearer       | Verify current password, save new hash, and revoke old sessions                                |
| `/api/auth/demo-accounts`               | `GET`        | Gated        | List demo accounts (`404` if demo disabled; excludes admin unless `ENABLE_DEMO_ADMIN=true`)    |
| `/api/auth/demo-login`                  | `POST`       | Gated        | Sign into a demo account (`404` if disabled; blocks admin unless `ENABLE_DEMO_ADMIN=true`)     |
| `/api/auth/me`                          | `GET`        | Bearer       | Fetch current user & profile                                                                   |
| `/api/auth/profile`                     | `PUT`        | Bearer       | Update farmer or owner profile                                                                 |
| `/api/notifications`                    | `GET`        | Bearer       | Fetch recent user notifications                                                                |
| `/api/notifications/read`               | `PATCH`      | Bearer       | Mark notifications as read                                                                     |
| `/api/categories`                       | `GET`        | Public       | List all 8 equipment categories (`LruTtlCache` backed)                                         |
| `/api/equipment`                        | `GET`        | Public       | Search, filter, and distance-sort listings (`LruTtlCache` backed, no phone PII)                |
| `/api/equipment/:id`                    | `GET`        | Public       | Equipment details, blocked/booked dates, reviews (no phone PII)                                |
| `/api/equipment/:id/alternatives`       | `GET`        | Public       | Up to 4 active same-category listings free on `?date=YYYY-MM-DD`, sorted by distance           |
| `/api/equipment`                        | `POST`       | Owner/Admin  | Create new equipment listing                                                                   |
| `/api/equipment/:id`                    | `PUT/DELETE` | Owner/Admin  | Update or delete owned listing                                                                 |
| `/api/equipment/:id/availability`       | `POST`       | Owner/Admin  | Block or unblock unavailable dates                                                             |
| `/api/upload`                           | `POST`       | Owner/Admin  | Upload equipment image (magic-byte + EXIF stripped JPEG/PNG/WebP, 5 MB max)                    |
| `/api/bookings`                         | `GET`        | Bearer       | List role-scoped bookings; reveals participant phone only on `Accepted`/`Completed` (or Admin) |
| `/api/bookings/:id`                     | `GET`        | Bearer       | Inspect single booking (participant/Admin only); conditional phone reveal                      |
| `/api/bookings`                         | `POST`       | Farmer/Admin | Submit booking with Pickup/Delivery, intended use, conflict guard, and `409` alternatives      |
| `/api/bookings/:id/status`              | `PATCH`      | Role-checked | Accept, Reject, Complete (Owner/Admin) or Cancel (Farmer/Owner/Admin)                          |
| `/api/weather`                          | `GET`        | Public       | District & optional `?date=` weather advisory (`Open-Meteo` proxy + safe fallback)             |
| `/api/farmers/nearby`                   | `GET`        | Bearer       | List non-PII active farmers in district (`full_name`, `district`, `village`, no phones/emails) |
| `/api/group-bookings`                   | `GET/POST`   | Farmer/Owner | List farmer/owner/district group rentals or create shared group booking with share split       |
| `/api/group-bookings/:id/respond`       | `POST`       | Farmer       | Join, accept, decline, or leave a group booking (`Open` <-> `Ready` quorum transition)         |
| `/api/group-bookings/:id/status`        | `PATCH`      | Role-checked | Owner/Admin `confirm` (requires quorum `Ready`) or Organizer/Owner/Admin `cancel`              |
| `/api/bookings/:id/disputes`            | `POST`       | Participant  | File booking dispute (`Accepted`/`Completed` bookings only)                                    |
| `/api/disputes`                         | `GET`        | Bearer       | View own disputes (or all disputes for Admin)                                                  |
| `/api/bookings/:id/payment-sandbox`     | `POST`       | Farmer/Admin | Generate simulated payment reference only when `ENABLE_PAYMENT_SANDBOX=true` (zero card PII)   |
| `/api/equipment/:id/verification`       | `PATCH`      | Owner/Admin  | Submit equipment RC/serial document reference (`Pending` verification queue)                   |
| `/api/reviews`                          | `POST`       | Farmer       | Submit 1–5 star review (strictly after booking status is `Completed`)                          |
| `/api/reports`                          | `POST`       | Bearer       | Report a listing issue to Admin                                                                |
| `/api/owner/overview`                   | `GET`        | Owner/Admin  | Owner KPIs, fleet, bookings, monthly chart                                                     |
| `/api/admin/overview`                   | `GET`        | Admin        | Platform totals, verifications, reports, analytics                                             |
| `/api/admin/verifications/:ownerUserId` | `PATCH`      | Admin        | Approve or reject owner verification                                                           |
| `/api/admin/equipment/:id/verification` | `PATCH`      | Admin        | Verify or reject owner-submitted machinery document reference (recorded in audit logs)         |
| `/api/admin/disputes/:id`               | `PATCH`      | Admin        | Move booking dispute to `Investigating`, `Resolved`, or `Dismissed`                            |
| `/api/admin/audit-logs`                 | `GET`        | Admin        | Read immutable operational `audit_logs` trail                                                  |
| `/api/admin/reports/:id`                | `PATCH`      | Admin        | Resolve/dismiss report or flag equipment                                                       |
| `/api/admin/users/:id/status`           | `PATCH`      | Admin        | Activate or deactivate non-admin user accounts                                                 |
| `/api/admin/equipment/:id/status`       | `PATCH`      | Admin        | Set listing status (`active`, `paused`, or `flagged`)                                          |
| `/api/ai/match`                         | `POST`       | Public       | AI Equipment Matching Engine (`0–100` scores, `confidence_level`, `missing_info_warnings`)     |
| `/api/ai/activity-plan`                 | `POST`       | Public       | Stage mechanization planner (`plannedDate`, `budgetInr`, `budget_analysis`, disclaimer)        |
| `/api/ai/voice`                         | `POST`       | Public       | Farm Voice AI (Tamil & English assistant with parsed `detected_crop` & `detected_acres`)       |

---

## Implemented vs. Simulated / Planned Boundaries

- **Fully Implemented & Persisted in SQLite**: User auth (`1d` JWT + `token_version` + account lockout + persistent rate limiter), 8 categories & 28 listings with Haversine search, conflict-locked bookings + `409` alternatives, community group bookings & quorum confirmation, cost breakdowns, pickup/delivery fulfillment, conditional phone privacy, disputes, owner & equipment document verification moderation, reviews, notifications, immutable `audit_logs`, AI matcher/planner/voice (Gemini + deterministic fallback), and live Open-Meteo weather advisories with safe fallback.
- **Explicitly Simulated / Gated**: Bookings clearly note _"Simulated Demo Booking — No real payment is processed online"_, and `POST /api/bookings/:id/payment-sandbox` is disabled (`403`) unless `ENABLE_PAYMENT_SANDBOX=true` (and rejects card numbers/CVVs).
- **Future Roadmap**:
  - **UPI / Razorpay Escrow Settlement**: Replace simulated rental booking confirmation with live UPI escrow settlement and automated owner payouts upon `Completed` status.
  - **Automated Tamil SMS & WhatsApp Alerts**: Send localized `ta-IN` booking confirmations, pickup reminders, and cancellation notifications via SMS/WhatsApp for feature-phone farmers.
  - **Offline-First PWA Background Sync**: Add Service Worker catalog caching and IndexedDB booking-request queueing so farmers in low-signal fields can draft requests offline and sync automatically when connectivity returns.
