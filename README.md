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
- **Interactive Map**: Leaflet + OpenStreetMap discovery across Thanjavur, Trichy, Madurai, Coimbatore, Salem, Erode, and Chennai.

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

---

## Environment Variables (`.env.example`)
- `GEMINI_API_KEY` — Google Gemini API key (server-side only; falls back cleanly to deterministic scoring & Tamil/English keyword intelligence when unset).
- `FARMSHARE_DB_PATH` — Optional SQLite path override (defaults to `./farmshare.db`; isolated in `os.tmpdir()` during tests).
- `JWT_SECRET` — **Mandatory in `NODE_ENV=production` (minimum 32 characters)**; auto-generates an ephemeral secret only in local development/test.
- `ALLOWED_ORIGINS` — Optional comma-separated list of trusted CORS origins.
- `ADMIN_PASSCODE` — Optional passcode for platform admin setup.

---

## Automated Testing & Coverage
```bash
npm run lint           # TypeScript strict type-check
npm test               # Vitest + Supertest API & React component tests
npm run test:coverage  # V8 coverage report across server/
npm run test:e2e       # Playwright Chromium end-to-end tests
```

---

## FastAPI + SQLAlchemy Reference Implementation (`backend/`)
> **Runtime Note:** Express + TypeScript (`server.ts` + `server/`) is the primary, live full-stack runtime for FarmShare AI. The `backend/` directory is preserved and documented strictly as a FastAPI + SQLAlchemy reference implementation for Python or PostgreSQL deployments:
```bash
pip install -r requirements.txt
uvicorn backend.main:app --reload --port 8000
```

---

## API Documentation Summary

| Endpoint | Method | Auth | Description |
| :--- | :--- | :--- | :--- |
| `/api/auth/register` | `POST` | Public | Register a Farmer or Equipment Owner |
| `/api/auth/login` | `POST` | Public | Authenticate with email & password |
| `/api/auth/demo-accounts` | `GET` | Public | List seeded demonstration accounts |
| `/api/auth/demo-login` | `POST` | Public | Sign into a demo account (`is_demo = 1`) |
| `/api/auth/me` | `GET` | Bearer | Fetch current user & profile |
| `/api/auth/profile` | `PUT` | Bearer | Update farmer or owner profile |
| `/api/categories` | `GET` | Public | List all 8 equipment categories |
| `/api/equipment` | `GET` | Public | Search, filter, and distance-sort listings |
| `/api/equipment/:id` | `GET` | Public | Equipment details, blocked/booked dates, reviews |
| `/api/equipment` | `POST` | Owner/Admin | Create new equipment listing |
| `/api/equipment/:id` | `PUT/DELETE` | Owner/Admin | Update or delete owned listing |
| `/api/equipment/:id/availability` | `POST` | Owner/Admin | Block or unblock unavailable dates |
| `/api/upload` | `POST` | Owner/Admin | Upload equipment image (JPEG/PNG/WebP, 5 MB max) |
| `/api/bookings` | `GET` | Bearer | List role-scoped bookings |
| `/api/bookings` | `POST` | Farmer/Admin | Submit simulated booking with conflict prevention |
| `/api/bookings/:id/status` | `PATCH` | Role-checked | Accept, Reject, Complete, or Cancel booking |
| `/api/reviews` | `POST` | Farmer | Submit 1–5 star review on completed booking |
| `/api/reports` | `POST` | Bearer | Report a listing issue to Admin |
| `/api/owner/overview` | `GET` | Owner/Admin | Owner KPIs, fleet, bookings, monthly chart |
| `/api/admin/overview` | `GET` | Admin | Platform totals, verifications, reports, analytics |
| `/api/admin/verifications/:ownerUserId` | `PATCH` | Admin | Approve or reject owner verification |
| `/api/admin/reports/:id` | `PATCH` | Admin | Resolve/dismiss report or flag equipment |
| `/api/ai/match` | `POST` | Public | AI Equipment Matching Engine (`0–100` scores) |
| `/api/ai/activity-plan` | `POST` | Public | "What Equipment Do I Need?" sequence planner |
| `/api/ai/voice` | `POST` | Public | Farm Voice AI (Tamil & English assistant) |
