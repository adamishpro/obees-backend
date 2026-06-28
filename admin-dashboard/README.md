# Obees Moderation Console

A web dashboard for moderators: the report queue, per-user standing
history, taking moderation actions, and resolving appeals. Calls the
same `obees-backend` API routes the mobile app's `apiClient.js` uses,
just from a browser instead of React Native.

## Setup

```bash
npm install
npm run dev
```

Runs on `http://localhost:5173` by default, talking to the backend at
`http://localhost:3000`. Set `VITE_API_BASE_URL` in a `.env` file to
point at a different backend instance.

## Design notes

Deliberately in the same color family as the Obees Farms mobile app
(forest green, warm ivory) rather than a generic dark admin-panel
look — this is the same product's internal tooling, not an unrelated
system. Pushed denser and less soft than the farmer-facing app on
purpose: this is a triage tool for repetitive scanning, where speed and
legibility matter more than warmth.

The signature visual element is the severity bar on each queue row's
left edge — its color comes directly from the report's own `priority`
field (bumped by the backend's escalation logic when the same user
gets 3+ open reports in 24 hours), not a separately invented "urgency"
category. It's the one place this dashboard spends visual emphasis;
everything else stays quiet and dense on purpose.

## Honest limitations

- **Login is a stub.** Typing in a moderator ID is not authentication —
  it matches the backend's own current `x-user-id` header trust, which
  the backend's README already flags as unsafe for production. Fix
  both sides together.
- **No pagination on the queue or appeals list** — `getQueue` caps at
  200 via the backend's own limit, but there's no "load more" UI here
  yet. Fine for a moderation team's actual day-to-day volume early on;
  revisit if the queue regularly exceeds that.
- **No real-time updates.** The queue only refreshes on load or after
  you take an action — two moderators working simultaneously won't see
  each other's changes until they reload. A real deployment with more
  than one moderator online at once should add polling or a websocket.
