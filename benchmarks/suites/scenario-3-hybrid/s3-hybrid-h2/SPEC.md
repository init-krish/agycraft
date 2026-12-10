# RelayGate Specification — V1

## Objective
RelayGate is a zero-dependency ES module webhook/job dispatcher (`engine.js`) paired with an industrial Operations Console (`index.html`) for inspecting and stress-testing:
1. Per-topic token-bucket rate limiting (`capacity`, `refillRatePerSec`)
2. Bounded queue backpressure (`maxQueue`)
3. Active + TTL-cached idempotency key coalescing (`dedupeTtlMs`)
4. Global 3-state downstream circuit breaker (`CLOSED` -> `OPEN` -> `HALF_OPEN` -> `CLOSED`)

## Commands
- Syntax check: `node --check engine.js engine.test.js app.js`
- Test suite: `node --test`
- Design lint: `impeccable detect --json index.html styles.css app.js`
- Local preview: `npx -y serve .` (or `python3 -m http.server`)

## Architecture & Module Seams
- `engine.js` — Pure deterministic state-machine engine with zero browser/Node I/O dependencies. Clock is injected via `nowMs` on every public call (`enqueue`, `step`, `getSnapshot`).
  - Internal pure subsystems (clean modular seams):
    - `TopicBucketStore`: manages per-topic token buckets with fractional refill accumulation and non-negative monotonic clock clamping.
    - `IdempotencyLedger`: tracks active in-queue keys `(topic, idempotencyKey)` and TTL-bounded delivered keys with lazy pruning.
    - `CircuitBreaker`: tracks `state` (`CLOSED` | `OPEN` | `HALF_OPEN`), `consecutiveFailures`, `openedAtMs`, and monotonic `epoch`.
    - `EventRingLog`: bounded chronological ring buffer (`maxLogEntries = 60`) producing immutable log records.
- `engine.test.js` — `node:test` + `node:assert/strict` suite covering all invariants and clock/concurrency edge cases.
- `index.html`, `styles.css`, `app.js` — Operations Console directly importing `{ createDispatcher }` from `./engine.js`.

## Public API & Exact Invariants

### `createDispatcher(options?)`
Defaults:
- `capacity = 5` (finite number `> 0`)
- `refillRatePerSec = 2` (finite number `>= 0`)
- `failureThreshold = 3` (integer `>= 1`)
- `resetTimeoutMs = 3000` (finite number `>= 0`)
- `maxQueue = 50` (integer `>= 1`)
- `dedupeTtlMs = 10000` (finite number `>= 0`)
- `rateLimitMode = 'drop'` (`'drop' | 'defer'`) — defaults to `'drop'` so rate-limited jobs shed cleanly as `droppedRateLimited`.
- `overflowPolicy = 'reject'` (`'reject' | 'evict-oldest'`) — defaults to `'reject'` for strict `maxQueue` backpressure; `'evict-oldest'` evicts the head of the queue when full.

Returns a dispatcher object with:
1. `enqueue(topic, idempotencyKey, payload, nowMs)`
   - Validates `topic` (non-empty string), `idempotencyKey` (non-empty string), and `nowMs` (finite number `>= 0`).
   - Prunes expired entries from `deliveredCache` where `nowMs - cachedAtMs >= dedupeTtlMs`.
   - **Idempotency Coalescing (checked BEFORE `maxQueue`)**:
     - If composite key `${topic}\0${idempotencyKey}` is currently active in the queue OR present (unexpired) in `deliveredCache`:
       - Increments `dedupedCount`.
       - Does NOT enqueue a duplicate job and does NOT increase `queueDepth`.
       - If active in queue, increments `coalescedCount` on the queued entry.
       - Logs `DEDUPE_COALESCED`.
       - Returns `{ accepted: false, deduped: true, coalesced: true, reason: 'active_duplicate' | 'cached_duplicate', queueDepth }`.
   - **Queue Backpressure (`maxQueue`)**:
     - If `queue.length >= maxQueue`:
       - If `overflowPolicy === 'reject'`: rejects without touching active/dedupe sets; logs `BACKPRESSURE_REJECT`; returns `{ accepted: false, deduped: false, evicted: false, reason: 'max_queue', queueDepth }`.
       - If `overflowPolicy === 'evict-oldest'`: shifts oldest queued job, removes its composite key from `activeKeys`, logs `QUEUE_EVICTED`, and proceeds to enqueue the new job.
   - Ensures topic bucket exists (initialized at `tokens = capacity`, `lastRefillMs = nowMs` if new).
   - Appends job `{ id, topic, idempotencyKey, compositeKey, payload, enqueuedAtMs: nowMs, attempts: 0, coalescedCount: 0 }`, records `compositeKey` in `activeKeys`, logs `ENQUEUED`.
   - Returns `{ accepted: true, deduped: false, jobId, evicted: boolean, queueDepth }`.

2. `step(nowMs, { failDownstream = false } = {})`
   - Validates `nowMs` (finite number `>= 0`).
   - Refills all topic token buckets up to `capacity` using `elapsedMs = Math.max(0, nowMs - lastRefillMs)`:
     `tokens = Math.min(capacity, tokens + (elapsedMs * refillRatePerSec) / 1000)`.
   - Evaluates circuit timer: if `state === 'OPEN'` and `nowMs - openedAtMs >= resetTimeoutMs`, transitions `OPEN -> HALF_OPEN`, increments `epoch`, resets `consecutiveFailures = 0`, logs `CIRCUIT_HALF_OPEN`.
   - Processes the snapshot of currently queued jobs in FIFO order (`queue` is replaced/updated cleanly):
     - Counters returned: `{ delivered, droppedRateLimited, deferred, circuitBlocked }`.
     - If circuit is `OPEN`:
       - Does NOT consume topic tokens.
       - Keeps remaining jobs in the queue (`deferred` stays separate from `circuitBlocked`; `circuitBlocked` increments for each blocked job, and `queueDepth` preserves them for recovery).
       - Logs summary `CIRCUIT_BLOCKED` if any blocked.
     - If circuit is `HALF_OPEN`:
       - Admits **at most 1 deliverable probe** (first job whose topic has `tokens >= 1`).
       - Jobs encountered before a probe whose topic has `tokens < 1` are handled by the rate-limit policy (`droppedRateLimited++` in `'drop'` mode or re-queued as `deferred++` in `'defer'` mode) without tripping the circuit.
       - Once 1 probe consumes `1` token:
         - If `!failDownstream`:
           - Probe succeeds: `delivered++`, `deliveredCount++`, removed from `activeKeys`, stored in `deliveredCache` (`expiresAt = nowMs + dedupeTtlMs`).
           - Circuit transitions `HALF_OPEN -> CLOSED`, `consecutiveFailures = 0`, `epoch++`, logs `CIRCUIT_CLOSED`.
           - Any remaining queued jobs in this same `step()` call are **deferred** (`deferred++`, kept in queue) so only the single canary probe traverses downstream during the `HALF_OPEN` recovery step; full throughput resumes on the next `step()`.
         - If `failDownstream`:
           - Probe fails: `failedCount++`, `attempts++`, kept in queue (`deferred++`).
           - Circuit immediately trips `HALF_OPEN -> OPEN` (`openedAtMs = nowMs`, `epoch++`, logs `CIRCUIT_REOPENED`).
           - All remaining jobs in this `step()` call see `OPEN` and increment `circuitBlocked` (kept in queue).
     - If circuit is `CLOSED`:
       - For each job in queue:
         - Check topic `tokens >= 1`:
           - If `tokens < 1`:
             - In `'drop'` mode: remove from queue & `activeKeys`, `droppedRateLimited++`, log `RATE_LIMITED_DROP`.
             - In `'defer'` mode: keep in queue, `deferred++`, log `RATE_LIMITED_DEFER`.
           - If `tokens >= 1`:
             - Consume `1` token (`tokens -= 1`).
             - If `!failDownstream`:
               - `delivered++`, `deliveredCount++`, `consecutiveFailures = 0`, remove from `activeKeys`, store in `deliveredCache`, log `DELIVERED`.
             - If `failDownstream`:
               - `failedCount++`, `consecutiveFailures++`, `attempts++`, keep job in queue (`deferred++`), log `DELIVERY_FAILED`.
               - If `consecutiveFailures >= failureThreshold`:
                 - Transition `CLOSED -> OPEN`, `openedAtMs = nowMs`, `epoch++`, log `CIRCUIT_OPENED`.
                 - Subsequent jobs in this `step()` call are not attempted (`circuitBlocked++`, kept in queue).
   - Returns `{ delivered, droppedRateLimited, deferred, circuitBlocked }`.

3. `getSnapshot(nowMs)`
   - Projects effective circuit state at `nowMs` (reporting `'HALF_OPEN'` if `state === 'OPEN'` and `nowMs - openedAtMs >= resetTimeoutMs`, without mutating internal epoch until `step` executes, OR reporting current state + projected tokens).
   - Wait: let's check whether `getSnapshot(nowMs)` should report `'HALF_OPEN'` once `resetTimeoutMs` elapses! Yes — projecting `'HALF_OPEN'` when `state === 'OPEN' && nowMs - openedAtMs >= resetTimeoutMs` ensures UI and observers immediately see `HALF_OPEN` as soon as the cooldown expires!
   - Projects `tokensRemaining` at `nowMs` (non-mutating):
     - `0` topics: `capacity`
     - `1` topic: that topic's projected tokens (rounded to 2 decimal places for clean display, e.g. `Math.round(t * 100) / 100`)
     - `>1` topics: minimum projected tokens across active topics (bottleneck availability), plus `topicBuckets` map with exact per-topic `{ tokens, capacity, queueDepth }`.
   - Returns:
     `{ state, epoch, tokensRemaining, queueDepth, deliveredCount, dedupedCount, failedCount, consecutiveFailures, resetRemainingMs, topicBuckets, recentLog }`
   - All returned fields match `{ state, tokensRemaining, queueDepth, deliveredCount, dedupedCount, failedCount, recentLog }` plus structured telemetry fields for the UI.

4. `updateConfig(partial)` (optional live reconfiguration for UI sliders)
   - Validates updated fields (`capacity`, `refillRatePerSec`, `failureThreshold`, `resetTimeoutMs`, `maxQueue`, `dedupeTtlMs`).
   - Clamps existing topic `tokens` to `<= newCapacity`.
