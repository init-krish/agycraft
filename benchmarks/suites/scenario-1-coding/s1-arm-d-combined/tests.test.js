import test from 'node:test';
import assert from 'node:assert/strict';
import {
  TokenBucketLimiter,
  CircuitBreaker,
  CircuitOpenError,
  IdempotentExecutor,
} from './rateLimiter.js';

function createClock(initial = 1000) {
  let now = initial;
  return {
    nowMs: () => now,
    advance(ms) {
      now += ms;
    },
    set(ms) {
      now = ms;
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
// TokenBucketLimiter Tests
// ============================================================================

test('TokenBucketLimiter: rejects invalid constructor options', () => {
  assert.throws(() => new TokenBucketLimiter());
  assert.throws(() => new TokenBucketLimiter(null));
  assert.throws(() => new TokenBucketLimiter({ capacity: 0, refillRatePerSec: 1 }));
  assert.throws(() => new TokenBucketLimiter({ capacity: -5, refillRatePerSec: 1 }));
  assert.throws(() => new TokenBucketLimiter({ capacity: NaN, refillRatePerSec: 1 }));
  assert.throws(() => new TokenBucketLimiter({ capacity: Infinity, refillRatePerSec: 1 }));
  assert.throws(() => new TokenBucketLimiter({ capacity: 5, refillRatePerSec: 0 }));
  assert.throws(() => new TokenBucketLimiter({ capacity: 5, refillRatePerSec: -1 }));
  assert.throws(() => new TokenBucketLimiter({ capacity: 5, refillRatePerSec: Infinity }));
  assert.throws(() => new TokenBucketLimiter({ capacity: 5, refillRatePerSec: 1, maxKeys: 0 }));
  assert.throws(() => new TokenBucketLimiter({ capacity: 5, refillRatePerSec: 1, maxKeys: -1 }));
  assert.throws(() => new TokenBucketLimiter({ capacity: 5, refillRatePerSec: 1, maxKeys: 1.5 }));
  assert.throws(() => new TokenBucketLimiter({ capacity: 5, refillRatePerSec: 1, maxKeys: Infinity }));
  assert.throws(() => new TokenBucketLimiter({ capacity: 5, refillRatePerSec: 1, nowMs: 'bad' }));
});

test('TokenBucketLimiter: rejects invalid keys, costs, and clock anomalies', () => {
  let current = 100;
  const limiter = new TokenBucketLimiter({
    capacity: 5,
    refillRatePerSec: 1,
    nowMs: () => current,
  });

  assert.throws(() => limiter.consume('', 1));
  assert.throws(() => limiter.consume(null, 1));
  assert.throws(() => limiter.consume(undefined, 1));
  assert.throws(() => limiter.consume('u1', 0));
  assert.throws(() => limiter.consume('u1', -1));
  assert.throws(() => limiter.consume('u1', 1.5));
  assert.throws(() => limiter.consume('u1', NaN));
  assert.throws(() => limiter.consume('u1', 6));

  assert.equal(limiter.consume('u1', 2).allowed, true);

  // Clock regression must throw and not corrupt lastNowMs
  current = 90;
  assert.throws(() => limiter.consume('u1', 1));

  // Clock NaN / Infinity must throw and not corrupt lastNowMs
  current = NaN;
  assert.throws(() => limiter.consume('u1', 1));
  current = Infinity;
  assert.throws(() => limiter.consume('u1', 1));

  // Recovering to valid monotonic time >= 100 works cleanly
  current = 1100;
  const res = limiter.consume('u1', 1);
  assert.equal(res.allowed, true);
  assert.equal(res.remaining, 3); // 5 - 2 + 1 - 1 = 3
});

test('TokenBucketLimiter: burst, continuous fractional refill, non-mutation on deny, and retryAfterMs recovery', () => {
  const clock = createClock(0);
  const limiter = new TokenBucketLimiter({
    capacity: 3,
    refillRatePerSec: 2, // 1 token per 500ms
    nowMs: clock.nowMs,
  });

  // Burst up to capacity
  assert.deepEqual(limiter.consume('k1'), { allowed: true, remaining: 2, retryAfterMs: 0 });
  assert.deepEqual(limiter.consume('k1'), { allowed: true, remaining: 1, retryAfterMs: 0 });
  assert.deepEqual(limiter.consume('k1'), { allowed: true, remaining: 0, retryAfterMs: 0 });

  // Denied at t=0
  const d0 = limiter.consume('k1');
  assert.equal(d0.allowed, false);
  assert.equal(d0.remaining, 0);
  assert.equal(d0.retryAfterMs, 500);

  // Advance 250ms -> fractional 0.5 tokens, cost 1 still denied, state must NOT mutate
  clock.advance(250);
  const d1 = limiter.consume('k1');
  assert.equal(d1.allowed, false);
  assert.equal(d1.remaining, 0.5);
  assert.equal(d1.retryAfterMs, 250);

  // Advance by retryAfterMs -> allowed
  clock.advance(d1.retryAfterMs);
  const ok = limiter.consume('k1');
  assert.equal(ok.allowed, true);
  assert.equal(ok.remaining, 0);
  assert.equal(ok.retryAfterMs, 0);

  // Refill caps at capacity
  clock.advance(60_000);
  const capped = limiter.consume('k1', 3);
  assert.deepEqual(capped, { allowed: true, remaining: 0, retryAfterMs: 0 });
});

test('TokenBucketLimiter: retryAfterMs works cleanly even with repeating decimals (rate=3)', () => {
  const clock = createClock(0);
  const limiter = new TokenBucketLimiter({
    capacity: 1,
    refillRatePerSec: 3,
    nowMs: clock.nowMs,
  });

  assert.equal(limiter.consume('k').allowed, true);
  const denied = limiter.consume('k');
  assert.equal(denied.allowed, false);
  assert.ok(denied.retryAfterMs > 0);

  clock.advance(denied.retryAfterMs);
  const retried = limiter.consume('k');
  assert.equal(retried.allowed, true);
});

test('TokenBucketLimiter: enforces maxKeys bound by evicting stalest/LRU entries', () => {
  const clock = createClock(0);
  const limiter = new TokenBucketLimiter({
    capacity: 2,
    refillRatePerSec: 1,
    maxKeys: 2,
    nowMs: clock.nowMs,
  });

  // Drain a and b
  assert.equal(limiter.consume('a', 2).allowed, true);
  clock.advance(10);
  assert.equal(limiter.consume('b', 2).allowed, true);

  // Touch 'a' at t=20 so 'b' becomes stalest/LRU
  clock.advance(10);
  assert.equal(limiter.consume('a', 1).allowed, false); // wait: denied does NOT mutate state!
  // Let's advance enough for 'a' to allow 1 token so 'a' is legitimately updated
  clock.advance(1000);
  assert.equal(limiter.consume('a', 1).allowed, true); // 'a' refreshed at t=1020

  // Insert 'c': must evict 'b' (stalest), keep 'a'
  clock.advance(10);
  assert.equal(limiter.consume('c', 2).allowed, true);

  // 'a' still had 0 tokens at t=1020, +0.01 at t=1030 => cost 2 denied!
  assert.equal(limiter.consume('a', 2).allowed, false);

  // 'b' was evicted, so touching 'b' creates a fresh full bucket (cost 2 allowed!)
  assert.equal(limiter.consume('b', 2).allowed, true);
});

test('TokenBucketLimiter: uses performance.now() by default', () => {
  const limiter = new TokenBucketLimiter({ capacity: 1, refillRatePerSec: 10 });
  assert.equal(limiter.consume('default-clock').allowed, true);
  assert.equal(limiter.consume('default-clock').allowed, false);
});

// ============================================================================
// CircuitBreaker Tests
// ============================================================================

test('CircuitBreaker: rejects invalid constructor options and non-function execute', async () => {
  assert.throws(() => new CircuitBreaker());
  assert.throws(() => new CircuitBreaker({ failureThreshold: 0, resetTimeoutMs: 100 }));
  assert.throws(() => new CircuitBreaker({ failureThreshold: 1.5, resetTimeoutMs: 100 }));
  assert.throws(() => new CircuitBreaker({ failureThreshold: 2, resetTimeoutMs: 0 }));
  assert.throws(() => new CircuitBreaker({ failureThreshold: 2, resetTimeoutMs: -10 }));
  assert.throws(() => new CircuitBreaker({ failureThreshold: 2, resetTimeoutMs: NaN }));
  assert.throws(() => new CircuitBreaker({ failureThreshold: 2, resetTimeoutMs: 100, halfOpenMaxCalls: 0 }));
  assert.throws(() => new CircuitBreaker({ failureThreshold: 2, resetTimeoutMs: 100, halfOpenMaxCalls: 1.2 }));
  assert.throws(() => new CircuitBreaker({ failureThreshold: 2, resetTimeoutMs: 100, nowMs: 123 }));

  const breaker = new CircuitBreaker({ failureThreshold: 1, resetTimeoutMs: 100 });
  await assert.rejects(() => breaker.execute('not-a-fn'), TypeError);
  assert.equal(breaker.getState(), 'CLOSED');
});

test('CircuitBreaker: rejects clock errors (NaN / regression)', async () => {
  let now = 500;
  const breaker = new CircuitBreaker({
    failureThreshold: 2,
    resetTimeoutMs: 100,
    nowMs: () => now,
  });
  assert.equal(breaker.getState(), 'CLOSED');

  now = 400;
  assert.throws(() => breaker.getState());
  await assert.rejects(() => breaker.execute(async () => 1));

  now = NaN;
  assert.throws(() => breaker.getState());
});

test('CircuitBreaker: full 3-state machine CLOSED -> OPEN -> HALF_OPEN -> OPEN -> HALF_OPEN -> CLOSED', async () => {
  const clock = createClock(1000);
  const breaker = new CircuitBreaker({
    failureThreshold: 2,
    resetTimeoutMs: 500,
    nowMs: clock.nowMs,
  });

  assert.equal(breaker.getState(), 'CLOSED');

  // Fail once, then succeed -> consecutive failure count resets
  await assert.rejects(() => breaker.execute(async () => { throw new Error('f1'); }), /f1/);
  assert.equal(breaker.getState(), 'CLOSED');
  assert.equal(await breaker.execute(async () => 'ok'), 'ok');
  assert.equal(breaker.getState(), 'CLOSED');

  // 2 consecutive failures trip to OPEN
  await assert.rejects(() => breaker.execute(async () => { throw new Error('f2'); }));
  assert.equal(breaker.getState(), 'CLOSED');
  await assert.rejects(() => breaker.execute(async () => { throw new Error('f3'); }));
  assert.equal(breaker.getState(), 'OPEN');

  // While OPEN before resetTimeoutMs, execute rejects with CircuitOpenError and does not run fn
  let invoked = false;
  clock.advance(499);
  assert.equal(breaker.getState(), 'OPEN');
  await assert.rejects(
    () => breaker.execute(async () => { invoked = true; return 'x'; }),
    (err) => err instanceof CircuitOpenError && err.name === 'CircuitOpenError'
  );
  assert.equal(invoked, false);

  // At resetTimeoutMs, transitions to HALF_OPEN
  clock.advance(1);
  assert.equal(breaker.getState(), 'HALF_OPEN');

  // Failed probe re-opens circuit
  await assert.rejects(() => breaker.execute(async () => { throw new Error('probe-fail'); }));
  assert.equal(breaker.getState(), 'OPEN');

  // Wait resetTimeoutMs again -> HALF_OPEN -> successful probe closes circuit
  clock.advance(500);
  assert.equal(breaker.getState(), 'HALF_OPEN');
  assert.equal(await breaker.execute(async () => 'recovered'), 'recovered');
  assert.equal(breaker.getState(), 'CLOSED');
});

test('CircuitBreaker: prevents probe stampede in HALF_OPEN beyond halfOpenMaxCalls', async () => {
  const clock = createClock(0);
  const breaker = new CircuitBreaker({
    failureThreshold: 1,
    resetTimeoutMs: 100,
    halfOpenMaxCalls: 2,
    nowMs: clock.nowMs,
  });

  // Trip to OPEN
  await assert.rejects(() => breaker.execute(async () => { throw new Error('boom'); }));
  assert.equal(breaker.getState(), 'OPEN');

  clock.advance(100);
  assert.equal(breaker.getState(), 'HALF_OPEN');

  const probe1 = deferred();
  const probe2 = deferred();
  let thirdCalled = false;

  const p1 = breaker.execute(() => probe1.promise);
  const p2 = breaker.execute(() => probe2.promise);

  // 3rd concurrent probe must fail fast with CircuitOpenError
  await assert.rejects(
    () => breaker.execute(async () => { thirdCalled = true; return 'nope'; }),
    CircuitOpenError
  );
  assert.equal(thirdCalled, false);

  probe1.resolve('p1-ok');
  assert.equal(await p1, 'p1-ok');
  assert.equal(breaker.getState(), 'CLOSED');

  probe2.resolve('p2-ok');
  assert.equal(await p2, 'p2-ok');
  assert.equal(breaker.getState(), 'CLOSED');
});

test('CircuitBreaker: stale epoch slow failure cannot re-trip or corrupt newly closed circuit', async () => {
  const clock = createClock(0);
  const breaker = new CircuitBreaker({
    failureThreshold: 1,
    resetTimeoutMs: 100,
    halfOpenMaxCalls: 2,
    nowMs: clock.nowMs,
  });

  // Slow call started in CLOSED (epoch 0)
  const slowClosed = deferred();
  const pSlowClosed = breaker.execute(() => slowClosed.promise);

  // Another call in epoch 0 fails -> OPEN (epoch 1)
  await assert.rejects(() => breaker.execute(async () => { throw new Error('trip'); }));
  assert.equal(breaker.getState(), 'OPEN');

  // Wait resetTimeoutMs -> HALF_OPEN (epoch 2), start slow probe AND winning probe
  clock.advance(100);
  const slowProbe = deferred();
  const pSlowProbe = breaker.execute(() => slowProbe.promise);
  const pWinProbe = breaker.execute(async () => 'healed');
  assert.equal(await pWinProbe, 'healed');
  assert.equal(breaker.getState(), 'CLOSED');

  // Now BOTH stale slow calls reject! Neither should trip the newly CLOSED circuit!
  slowClosed.reject(new Error('stale closed fail'));
  slowProbe.reject(new Error('stale probe fail'));

  await assert.rejects(() => pSlowClosed, /stale closed fail/);
  await assert.rejects(() => pSlowProbe, /stale probe fail/);

  assert.equal(breaker.getState(), 'CLOSED');
  // Next real call should still be admitted cleanly
  assert.equal(await breaker.execute(async () => 'still-closed'), 'still-closed');
});

// ============================================================================
// IdempotentExecutor Tests
// ============================================================================

test('IdempotentExecutor: rejects invalid options, inputs, and clock errors', async () => {
  assert.throws(() => new IdempotentExecutor());
  assert.throws(() => new IdempotentExecutor({ ttlMs: 0 }));
  assert.throws(() => new IdempotentExecutor({ ttlMs: -10 }));
  assert.throws(() => new IdempotentExecutor({ ttlMs: NaN }));
  assert.throws(() => new IdempotentExecutor({ ttlMs: 100, maxEntries: 0 }));
  assert.throws(() => new IdempotentExecutor({ ttlMs: 100, maxEntries: 1.5 }));
  assert.throws(() => new IdempotentExecutor({ ttlMs: 100, nowMs: 'bad' }));

  let now = 100;
  const exec = new IdempotentExecutor({ ttlMs: 500, nowMs: () => now });
  await assert.rejects(() => exec.run('', async () => 1), TypeError);
  await assert.rejects(() => exec.run(null, async () => 1), TypeError);
  await assert.rejects(() => exec.run(NaN, async () => 1), TypeError);
  await assert.rejects(() => exec.run('k', 'not-fn'), TypeError);

  assert.equal(await exec.run('init', async () => 'ok'), 'ok');

  now = 50; // regression
  await assert.rejects(() => exec.run('k', async () => 1), RangeError);
  now = NaN;
  await assert.rejects(() => exec.run('k', async () => 1), RangeError);
  now = 100;
  assert.equal(await exec.run('k2', async () => 'recovered'), 'recovered');
});

test('IdempotentExecutor: coalesces concurrent identical calls onto same Promise', async () => {
  const clock = createClock(0);
  const exec = new IdempotentExecutor({ ttlMs: 1000, nowMs: clock.nowMs });

  const gate = deferred();
  let calls = 0;
  const fn = async () => {
    calls += 1;
    return gate.promise;
  };

  const p1 = exec.run('order-1', fn);
  const p2 = exec.run('order-1', fn);
  const p3 = exec.run('order-1', async () => 'should-not-run');

  assert.equal(calls, 1);
  assert.strictEqual(p1, p2);
  assert.strictEqual(p2, p3);

  gate.resolve({ id: 'order-1', total: 42 });
  const results = await Promise.all([p1, p2, p3]);
  assert.deepEqual(results, [
    { id: 'order-1', total: 42 },
    { id: 'order-1', total: 42 },
    { id: 'order-1', total: 42 },
  ]);
  assert.equal(calls, 1);
});

test('IdempotentExecutor: caches resolved successes up to ttlMs from completion, then re-executes', async () => {
  const clock = createClock(0);
  const exec = new IdempotentExecutor({ ttlMs: 100, nowMs: clock.nowMs });

  const gate = deferred();
  let calls = 0;
  const p1 = exec.run('k1', async () => {
    calls += 1;
    return gate.promise;
  });

  // In-flight takes 250ms (> ttlMs), resolves at t=250
  clock.advance(250);
  gate.resolve('v1');
  assert.equal(await p1, 'v1');

  // At t=349 (99ms after completion at 250), still cached!
  clock.advance(99);
  assert.equal(await exec.run('k1', async () => { calls += 1; return 'v2'; }), 'v1');
  assert.equal(calls, 1);

  // At t=350 (100ms after completion), expired -> re-executes!
  clock.advance(1);
  assert.equal(await exec.run('k1', async () => { calls += 1; return 'v2'; }), 'v2');
  assert.equal(calls, 2);
});

test('IdempotentExecutor: does NOT poison retries when asyncFn rejects or throws synchronously', async () => {
  const clock = createClock(0);
  const exec = new IdempotentExecutor({ ttlMs: 1000, nowMs: clock.nowMs });

  const gate = deferred();
  const p1 = exec.run('pay-1', () => gate.promise);
  const p2 = exec.run('pay-1', () => gate.promise);
  assert.strictEqual(p1, p2);

  gate.reject(new Error('gateway timeout'));

  // Immediate retry inside catch handler must succeed cleanly
  let retriedResult;
  await assert.rejects(
    p1.catch(async (err) => {
      retriedResult = await exec.run('pay-1', async () => 'paid-on-retry');
      throw err;
    }),
    /gateway timeout/
  );
  await assert.rejects(p2, /gateway timeout/);
  assert.equal(retriedResult, 'paid-on-retry');

  // Synchronous throw inside asyncFn must also not poison key
  await assert.rejects(
    () => exec.run('sync-err', () => { throw new Error('sync boom'); }),
    /sync boom/
  );
  assert.equal(await exec.run('sync-err', async () => 'recovered'), 'recovered');
});

test('IdempotentExecutor: evicts expired keys before evicting/rejecting at maxEntries', async () => {
  const clock = createClock(0);
  const exec = new IdempotentExecutor({
    ttlMs: 100,
    maxEntries: 2,
    nowMs: clock.nowMs,
  });

  await exec.run('k1', async () => 'v1'); // completes at t=0, expires at 100
  clock.advance(50);
  await exec.run('k2', async () => 'v2'); // completes at t=50, expires at 150

  // Advance to t=110: k1 is expired, k2 is valid. Adding k3 must evict k1 (expired), NOT k2!
  clock.advance(60);
  assert.equal(await exec.run('k3', async () => 'v3'), 'v3');

  let k2Reexecuted = false;
  assert.equal(
    await exec.run('k2', async () => {
      k2Reexecuted = true;
      return 'v2-new';
    }),
    'v2'
  );
  assert.equal(k2Reexecuted, false);

  // If maxEntries are all occupied by active in-flight calls, new key rejects without breaking in-flight coalescing
  const g1 = deferred();
  const g2 = deferred();
  const execBusy = new IdempotentExecutor({ ttlMs: 1000, maxEntries: 2, nowMs: clock.nowMs });
  const in1 = execBusy.run('busy1', () => g1.promise);
  const in2 = execBusy.run('busy2', () => g2.promise);

  // Coalescing on existing busy1 still works even at maxEntries!
  assert.strictEqual(execBusy.run('busy1', () => g1.promise), in1);
  // New key rejects cleanly
  await assert.rejects(() => execBusy.run('busy3', async () => 'x'), RangeError);

  g1.resolve('done1');
  g2.resolve('done2');
  assert.deepEqual(await Promise.all([in1, in2]), ['done1', 'done2']);
});

test('CircuitBreaker: slow probe exceeding resetTimeoutMs blocks stampede and stale half-open failure does not corrupt later epoch', async () => {
  const clock = createClock(0);
  const breaker = new CircuitBreaker({
    failureThreshold: 1,
    resetTimeoutMs: 100,
    halfOpenMaxCalls: 2,
    nowMs: clock.nowMs,
  });

  await assert.rejects(() => breaker.execute(async () => { throw new Error('trip'); }));
  clock.advance(100);
  assert.equal(breaker.getState(), 'HALF_OPEN');

  const slowProbe = deferred();
  const fastFailProbe = deferred();

  const pSlow = breaker.execute(() => slowProbe.promise);
  const pFastFail = breaker.execute(() => fastFailProbe.promise);

  // Advance well past resetTimeoutMs while probes are still in flight -> still HALF_OPEN & full
  clock.advance(500);
  assert.equal(breaker.getState(), 'HALF_OPEN');
  await assert.rejects(() => breaker.execute(async () => 'x'), CircuitOpenError);

  // fastFailProbe fails -> transitions to OPEN at t=600 (new epoch)
  fastFailProbe.reject(new Error('probe-1-fail'));
  await assert.rejects(() => pFastFail, /probe-1-fail/);
  assert.equal(breaker.getState(), 'OPEN');

  // Advance 100ms to t=700 -> enters new HALF_OPEN epoch (halfOpenInFlight must be 0)
  clock.advance(100);
  assert.equal(breaker.getState(), 'HALF_OPEN');

  // Now old slowProbe from previous HALF_OPEN epoch finally rejects: must NOT open new HALF_OPEN epoch
  slowProbe.reject(new Error('old-half-open-fail'));
  await assert.rejects(() => pSlow, /old-half-open-fail/);
  assert.equal(breaker.getState(), 'HALF_OPEN');

  // And all 2 slots in the new HALF_OPEN epoch are available & healthy probe closes circuit
  assert.equal(await breaker.execute(async () => 'ok'), 'ok');
  assert.equal(breaker.getState(), 'CLOSED');
});

test('CircuitBreaker: synchronous throw in fn is rejected as Promise and counted as failure', async () => {
  const clock = createClock(0);
  const breaker = new CircuitBreaker({
    failureThreshold: 1,
    resetTimeoutMs: 100,
    nowMs: clock.nowMs,
  });

  await assert.rejects(
    () => breaker.execute(() => { throw new Error('sync-boom'); }),
    /sync-boom/
  );
  assert.equal(breaker.getState(), 'OPEN');
});

test('IdempotentExecutor: caches falsy resolved values, refreshes LRU on hit, and survives ttlMs mid-flight', async () => {
  const clock = createClock(0);
  const exec = new IdempotentExecutor({
    ttlMs: 100,
    maxEntries: 2,
    nowMs: clock.nowMs,
  });

  let falsyCalls = 0;
  for (const val of [undefined, null, 0, false, '']) {
    const key = `falsy-${String(val)}`;
    const first = await exec.run(key, async () => {
      falsyCalls += 1;
      return val;
    });
    const second = await exec.run(key, async () => {
      falsyCalls += 1;
      return 'should-not-overwrite';
    });
    assert.strictEqual(first, val);
    assert.strictEqual(second, val);
  }
  assert.equal(falsyCalls, 5);

  // Reset into clean instance for LRU & mid-flight TTL checks
  const lruExec = new IdempotentExecutor({ ttlMs: 1000, maxEntries: 2, nowMs: clock.nowMs });
  await lruExec.run('a', async () => 'A');
  clock.advance(10);
  await lruExec.run('b', async () => 'B');
  clock.advance(10);
  // Access 'a' -> refreshes 'a' LRU recency so 'b' is oldest
  assert.equal(await lruExec.run('a', async () => 'A2'), 'A');
  clock.advance(10);
  // Insert 'c' -> must evict 'b', keep 'a'
  await lruExec.run('c', async () => 'C');
  let aCalled = false;
  let bCalled = false;
  assert.equal(await lruExec.run('a', async () => { aCalled = true; return 'A3'; }), 'A');
  assert.equal(await lruExec.run('b', async () => { bCalled = true; return 'B2'; }), 'B2');
  assert.equal(aCalled, false);
  assert.equal(bCalled, true);

  // Mid-flight coalescing when ttlMs elapses while in flight
  const midExec = new IdempotentExecutor({ ttlMs: 50, maxEntries: 1, nowMs: clock.nowMs });
  const gate = deferred();
  const p1 = midExec.run('long', () => gate.promise);
  clock.advance(200); // > ttlMs while still in-flight!
  const p2 = midExec.run('long', async () => 'other');
  assert.strictEqual(p1, p2);
  gate.resolve('long-result');
  assert.deepEqual(await Promise.all([p1, p2]), ['long-result', 'long-result']);
});

test('IdempotentExecutor: evicts fulfilled entry before in-flight entry and cleans up on settlement clock error', async () => {
  let now = 0;
  const exec = new IdempotentExecutor({
    ttlMs: 1000,
    maxEntries: 2,
    nowMs: () => now,
  });

  // 1 in-flight + 1 fulfilled -> adding 3rd evicts fulfilled, preserves in-flight coalescing
  const g1 = deferred();
  const pInFlight = exec.run('in-flight', () => g1.promise);
  await exec.run('done', async () => 'cached');
  await exec.run('third', async () => 'ok');

  assert.strictEqual(exec.run('in-flight', async () => 'dup'), pInFlight);
  g1.resolve('finished');
  assert.equal(await pInFlight, 'finished');

  // Clock error on settlement must clean up entry and allow retry once clock recovers
  const gBad = deferred();
  const pBad = exec.run('bad-clock', () => gBad.promise);
  now = -10; // regression during settlement!
  gBad.resolve('value');
  await assert.rejects(() => pBad, RangeError);

  now = 10;
  assert.equal(await exec.run('bad-clock', async () => 'clean-retry'), 'clean-retry');
});
