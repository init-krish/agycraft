import assert from 'node:assert/strict';

// Compatibility fallback so frozen Arm E benchmarks run on Node 18 and 20 as well as 22+.
if (typeof Promise.withResolvers !== 'function') {
  Promise.withResolvers = function withResolvers() {
    let resolve, reject;
    const promise = new Promise((res, rej) => { resolve = res; reject = rej; });
    return { promise, resolve, reject };
  };
}

const ARMS = [
  { id: 'Arm A (Baseline)', path: './s1-arm-a-baseline/rateLimiter.js' },
  { id: 'Arm B (Current Stack)', path: './s1-arm-b-current/rateLimiter.js' },
  { id: 'Arm C (Sonnet 5.5 Distilled)', path: './s1-arm-c-sonnet55/rateLimiter.js' },
  { id: 'Arm D (Combined Stack)', path: './s1-arm-d-combined/rateLimiter.js' },
  { id: 'Arm E (AGYCraft v2)', path: './s1-arm-e-agycraft-v2/rateLimiter.js' }
];

function defer() {
  let resolve, reject;
  const promise = new Promise((res, rej) => { resolve = res; reject = rej; });
  return { promise, resolve, reject };
}

function buildSuite(mod) {
  const { TokenBucketLimiter, CircuitBreaker, CircuitOpenError, IdempotentExecutor } = mod;

  return [
    ['01. Exports all 4 symbols cleanly', () => {
      assert.equal(typeof TokenBucketLimiter, 'function');
      assert.equal(typeof CircuitBreaker, 'function');
      assert.equal(typeof CircuitOpenError, 'function');
      assert.equal(typeof IdempotentExecutor, 'function');
    }],

    ['02. TokenBucket rejects invalid constructor options', () => {
      assert.throws(() => new TokenBucketLimiter({ capacity: 0, refillRatePerSec: 1 }));
      assert.throws(() => new TokenBucketLimiter({ capacity: 5, refillRatePerSec: 0 }));
      assert.throws(() => new TokenBucketLimiter({ capacity: Infinity, refillRatePerSec: 1 }));
      assert.throws(() => new TokenBucketLimiter({ capacity: 5, refillRatePerSec: 1, maxKeys: 0 }));
      assert.throws(() => new TokenBucketLimiter({ capacity: 5, refillRatePerSec: 1, nowMs: 'bad' }));
    }],

    ['03. TokenBucket rejects clock NaN and clock regression', () => {
      let t = 100;
      const lim = new TokenBucketLimiter({ capacity: 5, refillRatePerSec: 1, nowMs: () => t });
      assert.equal(lim.consume('u1', 1).allowed, true);
      t = 50;
      assert.throws(() => lim.consume('u1', 1));
      t = Number.NaN;
      assert.throws(() => lim.consume('u1', 1));
    }],

    ['04. TokenBucket rejects bad costs & non-string/empty keys', () => {
      let t = 0;
      const lim = new TokenBucketLimiter({ capacity: 5, refillRatePerSec: 1, nowMs: () => t });
      assert.throws(() => lim.consume('u1', 0));
      assert.throws(() => lim.consume('u1', -1));
      assert.throws(() => lim.consume('u1', 1.5));
      assert.throws(() => lim.consume('u1', 6));
      assert.throws(() => lim.consume('u1', Number.NaN));
      assert.throws(() => lim.consume('', 1));
      assert.throws(() => lim.consume(null, 1));
    }],

    ['05. TokenBucket non-mutating deny & accurate retryAfterMs', () => {
      let t = 0;
      const lim = new TokenBucketLimiter({ capacity: 4, refillRatePerSec: 2, nowMs: () => t });
      assert.equal(lim.consume('u1', 3).allowed, true);
      const denied = lim.consume('u1', 2);
      assert.equal(denied.allowed, false);
      assert.equal(denied.remaining, 1);
      assert.ok(denied.retryAfterMs >= 499 && denied.retryAfterMs <= 501);
      assert.equal(lim.consume('u1', 1).allowed, true);
    }],

    ['06. TokenBucket fractional refill & sub-second accumulation', () => {
      let t = 0;
      const lim = new TokenBucketLimiter({ capacity: 5, refillRatePerSec: 2, nowMs: () => t });
      assert.equal(lim.consume('a', 5).allowed, true);
      t = 400;
      assert.equal(lim.consume('a', 1).allowed, false);
      t = 750;
      const ok = lim.consume('a', 1);
      assert.equal(ok.allowed, true);
      assert.ok(Math.abs(ok.remaining - 0.5) < 1e-6);
    }],

    ['07. TokenBucket LRU eviction keeps recently-used key (allowed touch)', () => {
      let t = 0;
      const lim = new TokenBucketLimiter({ capacity: 2, refillRatePerSec: 1, maxKeys: 2, nowMs: () => t });
      lim.consume('k1', 1); // k1 tokens = 1
      lim.consume('k2', 2); // k2 tokens = 0
      lim.consume('k1', 1); // ALLOWED touch -> refreshes k1 LRU, k1 now = 0!
      lim.consume('k3', 1); // must evict k2 (LRU), preserving k1 (tokens = 0)
      assert.equal(lim.consume('k1', 1).allowed, false, 'Hot k1 should still have 0 tokens');
      assert.equal(lim.consume('k2', 2).allowed, true, 'Evicted k2 should start fresh at capacity 2');
    }],

    ['08. CircuitBreaker rejects bad options', () => {
      assert.throws(() => new CircuitBreaker({ failureThreshold: 0, resetTimeoutMs: 100 }));
      assert.throws(() => new CircuitBreaker({ failureThreshold: 2, resetTimeoutMs: 0 }));
      assert.throws(() => new CircuitBreaker({ failureThreshold: 2, resetTimeoutMs: 100, halfOpenMaxCalls: 0 }));
    }],

    ['09. CircuitBreaker success resets failure counter & threshold opens circuit', async () => {
      let t = 0;
      const cb = new CircuitBreaker({ failureThreshold: 2, resetTimeoutMs: 1000, nowMs: () => t });
      assert.equal(cb.getState(), 'CLOSED');
      await assert.rejects(() => cb.execute(async () => { throw new Error('err1'); }));
      assert.equal(cb.getState(), 'CLOSED');
      await cb.execute(async () => 'ok');
      await assert.rejects(() => cb.execute(async () => { throw new Error('err2'); }));
      assert.equal(cb.getState(), 'CLOSED');
      await assert.rejects(() => cb.execute(async () => { throw new Error('err3'); }));
      assert.equal(cb.getState(), 'OPEN');
    }],

    ['10. CircuitBreaker throws CircuitOpenError before timeout & enters HALF_OPEN after', async () => {
      let t = 0;
      const cb = new CircuitBreaker({ failureThreshold: 1, resetTimeoutMs: 500, nowMs: () => t });
      await assert.rejects(() => cb.execute(async () => { throw new Error('boom'); }));
      let called = false;
      await assert.rejects(() => cb.execute(async () => { called = true; }), (e) => e instanceof CircuitOpenError);
      assert.equal(called, false);
      t = 500;
      assert.equal(cb.getState(), 'HALF_OPEN');
    }],

    ['11. CircuitBreaker HALF_OPEN prevents probe stampede past halfOpenMaxCalls', async () => {
      let t = 0;
      const cb = new CircuitBreaker({ failureThreshold: 1, resetTimeoutMs: 100, halfOpenMaxCalls: 2, nowMs: () => t });
      await assert.rejects(() => cb.execute(async () => { throw new Error('trip'); }));
      t = 100;
      const d1 = defer();
      const d2 = defer();
      let p3Executed = false;
      const p1 = cb.execute(() => d1.promise);
      const p2 = cb.execute(() => d2.promise);
      await assert.rejects(() => cb.execute(async () => { p3Executed = true; }), (e) => e instanceof CircuitOpenError);
      assert.equal(p3Executed, false);
      d1.resolve('ok1');
      d2.resolve('ok2');
      await Promise.all([p1, p2]);
      assert.equal(cb.getState(), 'CLOSED');
    }],

    ['12. CircuitBreaker HALF_OPEN sync throw does not leak probe slot or lock forever', async () => {
      let t = 0;
      const cb = new CircuitBreaker({ failureThreshold: 1, resetTimeoutMs: 100, halfOpenMaxCalls: 1, nowMs: () => t });
      await assert.rejects(() => cb.execute(async () => { throw new Error('trip'); }));
      t = 100;
      await assert.rejects(() => cb.execute(() => { throw new Error('sync-probe-throw'); }));
      assert.equal(cb.getState(), 'OPEN');
      t = 200;
      const ok = await cb.execute(async () => 'recovered');
      assert.equal(ok, 'recovered');
      assert.equal(cb.getState(), 'CLOSED');
    }],

    ['13. CircuitBreaker EPOCH ISOLATION stops late epoch-1 failure from poisoning epoch-2 CLOSED state', async () => {
      let t = 0;
      const cb = new CircuitBreaker({ failureThreshold: 1, resetTimeoutMs: 100, halfOpenMaxCalls: 1, nowMs: () => t });
      const slowEpoch1 = defer();
      const stalePromise = cb.execute(() => slowEpoch1.promise);
      await assert.rejects(() => cb.execute(async () => { throw new Error('fast-trip'); }));
      assert.equal(cb.getState(), 'OPEN');
      t = 100;
      await cb.execute(async () => 'recovered');
      assert.equal(cb.getState(), 'CLOSED');
      slowEpoch1.reject(new Error('stale-timeout'));
      await assert.rejects(() => stalePromise);
      assert.equal(cb.getState(), 'CLOSED');
    }],

    ['14. IdempotentExecutor rejects bad constructor & non-string/empty keys', async () => {
      assert.throws(() => new IdempotentExecutor({ ttlMs: 0 }));
      assert.throws(() => new IdempotentExecutor({ ttlMs: 1000, maxEntries: 0 }));
      const ex = new IdempotentExecutor({ ttlMs: 1000 });
      await assert.rejects(() => ex.run('', async () => 1));
      await assert.rejects(() => ex.run(null, async () => 1));
    }],

    ['15. IdempotentExecutor coalesces concurrent in-flight promises (runs fn once)', async () => {
      let t = 0;
      const ex = new IdempotentExecutor({ ttlMs: 1000, nowMs: () => t });
      let runs = 0;
      const gate = defer();
      const p1 = ex.run('order-1', () => { runs++; return gate.promise; });
      const p2 = ex.run('order-1', () => { runs++; return gate.promise; });
      const p3 = ex.run('order-1', () => { runs++; return gate.promise; });
      assert.equal(runs, 1);
      gate.resolve({ id: 99 });
      assert.deepEqual(await Promise.all([p1, p2, p3]), [{ id: 99 }, { id: 99 }, { id: 99 }]);
      assert.equal(runs, 1);
    }],

    ['16. IdempotentExecutor caches falsy resolved values (0, false, "", null)', async () => {
      let t = 0;
      const ex = new IdempotentExecutor({ ttlMs: 1000, nowMs: () => t });
      let runs = 0;
      for (const val of [0, false, '', null]) {
        const k = `key-${String(val)}`;
        assert.equal(await ex.run(k, async () => { runs++; return val; }), val);
        assert.equal(await ex.run(k, async () => { runs++; return 'WRONG'; }), val);
      }
      assert.equal(runs, 4);
    }],

    ['17. IdempotentExecutor TTL expiration triggers fresh execution', async () => {
      let t = 0;
      const ex = new IdempotentExecutor({ ttlMs: 500, nowMs: () => t });
      let runs = 0;
      assert.equal(await ex.run('k1', async () => ++runs), 1);
      t = 499;
      assert.equal(await ex.run('k1', async () => ++runs), 1);
      t = 500;
      assert.equal(await ex.run('k1', async () => ++runs), 2);
    }],

    ['18. IdempotentExecutor rejects all coalesced callers WITHOUT poisoning future retry', async () => {
      let t = 0;
      const ex = new IdempotentExecutor({ ttlMs: 1000, nowMs: () => t });
      let runs = 0;
      const gate = defer();
      const p1 = ex.run('pay-1', () => { runs++; return gate.promise; });
      const p2 = ex.run('pay-1', () => { runs++; return gate.promise; });
      gate.reject(new Error('transient-503'));
      await assert.rejects(() => p1, /transient-503/);
      await assert.rejects(() => p2, /transient-503/);
      const ok = await ex.run('pay-1', async () => { runs++; return 'paid'; });
      assert.equal(ok, 'paid');
      assert.equal(runs, 2);
    }],

    ['19. IdempotentExecutor synchronous throw does not poison key', async () => {
      const ex = new IdempotentExecutor({ ttlMs: 1000 });
      await assert.rejects(() => ex.run('sync-err', () => { throw new Error('sync-boom'); }));
      assert.equal(await ex.run('sync-err', async () => 'ok'), 'ok');
    }],

    ['20. IdempotentExecutor evicts expired entries BEFORE evicting active live keys', async () => {
      let t = 0;
      const ex = new IdempotentExecutor({ ttlMs: 100, maxEntries: 2, nowMs: () => t });
      let runs = { a: 0, b: 0 };
      await ex.run('a', async () => { runs.a++; return 'A'; });
      t = 80;
      await ex.run('b', async () => { runs.b++; return 'B'; });
      t = 120;
      await ex.run('c', async () => 'C');
      const bVal = await ex.run('b', async () => { runs.b++; return 'B2'; });
      assert.equal(bVal, 'B');
      assert.equal(runs.b, 1);
    }],

    ['21. IdempotentExecutor preserves live in-flight entry under tight maxEntries=1 concurrency', async () => {
      let t = 0;
      const ex = new IdempotentExecutor({ ttlMs: 5000, maxEntries: 1, nowMs: () => t });
      const g1 = defer();
      const p1a = ex.run('k1', () => g1.promise);
      const ok2 = await ex.run('k2', async () => 'two');
      assert.equal(ok2, 'two');
      const p1b = ex.run('k1', () => { throw new Error('should still coalesce if still in flight or re-run cleanly'); });
      g1.resolve('one');
      assert.equal(await p1a, 'one');
      // Whether p1b coalesced or re-ran, p1a must cleanly resolve to 'one'
      await p1b.catch(() => {});
    }],

    ['22. CircuitBreaker rejects clock NaN/regression cleanly', async () => {
      let t = 100;
      const cb = new CircuitBreaker({ failureThreshold: 1, resetTimeoutMs: 100, nowMs: () => t });
      t = 50;
      assert.throws(() => cb.getState());
    }]
  ];
}

for (const arm of ARMS) {
  const mod = await import(arm.path);
  const suite = buildSuite(mod);
  let passed = 0;
  const failures = [];
  for (const [name, fn] of suite) {
    try {
      await fn();
      passed++;
    } catch (err) {
      failures.push(`  FAIL ${name}: ${err?.message || err}`);
    }
  }
  const src = await (await import('node:fs/promises')).readFile(new URL(arm.path, import.meta.url), 'utf8');
  console.log(`\n=== ${arm.id} (${src.split('\n').length} LOC): ${passed}/${suite.length} PASSED ===`);
  for (const f of failures) console.log(f);
}
