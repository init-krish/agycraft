import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import {
  TokenBucketLimiter,
  CircuitBreaker,
  CircuitOpenError,
  IdempotentExecutor,
} from './rateLimiter.js';

function createClock(initial = 0) {
  let now = initial;
  const fn = () => now;
  fn.advance = (ms) => {
    now += ms;
    return now;
  };
  fn.set = (ms) => {
    now = ms;
    return now;
  };
  return fn;
}

function deferred() {
  let resolve;
  let reject;
  const promise = new Promise((res, rej) => {
    resolve = res;
    reject = rej;
  });
  return { promise, resolve, reject };
}

describe('TokenBucketLimiter', () => {
  it('validates constructor options strictly', () => {
    assert.throws(() => new TokenBucketLimiter(), TypeError);
    assert.throws(() => new TokenBucketLimiter({ capacity: 0, refillRatePerSec: 1 }), RangeError);
    assert.throws(() => new TokenBucketLimiter({ capacity: -5, refillRatePerSec: 1 }), RangeError);
    assert.throws(() => new TokenBucketLimiter({ capacity: NaN, refillRatePerSec: 1 }), RangeError);
    assert.throws(() => new TokenBucketLimiter({ capacity: Infinity, refillRatePerSec: 1 }), RangeError);
    assert.throws(() => new TokenBucketLimiter({ capacity: 5, refillRatePerSec: 0 }), RangeError);
    assert.throws(() => new TokenBucketLimiter({ capacity: 5, refillRatePerSec: -2 }), RangeError);
    assert.throws(() => new TokenBucketLimiter({ capacity: 5, refillRatePerSec: Infinity }), RangeError);
    assert.throws(() => new TokenBucketLimiter({ capacity: 5, refillRatePerSec: 1, maxKeys: 0 }), RangeError);
    assert.throws(() => new TokenBucketLimiter({ capacity: 5, refillRatePerSec: 1, maxKeys: -1 }), RangeError);
    assert.throws(() => new TokenBucketLimiter({ capacity: 5, refillRatePerSec: 1, maxKeys: 1.5 }), RangeError);
    assert.throws(() => new TokenBucketLimiter({ capacity: 5, refillRatePerSec: 1, maxKeys: Infinity }), RangeError);
    assert.throws(() => new TokenBucketLimiter({ capacity: 5, refillRatePerSec: 1, nowMs: 'bad' }), TypeError);
  });

  it('validates key, cost, and clock monotonicity/validity without mutating state', () => {
    const clock = createClock(100);
    const limiter = new TokenBucketLimiter({ capacity: 5, refillRatePerSec: 10, nowMs: clock });

    assert.throws(() => limiter.consume('', 1), TypeError);
    assert.throws(() => limiter.consume(null, 1), TypeError);
    assert.throws(() => limiter.consume('u1', 0), RangeError);
    assert.throws(() => limiter.consume('u1', -1), RangeError);
    assert.throws(() => limiter.consume('u1', 1.5), RangeError);
    assert.throws(() => limiter.consume('u1', NaN), RangeError);
    assert.throws(() => limiter.consume('u1', 6), RangeError);

    assert.deepEqual(limiter.consume('u1', 3), { allowed: true, remaining: 2, retryAfterMs: 0 });

    // Clock regression
    clock.set(99);
    assert.throws(() => limiter.consume('u1', 1), RangeError);

    // Non-finite clock
    clock.set(NaN);
    assert.throws(() => limiter.consume('u1', 1), RangeError);

    // State was not corrupted
    clock.set(100);
    assert.deepEqual(limiter.consume('u1', 2), { allowed: true, remaining: 0, retryAfterMs: 0 });
  });

  it('supports burst, continuous fractional refill, and non-mutating denials', () => {
    const clock = createClock(1000);
    const limiter = new TokenBucketLimiter({ capacity: 5, refillRatePerSec: 3, nowMs: clock });

    // Consume full burst
    assert.deepEqual(limiter.consume('k', 5), { allowed: true, remaining: 0, retryAfterMs: 0 });

    // Denied immediately: no mutation
    const denied1 = limiter.consume('k', 1);
    assert.equal(denied1.allowed, false);
    assert.equal(denied1.remaining, 0);
    assert.ok(denied1.retryAfterMs > 333);

    // Advance 200ms -> 0.6 tokens available (fractional), still denied for cost 1
    clock.advance(200);
    const denied2 = limiter.consume('k', 1);
    assert.equal(denied2.allowed, false);
    assert.ok(Math.abs(denied2.remaining - 0.6) < 1e-9);

    // Waiting exact returned retryAfterMs must succeed despite float precision
    clock.advance(denied2.retryAfterMs);
    const allowedAfterRetry = limiter.consume('k', 1);
    assert.equal(allowedAfterRetry.allowed, true);
    assert.ok(allowedAfterRetry.remaining < 1e-9);

    // Long idle caps at capacity
    clock.advance(60_000);
    assert.deepEqual(limiter.consume('k', 5), { allowed: true, remaining: 0, retryAfterMs: 0 });
  });

  it('evicts stalest/LRU keys cleanly at maxKeys bound', () => {
    const clock = createClock(0);
    const limiter = new TokenBucketLimiter({ capacity: 2, refillRatePerSec: 1, maxKeys: 2, nowMs: clock });

    assert.equal(limiter.consume('a', 2).allowed, true); // buckets: [a]
    assert.equal(limiter.consume('b', 2).allowed, true); // buckets: [a, b]
    // Denied consume on 'a' must NOT mutate LRU order or tokens
    assert.equal(limiter.consume('a', 1).allowed, false);

    clock.advance(1000); // both have 1 token
    assert.equal(limiter.consume('a', 1).allowed, true); // 'a' refreshed -> [b, a]

    // Adding 'c' must evict 'b' (stalest), keeping 'a' with 0 tokens
    assert.equal(limiter.consume('c', 1).allowed, true); // [a, c]
    assert.equal(limiter.consume('a', 1).allowed, false);
    // 'b' was evicted so gets fresh capacity=2
    assert.deepEqual(limiter.consume('b', 2), { allowed: true, remaining: 0, retryAfterMs: 0 });
  });
});

describe('CircuitBreaker', () => {
  it('validates constructor options and clock errors', async () => {
    assert.throws(() => new CircuitBreaker(), TypeError);
    assert.throws(() => new CircuitBreaker({ failureThreshold: 0, resetTimeoutMs: 100 }), RangeError);
    assert.throws(() => new CircuitBreaker({ failureThreshold: 1.5, resetTimeoutMs: 100 }), RangeError);
    assert.throws(() => new CircuitBreaker({ failureThreshold: 2, resetTimeoutMs: 0 }), RangeError);
    assert.throws(() => new CircuitBreaker({ failureThreshold: 2, resetTimeoutMs: -1 }), RangeError);
    assert.throws(() => new CircuitBreaker({ failureThreshold: 2, resetTimeoutMs: 100, halfOpenMaxCalls: 0 }), RangeError);
    assert.throws(() => new CircuitBreaker({ failureThreshold: 2, resetTimeoutMs: 100, nowMs: 123 }), TypeError);

    const clock = createClock(100);
    const cb = new CircuitBreaker({ failureThreshold: 2, resetTimeoutMs: 100, nowMs: clock });
    await assert.rejects(cb.execute('not-fn'), TypeError);
    assert.equal(cb.getState(), 'CLOSED');

    clock.set(50);
    assert.throws(() => cb.getState(), RangeError);
    clock.set(NaN);
    assert.throws(() => cb.getState(), RangeError);
  });

  it('drives CLOSED -> OPEN -> HALF_OPEN -> CLOSED and resets failure streak on success', async () => {
    const clock = createClock(0);
    const cb = new CircuitBreaker({ failureThreshold: 2, resetTimeoutMs: 500, nowMs: clock });

    assert.equal(cb.getState(), 'CLOSED');

    // 1 failure then 1 success resets consecutive failure count
    await assert.rejects(cb.execute(() => Promise.reject(new Error('fail-1'))), /fail-1/);
    assert.equal(cb.getState(), 'CLOSED');
    assert.equal(await cb.execute(() => 'ok'), 'ok');

    // 2 consecutive failures trip to OPEN
    await assert.rejects(cb.execute(() => Promise.reject(new Error('fail-2'))), /fail-2/);
    assert.equal(cb.getState(), 'CLOSED');
    await assert.rejects(cb.execute(() => Promise.reject(new Error('fail-3'))), /fail-3/);
    assert.equal(cb.getState(), 'OPEN');

    // Rejects with CircuitOpenError before resetTimeoutMs elapses
    clock.advance(499);
    assert.equal(cb.getState(), 'OPEN');
    await assert.rejects(cb.execute(() => 'should-not-run'), CircuitOpenError);

    // Transitions to HALF_OPEN at resetTimeoutMs
    clock.advance(1);
    assert.equal(cb.getState(), 'HALF_OPEN');

    // Probe failure re-opens circuit
    await assert.rejects(cb.execute(() => Promise.reject(new Error('probe-fail'))), /probe-fail/);
    assert.equal(cb.getState(), 'OPEN');
    await assert.rejects(cb.execute(() => 'blocked'), CircuitOpenError);

    // Wait again -> HALF_OPEN -> probe success -> CLOSED
    clock.advance(500);
    assert.equal(cb.getState(), 'HALF_OPEN');
    assert.equal(await cb.execute(async () => 'recovered'), 'recovered');
    assert.equal(cb.getState(), 'CLOSED');
  });

  it('prevents probe stampede in HALF_OPEN with halfOpenMaxCalls', async () => {
    const clock = createClock(0);
    const cb = new CircuitBreaker({
      failureThreshold: 1,
      resetTimeoutMs: 100,
      halfOpenMaxCalls: 2,
      nowMs: clock,
    });

    await assert.rejects(cb.execute(() => Promise.reject(new Error('trip'))), /trip/);
    assert.equal(cb.getState(), 'OPEN');

    clock.advance(100);
    assert.equal(cb.getState(), 'HALF_OPEN');

    const d1 = deferred();
    const d2 = deferred();
    let calls = 0;

    const p1 = cb.execute(() => {
      calls += 1;
      return d1.promise;
    });
    const p2 = cb.execute(() => {
      calls += 1;
      return d2.promise;
    });

    // 3rd concurrent probe must be rejected immediately without invoking fn
    await assert.rejects(
      cb.execute(() => {
        calls += 1;
        return 'stampede';
      }),
      CircuitOpenError,
    );
    assert.equal(calls, 2);

    d1.resolve('p1-ok');
    d2.resolve('p2-ok');
    assert.equal(await p1, 'p1-ok');
    assert.equal(await p2, 'p2-ok');
    assert.equal(cb.getState(), 'CLOSED');
  });

  it('isolates epochs so stale in-flight failures cannot corrupt a newly reset/closed circuit', async () => {
    const clock = createClock(0);
    const cb = new CircuitBreaker({
      failureThreshold: 1,
      resetTimeoutMs: 100,
      halfOpenMaxCalls: 1,
      nowMs: clock,
    });

    const stale = deferred();
    const stalePromise = cb.execute(() => stale.promise);

    // Concurrent fast call in epoch 0 fails and trips circuit to OPEN (epoch 1)
    await assert.rejects(cb.execute(() => Promise.reject(new Error('fast-trip'))), /fast-trip/);
    assert.equal(cb.getState(), 'OPEN');

    // Advance clock, succeed probe -> HALF_OPEN (epoch 2) -> CLOSED (epoch 3)
    clock.advance(100);
    assert.equal(await cb.execute(() => 'probe-ok'), 'probe-ok');
    assert.equal(cb.getState(), 'CLOSED');

    // Now the stale call from epoch 0 finally rejects
    stale.reject(new Error('stale-failure'));
    await assert.rejects(stalePromise, /stale-failure/);

    // Circuit MUST remain CLOSED because stale failure belonged to epoch 0!
    assert.equal(cb.getState(), 'CLOSED');
    assert.equal(await cb.execute(() => 'still-healthy'), 'still-healthy');
  });
});

describe('IdempotentExecutor', () => {
  it('validates options and run arguments', async () => {
    assert.throws(() => new IdempotentExecutor(), TypeError);
    assert.throws(() => new IdempotentExecutor({ ttlMs: -1 }), RangeError);
    assert.throws(() => new IdempotentExecutor({ ttlMs: NaN }), RangeError);
    assert.throws(() => new IdempotentExecutor({ ttlMs: 100, maxEntries: 0 }), RangeError);
    assert.throws(() => new IdempotentExecutor({ ttlMs: 100, nowMs: null }), TypeError);

    const exec = new IdempotentExecutor({ ttlMs: 100 });
    await assert.rejects(exec.run('', () => 1), TypeError);
    await assert.rejects(exec.run('k', 'not-fn'), TypeError);
  });

  it('coalesces concurrent identical calls onto the exact same in-flight Promise and caches within ttlMs', async () => {
    const clock = createClock(0);
    const exec = new IdempotentExecutor({ ttlMs: 500, nowMs: clock });

    const d = deferred();
    let runs = 0;
    const fn = () => {
      runs += 1;
      return d.promise;
    };

    const p1 = exec.run('order-1', fn);
    const p2 = exec.run('order-1', fn);
    const p3 = exec.run('order-1', fn);

    assert.strictEqual(p1, p2);
    assert.strictEqual(p2, p3);
    assert.equal(runs, 1);

    d.resolve({ ok: true, amount: 42 });
    const [r1, r2, r3] = await Promise.all([p1, p2, p3]);
    assert.deepEqual(r1, { ok: true, amount: 42 });
    assert.strictEqual(r1, r2);
    assert.strictEqual(r2, r3);

    // Cached before ttlMs expires
    clock.advance(499);
    const r4 = await exec.run('order-1', () => {
      runs += 1;
      return 'should-not-run';
    });
    assert.deepEqual(r4, { ok: true, amount: 42 });
    assert.equal(runs, 1);

    // Expired at ttlMs
    clock.advance(1);
    const r5 = await exec.run('order-1', () => {
      runs += 1;
      return 're-executed';
    });
    assert.equal(r5, 're-executed');
    assert.equal(runs, 2);
  });

  it('does not poison retries when asyncFn rejects and rejects all coalesced callers', async () => {
    const clock = createClock(0);
    const exec = new IdempotentExecutor({ ttlMs: 500, nowMs: clock });

    const d = deferred();
    let runs = 0;

    const p1 = exec.run('job-1', () => {
      runs += 1;
      return d.promise;
    });
    const p2 = exec.run('job-1', () => {
      runs += 1;
      return Promise.resolve('unused');
    });

    assert.strictEqual(p1, p2);
    d.reject(new Error('transient-db-error'));

    await assert.rejects(p1, /transient-db-error/);
    await assert.rejects(p2, /transient-db-error/);
    assert.equal(runs, 1);

    // Subsequent retry executes cleanly
    const retryResult = await exec.run('job-1', () => {
      runs += 1;
      return 'recovered';
    });
    assert.equal(retryResult, 'recovered');
    assert.equal(runs, 2);
  });

  it('evicts expired entries before evicting or rejecting at maxEntries', async () => {
    const clock = createClock(0);
    const exec = new IdempotentExecutor({ ttlMs: 100, maxEntries: 2, nowMs: clock });

    let runsA = 0;
    let runsB = 0;
    let runsC = 0;

    await exec.run('a', () => `a-${++runsA}`); // expires at 100
    clock.advance(50);
    await exec.run('b', () => `b-${++runsB}`); // expires at 150

    // Advance to 100: 'a' is expired, 'b' is still live
    clock.set(100);
    // Running 'c' must evict expired 'a' first and preserve live 'b'!
    assert.equal(await exec.run('c', () => `c-${++runsC}`), 'c-1');
    assert.equal(await exec.run('b', () => `b-${++runsB}`), 'b-1');
    assert.equal(runsB, 1);

    // Now 'b' and 'c' are both live and maxEntries=2; adding 'd' evicts oldest live ('c' or 'b' depending on LRU)
    await exec.run('d', () => 'd-1');

    // Also test saturation when all maxEntries slots are actively in-flight
    const d1 = deferred();
    const d2 = deferred();
    const f1 = exec.run('fly-1', () => d1.promise);
    const f2 = exec.run('fly-2', () => d2.promise);
    await assert.rejects(exec.run('fly-3', () => 'overflow'), RangeError);

    d1.resolve('done-1');
    d2.resolve('done-2');
    assert.equal(await f1, 'done-1');
    assert.equal(await f2, 'done-2');
  });

  it('handles falsy cached values, sync throws, ttlMs=0, and clock errors cleanly', async () => {
    const clock = createClock(100);
    const exec = new IdempotentExecutor({ ttlMs: 50, nowMs: clock });

    let zeroCalls = 0;
    assert.equal(await exec.run('zero', () => (++zeroCalls, 0)), 0);
    assert.equal(await exec.run('zero', () => (++zeroCalls, 99)), 0);
    assert.equal(zeroCalls, 1);

    let undefCalls = 0;
    assert.equal(await exec.run('undef', () => (++undefCalls, undefined)), undefined);
    assert.equal(await exec.run('undef', () => (++undefCalls, 'later')), undefined);
    assert.equal(undefCalls, 1);

    // Sync throw cleans up in-flight so retry works
    let syncAttempts = 0;
    await assert.rejects(
      exec.run('sync-err', () => {
        syncAttempts += 1;
        throw new Error('sync-boom');
      }),
      /sync-boom/,
    );
    assert.equal(
      await exec.run('sync-err', () => {
        syncAttempts += 1;
        return 'ok-now';
      }),
      'ok-now',
    );
    assert.equal(syncAttempts, 2);

    // Clock regression rejected cleanly
    clock.set(90);
    await assert.rejects(exec.run('bad-clock', () => 1), RangeError);

    // ttlMs=0 coalesces concurrent calls but does not cache post-resolution
    const zeroTtlClock = createClock(0);
    const exec0 = new IdempotentExecutor({ ttlMs: 0, nowMs: zeroTtlClock });
    const d = deferred();
    let ttl0Runs = 0;
    const pA = exec0.run('k', () => {
      ttl0Runs += 1;
      return d.promise;
    });
    const pB = exec0.run('k', () => 'ignored');
    assert.strictEqual(pA, pB);
    d.resolve('v1');
    assert.equal(await pA, 'v1');
    assert.equal(await exec0.run('k', () => (++ttl0Runs, 'v2')), 'v2');
    assert.equal(ttl0Runs, 2);
  });
});

describe('Additional edge cases across modules', () => {
  it('TokenBucketLimiter handles large timestamps without ULP retryAfterMs shortfall and supports default clock', () => {
    const clock = createClock(1e7);
    const limiter = new TokenBucketLimiter({ capacity: 1, refillRatePerSec: 7, nowMs: clock });
    assert.equal(limiter.consume('k', 1).allowed, true);
    const denied = limiter.consume('k', 1);
    assert.equal(denied.allowed, false);
    clock.advance(denied.retryAfterMs);
    assert.equal(limiter.consume('k', 1).allowed, true);

    const defaultLimiter = new TokenBucketLimiter({ capacity: 2, refillRatePerSec: 10 });
    assert.equal(defaultLimiter.consume('live', 1).allowed, true);
  });

  it('CircuitBreaker ignores stale HALF_OPEN probe settlement after another probe already tripped OPEN', async () => {
    const clock = createClock(0);
    const cb = new CircuitBreaker({
      failureThreshold: 1,
      resetTimeoutMs: 100,
      halfOpenMaxCalls: 2,
      nowMs: clock,
    });

    await assert.rejects(cb.execute(() => {
      throw new Error('sync-trip');
    }), /sync-trip/);
    assert.equal(cb.getState(), 'OPEN');

    clock.advance(100);
    assert.equal(cb.getState(), 'HALF_OPEN');

    const probe1 = deferred();
    const probe2 = deferred();
    const p1 = cb.execute(() => probe1.promise);
    const p2 = cb.execute(() => probe2.promise);

    // Probe 1 fails -> trips back to OPEN at t=100
    probe1.reject(new Error('p1-fail'));
    await assert.rejects(p1, /p1-fail/);
    assert.equal(cb.getState(), 'OPEN');

    // Probe 2 resolves late at t=150 -> must NOT flip OPEN circuit to CLOSED!
    clock.advance(50);
    probe2.resolve('p2-late-success');
    assert.equal(await p2, 'p2-late-success');
    assert.equal(cb.getState(), 'OPEN');
  });
});
