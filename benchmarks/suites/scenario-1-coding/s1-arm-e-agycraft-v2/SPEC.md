# Rate Limiter, Circuit Breaker & Idempotent Executor Specification

Zero-dependency ES module (`rateLimiter.js`) exporting `{ TokenBucketLimiter, CircuitBreaker, CircuitOpenError, IdempotentExecutor }`.

---

## 1. Shared Clock & Validation Contracts

- **Clock injection (`nowMs`)**:
  - Optional function defaulting to `() => performance.now()`.
  - Constructor validates `typeof nowMs === 'function'`; throws `TypeError` otherwise.
  - Every clock read invokes `nowMs()` and validates:
    - `typeof t === 'number' && Number.isFinite(t)` (throws `RangeError` on `NaN`, `±Infinity`, or non-number).
    - Monotonicity: if a previous reading `lastNow` exists and `t < lastNow`, throws `RangeError` (clock regression).
  - `t === 0` is valid (`nowMs = 0` supported).
- **Invariant Parity**:
  - Both mutators (`consume`, `execute`, `run`) and read/query helpers (`CircuitBreaker.getState`) share the exact same clock validator (`readClock()`) and state-sync rules so `NaN`/clock regressions are never silently ignored on reads.

---

## 2. `TokenBucketLimiter({ capacity, refillRatePerSec, maxKeys = 10000, nowMs })`

### Constructor Validation
- Options must be a plain/non-null object (throws `TypeError` otherwise).
- `capacity`: finite number `> 0` (throws `RangeError`/`TypeError` otherwise).
- `refillRatePerSec`: finite number `> 0` (throws `RangeError`/`TypeError` otherwise).
- `maxKeys`: positive finite integer `>= 1`, default `10000` (throws `RangeError`/`TypeError` otherwise).
- `nowMs`: function, default `() => performance.now()` (throws `TypeError` otherwise).

### `consume(key, cost = 1)`
- Validates `key` (`typeof key === 'string' && key.length > 0`, throws `TypeError` otherwise).
- Validates `cost` (`Number.isInteger(cost) && cost > 0 && cost <= capacity`, throws `RangeError`/`TypeError` otherwise).
- Reads clock `now = readClock()`.
- New keys start with `tokens = capacity` at `lastRefillMs = now`.
- Existing keys refill continuously:
  `tokens = Math.min(capacity, entry.tokens + ((now - entry.lastRefillMs) / 1000) * refillRatePerSec)`.
- **If `tokens >= cost` (allowed)**:
  - `remaining = Math.max(0, tokens - cost)`.
  - If key is new and `buckets.size >= maxKeys`, evict the least-recently-used (oldest) key from the `Map` before inserting.
  - Update `entry.tokens = remaining`, `entry.lastRefillMs = now`, and refresh LRU position.
  - Return `{ allowed: true, remaining, retryAfterMs: 0 }`.
- **If `tokens < cost` (denied)**:
  - **Do NOT mutate state** (do not update `entry.tokens`, `entry.lastRefillMs`, or LRU order).
  - Compute `retryAfterMs = Math.max(1, Math.ceil(((cost - tokens) / refillRatePerSec) * 1000 - 1e-9))`.
  - Return `{ allowed: false, remaining: tokens, retryAfterMs }`.

---

## 3. `CircuitBreaker({ failureThreshold, resetTimeoutMs, halfOpenMaxCalls = 1, nowMs })`

### `CircuitOpenError`
- Extends `Error` with `name = 'CircuitOpenError'`.

### Constructor Validation
- Options must be a non-null object.
- `failureThreshold`: positive integer `>= 1`.
- `resetTimeoutMs`: finite number `> 0`.
- `halfOpenMaxCalls`: positive integer `>= 1`, default `1`.
- `nowMs`: function, default `() => performance.now()`.

### State Machine & Epoch Isolation
- States: `'CLOSED' | 'OPEN' | 'HALF_OPEN'`. Initial state: `'CLOSED'`, `epoch = 0`.
- `_syncState(now)`:
  - When `state === 'OPEN'` and `now - openedAt >= resetTimeoutMs`, transition to `'HALF_OPEN'`, reset `halfOpenInFlight = 0`, and increment `epoch`.
- `getState()`:
  - Calls `now = readClock()` and `_syncState(now)`, returning `'CLOSED' | 'OPEN' | 'HALF_OPEN'`.
- `async execute(fn)`:
  - Validates `typeof fn === 'function'` (throws `TypeError` before touching state).
  - Calls `now = readClock()` and `_syncState(now)`.
  - If `state === 'OPEN'`, reject with `new CircuitOpenError(...)`.
  - If `state === 'HALF_OPEN'`:
    - If `halfOpenInFlight >= halfOpenMaxCalls`, reject with `new CircuitOpenError(...)` (prevents probe stampede).
    - Increment `halfOpenInFlight += 1`.
  - Capture `callEpoch = epoch`.
  - Invoke `fn()` (handling both sync throws and async rejections).
  - **On completion**:
    - If `callEpoch !== epoch` (stale call from an earlier epoch), do NOT mutate breaker state, counters, or `halfOpenInFlight`; return/rethrow the call result directly.
    - **On success (`callEpoch === epoch`)**:
      - If `state === 'HALF_OPEN'`: transition to `'CLOSED'`, `failureCount = 0`, `halfOpenInFlight = 0`, `openedAt = null`, `epoch += 1`.
      - If `state === 'CLOSED'`: `failureCount = 0`.
    - **On failure (`callEpoch === epoch`)**:
      - If `state === 'HALF_OPEN'`:
        - Decrement `halfOpenInFlight = Math.max(0, halfOpenInFlight - 1)`.
        - Read `failNow = readClock()`, transition to `'OPEN'`, `openedAt = failNow`, `failureCount = 0`, `halfOpenInFlight = 0`, `epoch += 1`.
      - If `state === 'CLOSED'`:
        - `failureCount += 1`.
        - If `failureCount >= failureThreshold`:
          - Read `failNow = readClock()`, transition to `'OPEN'`, `openedAt = failNow`, `failureCount = 0`, `epoch += 1`.

---

## 4. `IdempotentExecutor({ ttlMs, maxEntries = 1000, nowMs })`

### Constructor Validation
- Options must be a non-null object.
- `ttlMs`: finite number `>= 0` (`0` = in-flight coalescing only, no post-completion caching).
- `maxEntries`: positive integer `>= 1`, default `1000`.
- `nowMs`: function, default `() => performance.now()`.

### `run(idempotencyKey, asyncFn)`
- Validates `idempotencyKey` (`typeof idempotencyKey === 'string' && idempotencyKey.length > 0`, throws `TypeError`).
- Validates `typeof asyncFn === 'function'` (throws `TypeError`).
- Calls `now = readClock()`.
- **Existing entry**:
  - If `entry.status === 'inflight'`: return `entry.promise` (same `Promise` instance; `asyncFn` is not re-invoked).
  - If `entry.status === 'resolved'`:
    - If `now < entry.expiresAt`: refresh LRU order and return `entry.promise`.
    - Otherwise (`now >= entry.expiresAt`), delete the expired entry.
- **Capacity Enforcement at `maxEntries`**:
  - Purge all expired `'resolved'` entries (`now >= entry.expiresAt`) first.
  - While `entries.size >= maxEntries`, evict the oldest `'resolved'` entry in LRU order.
  - Active `'inflight'` entries are **never** evicted (preserving live coalescing without breaking or needlessly refusing new keys).
  - When an `'inflight'` entry resolves:
    - If `ttlMs === 0`, remove the entry immediately.
    - Otherwise, mark `'resolved'` with `expiresAt = doneAt + ttlMs`, refresh LRU position, and prune expired / oldest `'resolved'` entries if total entries exceed `maxEntries` (bounding completed cache size `<= maxEntries`).
- **Rejection Non-Poisoning**:
  - If `asyncFn` throws synchronously or returns a rejected Promise, delete the `'inflight'` entry (if still current) and reject the coalesced Promise so all current callers receive the error and any subsequent retry re-executes `asyncFn` cleanly.
