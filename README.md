# Coy Discover

A standalone, mobile-first Discover prototype for the Coy SDE Intern assignment. Home is a blank placeholder. Discover presents fictional profiles and reveals incoming interest only when it becomes a mutual match.

[Part A · Product recommendations](docs/part-a.md)

## Run locally

Use Node.js 24.22.3, as pinned in `.nvmrc`, and npm. No accounts, credentials, or external services are required.

```bash
nvm use
npm ci
npm run db:seed
npm run dev
```

If your version manager has yet to install the pinned Node.js version, run `nvm install` first. Open <http://localhost:3000> and select **Discover**. Swipe right to like or left to pass on mobile. Use the **Like** and **Pass** buttons on desktop. Open **Matches** within Discover to revisit mutual matches.

Seeding creates `data/coy.sqlite` with 30 fictional feed profiles, one simulated user, and six randomly selected incoming likes. Re-running the seed preserves existing decisions. For a separate local demo, seed from the same command in a separate checkout.

## Demo

These Playwright captures use a freshly seeded temporary database. The match screens were captured after a real mutual match in that isolated run.

| Mobile Discover | Mutual match | Matches | Exhausted feed |
| --- | --- | --- | --- |
| ![Mobile Discover with one profile card and swipe controls](docs/screenshots/discover.png) | ![Celebration screen after a reciprocal like](docs/screenshots/match.png) | ![Matches view listing a mutual match](docs/screenshots/matches.png) | ![Empty Discover feed after all profiles were swiped](docs/screenshots/empty-feed.png) |

[Desktop Discover screenshot](docs/screenshots/desktop.png)

## Architecture and storage

The Next.js App Router serves a React interface with Tailwind CSS, custom responsive CSS, native pointer events, and Motion animations. The Discover client calls three same-origin route handlers. Server-only services validate requests with Zod and use repositories over native Node.js SQLite. Illustrations are local SVG assets.

| SQLite table | Purpose |
| --- | --- |
| `profiles` | Public profile data, including interests stored as a JSON array. |
| `swipes` | Immutable directed like or pass decisions. A unique pair of swiper and target IDs prevents duplicate decisions. Seeded incoming likes use the same representation. |
| `matches` | One row per canonical user pair. A database trigger requires two reciprocal likes. |

The swipe service records the decision and creates a match in one transaction. Identical retries return the existing outcome. A different decision for the same profile returns a conflict. The feed excludes profiles with an outgoing decision, so swiped cards stay gone after a reload or restart.

## API

All responses are JSON and use `Cache-Control: no-store`. The server assigns the simulated user. The client supplies only the target and decision.

| Endpoint | Request and successful response |
| --- | --- |
| `GET /feed` | Returns `{ "profiles": [...] }` in stable profile order. The list is empty when all cards have been swiped. |
| `POST /swipe` | Accepts `{ "profileId": "profile-001", "action": "like" }`. The action can be `like` or `pass`. Returns `{ "success": true, "matched": false, "match": null }` for a non-match. A mutual like returns `matched: true` with a match object. |
| `GET /matches` | Returns `{ "matches": [...] }` for the simulated user. |

A public profile contains `id`, `name`, `age`, `photoUrl`, `bio`, `city`, `college`, and `interests`. City and college are nullable. A match contains `id`, `profile`, and `createdAt`. Errors have the shape `{ "success": false, "error": { "code": "...", "message": "..." } }`. Invalid payloads and self-swipes return 400, unknown profiles return 404, conflicting decisions return 409, and unexpected failures return 500.

## Privacy and trade-offs

- Incoming likes live in the server-side database. Feed eligibility and ordering are independent of them. Passes return the same response regardless of incoming interest.
- Public queries select allowlisted fields. A recipient appears as a match only after both sides have liked each other. Runtime database files live outside `public/` and are excluded from Git and production traces.
- All clients on a running instance share the same simulated account and swipe history. The app has no authentication or per-user isolation. Keep the running demo local or within a controlled review environment.
- The fixed dataset fits in one feed response. Decisions are permanent for the life of that database, and the demo has no undo or live multi-user interaction.
- SQLite provides persistence without running a separate database service. For production-mode review, run `npm run build` and `npm start` on a Node.js host with a durable, writable local filesystem for the seeded database and its WAL files. The service can read a database at `COY_DATABASE_PATH`. Seed the default path first and provision the resulting database on the persistent volume if using that override. An ephemeral filesystem cannot preserve swipe history.

## Validation

Run after `npm ci`. Seed the local database before the HTTP audit, which verifies that file stays unchanged while exercising an isolated database.

```bash
npx playwright install chromium
npm run lint
npm run typecheck
npm test
npm run build
npm run test:e2e
npm run audit:http
```

Vitest checks database integrity, seed data, repositories, services, API responses, and swipe thresholds. Playwright covers Home navigation and the desktop and mobile Discover journey. The production HTTP audit checks public field privacy, concurrent decisions, restart persistence, feed exhaustion, and database integrity. Browser tests and the HTTP audit seed separate temporary databases. Generated reports remain local.

Verified with Node.js 24.22.3 and npm 11.19.1. Lint, type checking, and the production build passed. All 110 Vitest tests and both Playwright tests passed, and the production HTTP audit passed.
