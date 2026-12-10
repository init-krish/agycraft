import test from 'node:test';
import assert from 'node:assert/strict';
import {
  TokenBucketLimiter,
  CircuitBreaker,
  CircuitOpenError,
  IdempotentExecutor,
} from './rateLimiter.js';

function makeClock(initial = 0) {
  let now = initial;
  return {
    nowMs: () => now,
    set: (v) => {
      now = v;
    },
    advance: (dt) => {
      now += dt;
    },
  };
}

function deferred() {
  let resolve, reject;
  const promise = new Promise((res, rej) => {
    resolve = res;
    reject = rej;
  });
  return { promise, resolve, reject };
}

// ============================================================================
// TokenBucketLimiter
// ============================================================================

test('TokenBucketLimiter: validates constructor options', () => {
  assert.throws(() => new TokenBucketLimiter());
  assert.throws(() => new TokenBucketLimiter({ capacity: 0, refillRatePerSec: 1 }));
  assert.throws(() => new TokenBucketLimiter({ capacity: -5, refillRatePerSec: 1 }));
  assert.throws(() => new TokenBucketLimiter({ capacity: NaN, refillRatePerSec: 1 }));
  assert.throws(() => new TokenBucketLimiter({ capacity: Infinity, refillRatePerSec: 1 }));
  assert.throws(() => new TokenBucketLimiter({ capacity: 5, refillRatePerSec: 0 }));
  assert.throws(() => new TokenBucketLimiter({ capacity: 5, refillRatePerSec: -1 }));
  assert.throws(() => new TokenBucketLimiter({ capacity: 5, refillRatePerSec: NaN }));
  assert.throws(() => new TokenBucketLimiter({ capacity: 5, refillRatePerSec: 1, maxKeys: 0 }));
  assert.throws(() => new TokenBucketLimiter({ capacity: 5, refillRatePerSec: 1, maxKeys: 1.5 }));
  assert.throws(() => new TokenBucketLimiter({ capacity: 5, refillRatePerSec: 1, maxKeys: Infinity }));
  assert.throws(() => new TokenBucketLimiter({ capacity: 5, refillRatePerSec: 1, nowMs: 'nope' }));
});

test('TokenBucketLimiter: validates consume key, cost, and clock errors', () => {
  const clock = makeClock(0);
  const limiter = new TokenBucketLimiter({ capacity: 5, refillRatePerSec: 1, nowMs: clock.nowMs });

  assert.throws(() => limiter.consume('', 1));
  assert.throws(() => limiter.consume(null, 1));
  assert.throws(() => limiter.consume('u1', 0));
  assert.throws(() => limiter.consume('u1', -1));
  assert.throws(() => limiter.consume('u1', 1.5));
  assert.throws(() => limiter.consume('u1', 6));
  assert.throws(() => limiter.consume('u1', NaN));

  // nowMs = 0 works
  assert.deepEqual(limiter.consume('u1', 2), { allowed: true, remaining: 3, retryAfterMs: 0 });

  // Clock regression throws
  clock.set(100);
  assert.deepEqual(limiter.consume('u1', 1), { allowed: true, remaining: 2.1, retryAfterMs: 0 });
  clock.set(99);
  assert.throws(() => limiter.consume('u1', 1));

  // NaN clock throws
  clock.set(NaN);
  assert.throws(() => limiter.consume('u1', 1));
});

test('TokenBucketLimiter: continuous fractional refill, non-mutating denial, and retryAfterMs accuracy', () => {
  const clock = makeClock(0);
  const limiter = new TokenBucketLimiter({ capacity: 3, refillRatePerSec: 3, nowMs: clock.nowMs });

  assert.deepEqual(limiter.consume('k', 3), { allowed: true, remaining: 0, retryAfterMs: 0 });

  const denied = limiter.consume('k', 1);
  assert.equal(denied.allowed, false);
  assert.equal(denied.remaining, 0);
  assert.ok(denied.retryAfterMs >= 333 && denied.retryAfterMs <= 334);

  // Repeated denial at same timestamp does not mutate state
  const deniedAgain = limiter.consume('k', 1);
  assert.deepEqual(deniedAgain, denied);

  // Advancing by exact retryAfterMs allows consumption
  clock.advance(denied.retryAfterMs);
  const retried = limiter.consume('k', 1);
  assert.equal(retried.allowed, true);
  assert.equal(retried.retryAfterMs, 0);

  // Refill caps at capacity
  clock.advance(10_000);
  assert.deepEqual(limiter.consume('k', 3), { allowed: true, remaining: 0, retryAfterMs: 0 });
});

test('TokenBucketLimiter: LRU eviction at maxKeys does not mutate order on denial', () => {
  const clock = makeClock(0);
  const limiter = new TokenBucketLimiter({ capacity: 2, refillRatePerSec: 1, maxKeys: 2, nowMs: clock.nowMs });

  assert.equal(limiter.consume('a', 2).allowed, true); // LRU: [a]
  assert.equal(limiter.consume('b', 1).allowed, true); // LRU: [a, b]

  // Denial on 'a' must NOT promote 'a' in LRU
  assert.equal(limiter.consume('a', 1).allowed, false);

  // Access 'b' allowed -> promotes 'b' (still [a, b], 'a' is oldest)
  // Actually let's test promoting 'a' first, then denying 'b', vs promoting 'b':
  // Here 'a' is oldest, 'b' is newest. Inserting 'c' must evict 'a', keeping 'b'.
  assert.equal(limiter.consume('c', 1).allowed, true); // LRU: [b, c]

  // 'b' had 1 remaining, so consuming 2 from 'b' must be denied (proving 'b' was NOT evicted)
  assert.equal(limiter.consume('b', 2).allowed, false);

  // 'a' was evicted, so 'a' starts fresh with capacity 2
  assert.deepEqual(limiter.consume('a', 2), { allowed: true, remaining: 0, retryAfterMs: 0 });
});

// ============================================================================
// CircuitBreaker
// ============================================================================

test('CircuitBreaker: validates constructor options and execute fn', async () => {
  assert.throws(() => new CircuitBreaker());
  assert.throws(() => new CircuitBreaker({ failureThreshold: 0, resetTimeoutMs: 100 }));
  assert.throws(() => new CircuitBreaker({ failureThreshold: 1.5, resetTimeoutMs: 100 }));
  assert.throws(() => new CircuitBreaker({ failureThreshold: 1, resetTimeoutMs: 0 }));
  assert.throws(() => new CircuitBreaker({ failureThreshold: 1, resetTimeoutMs: -10 }));
  assert.throws(() => new CircuitBreaker({ failureThreshold: 1, resetTimeoutMs: NaN }));
  assert.throws(() => new CircuitBreaker({ failureThreshold: 1, resetTimeoutMs: 100, halfOpenMaxCalls: 0 }));
  assert.throws(() => new CircuitBreaker({ failureThreshold: 1, resetTimeoutMs: 100, nowMs: 123 }));

  const cb = new CircuitBreaker({ failureThreshold: 2, resetTimeoutMs: 100, nowMs: () => 0 });
  await assert.rejects(() => cb.execute('not a fn'), TypeError);
});

test('CircuitBreaker: read-path getState() enforces clock parity (nowMs=0, NaN, regression, OPEN->HALF_OPEN)', async () => {
  const clock = makeClock(0);
  const cb = new CircuitBreaker({ failureThreshold: 1, resetTimeoutMs: 500, nowMs: clock.nowMs });

  assert.equal(cb.getState(), 'CLOSED');

  await assert.rejects(() => cb.execute(() => Promise.reject(new Error('fail'))), /fail/);
  assert.equal(cb.getState(), 'OPEN');

  clock.set(499);
  assert.equal(cb.getState(), 'OPEN');

  clock.set(500);
  assert.equal(cb.getState(), 'HALF_OPEN');

  // Clock regression on read helper getState() must throw!
  clock.set(400);
  assert.throws(() => cb.getState());

  // NaN on read helper getState() must throw!
  clock.set(NaN);
  assert.throws(() => cb.getState());
});

test('CircuitBreaker: 3-state machine, probe stampede protection, and probe failure re-opening', async () => {
  const clock = makeClock(0);
  const cb = new CircuitBreaker({
    failureThreshold: 2,
    resetTimeoutMs: 1000,
    halfOpenMaxCalls: 2,
    nowMs: clock.nowMs,
  });

  // Success resets consecutive failures
  await assert.rejects(() => cb.execute(async () => { throw new Error('e1'); }), /e1/);
  assert.equal(cb.getState(), 'CLOSED');
  assert.equal(await cb.execute(async () => 'ok'), 'ok');
  await assert.rejects(() => cb.execute(async () => { throw new Error('e2'); }), /e2/);
  assert.equal(cb.getState(), 'CLOSED');

  // 2nd consecutive failure trips to OPEN
  await assert.rejects(() => cb.execute(async () => { throw new Error('e3'); }), /e3/);
  assert.equal(cb.getState(), 'OPEN');
  await assert.rejects(() => cb.execute(async () => 'nope'), CircuitOpenError);

  // Advance to HALF_OPEN, allow up to halfOpenMaxCalls=2 concurrent probes
  clock.advance(1000);
  assert.equal(cb.getState(), 'HALF_OPEN');

  const p1 = deferred();
  const p2 = deferred();
  const r1 = cb.execute(() => p1.promise);
  const r2 = cb.execute(() => p2.promise);

  // 3rd concurrent probe must be rejected with CircuitOpenError (stampede protection)
  await assert.rejects(() => cb.execute(async () => 'stampede'), CircuitOpenError);

  // First probe fails -> immediately re-opens circuit
  p1.reject(new Error('probe1 failed'));
  await assert.rejects(r1, /probe1 failed/);
  assert.equal(cb.getState(), 'OPEN');

  // Stale second probe from previous HALF_OPEN epoch resolving later must NOT close the newly re-opened circuit!
  p2.resolve('late probe2 ok');
  assert.equal(await r2, 'late probe2 ok');
  assert.equal(cb.getState(), 'OPEN');

  // Wait resetTimeoutMs again, probe succeeds -> CLOSED
  clock.advance(1000);
  assert.equal(cb.getState(), 'HALF_OPEN');
  assert.equal(await cb.execute(async () => 'recovered'), 'recovered');
  assert.equal(cb.getState(), 'CLOSED');
});

test('CircuitBreaker: epoch isolation prevents slow failure from earlier epoch from corrupting reset/closed circuit', async () => {
  const clock = makeClock(0);
  const cb = new CircuitBreaker({
    failureThreshold: 1,
    resetTimeoutMs: 100,
    halfOpenMaxCalls: 1,
    nowMs: clock.nowMs,
  });

  // Start slow call A in epoch 0 (CLOSED)
  const slowA = deferred();
  const resA = cb.execute(() => slowA.promise);

  // Call B fails fast in epoch 0 -> trips circuit to OPEN (epoch 1)
  await assert.rejects(() => cb.execute(async () => { throw new Error('fast fail'); }), /fast fail/);
  assert.equal(cb.getState(), 'OPEN');

  // Advance past resetTimeoutMs -> HALF_OPEN (epoch 2), probe succeeds -> CLOSED (epoch 3)
  clock.advance(100);
  assert.equal(await cb.execute(async () => 'healed'), 'healed');
  assert.equal(cb.getState(), 'CLOSED');

  // Now slow call A from epoch 0 finally fails!
  slowA.reject(new Error('stale slow failure'));
  await assert.rejects(resA, /stale slow failure/);

  // Circuit MUST remain CLOSED (threshold is 1, so any non-isolated failure would have tripped it!)
  assert.equal(cb.getState(), 'CLOSED');
  assert.equal(await cb.execute(async () => 'still healthy'), 'still healthy');
});

// ============================================================================
// IdempotentExecutor
// ============================================================================

test('IdempotentExecutor: validates options, inputs, and clock errors', async () => {
  assert.throws(() => new IdempotentExecutor());
  assert.throws(() => new IdempotentExecutor({ ttlMs: -1 }));
  assert.throws(() => new IdempotentExecutor({ ttlMs: NaN }));
  assert.throws(() => new IdempotentExecutor({ ttlMs: Infinity }));
  assert.throws(() => new IdempotentExecutor({ ttlMs: 100, maxEntries: 0 }));
  assert.throws(() => new IdempotentExecutor({ ttlMs: 100, maxEntries: 1.5 }));
  assert.throws(() => new IdempotentExecutor({ ttlMs: 100, nowMs: 'bad' }));

  const clock = makeClock(0);
  const exec = new IdempotentExecutor({ ttlMs: 100, nowMs: clock.nowMs });

  await assert.rejects(() => exec.run('', async () => 1), TypeError);
  await assert.rejects(() => exec.run('k', 'not fn'), TypeError);

  clock.set(10);
  assert.equal(await exec.run('k1', async () => 'v1'), 'v1');
  clock.set(5);
  await assert.rejects(() => exec.run('k1', async () => 'v2'));
  clock.set(NaN);
  await assert.rejects(() => exec.run('k1', async () => 'v2'));
});

test('IdempotentExecutor: coalesces concurrent calls onto same Promise, caches up to ttlMs, and supports ttlMs=0', async () => {
  const clock = makeClock(0);
  const exec = new IdempotentExecutor({ ttlMs: 100, nowMs: clock.nowMs });

  let calls = 0;
  const gate = deferred();
  const fn = () => {
    calls += 1;
    return gate.promise;
  };

  const p1 = exec.run('op-1', fn);
  const p2 = exec.run('op-1', fn);
  assert.equal(p1, p2);
  assert.equal(calls, 1);

  clock.advance(50);
  gate.resolve({ ok: 42 });
  const [r1, r2] = await Promise.all([p1, p2]);
  assert.deepEqual(r1, { ok: 42 });
  assert.deepEqual(r2, { ok: 42 });

  // Within TTL (resolved at t=50, expires at t=150)
  clock.set(149);
  assert.deepEqual(await exec.run('op-1', fn), { ok: 42 });
  assert.equal(calls, 1);

  // At TTL boundary (t=150) -> expired, re-executes
  clock.set(150);
  const res3 = await exec.run('op-1', async () => {
    calls += 1;
    return { ok: 99 };
  });
  assert.deepEqual(res3, { ok: 99 });
  assert.equal(calls, 2);

  // ttlMs = 0: coalesces in-flight, does NOT cache after completion
  let zeroCalls = 0;
  const zExec = new IdempotentExecutor({ ttlMs: 0, nowMs: clock.nowMs });
  const zGate = deferred();
  const zp1 = zExec.run('z', () => { zeroCalls += 1; return zGate.promise; });
  const zp2 = zExec.run('z', () => { zeroCalls += 1; return zGate.promise; });
  assert.equal(zp1, zp2);
  zGate.resolve('done');
  assert.deepEqual(await Promise.all([zp1, zp2]), ['done', 'done']);
  assert.equal(zeroCalls, 1);

  await zExec.run('z', async () => { zeroCalls += 1; return 'again'; });
  assert.equal(zeroCalls, 2);
});

test('IdempotentExecutor: rejection non-poisoning (async reject and sync throw)', async () => {
  const clock = makeClock(0);
  const exec = new IdempotentExecutor({ ttlMs: 1000, nowMs: clock.nowMs });

  let attempts = 0;
  const gate = deferred();
  const p1 = exec.run('retry-key', () => {
    attempts += 1;
    return gate.promise;
  });
  const p2 = exec.run('retry-key', () => {
    attempts += 1;
    return gate.promise;
  });
  assert.equal(attempts, 1);

  gate.reject(new Error('transient'));
  await assert.rejects(p1, /transient/);
  await assert.rejects(p2, /transient/);

  // Subsequent retry must re-execute cleanly
  const ok = await exec.run('retry-key', async () => {
    attempts += 1;
    return 'success';
  });
  assert.equal(ok, 'success');
  assert.equal(attempts, 2);

  // Synchronous throw also cleans up
  await assert.rejects(
    exec.run('sync-throw', () => {
      throw new Error('sync boom');
    }),
    /sync boom/,
  );
  assert.equal(await exec.run('sync-throw', async () => 'recovered'), 'recovered');
});

test('IdempotentExecutor: evicts expired entries before valid ones and preserves active in-flight work at maxEntries', async () => {
  const clock = makeClock(0);
  const exec = new IdempotentExecutor({ ttlMs: 100, maxEntries: 2, nowMs: clock.nowMs });

  let callsA = 0;
  let callsB = 0;
  let callsC = 0;

  // Populate A at t=0 (expires t=100), B at t=50 (expires t=150)
  await exec.run('A', async () => { callsA += 1; return 'a1'; });
  clock.set(50);
  await exec.run('B', async () => { callsB += 1; return 'b1'; });

  // At t=120: A is expired, B is still valid. Adding C must evict expired A, NOT valid B.
  clock.set(120);
  await exec.run('C', async () => { callsC += 1; return 'c1'; });
  assert.equal(await exec.run('B', async () => { callsB += 1; return 'b2'; }), 'b1');
  assert.equal(callsB, 1);

  // Now B (exp 150) and C (exp 220) are cached.
  // Start two concurrent in-flight keys D and E while at maxEntries=2:
  const dGate = deferred();
  const eGate = deferred();
  const d1 = exec.run('D', () => dGate.promise);
  const e1 = exec.run('E', () => eGate.promise);

  // Start a 3rd active in-flight key F while D and E are BOTH in-flight!
  // Must preserve D and E coalescing AND not refuse F!
  const fGate = deferred();
  let callsF = 0;
  const f1 = exec.run('F', () => { callsF += 1; return fGate.promise; });

  // Verify D and E still coalesce while in-flight
  assert.equal(exec.run('D', () => { throw new Error('should coalesce D'); }), d1);
  assert.equal(exec.run('E', () => { throw new Error('should coalesce E'); }), e1);

  dGate.resolve('d-val');
  eGate.resolve('e-val');
  fGate.resolve('f-val');
  assert.deepEqual(await Promise.all([d1, e1, f1]), ['d-val', 'e-val', 'f-val']);
  assert.equal(callsF, 1);

  // Completed cache size must be bounded to maxEntries=2 (oldest D evicted, E and F kept)
  let dReloaded = 0;
  let eReloaded = 0;
  let fReloaded = 0;
  assert.equal(await exec.run('E', async () => { eReloaded += 1; return 'e2'; }), 'e-val');
  assert.equal(await exec.run('F', async () => { fReloaded += 1; return 'f2'; }), 'f-val');
  assert.equal(eReloaded, 0);
  assert.equal(fReloaded, 0);
  assert.equal(await exec.run('D', async () => { dReloaded += 1; return 'd2'; }), 'd2');
  assert.equal(dReloaded, 1);
});

test('Defaults: default nowMs, default bounds, CircuitOpenError metadata, and prototype-safe keys', async () => {
  const limiter = new TokenBucketLimiter({ capacity: 2, refillRatePerSec: 10 });
  assert.equal(limiter.consume('__proto__').allowed, true);
  assert.equal(limiter.consume('constructor').allowed, true);

  const cb = new CircuitBreaker({ failureThreshold: 1, resetTimeoutMs: 5000 });
  assert.equal(cb.getState(), 'CLOSED');
  await assert.rejects(() => cb.execute(async () => { throw new Error('boom'); }), /boom/);
  await assert.rejects(
    () => cb.execute(async () => 'x'),
    (err) => err instanceof CircuitOpenError && err instanceof Error && err.name === 'CircuitOpenError',
  );

  const exec = new IdempotentExecutor({ ttlMs: 1000 });
  assert.equal(await exec.run('toString', async () => 'safe'), 'safe');
  assert.equal(await exec.run('toString', async () => 'other'), 'safe');
});
