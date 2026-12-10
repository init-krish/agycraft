import { performance } from 'node:perf_hooks';

const DEFAULT_NOW_MS = () => performance.now();

/**
 * Validates that a clock function is callable and returns a monotonic finite number.
 */
function validateClockFn(nowMs) {
  if (typeof nowMs !== 'function') {
    throw new TypeError('nowMs must be a function');
  }
  return nowMs;
}

function readMonotonicClock(nowMs, lastClockMs) {
  const now = nowMs();
  if (typeof now !== 'number' || !Number.isFinite(now)) {
    throw new RangeError(`Clock must return a finite number, received ${String(now)}`);
  }
  if (lastClockMs !== null && now < lastClockMs) {
    throw new RangeError(`Clock regression detected: ${now} < ${lastClockMs}`);
  }
  return now;
}

function assertPositiveFinite(value, name) {
  if (typeof value !== 'number' || !Number.isFinite(value) || value <= 0) {
    throw new RangeError(`${name} must be a finite number > 0`);
  }
}

function assertPositiveInteger(value, name) {
  if (typeof value !== 'number' || !Number.isInteger(value) || value <= 0) {
    throw new RangeError(`${name} must be a positive integer`);
  }
}

function assertOptionsObject(options, name) {
  if (!options || typeof options !== 'object') {
    throw new TypeError(`${name} options must be an object`);
  }
}

/**
 * Error thrown by CircuitBreaker when execution is rejected because the circuit
 * is OPEN or HALF_OPEN probe concurrency is saturated.
 */
export class CircuitOpenError extends Error {
  /**
   * @param {string} [message]
   */
  constructor(message = 'Circuit breaker is open') {
    super(message);
    this.name = 'CircuitOpenError';
  }
}

/**
 * Zero-dependency per-key Token Bucket rate limiter with continuous fractional refill
 * and bounded LRU key eviction.
 */
export class TokenBucketLimiter {
  #capacity;
  #refillRatePerSec;
  #maxKeys;
  #nowMs;
  #lastClockMs = null;
  #buckets = new Map();

  /**
   * @param {{
   *   capacity: number,
   *   refillRatePerSec: number,
   *   maxKeys?: number,
   *   nowMs?: () => number,
   * }} options
   */
  constructor(options) {
    assertOptionsObject(options, 'TokenBucketLimiter');
    const {
      capacity,
      refillRatePerSec,
      maxKeys = 10000,
      nowMs = DEFAULT_NOW_MS,
    } = options;

    assertPositiveFinite(capacity, 'capacity');
    assertPositiveFinite(refillRatePerSec, 'refillRatePerSec');
    assertPositiveInteger(maxKeys, 'maxKeys');
    validateClockFn(nowMs);

    this.#capacity = capacity;
    this.#refillRatePerSec = refillRatePerSec;
    this.#maxKeys = maxKeys;
    this.#nowMs = nowMs;
  }

  /**
   * Attempts to consume `cost` tokens for `key`. Does not mutate bucket state if denied.
   *
   * @param {string | number} key
   * @param {number} [cost=1]
   * @returns {{ allowed: boolean, remaining: number, retryAfterMs: number }}
   */
  consume(key, cost = 1) {
    if (key === undefined || key === null || key === '') {
      throw new TypeError('key must be a non-empty identifier');
    }
    if (typeof cost !== 'number' || !Number.isInteger(cost) || cost <= 0 || cost > this.#capacity) {
      throw new RangeError(`cost must be an integer between 1 and ${this.#capacity}`);
    }

    const now = readMonotonicClock(this.#nowMs, this.#lastClockMs);
    this.#lastClockMs = now;

    const existing = this.#buckets.get(key);
    let available;

    if (existing === undefined) {
      available = this.#capacity;
    } else {
      const elapsedMs = now - existing.lastRefillMs;
      const refilled = (elapsedMs * this.#refillRatePerSec) / 1000;
      available = Math.min(this.#capacity, existing.tokens + refilled);
    }

    if (available < cost) {
      const deficit = cost - available;
      const refTime = existing !== undefined ? existing.lastRefillMs : now;
      const baseTokens = existing !== undefined ? existing.tokens : this.#capacity;
      let retryAfterMs = (deficit * 1000) / this.#refillRatePerSec;
      // Guard against IEEE-754 rounding leaving a caller 1 ULP short after advancing clock by retryAfterMs.
      while (baseTokens + (((now + retryAfterMs) - refTime) * this.#refillRatePerSec) / 1000 < cost) {
        const scale = Math.max(Math.abs(now + retryAfterMs), Math.abs(retryAfterMs), 1);
        retryAfterMs += scale * Number.EPSILON * 2;
      }
      return {
        allowed: false,
        remaining: available,
        retryAfterMs,
      };
    }

    const remaining = available - cost;
    if (existing !== undefined) {
      // Refresh LRU position on mutation.
      this.#buckets.delete(key);
    } else if (this.#buckets.size >= this.#maxKeys) {
      const stalestKey = this.#buckets.keys().next().value;
      this.#buckets.delete(stalestKey);
    }

    this.#buckets.set(key, {
      tokens: remaining,
      lastRefillMs: now,
    });

    return {
      allowed: true,
      remaining,
      retryAfterMs: 0,
    };
  }
}

/**
 * Epoch-aware 3-state Circuit Breaker (`CLOSED` -> `OPEN` -> `HALF_OPEN` -> `CLOSED`)
 * with bounded concurrent probes in `HALF_OPEN`.
 */
export class CircuitBreaker {
  #failureThreshold;
  #resetTimeoutMs;
  #halfOpenMaxCalls;
  #nowMs;
  #lastClockMs = null;

  /** @type {'CLOSED' | 'OPEN' | 'HALF_OPEN'} */
  #state = 'CLOSED';
  #epoch = 0;
  #failureCount = 0;
  #openedAtMs = 0;
  #halfOpenInFlight = 0;

  /**
   * @param {{
   *   failureThreshold: number,
   *   resetTimeoutMs: number,
   *   halfOpenMaxCalls?: number,
   *   nowMs?: () => number,
   * }} options
   */
  constructor(options) {
    assertOptionsObject(options, 'CircuitBreaker');
    const {
      failureThreshold,
      resetTimeoutMs,
      halfOpenMaxCalls = 1,
      nowMs = DEFAULT_NOW_MS,
    } = options;

    assertPositiveInteger(failureThreshold, 'failureThreshold');
    assertPositiveFinite(resetTimeoutMs, 'resetTimeoutMs');
    assertPositiveInteger(halfOpenMaxCalls, 'halfOpenMaxCalls');
    validateClockFn(nowMs);

    this.#failureThreshold = failureThreshold;
    this.#resetTimeoutMs = resetTimeoutMs;
    this.#halfOpenMaxCalls = halfOpenMaxCalls;
    this.#nowMs = nowMs;
  }

  #readClock() {
    const now = readMonotonicClock(this.#nowMs, this.#lastClockMs);
    this.#lastClockMs = now;
    return now;
  }

  #advanceOpenToHalfOpen(now) {
    if (this.#state === 'OPEN' && now - this.#openedAtMs >= this.#resetTimeoutMs) {
      this.#state = 'HALF_OPEN';
      this.#epoch += 1;
      this.#halfOpenInFlight = 0;
      this.#failureCount = 0;
    }
  }

  /**
   * Returns current circuit state, transitioning `OPEN` -> `HALF_OPEN` when `resetTimeoutMs` elapses.
   *
   * @returns {'CLOSED' | 'OPEN' | 'HALF_OPEN'}
   */
  getState() {
    const now = this.#readClock();
    this.#advanceOpenToHalfOpen(now);
    return this.#state;
  }

  /**
   * Executes `fn` under circuit breaker protection.
   *
   * @template T
   * @param {() => Promise<T> | T} fn
   * @returns {Promise<T>}
   */
  async execute(fn) {
    if (typeof fn !== 'function') {
      throw new TypeError('fn must be a function');
    }

    const startNow = this.#readClock();
    this.#advanceOpenToHalfOpen(startNow);

    if (this.#state === 'OPEN') {
      throw new CircuitOpenError('Circuit breaker is OPEN');
    }

    if (this.#state === 'HALF_OPEN') {
      if (this.#halfOpenInFlight >= this.#halfOpenMaxCalls) {
        throw new CircuitOpenError('Circuit breaker HALF_OPEN probe limit reached');
      }
      this.#halfOpenInFlight += 1;
    }

    const callEpoch = this.#epoch;

    let result;
    try {
      result = await fn();
    } catch (err) {
      if (callEpoch === this.#epoch) {
        if (this.#state === 'HALF_OPEN') {
          this.#halfOpenInFlight = Math.max(0, this.#halfOpenInFlight - 1);
          const failNow = this.#readClock();
          this.#state = 'OPEN';
          this.#openedAtMs = failNow;
          this.#epoch += 1;
          this.#halfOpenInFlight = 0;
          this.#failureCount = 0;
        } else if (this.#state === 'CLOSED') {
          this.#failureCount += 1;
          if (this.#failureCount >= this.#failureThreshold) {
            const failNow = this.#readClock();
            this.#state = 'OPEN';
            this.#openedAtMs = failNow;
            this.#epoch += 1;
            this.#failureCount = 0;
          }
        }
      }
      throw err;
    }

    if (callEpoch === this.#epoch) {
      if (this.#state === 'HALF_OPEN') {
        this.#state = 'CLOSED';
        this.#epoch += 1;
        this.#halfOpenInFlight = 0;
        this.#failureCount = 0;
      } else if (this.#state === 'CLOSED') {
        this.#failureCount = 0;
      }
    }

    return result;
  }
}

/**
 * Idempotency execution coordinator that coalesces concurrent identical calls onto
 * a single in-flight Promise, caches successes up to `ttlMs`, never caches failures,
 * and evicts expired entries before bounding at `maxEntries`.
 */
export class IdempotentExecutor {
  #ttlMs;
  #maxEntries;
  #nowMs;
  #lastClockMs = null;
  #inFlight = new Map();
  #cache = new Map();

  /**
   * @param {{
   *   ttlMs: number,
   *   maxEntries?: number,
   *   nowMs?: () => number,
   * }} options
   */
  constructor(options) {
    assertOptionsObject(options, 'IdempotentExecutor');
    const {
      ttlMs,
      maxEntries = 1000,
      nowMs = DEFAULT_NOW_MS,
    } = options;

    if (typeof ttlMs !== 'number' || !Number.isFinite(ttlMs) || ttlMs < 0) {
      throw new RangeError('ttlMs must be a finite number >= 0');
    }
    assertPositiveInteger(maxEntries, 'maxEntries');
    validateClockFn(nowMs);

    this.#ttlMs = ttlMs;
    this.#maxEntries = maxEntries;
    this.#nowMs = nowMs;
  }

  #readClock() {
    const now = readMonotonicClock(this.#nowMs, this.#lastClockMs);
    this.#lastClockMs = now;
    return now;
  }

  #evictExpired(now) {
    for (const [key, entry] of this.#cache) {
      if (now >= entry.expiresAt) {
        this.#cache.delete(key);
      }
    }
  }

  #evictOldestCached() {
    const oldestKey = this.#cache.keys().next().value;
    if (oldestKey !== undefined) {
      this.#cache.delete(oldestKey);
    }
  }

  /**
   * Executes `asyncFn` under `idempotencyKey`, returning the exact in-flight Promise
   * for concurrent callers or the cached value within `ttlMs`.
   *
   * @template T
   * @param {string | number} idempotencyKey
   * @param {() => Promise<T> | T} asyncFn
   * @returns {Promise<T>}
   */
  run(idempotencyKey, asyncFn) {
    if (idempotencyKey === undefined || idempotencyKey === null || idempotencyKey === '') {
      return Promise.reject(new TypeError('idempotencyKey must be a non-empty identifier'));
    }
    if (typeof asyncFn !== 'function') {
      return Promise.reject(new TypeError('asyncFn must be a function'));
    }

    let now;
    try {
      now = this.#readClock();
    } catch (clockErr) {
      return Promise.reject(clockErr);
    }

    this.#evictExpired(now);

    const existingFlight = this.#inFlight.get(idempotencyKey);
    if (existingFlight !== undefined) {
      return existingFlight;
    }

    const cached = this.#cache.get(idempotencyKey);
    if (cached !== undefined) {
      // Refresh LRU order on cache hit.
      this.#cache.delete(idempotencyKey);
      this.#cache.set(idempotencyKey, cached);
      return Promise.resolve(cached.value);
    }

    while (this.#cache.size > 0 && this.#cache.size + this.#inFlight.size >= this.#maxEntries) {
      this.#evictOldestCached();
    }
    if (this.#inFlight.size >= this.#maxEntries) {
      return Promise.reject(new RangeError('IdempotentExecutor maxEntries capacity exceeded'));
    }

    let resolveFlight;
    let rejectFlight;
    const flightPromise = new Promise((resolve, reject) => {
      resolveFlight = resolve;
      rejectFlight = reject;
    });

    this.#inFlight.set(idempotencyKey, flightPromise);

    let executionPromise;
    try {
      executionPromise = Promise.resolve(asyncFn());
    } catch (syncErr) {
      executionPromise = Promise.reject(syncErr);
    }

    executionPromise.then(
      (value) => {
        try {
          const settledNow = this.#readClock();
          this.#evictExpired(settledNow);
          if (this.#inFlight.get(idempotencyKey) === flightPromise) {
            this.#inFlight.delete(idempotencyKey);
          }
          if (this.#ttlMs > 0) {
            this.#cache.delete(idempotencyKey);
            while (this.#cache.size >= this.#maxEntries && this.#cache.size > 0) {
              this.#evictOldestCached();
            }
            if (this.#cache.size < this.#maxEntries) {
              this.#cache.set(idempotencyKey, {
                value,
                expiresAt: settledNow + this.#ttlMs,
              });
            }
          }
          resolveFlight(value);
        } catch (clockErr) {
          if (this.#inFlight.get(idempotencyKey) === flightPromise) {
            this.#inFlight.delete(idempotencyKey);
          }
          rejectFlight(clockErr);
        }
      },
      (err) => {
        if (this.#inFlight.get(idempotencyKey) === flightPromise) {
          this.#inFlight.delete(idempotencyKey);
        }
        rejectFlight(err);
      },
    );

    return flightPromise;
  }
}
