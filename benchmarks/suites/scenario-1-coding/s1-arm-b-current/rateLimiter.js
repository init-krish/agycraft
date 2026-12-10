/**
 * Zero-dependency Token-Bucket Rate Limiter, Circuit Breaker, and Idempotent Executor.
 * @module rateLimiter
 */

/**
 * Validates an options object is a non-null plain object.
 * @param {unknown} options
 * @param {string} owner
 */
function assertOptionsObject(options, owner) {
  if (options === null || typeof options !== 'object' || Array.isArray(options)) {
    throw new TypeError(`${owner} requires an options object`);
  }
}

/**
 * Validates a number is finite and strictly positive.
 * @param {unknown} value
 * @param {string} name
 * @returns {number}
 */
function assertPositiveFinite(value, name) {
  if (typeof value !== 'number') {
    throw new TypeError(`${name} must be a number`);
  }
  if (!Number.isFinite(value) || value <= 0) {
    throw new RangeError(`${name} must be a finite positive number`);
  }
  return value;
}

/**
 * Validates a number is a finite positive integer (>= 1).
 * @param {unknown} value
 * @param {string} name
 * @returns {number}
 */
function assertPositiveInteger(value, name) {
  if (typeof value !== 'number') {
    throw new TypeError(`${name} must be a number`);
  }
  if (!Number.isInteger(value) || value <= 0) {
    throw new RangeError(`${name} must be a positive integer`);
  }
  return value;
}

/**
 * Validates a clock function and returns it (defaulting to performance.now).
 * @param {unknown} nowMs
 * @returns {() => number}
 */
function resolveClockFn(nowMs) {
  if (nowMs === undefined) {
    return () => performance.now();
  }
  if (typeof nowMs !== 'function') {
    throw new TypeError('nowMs must be a function');
  }
  return nowMs;
}

/**
 * Validates a rate-limit or idempotency key (non-empty string or finite number).
 * @param {unknown} key
 * @param {string} name
 */
function assertValidKey(key, name = 'key') {
  if (typeof key === 'string') {
    if (key.length === 0) {
      throw new RangeError(`${name} must be a non-empty string`);
    }
    return;
  }
  if (typeof key === 'number') {
    if (!Number.isFinite(key)) {
      throw new RangeError(`${name} must be a finite number`);
    }
    return;
  }
  throw new TypeError(`${name} must be a non-empty string or finite number`);
}

/**
 * Reads a clock function and verifies it returns a finite number.
 * @param {() => number} nowFn
 * @returns {number}
 */
function readFiniteClock(nowFn) {
  const value = nowFn();
  if (typeof value !== 'number' || !Number.isFinite(value)) {
    throw new RangeError(`Clock function returned non-finite time: ${String(value)}`);
  }
  return value;
}

/**
 * Error thrown by CircuitBreaker when requests are rejected in OPEN or saturated HALF_OPEN state.
 */
export class CircuitOpenError extends Error {
  /**
   * @param {string} message
   * @param {{ state: 'OPEN' | 'HALF_OPEN', retryAfterMs?: number }} [meta]
   */
  constructor(message = 'Circuit breaker is open', meta = { state: 'OPEN', retryAfterMs: 0 }) {
    super(message);
    this.name = 'CircuitOpenError';
    this.state = meta.state;
    this.retryAfterMs = meta.retryAfterMs ?? 0;
  }
}

/**
 * Per-key Token-Bucket Rate Limiter with continuous fractional refill and bounded LRU key storage.
 */
export class TokenBucketLimiter {
  #capacity;
  #refillRatePerSec;
  #maxKeys;
  #nowMs;
  #lastNowMs = null;
  #buckets = new Map();

  /**
   * @param {{ capacity: number, refillRatePerSec: number, maxKeys?: number, nowMs?: () => number }} options
   */
  constructor(options) {
    assertOptionsObject(options, 'TokenBucketLimiter');
    this.#capacity = assertPositiveFinite(options.capacity, 'capacity');
    this.#refillRatePerSec = assertPositiveFinite(options.refillRatePerSec, 'refillRatePerSec');
    this.#maxKeys = options.maxKeys === undefined
      ? 10000
      : assertPositiveInteger(options.maxKeys, 'maxKeys');
    this.#nowMs = resolveClockFn(options.nowMs);
  }

  /**
   * Attempts to consume `cost` tokens for `key`. Never mutates bucket state on denial or error.
   * @param {string | number} key
   * @param {number} [cost=1]
   * @returns {{ allowed: boolean, remaining: number, retryAfterMs: number }}
   */
  consume(key, cost = 1) {
    assertValidKey(key, 'key');
    assertPositiveInteger(cost, 'cost');
    if (cost > this.#capacity) {
      throw new RangeError(`cost (${cost}) cannot exceed capacity (${this.#capacity})`);
    }

    const now = this.#readMonotonicClock();
    const existing = this.#buckets.get(key);
    const currentTokens = existing === undefined
      ? this.#capacity
      : this.#computeRefilledTokens(existing, now);

    if (currentTokens < cost) {
      const deficit = cost - currentTokens;
      const retryAfterMs = Math.ceil((deficit * 1000) / this.#refillRatePerSec);
      return {
        allowed: false,
        remaining: currentTokens,
        retryAfterMs,
      };
    }

    const remaining = currentTokens - cost;
    this.#upsertBucket(key, existing, remaining, now);
    return {
      allowed: true,
      remaining,
      retryAfterMs: 0,
    };
  }

  /**
   * Reads clock and rejects non-finite values or backwards regressions.
   * @returns {number}
   */
  #readMonotonicClock() {
    const now = readFiniteClock(this.#nowMs);
    if (this.#lastNowMs !== null && now < this.#lastNowMs) {
      throw new RangeError(
        `Clock regression detected: ${now} is earlier than ${this.#lastNowMs}`
      );
    }
    this.#lastNowMs = now;
    return now;
  }

  /**
   * Computes current tokens after elapsed refill without mutating the bucket.
   * @param {{ tokens: number, lastRefillMs: number }} bucket
   * @param {number} now
   * @returns {number}
   */
  #computeRefilledTokens(bucket, now) {
    const elapsedMs = now - bucket.lastRefillMs;
    const added = (elapsedMs * this.#refillRatePerSec) / 1000;
    return Math.min(this.#capacity, bucket.tokens + added);
  }

  /**
   * Inserts or updates a bucket while enforcing `maxKeys` via LRU eviction.
   * @param {string | number} key
   * @param {{ tokens: number, lastRefillMs: number } | undefined} existing
   * @param {number} tokens
   * @param {number} now
   */
  #upsertBucket(key, existing, tokens, now) {
    if (existing !== undefined) {
      existing.tokens = tokens;
      existing.lastRefillMs = now;
      this.#buckets.delete(key);
      this.#buckets.set(key, existing);
      return;
    }

    if (this.#buckets.size >= this.#maxKeys) {
      const oldestKey = this.#buckets.keys().next().value;
      this.#buckets.delete(oldestKey);
    }
    this.#buckets.set(key, { tokens, lastRefillMs: now });
  }
}

/**
 * 3-state Circuit Breaker (CLOSED -> OPEN -> HALF_OPEN -> CLOSED) with epoch isolation
 * and bounded concurrent half-open probing.
 */
export class CircuitBreaker {
  #failureThreshold;
  #resetTimeoutMs;
  #halfOpenMaxCalls;
  #nowMs;
  #lastNowMs = null;

  /** @type {'CLOSED' | 'OPEN' | 'HALF_OPEN'} */
  #state = 'CLOSED';
  #failureCount = 0;
  #openedAtMs = 0;
  #epoch = 0;
  #halfOpenInFlight = 0;

  /**
   * @param {{ failureThreshold: number, resetTimeoutMs: number, halfOpenMaxCalls?: number, nowMs?: () => number }} options
   */
  constructor(options) {
    assertOptionsObject(options, 'CircuitBreaker');
    this.#failureThreshold = assertPositiveInteger(options.failureThreshold, 'failureThreshold');
    this.#resetTimeoutMs = assertPositiveFinite(options.resetTimeoutMs, 'resetTimeoutMs');
    this.#halfOpenMaxCalls = options.halfOpenMaxCalls === undefined
      ? 1
      : assertPositiveInteger(options.halfOpenMaxCalls, 'halfOpenMaxCalls');
    this.#nowMs = resolveClockFn(options.nowMs);
  }

  /**
   * Returns current circuit state, advancing OPEN -> HALF_OPEN if resetTimeoutMs has elapsed.
   * @returns {'CLOSED' | 'OPEN' | 'HALF_OPEN'}
   */
  getState() {
    if (this.#state === 'OPEN') {
      this.#syncOpenToHalfOpen(this.#readClampedClock());
    }
    return this.#state;
  }

  /**
   * Executes `fn` under circuit breaker protection.
   * @template T
   * @param {() => Promise<T> | T} fn
   * @returns {Promise<T>}
   */
  async execute(fn) {
    if (typeof fn !== 'function') {
      throw new TypeError('fn must be a function');
    }

    const now = this.#readClampedClock();
    if (this.#state === 'OPEN') {
      this.#syncOpenToHalfOpen(now);
    }

    if (this.#state === 'OPEN') {
      const remainingMs = Math.max(0, this.#resetTimeoutMs - (now - this.#openedAtMs));
      throw new CircuitOpenError('Circuit breaker is OPEN', {
        state: 'OPEN',
        retryAfterMs: remainingMs,
      });
    }

    if (this.#state === 'HALF_OPEN' && this.#halfOpenInFlight >= this.#halfOpenMaxCalls) {
      throw new CircuitOpenError('Circuit breaker HALF_OPEN probe limit reached', {
        state: 'HALF_OPEN',
        retryAfterMs: 0,
      });
    }

    const callEpoch = this.#epoch;
    const isHalfOpenProbe = this.#state === 'HALF_OPEN';
    if (isHalfOpenProbe) {
      this.#halfOpenInFlight += 1;
    }

    try {
      const result = await fn();
      this.#onSuccess(callEpoch);
      return result;
    } catch (err) {
      this.#onFailure(callEpoch);
      throw err;
    } finally {
      if (isHalfOpenProbe && callEpoch === this.#epoch && this.#state === 'HALF_OPEN') {
        this.#halfOpenInFlight = Math.max(0, this.#halfOpenInFlight - 1);
      }
    }
  }

  /**
   * Reads clock, rejects non-finite values, and clamps minor regressions monotonically.
   * @returns {number}
   */
  #readClampedClock() {
    const raw = readFiniteClock(this.#nowMs);
    const effective = this.#lastNowMs === null ? raw : Math.max(raw, this.#lastNowMs);
    this.#lastNowMs = effective;
    return effective;
  }

  /**
   * Transitions OPEN -> HALF_OPEN when resetTimeoutMs has elapsed.
   * @param {number} now
   */
  #syncOpenToHalfOpen(now) {
    if (this.#state !== 'OPEN') {
      return;
    }
    if (now - this.#openedAtMs >= this.#resetTimeoutMs) {
      this.#state = 'HALF_OPEN';
      this.#halfOpenInFlight = 0;
      this.#epoch += 1;
    }
  }

  /**
   * Records a successful execution iff its epoch is still current.
   * @param {number} callEpoch
   */
  #onSuccess(callEpoch) {
    if (callEpoch !== this.#epoch) {
      return;
    }
    if (this.#state === 'CLOSED') {
      this.#failureCount = 0;
      return;
    }
    if (this.#state === 'HALF_OPEN') {
      this.#transitionToClosed();
    }
  }

  /**
   * Records a failed execution iff its epoch is still current.
   * @param {number} callEpoch
   */
  #onFailure(callEpoch) {
    if (callEpoch !== this.#epoch) {
      return;
    }
    if (this.#state === 'CLOSED') {
      this.#failureCount += 1;
      if (this.#failureCount >= this.#failureThreshold) {
        this.#transitionToOpen(this.#readClampedClock());
      }
      return;
    }
    if (this.#state === 'HALF_OPEN') {
      this.#transitionToOpen(this.#readClampedClock());
    }
  }

  #transitionToClosed() {
    this.#state = 'CLOSED';
    this.#failureCount = 0;
    this.#halfOpenInFlight = 0;
    this.#epoch += 1;
  }

  /**
   * @param {number} now
   */
  #transitionToOpen(now) {
    this.#state = 'OPEN';
    this.#failureCount = 0;
    this.#halfOpenInFlight = 0;
    this.#openedAtMs = now;
    this.#epoch += 1;
  }
}

/**
 * Coalesces concurrent identical async calls onto the same in-flight Promise,
 * caches resolved results for `ttlMs`, and clears failed executions cleanly for retries.
 */
export class IdempotentExecutor {
  #ttlMs;
  #maxEntries;
  #nowMs;
  #lastNowMs = null;
  #entries = new Map();

  /**
   * @param {{ ttlMs: number, maxEntries?: number, nowMs?: () => number }} options
   */
  constructor(options) {
    assertOptionsObject(options, 'IdempotentExecutor');
    this.#ttlMs = assertPositiveFinite(options.ttlMs, 'ttlMs');
    this.#maxEntries = options.maxEntries === undefined
      ? 1000
      : assertPositiveInteger(options.maxEntries, 'maxEntries');
    this.#nowMs = resolveClockFn(options.nowMs);
  }

  /**
   * Runs `asyncFn` at most once per concurrent key or cached TTL window.
   * @template T
   * @param {string | number} idempotencyKey
   * @param {() => Promise<T> | T} asyncFn
   * @returns {Promise<T>}
   */
  run(idempotencyKey, asyncFn) {
    try {
      assertValidKey(idempotencyKey, 'idempotencyKey');
      if (typeof asyncFn !== 'function') {
        throw new TypeError('asyncFn must be a function');
      }
    } catch (validationErr) {
      return Promise.reject(validationErr);
    }

    let now;
    try {
      now = this.#readClampedClock();
    } catch (clockErr) {
      return Promise.reject(clockErr);
    }

    const existing = this.#entries.get(idempotencyKey);
    if (existing !== undefined) {
      if (existing.status === 'pending') {
        return existing.promise;
      }
      if (now < existing.expiresAt) {
        this.#touchEntry(idempotencyKey, existing);
        return Promise.resolve(existing.value);
      }
      this.#entries.delete(idempotencyKey);
    }

    this.#ensureCapacity(now);

    const { promise, resolve, reject } = Promise.withResolvers();
    const entry = { status: 'pending', promise, value: undefined, expiresAt: 0 };
    this.#entries.set(idempotencyKey, entry);

    let resultOrPromise;
    try {
      resultOrPromise = asyncFn();
    } catch (syncErr) {
      this.#deleteIfCurrent(idempotencyKey, entry);
      reject(syncErr);
      return promise;
    }

    Promise.resolve(resultOrPromise).then(
      (value) => this.#handleFulfill(idempotencyKey, entry, value, resolve, reject),
      (err) => this.#handleReject(idempotencyKey, entry, err, reject)
    );

    return promise;
  }

  /**
   * @template T
   * @param {string | number} key
   * @param {object} entry
   * @param {T} value
   * @param {(v: T) => void} resolve
   * @param {(err: unknown) => void} reject
   */
  #handleFulfill(key, entry, value, resolve, reject) {
    let resolvedAt;
    try {
      resolvedAt = this.#readClampedClock();
    } catch (clockErr) {
      this.#deleteIfCurrent(key, entry);
      reject(clockErr);
      return;
    }

    if (this.#entries.get(key) === entry) {
      entry.status = 'resolved';
      entry.value = value;
      entry.expiresAt = resolvedAt + this.#ttlMs;
      this.#touchEntry(key, entry);
    }
    resolve(value);
  }

  /**
   * @param {string | number} key
   * @param {object} entry
   * @param {unknown} err
   * @param {(err: unknown) => void} reject
   */
  #handleReject(key, entry, err, reject) {
    this.#deleteIfCurrent(key, entry);
    reject(err);
  }

  /**
   * @param {string | number} key
   * @param {object} entry
   */
  #deleteIfCurrent(key, entry) {
    if (this.#entries.get(key) === entry) {
      this.#entries.delete(key);
    }
  }

  /**
   * Moves an entry to the MRU tail.
   * @param {string | number} key
   * @param {object} entry
   */
  #touchEntry(key, entry) {
    this.#entries.delete(key);
    this.#entries.set(key, entry);
  }

  /**
   * Evicts expired entries first, then oldest resolved (or pending) entry if still at maxEntries.
   * @param {number} now
   */
  #ensureCapacity(now) {
    if (this.#entries.size < this.#maxEntries) {
      return;
    }

    for (const [key, entry] of this.#entries) {
      if (entry.status === 'resolved' && now >= entry.expiresAt) {
        this.#entries.delete(key);
      }
    }

    if (this.#entries.size < this.#maxEntries) {
      return;
    }

    for (const [key, entry] of this.#entries) {
      if (entry.status === 'resolved') {
        this.#entries.delete(key);
        return;
      }
    }

    const oldestKey = this.#entries.keys().next().value;
    if (oldestKey !== undefined) {
      this.#entries.delete(oldestKey);
    }
  }

  /**
   * Reads clock, rejects non-finite values, and clamps minor regressions monotonically.
   * @returns {number}
   */
  #readClampedClock() {
    const raw = readFiniteClock(this.#nowMs);
    const effective = this.#lastNowMs === null ? raw : Math.max(raw, this.#lastNowMs);
    this.#lastNowMs = effective;
    return effective;
  }
}
