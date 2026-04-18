# CLAUDE.md

Guidance for Claude Code (claude.ai/code) when working in this repo.

## Commands

Run from correct subdirectory (`server/` or `client/`), not monorepo root.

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

Dev environment needs `linktracker` conda environment: `conda activate linktracker`.

## Architecture

**Monorepo**: `server/` (Fastify + Node.js) and `client/` (React + Vite). No shared packages — types duplicated between both.

### Data flow for a click

1. `Link` record created via API (`POST /api/links`)
2. `scheduleDripForLink(linkId)` reads `targetDaily - sentToday`, calls `calculateDripSlots()` in `server/src/services/drip.service.ts` — distributes remaining clicks randomly across active hours (configurable via `ACTIVE_HOURS_START`/`END`)
3. Slots added to BullMQ queue `"click-execution"` as delayed jobs via `queue.addBulk()` in `server/src/queue/click.producer.ts`
4. BullMQ worker (`server/src/queue/click.worker.ts`) processes each job: calls `executeClick()` → writes `ClickLog` → broadcasts WebSocket event
5. `executeClick()` in `server/src/automation/click-executor.ts` rotates IP first (via `AIRPROXY_ROTATE_URL`), launches fresh Playwright stealth browser context (never reused), navigates, performs human-like behavior, closes context
6. `sentToday` always derived from `COUNT(click_logs WHERE success=true AND date=today)` — never stored separately

### Key architectural constraints

- **BullMQ uses own bundled ioredis**. Never pass `ioredis` instance to BullMQ — pass `{ host, port }` directly (see `getRedisConnection()` in `click.producer.ts`). Mixing versions causes TS type errors.
- **No browser context reuse**. Fresh context created and destroyed per click. Intentional for stealth (full session/cookie/cache wipe).
- **`window` calls in `page.evaluate()`** must use string form (`page.evaluate('window.scrollBy(...)')`), not arrow functions — server `tsconfig` has no DOM lib.
- **Top-level `await` unsupported** in server (CJS output). All async bootstrapping wrapped in `async function main()`.
- **Drip scheduling runs on startup** (`scheduleDripForAllLinks()`) and midnight via `node-cron`. Re-scheduling idempotent if link's daily quota already met.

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
| `AIRPROXY_ROTATE_URL` | — | **Required** — GET URL called before each click to rotate proxy IP |
| `ACTIVE_HOURS_START` | `8` | Hour (0–23) when drip feed starts |
| `ACTIVE_HOURS_END` | `22` | Hour (0–23) when drip feed ends |
| `MAX_CONCURRENT_BROWSERS` | `3` | BullMQ worker concurrency |

### Frontend

React + Vite proxies `/api` and `/ws` to `localhost:3001`. State = React Query with 5s refetch. Real-time updates via WebSocket (`client/src/hooks/useWebSocket.ts`) — invalidates React Query caches on `click` events. Dark mode set via `class="dark"` on `<html>` in `index.html` — do not use `@apply dark` in CSS.

### Schema changes

After editing `server/prisma/schema.prisma`, run `npx prisma migrate dev --name <description>` from `server/`. Prisma client auto-generated into root `node_modules/@prisma/client`.