import test from 'node:test';
import assert from 'node:assert/strict';
import {
  TokenBucketLimiter,
  CircuitBreaker,
  CircuitOpenError,
  IdempotentExecutor,
} from './rateLimiter.js';

function createFakeClock(initial = 0) {
  let now = initial;
  const fn = () => now;
  fn.set = (t) => { now = t; };
  fn.advance = (dt) => { now += dt; };
  return fn;
}

function deferred() {
  return Promise.withResolvers();
}

// ============================================================================
// 1. TokenBucketLimiter Tests
// ============================================================================

test('TokenBucketLimiter: validates constructor options', () => {
  assert.throws(() => new TokenBucketLimiter(null), TypeError);
  assert.throws(() => new TokenBucketLimiter([]), TypeError);
  assert.throws(() => new TokenBucketLimiter({ capacity: 0, refillRatePerSec: 1 }), RangeError);
  assert.throws(() => new TokenBucketLimiter({ capacity: -5, refillRatePerSec: 1 }), RangeError);
  assert.throws(() => new TokenBucketLimiter({ capacity: NaN, refillRatePerSec: 1 }), RangeError);
  assert.throws(() => new TokenBucketLimiter({ capacity: Infinity, refillRatePerSec: 1 }), RangeError);
  assert.throws(() => new TokenBucketLimiter({ capacity: '10', refillRatePerSec: 1 }), TypeError);

  assert.throws(() => new TokenBucketLimiter({ capacity: 10, refillRatePerSec: 0 }), RangeError);
  assert.throws(() => new TokenBucketLimiter({ capacity: 10, refillRatePerSec: -2 }), RangeError);
  assert.throws(() => new TokenBucketLimiter({ capacity: 10, refillRatePerSec: NaN }), RangeError);
  assert.throws(() => new TokenBucketLimiter({ capacity: 10, refillRatePerSec: Infinity }), RangeError);

  assert.throws(() => new TokenBucketLimiter({ capacity: 10, refillRatePerSec: 1, maxKeys: 0 }), RangeError);
  assert.throws(() => new TokenBucketLimiter({ capacity: 10, refillRatePerSec: 1, maxKeys: -1 }), RangeError);
  assert.throws(() => new TokenBucketLimiter({ capacity: 10, refillRatePerSec: 1, maxKeys: 1.5 }), RangeError);
  assert.throws(() => new TokenBucketLimiter({ capacity: 10, refillRatePerSec: 1, maxKeys: Infinity }), RangeError);
  assert.throws(() => new TokenBucketLimiter({ capacity: 10, refillRatePerSec: 1, maxKeys: NaN }), RangeError);

  assert.throws(() => new TokenBucketLimiter({ capacity: 10, refillRatePerSec: 1, nowMs: 123 }), TypeError);
});

test('TokenBucketLimiter: validates consume key, cost, and clock errors', () => {
  const clock = createFakeClock(1000);
  const limiter = new TokenBucketLimiter({ capacity: 5, refillRatePerSec: 2, nowMs: clock });

  // Invalid keys
  assert.throws(() => limiter.consume(''), RangeError);
  assert.throws(() => limiter.consume(null), TypeError);
  assert.throws(() => limiter.consume(undefined), TypeError);
  assert.throws(() => limiter.consume(NaN), RangeError);
  assert.throws(() => limiter.consume({}), TypeError);

  // Invalid costs
  assert.throws(() => limiter.consume('a', 0), RangeError);
  assert.throws(() => limiter.consume('a', -1), RangeError);
  assert.throws(() => limiter.consume('a', 1.5), RangeError);
  assert.throws(() => limiter.consume('a', NaN), RangeError);
  assert.throws(() => limiter.consume('a', Infinity), RangeError);
  assert.throws(() => limiter.consume('a', 6), RangeError);
  assert.throws(() => limiter.consume('a', '1'), TypeError);

  // Valid consume at t=1000
  assert.deepEqual(limiter.consume('a', 2), { allowed: true, remaining: 3, retryAfterMs: 0 });

  // Clock regression rejected without mutating state
  clock.set(999);
  assert.throws(() => limiter.consume('a', 1), RangeError);
  assert.throws(() => limiter.consume('b', 1), RangeError);

  // Clock NaN / Infinity rejected without mutating state
  clock.set(NaN);
  assert.throws(() => limiter.consume('a', 1), RangeError);
  clock.set(Infinity);
  assert.throws(() => limiter.consume('a', 1), RangeError);

  // Recover clock to 1000 -> bucket 'a' still has 3 tokens
  clock.set(1000);
  assert.deepEqual(limiter.consume('a', 3), { allowed: true, remaining: 0, retryAfterMs: 0 });
});

test('TokenBucketLimiter: burst, continuous fractional refill, and zero-mutation denial', () => {
  const clock = createFakeClock(0);
  const limiter = new TokenBucketLimiter({ capacity: 5, refillRatePerSec: 3, nowMs: clock });

  // Burst 5 tokens
  assert.deepEqual(limiter.consume('u1', 5), { allowed: true, remaining: 0, retryAfterMs: 0 });

  // Advance 100ms -> 0.3 tokens refilled -> cost 1 denied
  clock.advance(100);
  const denied = limiter.consume('u1', 1);
  assert.equal(denied.allowed, false);
  assert.ok(Math.abs(denied.remaining - 0.3) < 1e-12);
  assert.equal(denied.retryAfterMs, Math.ceil((0.7 * 1000) / 3)); // 234ms

  // Wait retryAfterMs -> guaranteed allowed (covers IEEE-754 precision)
  clock.advance(denied.retryAfterMs);
  const afterRetry = limiter.consume('u1', 1);
  assert.equal(afterRetry.allowed, true);
  assert.equal(afterRetry.retryAfterMs, 0);

  // Repeated denials do not mutate bucket or reset refill progress
  clock.advance(1000); // 3 tokens refilled (plus tiny remainder)
  assert.equal(limiter.consume('u1', 3).allowed, true);
  const r1 = limiter.consume('u1', 2);
  const r2 = limiter.consume('u1', 2);
  assert.equal(r1.allowed, false);
  assert.equal(r2.allowed, false);
  assert.equal(r1.remaining, r2.remaining);
  assert.equal(r1.retryAfterMs, r2.retryAfterMs);

  // Refill caps cleanly at capacity
  clock.advance(100000);
  assert.deepEqual(limiter.consume('u1', 1), { allowed: true, remaining: 4, retryAfterMs: 0 });
});

test('TokenBucketLimiter: enforces maxKeys via LRU eviction', () => {
  const clock = createFakeClock(0);
  const limiter = new TokenBucketLimiter({ capacity: 2, refillRatePerSec: 1, maxKeys: 2, nowMs: clock });

  // Exhaust 'k1' and 'k2'
  assert.equal(limiter.consume('k1', 2).allowed, true);
  assert.equal(limiter.consume('k2', 2).allowed, true);

  // Touch 'k1' via an allowed consume after 1s -> 'k2' becomes LRU
  clock.advance(1000);
  assert.equal(limiter.consume('k1', 1).allowed, true);

  // Insert 'k3' -> should evict 'k2', keep 'k1'
  assert.equal(limiter.consume('k3', 1).allowed, true);

  // 'k1' still has 0 tokens (was NOT evicted)
  assert.equal(limiter.consume('k1', 1).allowed, false);

  // 'k2' was evicted so on re-entry it starts fresh with full capacity=2
  assert.deepEqual(limiter.consume('k2', 2), { allowed: true, remaining: 0, retryAfterMs: 0 });
});

test('TokenBucketLimiter: works with default performance.now clock', () => {
  const limiter = new TokenBucketLimiter({ capacity: 2, refillRatePerSec: 100 });
  assert.equal(limiter.consume('default-clock').allowed, true);
  assert.equal(limiter.consume('default-clock').allowed, true);
  const third = limiter.consume('default-clock');
  assert.equal(third.allowed, false);
  assert.ok(third.retryAfterMs >= 1);
});

// ============================================================================
// 2. CircuitBreaker Tests
// ============================================================================

test('CircuitBreaker: validates constructor options and execute fn', async () => {
  assert.throws(() => new CircuitBreaker(null), TypeError);
  assert.throws(() => new CircuitBreaker({ failureThreshold: 0, resetTimeoutMs: 100 }), RangeError);
  assert.throws(() => new CircuitBreaker({ failureThreshold: 1.5, resetTimeoutMs: 100 }), RangeError);
  assert.throws(() => new CircuitBreaker({ failureThreshold: 2, resetTimeoutMs: 0 }), RangeError);
  assert.throws(() => new CircuitBreaker({ failureThreshold: 2, resetTimeoutMs: -10 }), RangeError);
  assert.throws(() => new CircuitBreaker({ failureThreshold: 2, resetTimeoutMs: NaN }), RangeError);
  assert.throws(() => new CircuitBreaker({ failureThreshold: 2, resetTimeoutMs: 100, halfOpenMaxCalls: 0 }), RangeError);
  assert.throws(() => new CircuitBreaker({ failureThreshold: 2, resetTimeoutMs: 100, nowMs: 'nope' }), TypeError);

  const breaker = new CircuitBreaker({ failureThreshold: 2, resetTimeoutMs: 100 });
  await assert.rejects(() => breaker.execute('not-a-fn'), TypeError);
});

test('CircuitBreaker: full 3-state transitions CLOSED -> OPEN -> HALF_OPEN -> CLOSED and re-trip', async () => {
  const clock = createFakeClock(0);
  const breaker = new CircuitBreaker({
    failureThreshold: 2,
    resetTimeoutMs: 500,
    halfOpenMaxCalls: 1,
    nowMs: clock,
  });

  assert.equal(breaker.getState(), 'CLOSED');

  // 1st failure stays CLOSED
  await assert.rejects(() => breaker.execute(() => Promise.reject(new Error('fail-1'))), /fail-1/);
  assert.equal(breaker.getState(), 'CLOSED');

  // Success resets consecutive failure count
  const ok = await breaker.execute(() => Promise.resolve('ok'));
  assert.equal(ok, 'ok');
  assert.equal(breaker.getState(), 'CLOSED');

  // 2 consecutive failures trip to OPEN
  await assert.rejects(() => breaker.execute(() => Promise.reject(new Error('fail-2'))), /fail-2/);
  assert.equal(breaker.getState(), 'CLOSED');
  await assert.rejects(() => breaker.execute(() => Promise.reject(new Error('fail-3'))), /fail-3/);
  assert.equal(breaker.getState(), 'OPEN');

  // Before resetTimeoutMs -> rejects with CircuitOpenError
  clock.advance(499);
  assert.equal(breaker.getState(), 'OPEN');
  await assert.rejects(
    () => breaker.execute(() => Promise.resolve('blocked')),
    (err) => err instanceof CircuitOpenError && err.state === 'OPEN'
  );

  // At resetTimeoutMs -> transitions to HALF_OPEN
  clock.advance(1);
  assert.equal(breaker.getState(), 'HALF_OPEN');

  // Failed probe re-opens circuit
  await assert.rejects(() => breaker.execute(() => Promise.reject(new Error('probe-fail'))), /probe-fail/);
  assert.equal(breaker.getState(), 'OPEN');

  // Wait resetTimeoutMs again, successful probe closes circuit
  clock.advance(500);
  assert.equal(breaker.getState(), 'HALF_OPEN');
  assert.equal(await breaker.execute(() => 'recovered'), 'recovered');
  assert.equal(breaker.getState(), 'CLOSED');
});

test('CircuitBreaker: prevents HALF_OPEN probe stampede with halfOpenMaxCalls', async () => {
  const clock = createFakeClock(0);
  const breaker = new CircuitBreaker({
    failureThreshold: 1,
    resetTimeoutMs: 100,
    halfOpenMaxCalls: 2,
    nowMs: clock,
  });

  await assert.rejects(() => breaker.execute(() => { throw new Error('boom'); }), /boom/);
  assert.equal(breaker.getState(), 'OPEN');

  clock.advance(100);
  assert.equal(breaker.getState(), 'HALF_OPEN');

  const d1 = deferred();
  const d2 = deferred();
  const p1 = breaker.execute(() => d1.promise);
  const p2 = breaker.execute(() => d2.promise);

  // 3rd concurrent probe must be rejected immediately with CircuitOpenError
  await assert.rejects(
    () => breaker.execute(() => Promise.resolve('stampede')),
    (err) => err instanceof CircuitOpenError && err.state === 'HALF_OPEN'
  );

  d1.resolve('p1-ok');
  assert.equal(await p1, 'p1-ok');
  assert.equal(breaker.getState(), 'CLOSED');

  // Even if p2 fails after p1 already closed the circuit, it is from an old epoch -> stays CLOSED
  d2.reject(new Error('p2-late-fail'));
  await assert.rejects(() => p2, /p2-late-fail/);
  assert.equal(breaker.getState(), 'CLOSED');
});

test('CircuitBreaker: stale in-flight failure from previous epoch cannot re-trip newly closed circuit', async () => {
  const clock = createFakeClock(0);
  const breaker = new CircuitBreaker({
    failureThreshold: 2,
    resetTimeoutMs: 100,
    halfOpenMaxCalls: 1,
    nowMs: clock,
  });

  const slowOldFailure = deferred();
  const pOld = breaker.execute(() => slowOldFailure.promise); // epoch 0

  // Trip the circuit in epoch 0 with 2 fast failures
  await assert.rejects(() => breaker.execute(() => Promise.reject(new Error('f1'))), /f1/);
  await assert.rejects(() => breaker.execute(() => Promise.reject(new Error('f2'))), /f2/);
  assert.equal(breaker.getState(), 'OPEN'); // epoch 1

  // Advance clock -> HALF_OPEN (epoch 2) -> probe succeeds -> CLOSED (epoch 3)
  clock.advance(100);
  assert.equal(await breaker.execute(() => 'healed'), 'healed');
  assert.equal(breaker.getState(), 'CLOSED'); // epoch 3

  // Now the slow call from epoch 0 finally rejects!
  slowOldFailure.reject(new Error('stale-failure'));
  await assert.rejects(() => pOld, /stale-failure/);

  // Circuit must remain CLOSED and a single fresh failure must still not trip (threshold=2)
  assert.equal(breaker.getState(), 'CLOSED');
  await assert.rejects(() => breaker.execute(() => Promise.reject(new Error('fresh-1'))), /fresh-1/);
  assert.equal(breaker.getState(), 'CLOSED');
});

test('CircuitBreaker: handles minor clock regression safely without premature HALF_OPEN', async () => {
  const clock = createFakeClock(1000);
  const breaker = new CircuitBreaker({ failureThreshold: 1, resetTimeoutMs: 200, nowMs: clock });

  await assert.rejects(() => breaker.execute(() => { throw new Error('err'); }), /err/);
  assert.equal(breaker.getState(), 'OPEN');

  clock.set(900); // regresses backwards
  assert.equal(breaker.getState(), 'OPEN');

  clock.set(1200);
  assert.equal(breaker.getState(), 'HALF_OPEN');
});

// ============================================================================
// 3. IdempotentExecutor Tests
// ============================================================================

test('IdempotentExecutor: validates constructor options and run arguments', async () => {
  assert.throws(() => new IdempotentExecutor(null), TypeError);
  assert.throws(() => new IdempotentExecutor({ ttlMs: 0 }), RangeError);
  assert.throws(() => new IdempotentExecutor({ ttlMs: -10 }), RangeError);
  assert.throws(() => new IdempotentExecutor({ ttlMs: NaN }), RangeError);
  assert.throws(() => new IdempotentExecutor({ ttlMs: 100, maxEntries: 0 }), RangeError);
  assert.throws(() => new IdempotentExecutor({ ttlMs: 100, maxEntries: 1.2 }), RangeError);
  assert.throws(() => new IdempotentExecutor({ ttlMs: 100, nowMs: 42 }), TypeError);

  const exec = new IdempotentExecutor({ ttlMs: 100 });
  await assert.rejects(() => exec.run('', () => 1), RangeError);
  await assert.rejects(() => exec.run(null, () => 1), TypeError);
  await assert.rejects(() => exec.run('k', 'not-a-fn'), TypeError);
});

test('IdempotentExecutor: coalesces concurrent calls onto the exact same in-flight Promise and caches up to ttlMs', async () => {
  const clock = createFakeClock(0);
  const exec = new IdempotentExecutor({ ttlMs: 500, nowMs: clock });

  let runs = 0;
  const d = deferred();
  const fn = () => {
    runs += 1;
    return d.promise;
  };

  const p1 = exec.run('order-1', fn);
  const p2 = exec.run('order-1', () => {
    runs += 100;
    return Promise.resolve('should-not-run');
  });

  // Same in-flight Promise reference & single execution
  assert.strictEqual(p1, p2);
  assert.equal(runs, 1);

  d.resolve({ id: 42, ok: true });
  const [v1, v2] = await Promise.all([p1, p2]);
  assert.deepEqual(v1, { id: 42, ok: true });
  assert.deepEqual(v2, { id: 42, ok: true });

  // Within TTL -> returns cached value without re-running asyncFn
  clock.advance(499);
  const v3 = await exec.run('order-1', () => {
    runs += 1;
    return 'new-val';
  });
  assert.deepEqual(v3, { id: 42, ok: true });
  assert.equal(runs, 1);

  // At TTL boundary (500ms) -> expired, re-executes cleanly
  clock.advance(1);
  const v4 = await exec.run('order-1', () => {
    runs += 1;
    return Promise.resolve('fresh-val');
  });
  assert.equal(v4, 'fresh-val');
  assert.equal(runs, 2);
});

test('IdempotentExecutor: caches falsy resolved values (undefined, null, 0, false)', async () => {
  const clock = createFakeClock(0);
  const exec = new IdempotentExecutor({ ttlMs: 100, nowMs: clock });

  let count = 0;
  assert.equal(await exec.run('k-undef', () => { count++; return undefined; }), undefined);
  assert.equal(await exec.run('k-undef', () => { count++; return 'bad'; }), undefined);
  assert.equal(await exec.run('k-zero', () => { count++; return 0; }), 0);
  assert.equal(await exec.run('k-zero', () => { count++; return 99; }), 0);
  assert.equal(count, 2);
});

test('IdempotentExecutor: rejection rejects all coalesced callers without poisoning subsequent retries', async () => {
  const clock = createFakeClock(0);
  const exec = new IdempotentExecutor({ ttlMs: 1000, nowMs: clock });

  const d = deferred();
  let attempts = 0;
  const p1 = exec.run('pay-1', () => { attempts += 1; return d.promise; });
  const p2 = exec.run('pay-1', () => { attempts += 1; return Promise.resolve('never'); });

  assert.strictEqual(p1, p2);
  assert.equal(attempts, 1);

  d.reject(new Error('transient-db-error'));
  await assert.rejects(() => p1, /transient-db-error/);
  await assert.rejects(() => p2, /transient-db-error/);

  // Subsequent retry runs cleanly and succeeds
  const res = await exec.run('pay-1', () => { attempts += 1; return Promise.resolve('paid'); });
  assert.equal(res, 'paid');
  assert.equal(attempts, 2);

  // Synchronous throw also clears state cleanly
  await assert.rejects(
    () => exec.run('pay-sync', () => { throw new Error('sync-boom'); }),
    /sync-boom/
  );
  assert.equal(await exec.run('pay-sync', () => Promise.resolve('recovered-sync')), 'recovered-sync');
});

test('IdempotentExecutor: evicts expired entries before evicting active entries at maxEntries', async () => {
  const clock = createFakeClock(0);
  const exec = new IdempotentExecutor({ ttlMs: 100, maxEntries: 2, nowMs: clock });

  let k1Runs = 0;
  let k2Runs = 0;
  let k3Runs = 0;

  await exec.run('k1', () => { k1Runs += 1; return 'v1'; }); // resolved at t=0, expiresAt=100
  clock.advance(50); // t=50
  await exec.run('k2', () => { k2Runs += 1; return 'v2'; }); // resolved at t=50, expiresAt=150

  // Touch k1 at t=60 so k1 is MRU and k2 is LRU in insertion order
  clock.advance(10); // t=60
  await exec.run('k1', () => { k1Runs += 1; return 'v1-new'; });
  assert.equal(k1Runs, 1);

  // Advance to t=110: k1 is EXPIRED (110 >= 100), k2 is STILL LIVE (110 < 150)
  clock.advance(50); // t=110
  await exec.run('k3', () => { k3Runs += 1; return 'v3'; });

  // k2 must NOT have been evicted because expired k1 was swept first!
  assert.equal(await exec.run('k2', () => { k2Runs += 1; return 'v2-rerun'; }), 'v2');
  assert.equal(k2Runs, 1);

  // Now both k2 and k3 are live (maxEntries=2). Inserting k4 evicts oldest live (k3)
  await exec.run('k4', () => 'v4');
  assert.equal(await exec.run('k3', () => { k3Runs += 1; return 'v3-rerun'; }), 'v3-rerun');
  assert.equal(k3Runs, 2);
});
