# Obees Backend — Ads & Moderation

Backend for ad serving and content moderation, designed to sit alongside
the existing `obees-mobile` React Native app's in-memory mock data layer
(`FarmDataContext`/`AuthContext`). This is the first real backend for
this project — everything in the mobile app today is local mock state.

## Update after real-device testing

The original version of this backend was written against Prisma 6
conventions (connection URL directly in `schema.prisma`) because that's
what I had context for, but `npm install` on a real machine pulled
**Prisma 7.8.0**, which changed this substantially — not just where the
URL lives, but that `PrismaClient` now *requires* a driver adapter to
even construct. Fixed:

- `prisma.config.ts` (new) — the CLI's connection config (used by
  `prisma migrate dev`, `prisma studio`, etc.)
- `src/db.js` (new) — the single shared `PrismaClient` instance, built
  with the `@prisma/adapter-pg` adapter, that every service/route/job
  now imports instead of each creating its own client
- `prisma/schema.prisma` — removed the now-unsupported `url` field from
  the `datasource` block
- `package.json` — added `@prisma/adapter-pg`, `pg`, and `dotenv` as
  real dependencies

This is exactly the kind of gap the original README's "schema validated
structurally, not against a live database" caveat was warning about —
I couldn't fetch Prisma's engine binaries in the sandbox this was first
built in, so this is the first time it's actually been run for real.

## What's here

- **`admin-dashboard/`** — a web console for moderators (report queue,
  user history, applying actions, resolving appeals). See its own
  README for setup; it calls the API routes below from a browser.
- **`prisma/schema.prisma`** — the full data model: campaigns, creatives,
  impressions/clicks, reports, moderation actions, appeals, and a `User`
  stub (reconcile this with whatever the real auth/user system ends up
  being — the fields here are only what this schema actually references).
- **`src/services/adService.js`** — ad serving with targeting and
  frequency capping, logs impressions server-side at serve time.
- **`src/services/moderationService.js`** — report filing with automatic
  escalation, moderation actions, the ban/suspension enforcement check,
  and appeals.
- **`src/jobs/reconcileAdSpend.js`** — nightly batch job that aggregates
  impression/click events into daily spend totals and auto-pauses
  exhausted campaigns. Idempotent — safe to re-run for any past date.
- **`src/routes/ads.js`**, **`src/routes/moderation.js`** — the Express
  API surface.
- **`src/middleware/enforceStanding.js`** — wire this in front of any
  route that lets a user create content (chat posts, listings, messages).
  Deliberately NOT in front of read-only routes — a suspended user should
  still see why they're locked out, not get a blank app.

## Setup

```bash
npm install
cp .env.example .env   # then fill in a real DATABASE_URL
npm run prisma:generate
npm run prisma:migrate   # creates the tables
npm run dev
```

Reconciliation job (set this up as a daily cron in production):
```bash
npm run reconcile-ads
```

## Honest limitations — read before treating this as production-ready

- **Auth is a stub.** `src/index.js` trusts an `x-user-id` header with no
  verification at all. This exists so the routes have something to read
  in local development. Replace it with real session/JWT verification
  before this touches a real network.
- **No rate limiting on the routes themselves.** The mobile app's
  `utils/rateLimit.js` (client-side) was explicitly designed as a UX
  guardrail, not a security boundary — this backend is where the real
  enforcement needs to live, and it isn't built yet. Add it before
  shipping (e.g. `express-rate-limit` keyed by user id on the
  report-filing and ad-click endpoints specifically, since those are the
  ones most worth abusing).
- **Ad targeting is intentionally minimal.** Region and species matching
  only. A real ad platform's bidding/pacing/auction logic is a separate,
  much larger problem — this is enough to be useful, not enough to be a
  competitive ad exchange.
- **No tests.** The core logic (escalation threshold, suspension
  self-healing) was verified by hand against realistic inputs during
  development — see the session notes — but there's no automated test
  suite here yet. Worth adding before this grows further, especially
  around the moderation action transaction and the reconciliation job's
  idempotency.
- **Schema validated structurally, not against a live database.** Prisma's
  engine binary couldn't be fetched in the sandbox this was built in (no
  network access to `binaries.prisma.sh`). The schema was checked by hand
  for balanced braces, resolvable type references, and correctly paired
  named relations — but `npx prisma validate` and an actual migration
  against a real Postgres instance should be the first thing you do
  before trusting this further.
- **Admin dashboard UI doesn't exist yet** — only the API routes
  (`/moderation/queue`, `/moderation/actions`, etc.) that a dashboard
  would call. A moderator using `curl` or Postman against these routes
  works today; a non-technical moderator needs a real UI on top of this.
