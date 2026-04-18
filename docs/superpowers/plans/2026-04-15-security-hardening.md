# Security Hardening & Bug Fixes — Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Resolve the critical and high-priority security vulnerabilities, logic bugs, and performance issues identified in the code review.

**Architecture:** Fixes are applied incrementally per subsystem — server auth, client auth flow, env validation, queue performance, WebSocket, click executor — without changing the overall monorepo structure or data model.

**Tech Stack:** TypeScript, Fastify, React, BullMQ, Playwright, Prisma, Zod, Node.js crypto

---

## File Map

| File | Action | Reason |
|------|--------|--------|
| `server/src/plugins/auth.ts` | Modify | Add `crypto.timingSafeEqual()` |
| `server/src/config/env.ts` | Modify | Add `ACTIVE_HOURS` cross-field validation |
| `server/src/queue/click.producer.ts` | Modify | Add 5s in-memory cache for `getQueuedCountsPerLink` |
| `server/src/automation/click-executor.ts` | Modify | Add 60s overall timeout with `Promise.race` |
| `server/src/automation/proxy-rotator.ts` | Modify | Add proper IPv4 octet validation |
| `server/src/queue/click.worker.ts` | Modify | Replace `console.error` with Fastify logger |
| `server/src/index.ts` | Modify | Pass logger to worker |
| `client/src/api/client.ts` | Modify | Read secret from `sessionStorage` instead of `import.meta.env` |
| `client/src/components/LoginGate.tsx` | Create | Prompt for secret, store in `sessionStorage` |
| `client/src/App.tsx` | Modify | Wrap app in `LoginGate` |
| `client/.env` | Modify | Remove `VITE_DASHBOARD_SECRET` |
| `.env.example` | Modify | Add `DASHBOARD_SECRET` entry |

---

## Task 1: Timing-safe secret comparison in auth plugin

**Severity:** HIGH — current string comparison is vulnerable to timing side-channel attacks.

**Files:**
- Modify: `server/src/plugins/auth.ts`

- [ ] **Step 1: Read the current file** (already done — see line 14: `auth !== \`Bearer ${env.DASHBOARD_SECRET}\``)

- [ ] **Step 2: Apply timing-safe comparison**

Replace the entire content of `server/src/plugins/auth.ts` with:

```typescript
import { FastifyInstance, FastifyRequest, FastifyReply } from 'fastify'
import fp from 'fastify-plugin'
import { timingSafeEqual } from 'crypto'
import { env } from '../config/env'

function safeCompare(a: string, b: string): boolean {
  try {
    const bufA = Buffer.from(a)
    const bufB = Buffer.from(b)
    if (bufA.length !== bufB.length) {
      // Still run timingSafeEqual to avoid length-based timing leak
      timingSafeEqual(Buffer.alloc(bufA.length), Buffer.alloc(bufA.length))
      return false
    }
    return timingSafeEqual(bufA, bufB)
  } catch {
    return false
  }
}

async function authPlugin(app: FastifyInstance) {
  app.addHook('onRequest', async (req: FastifyRequest, reply: FastifyReply) => {
    if (req.url === '/health') return
    if (!req.url.startsWith('/api') && !req.url.startsWith('/ws')) return

    const auth = req.headers.authorization ?? ''
    if (!safeCompare(auth, `Bearer ${env.DASHBOARD_SECRET}`)) {
      return reply.status(401).send({ error: 'Unauthorized' })
    }
  })
}

export default fp(authPlugin)
```

- [ ] **Step 3: Typecheck**

```bash
cd server && npx tsc --noEmit
```

Expected: no errors.

- [ ] **Step 4: Commit**

```bash
cd /Users/mirkopapadopoli/Code/LinkTracker
git add server/src/plugins/auth.ts
git commit -m "security: use timingSafeEqual for bearer token comparison"
```

---

## Task 2: Add cross-field validation for ACTIVE_HOURS env vars

**Severity:** MEDIUM — if `ACTIVE_HOURS_START >= ACTIVE_HOURS_END`, the drip scheduler produces an empty window (no clicks scheduled) with no error.

**Files:**
- Modify: `server/src/config/env.ts`

- [ ] **Step 1: Add `.superRefine()` cross-field check**

Replace the current `envSchema` definition in `server/src/config/env.ts`:

```typescript
import { z } from 'zod'

const envSchema = z.object({
  DATABASE_URL: z.string().url(),
  REDIS_URL: z.string().url(),
  PORT: z.coerce.number().default(3000),
  NODE_ENV: z.enum(['development', 'production', 'test']).default('development'),
  DASHBOARD_SECRET: z.string().min(32),
  ALLOWED_ORIGIN: z.string().default('http://localhost:5173'),
  AIRPROXY_ROTATE_URL: z.string().url(),
  ACTIVE_HOURS_START: z.coerce.number().min(0).max(23).default(8),
  ACTIVE_HOURS_END: z.coerce.number().min(0).max(23).default(22),
  MAX_CONCURRENT_BROWSERS: z.coerce.number().min(1).max(10).default(3),
}).superRefine((data, ctx) => {
  if (data.ACTIVE_HOURS_END <= data.ACTIVE_HOURS_START) {
    ctx.addIssue({
      code: z.ZodIssueCode.custom,
      path: ['ACTIVE_HOURS_END'],
      message: `ACTIVE_HOURS_END (${data.ACTIVE_HOURS_END}) must be greater than ACTIVE_HOURS_START (${data.ACTIVE_HOURS_START})`,
    })
  }
})

export type Env = z.infer<typeof envSchema>

const parsed = envSchema.safeParse(process.env)

if (!parsed.success) {
  console.error('Invalid environment variables:')
  console.error(parsed.error.flatten().fieldErrors)
  process.exit(1)
}

export const env = parsed.data
```

- [ ] **Step 2: Typecheck**

```bash
cd server && npx tsc --noEmit
```

Expected: no errors.

- [ ] **Step 3: Commit**

```bash
cd /Users/mirkopapadopoli/Code/LinkTracker
git add server/src/config/env.ts
git commit -m "fix: validate ACTIVE_HOURS_END > ACTIVE_HOURS_START at startup"
```

---

## Task 3: Add DASHBOARD_SECRET to .env.example

**Severity:** MEDIUM — new developers setting up the project get a confusing startup crash without documentation.

**Files:**
- Modify: `.env.example`

- [ ] **Step 1: Add missing DASHBOARD_SECRET entry**

Add after the `NODE_ENV` line in `.env.example`:

```
# Auth — generate with: openssl rand -hex 32
DASHBOARD_SECRET=generate_with_openssl_rand_hex_32
```

The full `.env.example` should become:

```
# Database
DATABASE_URL="postgresql://linktracker:linktracker@localhost:5432/linktracker"

# Redis
REDIS_URL="redis://localhost:6379"

# Server
PORT=3001
NODE_ENV=development

# Auth — generate with: openssl rand -hex 32
DASHBOARD_SECRET=generate_with_openssl_rand_hex_32

# AirProxy — URL to call for IP rotation (GET request)
# e.g. https://airproxy.io/api/rotate?key=YOUR_KEY
AIRPROXY_ROTATE_URL="https://your-proxy-provider.com/rotate?key=YOUR_KEY"

# Drip feed active hours (24h format)
ACTIVE_HOURS_START=8
ACTIVE_HOURS_END=22

# Max concurrent Playwright browsers
MAX_CONCURRENT_BROWSERS=3
```

- [ ] **Step 2: Commit**

```bash
cd /Users/mirkopapadopoli/Code/LinkTracker
git add .env.example
git commit -m "docs: add DASHBOARD_SECRET to .env.example"
```

---

## Task 4: Remove VITE_DASHBOARD_SECRET from client bundle — add LoginGate

**Severity:** CRITICAL — the secret is baked into the JS bundle and visible to anyone who opens DevTools on the built app.

**Approach:** Remove `VITE_DASHBOARD_SECRET` from the client build. Replace with a `LoginGate` component that prompts the user for the secret at runtime and stores it in `sessionStorage`. The secret is never compiled into JS.

**Files:**
- Create: `client/src/components/LoginGate.tsx`
- Modify: `client/src/api/client.ts` — read secret from `sessionStorage`
- Modify: `client/src/App.tsx` — wrap with `LoginGate`
- Modify: `client/.env` — remove `VITE_DASHBOARD_SECRET`

- [ ] **Step 1: Create `client/src/components/LoginGate.tsx`**

```typescript
import { useState, useEffect, type ReactNode } from 'react'

const SESSION_KEY = 'lt_secret'

interface LoginGateProps {
  children: ReactNode
}

export function LoginGate({ children }: LoginGateProps) {
  const [authenticated, setAuthenticated] = useState(false)
  const [input, setInput] = useState('')
  const [error, setError] = useState('')
  const [loading, setLoading] = useState(false)

  useEffect(() => {
    if (sessionStorage.getItem(SESSION_KEY)) {
      setAuthenticated(true)
    }
  }, [])

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault()
    if (!input.trim()) return
    setLoading(true)
    setError('')

    // Probe the API to verify the secret before storing
    try {
      const res = await fetch('/api/stats', {
        headers: { Authorization: `Bearer ${input.trim()}` },
      })
      if (res.ok) {
        sessionStorage.setItem(SESSION_KEY, input.trim())
        setAuthenticated(true)
      } else {
        setError('Secret non valido')
      }
    } catch {
      setError('Errore di connessione al server')
    } finally {
      setLoading(false)
    }
  }

  if (authenticated) return <>{children}</>

  return (
    <div className="min-h-screen bg-gray-950 flex items-center justify-center">
      <form
        onSubmit={handleSubmit}
        className="bg-gray-900 border border-gray-800 rounded-xl p-8 w-full max-w-sm space-y-4"
      >
        <h1 className="text-white text-xl font-semibold">LinkTracker</h1>
        <p className="text-gray-400 text-sm">Inserisci il DASHBOARD_SECRET per accedere.</p>
        <input
          type="password"
          value={input}
          onChange={(e) => setInput(e.target.value)}
          placeholder="Dashboard secret..."
          className="w-full bg-gray-800 border border-gray-700 text-white rounded-lg px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-blue-500"
          autoFocus
        />
        {error && <p className="text-red-400 text-sm">{error}</p>}
        <button
          type="submit"
          disabled={loading}
          className="w-full bg-blue-600 hover:bg-blue-700 disabled:opacity-50 text-white rounded-lg px-4 py-2 text-sm font-medium transition"
        >
          {loading ? 'Verifica...' : 'Accedi'}
        </button>
      </form>
    </div>
  )
}
```

- [ ] **Step 2: Modify `client/src/api/client.ts` — read secret from sessionStorage**

Replace line 5 (`const SECRET = import.meta.env.VITE_DASHBOARD_SECRET as string | undefined`) with:

```typescript
function getSecret(): string | undefined {
  return sessionStorage.getItem('lt_secret') ?? undefined
}
```

Replace the `headers` block inside the `request` function (lines 10–14):

```typescript
    headers: {
      ...(getSecret() ? { Authorization: `Bearer ${getSecret()}` } : {}),
      ...(options?.body ? { 'Content-Type': 'application/json' } : {}),
      ...options?.headers,
    },
```

Remove the `const SECRET = ...` line entirely (it is now replaced by `getSecret()`).

- [ ] **Step 3: Modify `client/src/App.tsx` — wrap with LoginGate**

Read the current App.tsx, then import and wrap the root JSX:

```typescript
import { LoginGate } from './components/LoginGate'

// Inside the return statement, wrap everything:
return (
  <LoginGate>
    {/* existing JSX content unchanged */}
  </LoginGate>
)
```

- [ ] **Step 4: Remove VITE_DASHBOARD_SECRET from `client/.env`**

Open `client/.env` and delete the line containing `VITE_DASHBOARD_SECRET`. The file should no longer reference it.

- [ ] **Step 5: Typecheck client**

```bash
cd client && npx tsc --noEmit
```

Expected: no errors.

- [ ] **Step 6: Commit**

```bash
cd /Users/mirkopapadopoli/Code/LinkTracker
git add client/src/components/LoginGate.tsx client/src/api/client.ts client/src/App.tsx client/.env
git commit -m "security: remove VITE_DASHBOARD_SECRET from bundle, add runtime LoginGate"
```

---

## Task 5: Cache `getQueuedCountsPerLink` to fix N+1 performance

**Severity:** MEDIUM — every dashboard load fetches all BullMQ jobs (can be thousands) and iterates them in memory. This blocks the UI.

**Files:**
- Modify: `server/src/queue/click.producer.ts`

- [ ] **Step 1: Add 5-second in-memory cache to `getQueuedCountsPerLink`**

Replace the existing `getQueuedCountsPerLink` function (lines 97–106) with:

```typescript
let _countsCache: { data: Record<string, number>; expiresAt: number } | null = null

/**
 * Returns a map of linkId → queued job count (delayed + waiting).
 * Result is cached for 5 seconds to avoid fetching all jobs on every dashboard request.
 */
export async function getQueuedCountsPerLink(): Promise<Record<string, number>> {
  const now = Date.now()
  if (_countsCache && now < _countsCache.expiresAt) {
    return _countsCache.data
  }

  const queue = getClickQueue()
  const jobs = await queue.getJobs(['delayed', 'waiting'])
  const counts: Record<string, number> = {}
  for (const job of jobs) {
    const { linkId } = job.data as ClickJobData
    counts[linkId] = (counts[linkId] ?? 0) + 1
  }

  _countsCache = { data: counts, expiresAt: now + 5000 }
  return counts
}
```

- [ ] **Step 2: Typecheck**

```bash
cd server && npx tsc --noEmit
```

Expected: no errors.

- [ ] **Step 3: Commit**

```bash
cd /Users/mirkopapadopoli/Code/LinkTracker
git add server/src/queue/click.producer.ts
git commit -m "perf: cache getQueuedCountsPerLink for 5s to avoid full queue scan on every request"
```

---

## Task 6: Add overall 60s timeout to `executeClick`

**Severity:** MEDIUM — if `browser.newContext()` or any step hangs, the BullMQ worker thread is blocked indefinitely, consuming a concurrency slot forever.

**Files:**
- Modify: `server/src/automation/click-executor.ts`

- [ ] **Step 1: Wrap `executeClick` body in a `Promise.race` with a 60s timeout**

Replace the export function signature and wrap the internal logic. The new `executeClick`:

```typescript
export async function executeClick(config: ClickConfig): Promise<ClickResult> {
  const startedAt = Date.now()
  const userAgent = randomItem(MOBILE_USER_AGENTS)
  const referrer = randomItem(REFERRERS)

  const TIMEOUT_MS = 60_000

  const timeoutPromise: Promise<ClickResult> = new Promise((resolve) =>
    setTimeout(
      () =>
        resolve({
          success: false,
          userAgent,
          referrer,
          durationMs: Date.now() - startedAt,
          errorMessage: 'Click execution timed out after 60s',
        }),
      TIMEOUT_MS
    )
  )

  return Promise.race([_executeClick(config, startedAt, userAgent, referrer), timeoutPromise])
}

async function _executeClick(
  config: ClickConfig,
  startedAt: number,
  userAgent: string,
  referrer: string
): Promise<ClickResult> {
  const viewport = randomItem(MOBILE_VIEWPORTS)

  // Step 1: Rotate IP via AirProxy
  let rotation: RotationResult
  try {
    rotation = await rotateProxy()
    if (!rotation.success) {
      return {
        success: false,
        userAgent,
        referrer,
        durationMs: Date.now() - startedAt,
        errorMessage: `Proxy rotation failed: ${rotation.error}`,
      }
    }
  } catch (err: unknown) {
    return {
      success: false,
      userAgent,
      referrer,
      durationMs: Date.now() - startedAt,
      errorMessage: `Proxy rotation exception: ${err instanceof Error ? err.message : String(err)}`,
    }
  }

  // Step 2: Launch stealth browser with isolated context
  let browser
  let context
  let page

  try {
    browser = await chromium.launch({
      headless: true,
      args: [
        '--no-sandbox',
        '--disable-setuid-sandbox',
        '--disable-dev-shm-usage',
        '--disable-accelerated-2d-canvas',
        '--no-first-run',
        '--no-zygote',
        '--disable-gpu',
      ],
    })

    context = await browser.newContext({
      userAgent,
      viewport,
      locale: 'it-IT',
      timezoneId: 'Europe/Rome',
      colorScheme: 'light',
      deviceScaleFactor: 2,
      isMobile: true,
      hasTouch: true,
      extraHTTPHeaders: {
        Referer: referrer,
        'Accept-Language': 'it-IT,it;q=0.9,en;q=0.8',
      },
    })

    page = await context.newPage()

    const response = await page.goto(config.url, {
      waitUntil: 'domcontentloaded',
      timeout: 30000,
    })

    const finalUrl = page.url()

    await randomDelay(1000, 3000)
    await randomScroll(page)
    await randomDelay(500, 2000)

    return {
      success: response?.ok() ?? false,
      ip: rotation.ip,
      userAgent,
      referrer,
      durationMs: Date.now() - startedAt,
      finalUrl,
    }
  } catch (err: unknown) {
    return {
      success: false,
      ip: rotation.ip,
      userAgent,
      referrer,
      durationMs: Date.now() - startedAt,
      errorMessage: err instanceof Error ? err.message : String(err),
    }
  } finally {
    try { await page?.close() } catch { /* ignore */ }
    try { await context?.close() } catch { /* ignore */ }
    try { await browser?.close() } catch { /* ignore */ }
  }
}
```

- [ ] **Step 2: Typecheck**

```bash
cd server && npx tsc --noEmit
```

Expected: no errors.

- [ ] **Step 3: Commit**

```bash
cd /Users/mirkopapadopoli/Code/LinkTracker
git add server/src/automation/click-executor.ts
git commit -m "fix: add 60s overall timeout to executeClick to prevent hung workers"
```

---

## Task 7: Add proper IPv4 validation in proxy-rotator

**Severity:** MEDIUM — regex `\b\d{1,3}\.\d{1,3}\.\d{1,3}\.\d{1,3}\b` accepts invalid IPs like `300.300.300.300`. An invalid IP stored in the DB corrupts the audit trail.

**Files:**
- Modify: `server/src/automation/proxy-rotator.ts`

- [ ] **Step 1: Add `isValidIPv4` helper and apply it**

Replace the entire `proxy-rotator.ts` content:

```typescript
import { env } from '../config/env'

export interface RotationResult {
  success: boolean
  ip?: string
  error?: string
}

function isValidIPv4(ip: string): boolean {
  const parts = ip.split('.')
  if (parts.length !== 4) return false
  return parts.every((p) => {
    const n = Number(p)
    return Number.isInteger(n) && n >= 0 && n <= 255 && p === String(n)
  })
}

export async function rotateProxy(): Promise<RotationResult> {
  try {
    const res = await fetch(env.AIRPROXY_ROTATE_URL, {
      method: 'GET',
      signal: AbortSignal.timeout(10000),
    })

    if (!res.ok) {
      return {
        success: false,
        error: `Rotation API returned HTTP ${res.status}`,
      }
    }

    const text = await res.text()
    let ip: string | undefined

    try {
      const json = JSON.parse(text)
      const candidate = json.ip ?? json.new_ip ?? json.address
      if (typeof candidate === 'string' && isValidIPv4(candidate)) {
        ip = candidate
      }
    } catch {
      const ipMatch = text.match(/\b(\d{1,3}\.\d{1,3}\.\d{1,3}\.\d{1,3})\b/)
      if (ipMatch && isValidIPv4(ipMatch[1])) {
        ip = ipMatch[1]
      }
    }

    return { success: true, ip }
  } catch (err: unknown) {
    return {
      success: false,
      error: err instanceof Error ? err.message : 'Unknown error during proxy rotation',
    }
  }
}
```

- [ ] **Step 2: Typecheck**

```bash
cd server && npx tsc --noEmit
```

Expected: no errors.

- [ ] **Step 3: Commit**

```bash
cd /Users/mirkopapadopoli/Code/LinkTracker
git add server/src/automation/proxy-rotator.ts
git commit -m "fix: validate IPv4 octets in proxy rotator to reject malformed IPs"
```

---

## Task 8: Replace console.error with structured logger in click worker

**Severity:** MINOR — `console.error` bypasses Fastify's pino logger, so worker errors don't appear in structured logs / log aggregators.

**Files:**
- Modify: `server/src/queue/click.worker.ts`
- Modify: `server/src/index.ts` — pass logger to `startClickWorker`

- [ ] **Step 1: Update `startClickWorker` signature to accept a logger**

In `server/src/queue/click.worker.ts`, change the function signature and replace `console.error`:

```typescript
import { Worker, type Job } from 'bullmq'
import type { FastifyBaseLogger } from 'fastify'
import { env } from '../config/env'
import { prisma } from '../utils/prisma'
import { executeClick } from '../automation/click-executor'
import { CLICK_QUEUE_NAME, type ClickJobData } from './click.producer'

let _worker: Worker | null = null
let broadcastFn: ((event: object) => void) | null = null

export function startClickWorker(
  broadcast: (event: object) => void,
  logger: FastifyBaseLogger
): Worker {
  broadcastFn = broadcast

  _worker = new Worker<ClickJobData>(
    CLICK_QUEUE_NAME,
    async (job: Job<ClickJobData>) => {
      const { linkId, url } = job.data

      const link = await prisma.link.findUnique({ where: { id: linkId } })
      if (!link || !link.active) {
        return { skipped: true, reason: 'Link inactive' }
      }

      const result = await executeClick({ url, linkId })

      const log = await prisma.clickLog.create({
        data: {
          linkId,
          ipUsed: result.ip,
          userAgentUsed: result.userAgent,
          referrer: result.referrer,
          success: result.success,
          errorMessage: result.errorMessage,
          durationMs: result.durationMs,
        },
      })

      broadcast({
        type: 'click',
        linkId,
        logId: log.id,
        success: result.success,
        ip: result.ip,
        userAgent: result.userAgent.substring(0, 80),
        referrer: result.referrer,
        durationMs: result.durationMs,
        timestamp: log.timestamp.toISOString(),
        error: result.errorMessage,
      })

      return result
    },
    {
      connection: (() => {
        const url = new URL(env.REDIS_URL)
        return {
          host: url.hostname,
          port: Number(url.port) || 6379,
          ...(url.password ? { password: decodeURIComponent(url.password) } : {}),
        }
      })(),
      concurrency: env.MAX_CONCURRENT_BROWSERS,
    }
  )

  _worker.on('failed', (job, err) => {
    logger.error({ jobId: job?.id, err: err.message }, '[Worker] Job failed')
  })

  _worker.on('error', (err) => {
    logger.error({ err: err.message }, '[Worker] Worker error')
  })

  return _worker
}

export function getWorker(): Worker | null {
  return _worker
}
```

- [ ] **Step 2: Update the call in `server/src/index.ts`**

In `server/src/index.ts`, change line 70 from:

```typescript
  const worker = startClickWorker(broadcastClickEvent)
```

to:

```typescript
  const worker = startClickWorker(broadcastClickEvent, app.log)
```

- [ ] **Step 3: Typecheck**

```bash
cd server && npx tsc --noEmit
```

Expected: no errors.

- [ ] **Step 4: Commit**

```bash
cd /Users/mirkopapadopoli/Code/LinkTracker
git add server/src/queue/click.worker.ts server/src/index.ts
git commit -m "fix: replace console.error with structured Fastify logger in click worker"
```

---

## Task 9: Add WebSocket `isActive` guard to prevent post-unmount reconnects

**Severity:** MEDIUM — if the component unmounts during the 3s reconnect timer, `connect()` fires on an already-cleaned-up component, creating a dangling WebSocket.

**Files:**
- Modify: `client/src/hooks/useWebSocket.ts`

- [ ] **Step 1: Add `isActive` flag**

Replace the entire hook content:

```typescript
import { useEffect, useRef, useState } from 'react'
import { useQueryClient } from '@tanstack/react-query'

export function useWebSocket() {
  const queryClient = useQueryClient()
  const wsRef = useRef<WebSocket | null>(null)
  const reconnectRef = useRef<ReturnType<typeof setTimeout> | null>(null)
  const isActiveRef = useRef(true)
  const [connected, setConnected] = useState(false)

  useEffect(() => {
    isActiveRef.current = true

    function connect() {
      if (!isActiveRef.current) return

      const protocol = window.location.protocol === 'https:' ? 'wss:' : 'ws:'
      const ws = new WebSocket(`${protocol}//${window.location.host}/ws`)
      wsRef.current = ws

      ws.onopen = () => {
        if (isActiveRef.current) setConnected(true)
      }

      ws.onmessage = (event) => {
        try {
          const data = JSON.parse(event.data)
          if (data.type === 'click') {
            queryClient.invalidateQueries({ queryKey: ['stats'] })
            queryClient.invalidateQueries({ queryKey: ['links'] })
            queryClient.invalidateQueries({ queryKey: ['logs'] })
          }
        } catch {
          // ignore parse errors
        }
      }

      ws.onclose = () => {
        if (!isActiveRef.current) return
        setConnected(false)
        reconnectRef.current = setTimeout(connect, 3000)
      }

      ws.onerror = () => {
        ws.close()
      }
    }

    connect()

    return () => {
      isActiveRef.current = false
      if (reconnectRef.current) clearTimeout(reconnectRef.current)
      wsRef.current?.close()
    }
  }, [queryClient])

  return { connected }
}
```

- [ ] **Step 2: Typecheck client**

```bash
cd client && npx tsc --noEmit
```

Expected: no errors.

- [ ] **Step 3: Commit**

```bash
cd /Users/mirkopapadopoli/Code/LinkTracker
git add client/src/hooks/useWebSocket.ts
git commit -m "fix: prevent post-unmount WebSocket reconnect with isActive guard"
```

---

## Self-Review

**Spec coverage check:**

| Issue from review | Covered by task | Status |
|---|---|---|
| CRITICAL: VITE_DASHBOARD_SECRET in bundle | Task 4 | ✅ |
| HIGH: Timing attack on auth | Task 1 | ✅ |
| HIGH: ACTIVE_HOURS validation | Task 2 | ✅ |
| MEDIUM: N+1 on queue counts | Task 5 | ✅ |
| MEDIUM: WebSocket memory leak | Task 9 | ✅ |
| MEDIUM: Invalid IP accepted by rotator | Task 7 | ✅ |
| MEDIUM: No overall timeout on executeClick | Task 6 | ✅ |
| MEDIUM: Missing DASHBOARD_SECRET in .env.example | Task 3 | ✅ |
| MINOR: console.error in worker | Task 8 | ✅ |
| Skip: CSRF (not applicable with Bearer headers) | — | N/A |
| Skip: Day boundary "bug" (code is correct) | — | N/A |
| Skip: Docker secrets (out of scope for personal tool) | — | N/A |

**Placeholder scan:** No TBD/TODO/placeholder found — all steps contain actual code.

**Type consistency check:** `startClickWorker` signature updated in both Task 8 files consistently. `getSecret()` used consistently in client.ts. `_executeClick` internal function matches `executeClick` return type `Promise<ClickResult>`.
