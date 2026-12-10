const DEFAULT_NOW_MS = () => performance.now();

function assertOptionsObject(options, name) {
  if (options === null || typeof options !== 'object' || Array.isArray(options)) {
    throw new TypeError(`${name} options must be an object`);
  }
}

function assertPositiveFinite(value, name) {
  if (typeof value !== 'number' || !Number.isFinite(value) || value <= 0) {
    throw new RangeError(`${name} must be a finite number > 0`);
  }
}

function assertNonNegativeFinite(value, name) {
  if (typeof value !== 'number' || !Number.isFinite(value) || value < 0) {
    throw new RangeError(`${name} must be a finite number >= 0`);
  }
}

function assertPositiveInteger(value, name) {
  if (!Number.isInteger(value) || value <= 0) {
    throw new RangeError(`${name} must be a positive integer`);
  }
}

function assertNonEmptyString(value, name) {
  if (typeof value !== 'string' || value.length === 0) {
    throw new TypeError(`${name} must be a non-empty string`);
  }
}

function assertFunction(value, name) {
  if (typeof value !== 'function') {
    throw new TypeError(`${name} must be a function`);
  }
}

function createClockReader(nowMs = DEFAULT_NOW_MS) {
  assertFunction(nowMs, 'nowMs');
  let lastNow = null;

  return function readClock() {
    const t = nowMs();
    if (typeof t !== 'number' || !Number.isFinite(t)) {
      throw new RangeError('nowMs() must return a finite number');
    }
    if (lastNow !== null && t < lastNow) {
      throw new RangeError(`Clock regression detected: ${t} < ${lastNow}`);
    }
    lastNow = t;
    return t;
  };
}

function touchMapEntry(map, key, value) {
  map.delete(key);
  map.set(key, value);
}

/**
 * Error thrown by CircuitBreaker.execute() when the circuit is OPEN
 * or when HALF_OPEN concurrent probe capacity is exhausted.
 */
export class CircuitOpenError extends Error {
  constructor(message = 'Circuit breaker is open') {
    super(message);
    this.name = 'CircuitOpenError';
  }
}

/**
 * Token-bucket rate limiter with continuous fractional refill and LRU key bounding.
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
      nowMs = DEFAULT_NOW_MS,
    } = options;

    assertPositiveFinite(capacity, 'capacity');
    assertPositiveFinite(refillRatePerSec, 'refillRatePerSec');
    assertPositiveInteger(maxKeys, 'maxKeys');

    this.#capacity = capacity;
    this.#refillRatePerSec = refillRatePerSec;
    this.#maxKeys = maxKeys;
    this.#readClock = createClockReader(nowMs);
  }

  consume(key, cost = 1) {
    assertNonEmptyString(key, 'key');
    assertPositiveInteger(cost, 'cost');
    if (cost > this.#capacity) {
      throw new RangeError('cost must not exceed capacity');
    }

    const now = this.#readClock();
    const existing = this.#buckets.get(key);
    const tokens = existing
      ? Math.min(
          this.#capacity,
          existing.tokens + ((now - existing.lastRefillMs) / 1000) * this.#refillRatePerSec,
        )
      : this.#capacity;

    if (tokens < cost) {
      const deficit = cost - tokens;
      const retryAfterMs = Math.max(
        1,
        Math.ceil((deficit / this.#refillRatePerSec) * 1000 - 1e-9),
      );
      return { allowed: false, remaining: tokens, retryAfterMs };
    }

    const remaining = Math.max(0, tokens - cost);
    if (!existing && this.#buckets.size >= this.#maxKeys) {
      const oldestKey = this.#buckets.keys().next().value;
      this.#buckets.delete(oldestKey);
    }

    const entry = existing ?? { tokens: remaining, lastRefillMs: now };
    entry.tokens = remaining;
    entry.lastRefillMs = now;
    touchMapEntry(this.#buckets, key, entry);

    return { allowed: true, remaining, retryAfterMs: 0 };
  }
}

/**
 * 3-state Circuit Breaker with probe stampede protection and epoch isolation.
 */
export class CircuitBreaker {
  #failureThreshold;
  #resetTimeoutMs;
  #halfOpenMaxCalls;
  #readClock;

  #state = 'CLOSED';
  #failureCount = 0;
  #openedAt = null;
  #halfOpenInFlight = 0;
  #epoch = 0;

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

    this.#failureThreshold = failureThreshold;
    this.#resetTimeoutMs = resetTimeoutMs;
    this.#halfOpenMaxCalls = halfOpenMaxCalls;
    this.#readClock = createClockReader(nowMs);
  }

  #syncState(now) {
    if (this.#state === 'OPEN' && now - this.#openedAt >= this.#resetTimeoutMs) {
      this.#state = 'HALF_OPEN';
      this.#halfOpenInFlight = 0;
      this.#epoch += 1;
    }
  }

  #tripOpen(now) {
    this.#state = 'OPEN';
    this.#openedAt = now;
    this.#failureCount = 0;
    this.#halfOpenInFlight = 0;
    this.#epoch += 1;
  }

  #close() {
    this.#state = 'CLOSED';
    this.#failureCount = 0;
    this.#openedAt = null;
    this.#halfOpenInFlight = 0;
    this.#epoch += 1;
  }

  getState() {
    const now = this.#readClock();
    this.#syncState(now);
    return this.#state;
  }

  async execute(fn) {
    assertFunction(fn, 'fn');

    const now = this.#readClock();
    this.#syncState(now);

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

    try {
      const result = await fn();
      if (callEpoch === this.#epoch) {
        if (this.#state === 'HALF_OPEN') {
          this.#close();
        } else if (this.#state === 'CLOSED') {
          this.#failureCount = 0;
        }
      }
      return result;
    } catch (err) {
      if (callEpoch === this.#epoch) {
        if (this.#state === 'HALF_OPEN') {
          this.#halfOpenInFlight = Math.max(0, this.#halfOpenInFlight - 1);
          const failNow = this.#readClock();
          this.#tripOpen(failNow);
        } else if (this.#state === 'CLOSED') {
          this.#failureCount += 1;
          if (this.#failureCount >= this.#failureThreshold) {
            const failNow = this.#readClock();
            this.#tripOpen(failNow);
          }
        }
      }
      throw err;
    }
  }
}

/**
 * Idempotent async executor with concurrent in-flight coalescing,
 * TTL caching of resolved values, non-poisoning rejections, and LRU eviction.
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
      nowMs = DEFAULT_NOW_MS,
    } = options;

    assertNonNegativeFinite(ttlMs, 'ttlMs');
    assertPositiveInteger(maxEntries, 'maxEntries');

    this.#ttlMs = ttlMs;
    this.#maxEntries = maxEntries;
    this.#readClock = createClockReader(nowMs);
  }

  #purgeExpired(now) {
    for (const [key, entry] of this.#entries) {
      if (entry.status === 'resolved' && now >= entry.expiresAt) {
        this.#entries.delete(key);
      }
    }
  }

  #evictForCapacity(now) {
    this.#purgeExpired(now);
    if (this.#entries.size < this.#maxEntries) {
      return;
    }
    for (const [key, entry] of this.#entries) {
      if (entry.status === 'resolved') {
        this.#entries.delete(key);
        if (this.#entries.size < this.#maxEntries) {
          return;
        }
      }
    }
  }

  #pruneCompleted(now) {
    this.#purgeExpired(now);
    let resolvedCount = 0;
    for (const entry of this.#entries.values()) {
      if (entry.status === 'resolved') {
        resolvedCount += 1;
      }
    }
    if (resolvedCount <= this.#maxEntries) {
      return;
    }
    for (const [key, entry] of this.#entries) {
      if (entry.status === 'resolved') {
        this.#entries.delete(key);
        resolvedCount -= 1;
        if (resolvedCount <= this.#maxEntries) {
          return;
        }
      }
    }
  }

  run(idempotencyKey, asyncFn) {
    try {
      assertNonEmptyString(idempotencyKey, 'idempotencyKey');
      assertFunction(asyncFn, 'asyncFn');

      const now = this.#readClock();
      const existing = this.#entries.get(idempotencyKey);

      if (existing) {
        if (existing.status === 'inflight') {
          return existing.promise;
        }
        if (now < existing.expiresAt) {
          touchMapEntry(this.#entries, idempotencyKey, existing);
          return existing.promise;
        }
        this.#entries.delete(idempotencyKey);
      }

      this.#evictForCapacity(now);

      const { promise, resolve, reject } = Promise.withResolvers();
      const entry = {
        status: 'inflight',
        promise,
        expiresAt: 0,
      };
      this.#entries.set(idempotencyKey, entry);

      let resultPromise;
      try {
        resultPromise = Promise.resolve(asyncFn());
      } catch (syncErr) {
        if (this.#entries.get(idempotencyKey) === entry) {
          this.#entries.delete(idempotencyKey);
        }
        reject(syncErr);
        return promise;
      }

      resultPromise.then(
        (value) => {
          let doneAt;
          try {
            doneAt = this.#readClock();
          } catch (clockErr) {
            if (this.#entries.get(idempotencyKey) === entry) {
              this.#entries.delete(idempotencyKey);
            }
            reject(clockErr);
            return;
          }

          if (this.#ttlMs === 0) {
            if (this.#entries.get(idempotencyKey) === entry) {
              this.#entries.delete(idempotencyKey);
            }
          } else {
            entry.status = 'resolved';
            entry.expiresAt = doneAt + this.#ttlMs;
            touchMapEntry(this.#entries, idempotencyKey, entry);
            this.#pruneCompleted(doneAt);
          }
          resolve(value);
        },
        (err) => {
          if (this.#entries.get(idempotencyKey) === entry) {
            this.#entries.delete(idempotencyKey);
          }
          reject(err);
        },
      );

      return promise;
    } catch (validationOrClockErr) {
      return Promise.reject(validationOrClockErr);
    }
  }
}
