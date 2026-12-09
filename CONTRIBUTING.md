# Contributing to FarmShare AI

Thank you for helping improve **FarmShare AI** — Tamil Nadu's bilingual agricultural equipment sharing ecosystem. Please follow the project's modular structure, code quality rules, and verification checklist before opening a pull request.

---

## 1. Repository & Folder Structure

```text
farmshare-ai/
├── shared/                     # Shared domain constants, types, INR/ISO formatters & costEstimator.ts
├── src/                        # React 19 + TypeScript + Tailwind CSS v4 frontend
│   ├── App.tsx                 # Top-level view shell + bilingual ErrorBoundary wrappers
│   ├── types.ts / extendedTypes.ts # Frontend interfaces + runtime type guards
│   ├── lib/                    # API client (apiFetch, ApiError), focus trap, formatters
│   └── components/
│       ├── ui/                 # Shared primitives (Button, Badge, StatusPill, EmptyState, ErrorMessage)
│       ├── activity/           # ActivityPlanResults (weather, budget alert, backup machines)
│       ├── equipment/          # EquipmentModal, CostEstimatorPanel, WeatherContextBanner, GroupBookingFields
│       ├── marketplace/        # MarketplaceHero, Filters, Results, useEquipmentSearch
│       ├── voice/              # FarmVoiceAssistant query controls, response panel, useVoiceAssistant
│       ├── ai/                 # AiMatcherView results, confidence badges & useAiMatcher
│       ├── auth/               # DemoAccountsTab, LoginForm, RegisterForm
│       └── dashboard/          # Role dashboards (farmer/, owner/, admin/, StatCard, BookingTable)
├── server/                     # Express + SQLite (better-sqlite3) TypeScript backend
│   ├── app.ts                  # Express middleware stack, static caching, /api router mount
│   ├── auth.ts                 # 1d JWT signing, Zod token verification, token_version checks
│   ├── db.ts / dbMigrations.ts # SQLite schema, schema_migrations, WAL mode, Haversine UDF
│   ├── ai/                     # Gemini client, prompt builders, 7-factor scoring, voice & planner
│   ├── middleware/             # Helmet CSP, SQLite rate limiter, request logger, AppError handler
│   ├── routes/                 # Thin Express routers (including groupBookings, weather, admin, bookings)
│   ├── services/               # Business logic (auth, bookings, groupBookings, disputes, weather, audit, owner, admin, equipment/*)
│   ├── seed/                   # Modular demo seed data (categories, users, 28 listings, bookings)
│   └── validation/             # Zod schemas (schemas.ts + extendedSchemas.ts)
└── tests/
    ├── api/                    # Vitest + Supertest API, security, cache, and privacy tests
    ├── frontend/               # React Testing Library + vitest-axe accessibility tests
    └── e2e/                    # Playwright Chromium E2E & @axe-core/playwright WCAG AA suites
```

---

## 2. Naming & Coding Conventions

- **React components**: `PascalCase.tsx` (`EquipmentModal.tsx`, `ErrorBoundary.tsx`) exporting named components and typed `*Props` interfaces.
- **Custom React hooks**: `useCamelCase.ts` (`useBookingForm.ts`, `useEquipmentSearch.ts`).
- **Backend services & routes**: `domainService.ts` and `domain.routes.ts`.
- **Boolean helpers & props**: prefix with `is`, `has`, or `should` (`isSelectedDateUnavailable`, `hasFreeDateInWindow`, `shouldShowAlternatives`).
- **Shared primitives & domain values**: import shared constants (`TAMIL_NADU_DISTRICTS`, `BOOKING_STATUSES`, cache TTLs), formatters (`formatInr`, `toTelHref`, `getTomorrowIso`), and domain unions from `shared/` rather than duplicating them.
- **Runtime safety**: Prefer Zod validation (`schema.safeParse`) or explicit runtime type guards over unsafe `as` casts on external API, JSON, or database payloads.
- **Route hygiene**: Wrap Express handlers in `asyncHandler(...)` and throw `AppError` rather than ad-hoc `try/catch` responses.
- **Documentation**: Add concise JSDoc comments to exported components, hooks, functions, classes, and public option/props interfaces.

---

## 3. ESLint, Prettier & Pre-Commit Standards

- **ESLint rules (`eslint.config.mjs`)**:
  - `max-lines`: **300 non-blank, non-comment lines** max per file. Split large views into subcomponents/hooks or domain modules.
  - `complexity`: max cyclomatic complexity **15** per function.
  - `max-depth`: max nesting depth **4** blocks.
  - `max-params`: max **4** parameters per function (use an options object when more are needed).
  - `no-console`: disallows `console.log` (`console.warn` and `console.error` are permitted).
  - `react-hooks/exhaustive-deps`: enforced as an **error**.
  - `simple-import-sort`: imports and exports must remain sorted cleanly (`npx eslint . --fix`).
  - `jsx-a11y/recommended` + `@typescript-eslint/no-floating-promises` + `@typescript-eslint/no-explicit-any`: strictly enforced as errors.
- **Prettier & Husky**: `.husky/pre-commit` runs `npx lint-staged` (`prettier --write` and `eslint` on staged `*.{ts,tsx}` files).

---

## 4. Local Development & Verification Commands

Before committing or submitting changes, confirm every check passes with zero errors or warnings:

```bash
npm run format:check   # Verify Prettier formatting across the repo
npm run lint           # Strict TypeScript check (tsc --noEmit)
npm run lint:eslint    # ESLint + jsx-a11y + complexity + 300-line checks
npm test               # Full Vitest API + frontend + vitest-axe unit/integration suite
npm run test:coverage  # V8 coverage across server/ (thresholds: 90% lines, 80% branches)
npm run build          # Production Vite client bundle check
npm run test:e2e       # Playwright Chromium end-to-end & WCAG 2.1 AA audit
```
