import { performance } from 'node:perf_hooks';

const defaultNowMs = () => performance.now();

function assertOptionsObject(options, name) {
  if (options === null || typeof options !== 'object' || Array.isArray(options)) {
    throw new TypeError(`${name} options must be an object`);
  }
}

function assertPositiveNumber(value, name) {
  if (typeof value !== 'number' || !Number.isFinite(value) || value <= 0) {
    throw new RangeError(`${name} must be a finite positive number`);
  }
}

function assertPositiveInteger(value, name) {
  if (typeof value !== 'number' || !Number.isInteger(value) || value <= 0) {
    throw new RangeError(`${name} must be a positive integer`);
  }
}

function createClock(nowMs) {
  if (typeof nowMs !== 'function') {
    throw new TypeError('nowMs must be a function');
  }
  let lastNow = null;
  return () => {
    const now = nowMs();
    if (typeof now !== 'number' || !Number.isFinite(now)) {
      throw new RangeError(`Invalid clock reading: ${String(now)}`);
    }
    if (lastNow !== null && now < lastNow) {
      throw new RangeError(`Clock regression detected: ${now} < ${lastNow}`);
    }
    lastNow = now;
    return now;
  };
}

/**
 * Per-key token-bucket rate limiter with continuous fractional refill and bounded LRU key storage.
 */
export class TokenBucketLimiter {
  #capacity;
  #refillRatePerSec;
  #maxKeys;
  #readNow;
  #buckets = new Map();

  constructor(options) {
    assertOptionsObject(options, 'TokenBucketLimiter');
    const {
      capacity,
      refillRatePerSec,
      maxKeys = 10000,
      nowMs = defaultNowMs,
    } = options;

    assertPositiveNumber(capacity, 'capacity');
    assertPositiveNumber(refillRatePerSec, 'refillRatePerSec');
    assertPositiveInteger(maxKeys, 'maxKeys');

    this.#capacity = capacity;
    this.#refillRatePerSec = refillRatePerSec;
    this.#maxKeys = maxKeys;
    this.#readNow = createClock(nowMs);
  }

  get size() {
    return this.#buckets.size;
  }

  consume(key, cost = 1) {
    if (key === undefined || key === null) {
      throw new TypeError('key must not be null or undefined');
    }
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

    const now = this.#readNow();
    const bucket = this.#buckets.get(key);
    const availableTokens = bucket
      ? Math.min(
          this.#capacity,
          bucket.tokens + ((now - bucket.lastRefillMs) / 1000) * this.#refillRatePerSec
        )
      : this.#capacity;

    if (availableTokens < cost) {
      const deficit = cost - availableTokens;
      const retryAfterMs = (deficit / this.#refillRatePerSec) * 1000;
      return {
        allowed: false,
        remaining: availableTokens,
        retryAfterMs,
      };
    }

    const remaining = availableTokens - cost;
    if (bucket) {
      bucket.tokens = remaining;
      bucket.lastRefillMs = now;
      this.#buckets.delete(key);
      this.#buckets.set(key, bucket);
    } else {
      if (this.#buckets.size >= this.#maxKeys) {
        const oldestKey = this.#buckets.keys().next().value;
        this.#buckets.delete(oldestKey);
      }
      this.#buckets.set(key, {
        tokens: remaining,
        lastRefillMs: now,
      });
    }

    return {
      allowed: true,
      remaining,
      retryAfterMs: 0,
    };
  }
}

/**
 * Error thrown when a CircuitBreaker rejects execution in OPEN or saturated HALF_OPEN state.
 */
export class CircuitOpenError extends Error {
  constructor(message = 'Circuit breaker is open', options) {
    super(message, options);
    this.name = 'CircuitOpenError';
  }
}

/**
 * Epoch-isolated 3-state circuit breaker (CLOSED -> OPEN -> HALF_OPEN -> CLOSED).
 */
export class CircuitBreaker {
  #failureThreshold;
  #resetTimeoutMs;
  #halfOpenMaxCalls;
  #readNow;
  #state = 'CLOSED';
  #epoch = 0;
  #failures = 0;
  #openedAtMs = null;
  #halfOpenInFlight = 0;

  constructor(options) {
    assertOptionsObject(options, 'CircuitBreaker');
    const {
      failureThreshold,
      resetTimeoutMs,
      halfOpenMaxCalls = 1,
      nowMs = defaultNowMs,
    } = options;

    assertPositiveInteger(failureThreshold, 'failureThreshold');
    assertPositiveNumber(resetTimeoutMs, 'resetTimeoutMs');
    assertPositiveInteger(halfOpenMaxCalls, 'halfOpenMaxCalls');

    this.#failureThreshold = failureThreshold;
    this.#resetTimeoutMs = resetTimeoutMs;
    this.#halfOpenMaxCalls = halfOpenMaxCalls;
    this.#readNow = createClock(nowMs);
  }

  #syncState(now) {
    if (this.#state === 'OPEN' && now - this.#openedAtMs >= this.#resetTimeoutMs) {
      this.#state = 'HALF_OPEN';
      this.#epoch += 1;
      this.#halfOpenInFlight = 0;
    }
  }

  getState() {
    const now = this.#readNow();
    this.#syncState(now);
    return this.#state;
  }

  async execute(fn) {
    if (typeof fn !== 'function') {
      throw new TypeError('fn must be a function');
    }

    const now = this.#readNow();
    this.#syncState(now);

    if (this.#state === 'OPEN') {
      throw new CircuitOpenError('Circuit breaker is OPEN');
    }

    if (this.#state === 'HALF_OPEN') {
      if (this.#halfOpenInFlight >= this.#halfOpenMaxCalls) {
        throw new CircuitOpenError('Circuit breaker is HALF_OPEN and probe limit reached');
      }
      this.#halfOpenInFlight += 1;
    }

    const callEpoch = this.#epoch;

    try {
      const result = await fn();
      if (callEpoch === this.#epoch) {
        if (this.#state === 'HALF_OPEN') {
          this.#state = 'CLOSED';
          this.#epoch += 1;
          this.#failures = 0;
          this.#halfOpenInFlight = 0;
          this.#openedAtMs = null;
        } else if (this.#state === 'CLOSED') {
          this.#failures = 0;
        }
      }
      return result;
    } catch (err) {
      if (callEpoch === this.#epoch) {
        const failNow = this.#readNow();
        if (this.#state === 'HALF_OPEN') {
          this.#state = 'OPEN';
          this.#epoch += 1;
          this.#failures = 0;
          this.#halfOpenInFlight = 0;
          this.#openedAtMs = failNow;
        } else if (this.#state === 'CLOSED') {
          this.#failures += 1;
          if (this.#failures >= this.#failureThreshold) {
            this.#state = 'OPEN';
            this.#epoch += 1;
            this.#failures = 0;
            this.#halfOpenInFlight = 0;
            this.#openedAtMs = failNow;
          }
        }
      }
      throw err;
    }
  }
}

/**
 * Coalescing idempotent executor with TTL success caching and bounded entry storage.
 */
export class IdempotentExecutor {
  #ttlMs;
  #maxEntries;
  #readNow;
  #entries = new Map();

  constructor(options) {
    assertOptionsObject(options, 'IdempotentExecutor');
    const {
      ttlMs,
      maxEntries = 1000,
      nowMs = defaultNowMs,
    } = options;

    assertPositiveNumber(ttlMs, 'ttlMs');
    assertPositiveInteger(maxEntries, 'maxEntries');

    this.#ttlMs = ttlMs;
    this.#maxEntries = maxEntries;
    this.#readNow = createClock(nowMs);
  }

  get size() {
    return this.#entries.size;
  }

  #evictExpired(now) {
    for (const [key, entry] of this.#entries) {
      if (entry.status === 'cached' && now >= entry.expiresAtMs) {
        this.#entries.delete(key);
      }
    }
  }

  #evictOldestCached() {
    for (const [key, entry] of this.#entries) {
      if (entry.status === 'cached') {
        this.#entries.delete(key);
        return true;
      }
    }
    return false;
  }

  run(idempotencyKey, asyncFn) {
    try {
      if (idempotencyKey === undefined || idempotencyKey === null) {
        throw new TypeError('idempotencyKey must not be null or undefined');
      }
      if (typeof asyncFn !== 'function') {
        throw new TypeError('asyncFn must be a function');
      }

      const now = this.#readNow();
      this.#evictExpired(now);

      const existing = this.#entries.get(idempotencyKey);
      if (existing) {
        if (existing.status === 'in_flight') {
          return existing.promise;
        }
        this.#entries.delete(idempotencyKey);
        this.#entries.set(idempotencyKey, existing);
        return Promise.resolve(existing.value);
      }

      if (this.#entries.size >= this.#maxEntries) {
        const evicted = this.#evictOldestCached();
        if (!evicted) {
          throw new RangeError(
            'IdempotentExecutor maxEntries capacity reached with in-flight operations'
          );
        }
      }

      let resolveOuter;
      let rejectOuter;
      const promise = new Promise((resolve, reject) => {
        resolveOuter = resolve;
        rejectOuter = reject;
      });

      const entry = {
        status: 'in_flight',
        promise,
        value: undefined,
        expiresAtMs: 0,
      };
      this.#entries.set(idempotencyKey, entry);

      const onSuccess = (value) => {
        try {
          const settleNow = this.#readNow();
          if (this.#entries.get(idempotencyKey) === entry) {
            entry.status = 'cached';
            entry.value = value;
            entry.expiresAtMs = settleNow + this.#ttlMs;
            entry.promise = null;
            this.#entries.delete(idempotencyKey);
            this.#entries.set(idempotencyKey, entry);
          }
          resolveOuter(value);
        } catch (err) {
          if (this.#entries.get(idempotencyKey) === entry) {
            this.#entries.delete(idempotencyKey);
          }
          rejectOuter(err);
        }
      };

      const onFailure = (err) => {
        if (this.#entries.get(idempotencyKey) === entry) {
          this.#entries.delete(idempotencyKey);
        }
        rejectOuter(err);
      };

      try {
        Promise.resolve(asyncFn()).then(onSuccess, onFailure);
      } catch (err) {
        onFailure(err);
      }

      return promise;
    } catch (err) {
      return Promise.reject(err);
    }
  }
}
