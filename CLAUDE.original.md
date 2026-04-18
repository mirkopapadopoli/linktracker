# CLAUDE.md

This file provides guidance to Claude Code (claude.ai/code) when working with code in this repository.

## Commands

All commands must be run from the appropriate subdirectory (`server/` or `client/`), not from the monorepo root.

```bash
# Infrastructure (from root)
npm run docker:up        # start PostgreSQL + Redis
npm run docker:down      # stop containers

# Server (from server/)
npx tsx src/index.ts           # run dev server (port 3001)
npx tsc --noEmit               # typecheck
npx prisma migrate dev         # apply schema changes
npx prisma studio              # open DB browser
npm run worker:test            # run a single click test (set TEST_URL=... optionally)

# Client (from client/)
npx vite                       # run dev server (port 5173)
npx tsc --noEmit               # typecheck
```

Dev environment requires the `linktracker` conda environment: `conda activate linktracker`.

## Architecture

**Monorepo**: `server/` (Fastify + Node.js) and `client/` (React + Vite). No shared packages — types are duplicated between the two.

### Data flow for a click

1. A `Link` record is created via the API (`POST /api/links`)
2. `scheduleDripForLink(linkId)` reads `targetDaily - sentToday` and calls `calculateDripSlots()` in `server/src/services/drip.service.ts`, which distributes the remaining clicks randomly across active hours (configurable via `ACTIVE_HOURS_START`/`END`)
3. Slots are added to BullMQ queue `"click-execution"` as delayed jobs via `queue.addBulk()` in `server/src/queue/click.producer.ts`
4. The BullMQ worker (`server/src/queue/click.worker.ts`) processes each job: calls `executeClick()` → writes `ClickLog` → broadcasts WebSocket event
5. `executeClick()` in `server/src/automation/click-executor.ts` always rotates IP first (via `AIRPROXY_ROTATE_URL`), then launches a fresh Playwright stealth browser context (never reused), navigates, performs human-like behavior, then closes the context completely
6. `sentToday` is always derived from `COUNT(click_logs WHERE success=true AND date=today)` — never stored separately

### Key architectural constraints

- **BullMQ uses its own bundled ioredis**. Never pass an `ioredis` instance to BullMQ — pass `{ host, port }` directly (see `getRedisConnection()` in `click.producer.ts`). Mixing the two versions causes TS type errors.
- **No browser context reuse**. A fresh browser context is created and destroyed for every single click. This is intentional for stealth (full session/cookie/cache wipe).
- **`window` calls in `page.evaluate()`** must use string form (`page.evaluate('window.scrollBy(...)')`), not arrow functions, because the server `tsconfig` has no DOM lib.
- **Top-level `await` is not supported** in the server (CJS output). All async bootstrapping is wrapped in `async function main()`.
- **Drip scheduling runs on startup** (`scheduleDripForAllLinks()`) and at midnight via `node-cron`. Re-scheduling is idempotent if a link's daily quota is already met.

### Server routes

| Route | Purpose |
|-------|---------|
| `GET/POST/PUT/DELETE /api/links` | Link CRUD |
| `PUT /api/links/:id` with `{ active: bool }` | Toggle link on/off |
| `GET /api/links/:id/logs` | Paginated ClickLog for a link |
| `GET /api/stats` | Global counters + last 50 logs |
| `POST /api/links/:id/schedule` | Manually trigger drip scheduling |
| `GET /api/queue/status` | BullMQ queue depth metrics |
| `POST /api/queue/pause\|resume\|clean` | Queue control |
| `POST /api/queue/schedule-all` | Trigger drip for all active links |
| `GET /ws` | WebSocket (real-time click events) |

### Environment variables (`server/.env`)

| Variable | Default | Notes |
|----------|---------|-------|
| `DATABASE_URL` | — | PostgreSQL connection string |
| `REDIS_URL` | — | Redis connection string |
| `PORT` | `3001` | Fastify listen port |
| `AIRPROXY_ROTATE_URL` | — | **Required** — GET URL called before each click to rotate the proxy IP |
| `ACTIVE_HOURS_START` | `8` | Hour (0–23) when drip feed starts |
| `ACTIVE_HOURS_END` | `22` | Hour (0–23) when drip feed ends |
| `MAX_CONCURRENT_BROWSERS` | `3` | BullMQ worker concurrency |

### Frontend

React + Vite proxies `/api` and `/ws` to `localhost:3001`. State management is React Query with 5s refetch interval. Real-time updates come via WebSocket (`client/src/hooks/useWebSocket.ts`) which invalidates React Query caches on `click` events. Dark mode is set via `class="dark"` on `<html>` in `index.html` — do not use `@apply dark` in CSS.

### Schema changes

After editing `server/prisma/schema.prisma`, run `npx prisma migrate dev --name <description>` from `server/`. The Prisma client is auto-generated into the root `node_modules/@prisma/client`.
