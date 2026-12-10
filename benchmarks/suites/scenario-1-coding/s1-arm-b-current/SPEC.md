# Specification: Rate Limiter, Circuit Breaker & Idempotent Executor

Zero-dependency ES module (`./rateLimiter.js`) exporting `{ TokenBucketLimiter, CircuitBreaker, CircuitOpenError, IdempotentExecutor }`.

## 0. Shared Invariants & Clock Semantics

- `nowMs` defaults to `() => performance.now()`.
- If `nowMs` is provided and `typeof nowMs !== 'function'`, constructor throws `TypeError`.
- Every clock read checks `typeof t === 'number' && Number.isFinite(t)`. Non-finite / `NaN` / non-number values throw `RangeError`.
- Key validation (`TokenBucketLimiter.consume`, `IdempotentExecutor.run`): `key` must be a non-empty string or a finite number (`typeof key === 'string' && key.length > 0` or `typeof key === 'number' && Number.isFinite(key)`). Invalid keys throw `TypeError`/`RangeError`.

---

## 1. `TokenBucketLimiter({ capacity, refillRatePerSec, maxKeys = 10000, nowMs })`

### Options & Validation
- `options` must be a non-null object (`TypeError`).
- `capacity`: finite number `> 0` (`RangeError` / `TypeError` otherwise).
- `refillRatePerSec`: finite number `> 0` (`RangeError` / `TypeError` otherwise).
- `maxKeys`: positive integer `>= 1`, finite (`RangeError` / `TypeError` otherwise).
- `nowMs`: function (`TypeError` otherwise).

### Clock Invariants
- Instance tracks `#lastNowMs` (initially `null`).
- On `consume`, if `now < #lastNowMs`, throws `RangeError` (clock regression) without updating `#lastNowMs` or mutating any bucket.
- Otherwise `#lastNowMs` advances to `now`.

### `consume(key, cost = 1)`
- Validates `key` and `cost` BEFORE reading `nowMs` or mutating state.
- `cost` must be a finite integer with `1 <= cost <= capacity` (`TypeError` if not number, `RangeError` if non-integer, `<= 0`, or `> capacity`).
- Existing key refill:
  - `elapsedMs = now - bucket.lastRefillMs` (guaranteed `>= 0`).
  - `currentTokens = Math.min(capacity, bucket.tokens + (elapsedMs * refillRatePerSec) / 1000)`.
- New key:
  - Initial `currentTokens = capacity`. Since `cost <= capacity`, a new key is always allowed on first access.
- Allowed (`currentTokens >= cost`):
  - `remaining = currentTokens - cost`.
  - If key is new and `buckets.size >= maxKeys`, evict least-recently-used (head) entry from `buckets` before inserting.
  - Store/update `{ tokens: remaining, lastRefillMs: now }` and move key to MRU tail.
  - Return `{ allowed: true, remaining, retryAfterMs: 0 }`.
- Denied (`currentTokens < cost`):
  - **Zero state mutation**: do not modify `bucket.tokens`, `bucket.lastRefillMs`, or LRU order.
  - `deficit = cost - currentTokens` (`> 0`).
  - `retryAfterMs = Math.ceil((deficit * 1000) / refillRatePerSec)` (guaranteed integer `>= 1`, ensuring waiting `retryAfterMs` covers IEEE-754 rounding).
  - Return `{ allowed: false, remaining: currentTokens, retryAfterMs }`.

### Capacity Bound
- Invariant: `buckets.size <= maxKeys` at all times.

---

## 2. `CircuitBreaker({ failureThreshold, resetTimeoutMs, halfOpenMaxCalls = 1, nowMs })` & `CircuitOpenError`

### Options & Validation
- `options` must be a non-null object (`TypeError`).
- `failureThreshold`: positive integer `>= 1` (`TypeError` / `RangeError`).
- `resetTimeoutMs`: finite number `> 0` (`TypeError` / `RangeError`).
- `halfOpenMaxCalls`: positive integer `>= 1` (`TypeError` / `RangeError`).
- `nowMs`: function (`TypeError`).
- Clock reads clamp regression monotonically (`effectiveNow = Math.max(now, lastNowMs)`) after rejecting `NaN`/non-finite values (`RangeError`).

### State Machine & Epoch Invariant
States: `'CLOSED' | 'OPEN' | 'HALF_OPEN'`.
- Initial state: `state = 'CLOSED'`, `failureCount = 0`, `epoch = 0`, `halfOpenInFlight = 0`, `openedAtMs = 0`.
- Every state transition increments `epoch` and resets `halfOpenInFlight = 0`:
  - `CLOSED -> OPEN`: when `failureCount >= failureThreshold` in same epoch; sets `openedAtMs = now`, `failureCount = 0`, `epoch++`.
  - `OPEN -> HALF_OPEN`: when `state === 'OPEN'` and `now - openedAtMs >= resetTimeoutMs`; sets `state = 'HALF_OPEN'`, `halfOpenInFlight = 0`, `epoch++`.
  - `HALF_OPEN -> CLOSED`: when a probe from the current `HALF_OPEN` epoch succeeds; sets `state = 'CLOSED'`, `failureCount = 0`, `halfOpenInFlight = 0`, `epoch++`.
  - `HALF_OPEN -> OPEN`: when a probe from the current `HALF_OPEN` epoch fails/rejects; sets `state = 'OPEN'`, `openedAtMs = now`, `failureCount = 0`, `halfOpenInFlight = 0`, `epoch++`.

### `getState()`
- Syncs `OPEN -> HALF_OPEN` if `resetTimeoutMs` has elapsed at current clock `now`.
- Returns `'CLOSED' | 'OPEN' | 'HALF_OPEN'`.

### `execute(fn)`
- Rejects (returns rejected Promise) with `TypeError` if `typeof fn !== 'function'`.
- Syncs `OPEN -> HALF_OPEN` via `now`.
- If `state === 'OPEN'`: rejects with `CircuitOpenError`.
- If `state === 'HALF_OPEN'` and `halfOpenInFlight >= halfOpenMaxCalls`: rejects with `CircuitOpenError` (prevents probe stampede).
- Captures `callEpoch = epoch`. If `state === 'HALF_OPEN'`, increments `halfOpenInFlight`.
- Awaits `fn()` inside `try / catch / finally`:
  - On success: if `callEpoch === epoch`:
    - If `state === 'CLOSED'`, resets `failureCount = 0`.
    - If `state === 'HALF_OPEN'`, transitions `HALF_OPEN -> CLOSED`.
    - Returns result.
  - On error: if `callEpoch === epoch`:
    - If `state === 'CLOSED'`, increments `failureCount`; if `>= failureThreshold`, transitions `CLOSED -> OPEN`.
    - If `state === 'HALF_OPEN'`, transitions `HALF_OPEN -> OPEN`.
    - Re-throws error.
  - Stale epoch (`callEpoch !== epoch`): returns result or re-throws error to its own caller WITHOUT mutating `state`, `failureCount`, `openedAtMs`, `halfOpenInFlight`, or `epoch`.
  - If `fn` throws synchronously or rejects while in current `HALF_OPEN` epoch, transition to `OPEN` already resets `halfOpenInFlight = 0` and bumps `epoch` so probes never leak.

---

## 3. `IdempotentExecutor({ ttlMs, maxEntries = 1000, nowMs })`

### Options & Validation
- `options` must be a non-null object (`TypeError`).
- `ttlMs`: finite number `> 0` (`TypeError` / `RangeError`).
- `maxEntries`: positive integer `>= 1` (`TypeError` / `RangeError`).
- `nowMs`: function (`TypeError`).
- Clock reads reject `NaN`/non-finite (`RangeError`) and clamp regression monotonically (`Math.max(now, lastNowMs)`).

### `run(idempotencyKey, asyncFn)`
- Validates `idempotencyKey` and `typeof asyncFn === 'function'` (returns rejected Promise on invalid args).
- Reads `now`.
- Lookup `existing = entries.get(idempotencyKey)`:
  - If `existing.status === 'pending'`:
    - Returns the **exact same** `existing.promise` reference (`p1 === p2`), `asyncFn` is NOT invoked again.
  - If `existing.status === 'resolved'`:
    - If `now < existing.expiresAt`: refresh LRU position and return `Promise.resolve(existing.value)` (or cached resolved promise) without invoking `asyncFn`.
    - If `now >= existing.expiresAt`: delete expired entry.
- Capacity enforcement (when inserting a new key and `entries.size >= maxEntries`):
  1. Sweep and delete all `'resolved'` entries where `now >= entry.expiresAt`.
  2. If still `entries.size >= maxEntries`, evict oldest `'resolved'` entry (LRU); if all entries are `'pending'`, evict oldest `'pending'` entry (preserving its in-flight `promise` for active callers while maintaining `entries.size <= maxEntries`).
- Execution & settlement:
  - Create `{ promise, resolve, reject } = Promise.withResolvers()`.
  - Insert `entry = { status: 'pending', promise, value: undefined, expiresAt: 0 }` into `entries` BEFORE invoking `asyncFn()`.
  - Invoke `asyncFn()` synchronously inside `try/catch`:
    - Synchronous throw deletes `entry` (iff `entries.get(key) === entry`) and rejects `promise`.
    - Async settlement:
      - On fulfillment: reads `resolvedAt = clock.now()` (if clock throws, deletes `entry` and rejects `promise`); if `entries.get(key) === entry`, transitions `entry` to `{ status: 'resolved', value, expiresAt: resolvedAt + ttlMs }` and moves to MRU tail; resolves `promise` with `value`.
      - On rejection: deletes `entry` (iff `entries.get(key) === entry`) so subsequent retries execute freshly; rejects `promise` with `err` (all coalesced callers reject cleanly).
