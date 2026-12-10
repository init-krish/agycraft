/**
 * Zero-dependency Resilience Engine:
 * Token-Bucket Rate Limiter, 3-State Epoch-Aware Circuit Breaker,
 * and Coalescing TTL Idempotent Executor.
 */

function assertOptionsObject(options, componentName) {
  if (options === null || typeof options !== 'object' || Array.isArray(options)) {
    throw new TypeError(`${componentName} requires an options object`);
  }
}

function assertPositiveFinite(value, fieldName) {
  if (typeof value !== 'number' || !Number.isFinite(value) || value <= 0) {
    throw new RangeError(`${fieldName} must be a finite number greater than 0`);
  }
}

function assertPositiveInteger(value, fieldName) {
  if (typeof value !== 'number' || !Number.isInteger(value) || value <= 0) {
    throw new RangeError(`${fieldName} must be a positive integer`);
  }
}

function assertValidKey(key, fieldName) {
  const isNonEmptyString = typeof key === 'string' && key.length > 0;
  const isFiniteNumber = typeof key === 'number' && Number.isFinite(key);
  if (!isNonEmptyString && !isFiniteNumber) {
    throw new TypeError(`${fieldName} must be a non-empty string or finite number`);
  }
}

function createMonotonicClock(nowMs = () => performance.now()) {
  if (typeof nowMs !== 'function') {
    throw new TypeError('nowMs must be a function');
  }
  let lastNowMs;

  return function readClock() {
    const current = nowMs();
    if (typeof current !== 'number' || !Number.isFinite(current)) {
      throw new RangeError('nowMs() must return a finite number');
    }
    if (lastNowMs !== undefined && current < lastNowMs) {
      throw new RangeError(
        `Clock regression detected: ${current} < ${lastNowMs}`
      );
    }
    lastNowMs = current;
    return current;
  };
}

/**
 * Per-key token-bucket rate limiter with continuous fractional refill and LRU eviction.
 */
export class TokenBucketLimiter {
  #capacity;
  #refillRatePerSec;
  #maxKeys;
  #readClock;
  #buckets = new Map();

  constructor(options) {
    assertOptionsObject(options, 'TokenBucketLimiter');
    const {
      capacity,
      refillRatePerSec,
      maxKeys = 10000,
      nowMs,
    } = options;

    assertPositiveFinite(capacity, 'capacity');
    assertPositiveFinite(refillRatePerSec, 'refillRatePerSec');
    assertPositiveInteger(maxKeys, 'maxKeys');

    this.#capacity = capacity;
    this.#refillRatePerSec = refillRatePerSec;
    this.#maxKeys = maxKeys;
    this.#readClock = createMonotonicClock(nowMs);
  }

  /**
   * Attempt to consume `cost` tokens for `key`.
   * Does not mutate bucket state when denied.
   */
  consume(key, cost = 1) {
    assertValidKey(key, 'key');
    if (
      typeof cost !== 'number' ||
      !Number.isInteger(cost) ||
      cost <= 0 ||
      cost > this.#capacity
    ) {
      throw new RangeError(
        `cost must be an integer between 1 and capacity (${this.#capacity})`
      );
    }

    const now = this.#readClock();
    const existing = this.#buckets.get(key);
    const refilled = existing
      ? Math.min(
          this.#capacity,
          existing.tokens +
            ((now - existing.lastRefillMs) / 1000) * this.#refillRatePerSec
        )
      : this.#capacity;

    if (refilled < cost) {
      const retryAfterMs = Math.ceil(
        ((cost - refilled) / this.#refillRatePerSec) * 1000
      );
      return {
        allowed: false,
        remaining: refilled,
        retryAfterMs,
      };
    }

    const remaining = refilled - cost;
    if (existing) {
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
 * Error thrown when a CircuitBreaker rejects execution while OPEN or probe-saturated.
 */
export class CircuitOpenError extends Error {
  constructor(message = 'Circuit breaker is open') {
    super(message);
    this.name = 'CircuitOpenError';
  }
}

/**
 * 3-state (CLOSED / OPEN / HALF_OPEN) epoch-isolated Circuit Breaker.
 */
export class CircuitBreaker {
  #failureThreshold;
  #resetTimeoutMs;
  #halfOpenMaxCalls;
  #readClock;
  #state = 'CLOSED';
  #failureCount = 0;
  #openedAt = 0;
  #epoch = 0;
  #halfOpenInFlight = 0;

  constructor(options) {
    assertOptionsObject(options, 'CircuitBreaker');
    const {
      failureThreshold,
      resetTimeoutMs,
      halfOpenMaxCalls = 1,
      nowMs,
    } = options;

    assertPositiveInteger(failureThreshold, 'failureThreshold');
    assertPositiveFinite(resetTimeoutMs, 'resetTimeoutMs');
    assertPositiveInteger(halfOpenMaxCalls, 'halfOpenMaxCalls');

    this.#failureThreshold = failureThreshold;
    this.#resetTimeoutMs = resetTimeoutMs;
    this.#halfOpenMaxCalls = halfOpenMaxCalls;
    this.#readClock = createMonotonicClock(nowMs);
  }

  #refreshState(now) {
    if (this.#state === 'OPEN' && now - this.#openedAt >= this.#resetTimeoutMs) {
      this.#state = 'HALF_OPEN';
      this.#halfOpenInFlight = 0;
      this.#epoch += 1;
    }
  }

  #tripOpen() {
    this.#openedAt = this.#readClock();
    this.#state = 'OPEN';
    this.#failureCount = 0;
    this.#halfOpenInFlight = 0;
    this.#epoch += 1;
  }

  /**
   * Returns current circuit state ('CLOSED' | 'OPEN' | 'HALF_OPEN').
   */
  getState() {
    const now = this.#readClock();
    this.#refreshState(now);
    return this.#state;
  }

  /**
   * Executes `fn` if the circuit permits it, guarding against probe stampedes and stale epochs.
   */
  async execute(fn) {
    if (typeof fn !== 'function') {
      throw new TypeError('fn must be a function');
    }

    const now = this.#readClock();
    this.#refreshState(now);

    if (this.#state === 'OPEN') {
      throw new CircuitOpenError('Circuit breaker is OPEN');
    }

    if (this.#state === 'HALF_OPEN') {
      if (this.#halfOpenInFlight >= this.#halfOpenMaxCalls) {
        throw new CircuitOpenError(
          'Circuit breaker HALF_OPEN probe limit reached'
        );
      }
      this.#halfOpenInFlight += 1;
    }

    const callEpoch = this.#epoch;

    try {
      const result = await fn();
      if (callEpoch === this.#epoch) {
        if (this.#state === 'CLOSED') {
          this.#failureCount = 0;
        } else if (this.#state === 'HALF_OPEN') {
          this.#state = 'CLOSED';
          this.#failureCount = 0;
          this.#halfOpenInFlight = 0;
          this.#epoch += 1;
        }
      }
      return result;
    } catch (err) {
      if (callEpoch === this.#epoch) {
        if (this.#state === 'CLOSED') {
          this.#failureCount += 1;
          if (this.#failureCount >= this.#failureThreshold) {
            this.#tripOpen();
          }
        } else if (this.#state === 'HALF_OPEN') {
          this.#tripOpen();
        }
      }
      throw err;
    }
  }
}

/**
 * Coalescing in-flight promise deduplicator with TTL success cache and non-poisoning errors.
 */
export class IdempotentExecutor {
  #ttlMs;
  #maxEntries;
  #readClock;
  #entries = new Map();

  constructor(options) {
    assertOptionsObject(options, 'IdempotentExecutor');
    const {
      ttlMs,
      maxEntries = 1000,
      nowMs,
    } = options;

    assertPositiveFinite(ttlMs, 'ttlMs');
    assertPositiveInteger(maxEntries, 'maxEntries');

    this.#ttlMs = ttlMs;
    this.#maxEntries = maxEntries;
    this.#readClock = createMonotonicClock(nowMs);
  }

  #purgeExpired(now) {
    for (const [key, entry] of this.#entries) {
      if (entry.status === 'fulfilled' && now >= entry.expiresAt) {
        this.#entries.delete(key);
      }
    }
  }

  #evictOldestFulfilled() {
    for (const [key, entry] of this.#entries) {
      if (entry.status === 'fulfilled') {
        this.#entries.delete(key);
        return true;
      }
    }
    return false;
  }

  #touchEntry(key, entry) {
    this.#entries.delete(key);
    this.#entries.set(key, entry);
  }

  #deleteIfActive(key, entry) {
    if (this.#entries.get(key) === entry) {
      this.#entries.delete(key);
    }
  }

  /**
   * Runs `asyncFn` once per `idempotencyKey`, coalescing concurrent callers and caching successes for `ttlMs`.
   */
  run(idempotencyKey, asyncFn) {
    let now;
    try {
      assertValidKey(idempotencyKey, 'idempotencyKey');
      if (typeof asyncFn !== 'function') {
        throw new TypeError('asyncFn must be a function');
      }
      now = this.#readClock();
    } catch (err) {
      return Promise.reject(err);
    }

    this.#purgeExpired(now);

    const existing = this.#entries.get(idempotencyKey);
    if (existing) {
      if (existing.status === 'in_flight') {
        return existing.promise;
      }
      this.#touchEntry(idempotencyKey, existing);
      return Promise.resolve(existing.value);
    }

    if (this.#entries.size >= this.#maxEntries && !this.#evictOldestFulfilled()) {
      return Promise.reject(
        new RangeError(
          `IdempotentExecutor maxEntries (${this.#maxEntries}) reached with in-flight entries`
        )
      );
    }

    let resolveEntry;
    let rejectEntry;
    const entryPromise = new Promise((res, rej) => {
      resolveEntry = res;
      rejectEntry = rej;
    });

    const entry = {
      status: 'in_flight',
      promise: entryPromise,
      value: undefined,
      expiresAt: 0,
    };
    this.#entries.set(idempotencyKey, entry);

    let raw;
    try {
      raw = Promise.resolve(asyncFn());
    } catch (syncErr) {
      this.#deleteIfActive(idempotencyKey, entry);
      rejectEntry(syncErr);
      return entryPromise;
    }

    raw.then(
      (value) => {
        let completedAt;
        try {
          completedAt = this.#readClock();
        } catch (clockErr) {
          this.#deleteIfActive(idempotencyKey, entry);
          rejectEntry(clockErr);
          return;
        }

        if (this.#entries.get(idempotencyKey) === entry) {
          entry.status = 'fulfilled';
          entry.value = value;
          entry.expiresAt = completedAt + this.#ttlMs;
          this.#touchEntry(idempotencyKey, entry);
        }
        resolveEntry(value);
      },
      (err) => {
        this.#deleteIfActive(idempotencyKey, entry);
        rejectEntry(err);
      }
    );

    return entryPromise;
  }
}
