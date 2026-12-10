# Resilience Engine Specification (`rateLimiter.js`)

Zero-dependency Node.js ES module exporting:
- `TokenBucketLimiter`
- `CircuitBreaker`
- `CircuitOpenError`
- `IdempotentExecutor`

---

## Shared Invariants

### Monotonic Clock Contract (`nowMs`)
- Every component accepts an optional `nowMs` function (defaulting to `() => performance.now()`).
- If provided, `nowMs` MUST be a function; otherwise the constructor throws `TypeError`.
- Each clock read invokes `nowMs()` and validates:
  1. The return value is a finite number (`typeof t === 'number' && Number.isFinite(t)`). `NaN`, `Infinity`, `-Infinity`, or non-numbers throw `RangeError`.
  2. The clock never regresses (`t < lastNowMs` throws `RangeError`).
  3. On clock failure, `lastNowMs` and internal component state remain unmutated.

---

## 1. `TokenBucketLimiter({ capacity, refillRatePerSec, maxKeys = 10000, nowMs })`

### Construction Invariants
- Options object is required (`TypeError` if null/non-object).
- `capacity`: finite number `> 0` (`RangeError` / `TypeError`).
- `refillRatePerSec`: finite number `> 0` (`RangeError` / `TypeError`).
- `maxKeys`: positive finite integer (`Number.isInteger(maxKeys) && maxKeys > 0`), default `10000`.
- `nowMs`: function, default `() => performance.now()`.

### `consume(key, cost = 1)`
- Validates `key` (non-empty string or finite number) and `cost` (positive integer `>= 1` and `<= capacity`), throwing before any clock read or state mutation.
- Reads `now = readClock()`.
- Computes continuous fractional refill from `lastRefillMs` (new keys start full at `capacity`):
  - `refilled = Math.min(capacity, tokens + ((now - lastRefillMs) / 1000) * refillRatePerSec)`
- If `refilled >= cost`:
  - Updates bucket `tokens = refilled - cost`, `lastRefillMs = now`, and refreshes key recency (LRU).
  - If inserting a new key when `size >= maxKeys`, evicts the least-recently-used (stalest) key first so `size <= maxKeys`.
  - Returns `{ allowed: true, remaining: refilled - cost, retryAfterMs: 0 }`.
- If `refilled < cost`:
  - **Does NOT mutate bucket tokens, timestamp, or key membership.**
  - Computes `retryAfterMs = Math.ceil(((cost - refilled) / refillRatePerSec) * 1000)`.
  - Returns `{ allowed: false, remaining: refilled, retryAfterMs }`.

---

## 2. `CircuitBreaker({ failureThreshold, resetTimeoutMs, halfOpenMaxCalls = 1, nowMs })`

### Construction Invariants
- Options object is required.
- `failureThreshold`: positive finite integer (`>= 1`).
- `resetTimeoutMs`: finite number `> 0`.
- `halfOpenMaxCalls`: positive finite integer (`>= 1`), default `1`.
- `nowMs`: function, default `() => performance.now()`.

### State Machine & Epoch Invariants
- States: `'CLOSED' | 'OPEN' | 'HALF_OPEN'`.
- `getState()` reads the clock and transitions `'OPEN' -> 'HALF_OPEN'` if `now - openedAt >= resetTimeoutMs` (incrementing `epoch` and resetting `halfOpenInFlight = 0`), returning the current state.
- Every state transition (`CLOSED -> OPEN`, `OPEN -> HALF_OPEN`, `HALF_OPEN -> CLOSED`, `HALF_OPEN -> OPEN`) increments `epoch`.
- `execute(fn)`:
  - Validates `typeof fn === 'function'` (rejecting with `TypeError` without mutating state or counting as a failure).
  - Refreshes state via clock check (`OPEN -> HALF_OPEN` if `resetTimeoutMs` elapsed).
  - Rejects immediately with `CircuitOpenError` (`err instanceof CircuitOpenError`) if:
    - State is `'OPEN'`, OR
    - State is `'HALF_OPEN'` and `halfOpenInFlight >= halfOpenMaxCalls` (preventing probe stampede).
  - Captures `callEpoch = epoch` (and increments `halfOpenInFlight` if `'HALF_OPEN'`).
  - Awaits `fn()`.
  - On settlement, **only mutates breaker state if `callEpoch === currentEpoch`**:
    - In `'CLOSED'` (same epoch): success resets `failureCount = 0`; failure increments `failureCount` and if `failureCount >= failureThreshold`, transitions to `'OPEN'` (`openedAt = readClock()`, `epoch++`, `failureCount = 0`).
    - In `'HALF_OPEN'` (same epoch): decrements `halfOpenInFlight`; success transitions to `'CLOSED'` (`epoch++`, `failureCount = 0`, `halfOpenInFlight = 0`); failure transitions to `'OPEN'` (`openedAt = readClock()`, `epoch++`, `halfOpenInFlight = 0`).
    - If `callEpoch !== currentEpoch`: stale settlement is ignored so slow failures/successes from earlier epochs cannot corrupt or re-trip the current epoch.

---

## 3. `IdempotentExecutor({ ttlMs, maxEntries = 1000, nowMs })`

### Construction Invariants
- Options object is required.
- `ttlMs`: finite number `> 0`.
- `maxEntries`: positive finite integer (`>= 1`), default `1000`.
- `nowMs`: function, default `() => performance.now()`.

### `run(idempotencyKey, asyncFn)`
- Validates `idempotencyKey` (non-empty string or finite number) and `asyncFn` (function); returns a rejected Promise on invalid arguments or clock errors.
- Purges expired `'fulfilled'` entries (`now >= entry.expiresAt`) before checking capacity/evicting.
- If `idempotencyKey` has an `'in_flight'` entry:
  - Returns the **exact same** in-flight `Promise` without invoking `asyncFn`.
- If `idempotencyKey` has a non-expired `'fulfilled'` entry:
  - Refreshes LRU recency and returns `Promise.resolve(entry.value)` without invoking `asyncFn`.
- Otherwise, enforces `maxEntries`:
  - After purging expired entries, if `entries.size >= maxEntries`, evicts the oldest (LRU) `'fulfilled'` entry.
  - If `entries.size >= maxEntries` still (all entries are `'in_flight'`), rejects with `RangeError` without disrupting active in-flight coalescing.
- Creates an `'in_flight'` entry and invokes `asyncFn()`:
  - On fulfillment: reads `completedAt = readClock()` (falling back to deleting entry if clock errors), transitions the entry (if still active) to `'fulfilled'` with `expiresAt = completedAt + ttlMs`, refreshes LRU position, and resolves all coalesced callers with `value`.
  - On rejection (sync or async): deletes the entry from the map (if still active) **before** rejecting `entry.promise` so all coalesced callers reject cleanly and subsequent retries re-execute without promise poisoning.
