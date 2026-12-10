import assert from 'node:assert/strict';

const HYBRIDS = [
  { id: 'Hybrid H1 (UI Stack Only)', path: './s3-hybrid-h1/engine.js' },
  { id: 'Hybrid H2 (Unified Coding + UI)', path: './s3-hybrid-h2/engine.js' }
];

function buildHybridTests(createDispatcher) {
  return [
    ['01. nowMs=0 accepted cleanly across enqueue, step, getSnapshot', () => {
      const d = createDispatcher({ capacity: 3, refillRatePerSec: 1 });
      d.enqueue('payments', 'k1', { amt: 10 }, 0);
      const stepRes = d.step(0, { failDownstream: false });
      assert.equal(stepRes.delivered, 1);
      const snap = d.getSnapshot(0);
      assert.equal(snap.deliveredCount, 1);
      assert.equal(snap.state, 'CLOSED');
    }],

    ['02. Active duplicate idempotencyKey coalesced in queue', () => {
      const d = createDispatcher({ capacity: 5 });
      d.enqueue('orders', 'dup-1', { v: 1 }, 100);
      d.enqueue('orders', 'dup-1', { v: 1 }, 110);
      const snap = d.getSnapshot(110);
      assert.equal(snap.queueDepth, 1);
      assert.equal(snap.dedupedCount, 1);
    }],

    ['03. Delivered idempotencyKey deduped within dedupeTtlMs & allowed after TTL expiry', () => {
      const d = createDispatcher({ capacity: 5, dedupeTtlMs: 500 });
      d.enqueue('orders', 'k1', {}, 0);
      d.step(0);
      d.enqueue('orders', 'k1', {}, 499);
      assert.equal(d.getSnapshot(499).dedupedCount, 1);
      assert.equal(d.getSnapshot(499).queueDepth, 0);
      d.enqueue('orders', 'k1', {}, 500);
      assert.equal(d.getSnapshot(500).queueDepth, 1, 'After TTL expires, same key should enqueue cleanly');
    }],

    ['04. Failed delivery does NOT poison future retry of same idempotencyKey', () => {
      const d = createDispatcher({ capacity: 5, failureThreshold: 5 });
      d.enqueue('orders', 'retry-k', {}, 0);
      d.step(0, { failDownstream: true });
      assert.equal(d.getSnapshot(0).failedCount, 1);
      d.enqueue('orders', 'retry-k', {}, 10);
      assert.equal(d.getSnapshot(10).queueDepth, 1, 'Failed job key should be retryable');
      const ok = d.step(10, { failDownstream: false });
      assert.equal(ok.delivered, 1);
    }],

    ['05. Per-topic isolation: exhausting Topic A does not starve Topic B', () => {
      const d = createDispatcher({ capacity: 2, refillRatePerSec: 1 });
      d.enqueue('alpha', 'a1', {}, 0);
      d.enqueue('alpha', 'a2', {}, 0);
      d.enqueue('alpha', 'a3', {}, 0);
      d.enqueue('beta', 'b1', {}, 0);
      const r = d.step(0);
      assert.equal(r.delivered, 3, '2 from alpha + 1 from beta = 3 total delivered');
      assert.equal(d.getSnapshot(0).queueDepth, 1);
    }],

    ['06. Token refill unlocks deferred job after advancing clock', () => {
      const d = createDispatcher({ capacity: 1, refillRatePerSec: 2 });
      d.enqueue('t', '1', {}, 0);
      d.enqueue('t', '2', {}, 0);
      assert.equal(d.step(0).delivered, 1);
      assert.equal(d.step(200).delivered, 0);
      assert.equal(d.step(500).delivered, 1);
    }],

    ['07. maxQueue backpressure bounds queue depth cleanly', () => {
      const d = createDispatcher({ capacity: 5, maxQueue: 3 });
      for (let i = 0; i < 6; i++) {
        try { d.enqueue('t', `q-${i}`, {}, 0); } catch {}
      }
      assert.ok(d.getSnapshot(0).queueDepth <= 3, `queueDepth=${d.getSnapshot(0).queueDepth} must stay <= 3`);
    }],

    ['08. Circuit opens after failureThreshold consecutive failures & blocks delivery', () => {
      const d = createDispatcher({ capacity: 10, failureThreshold: 2, resetTimeoutMs: 2000 });
      d.enqueue('t', 'f1', {}, 0);
      d.enqueue('t', 'f2', {}, 0);
      d.enqueue('t', 'f3', {}, 0);
      const s = d.step(0, { failDownstream: true });
      assert.equal(d.getSnapshot(0).state, 'OPEN');
      assert.ok(s.circuitBlocked >= 1 || d.step(100).circuitBlocked >= 1);
    }],

    ['09. OPEN circuit transitions to HALF_OPEN after resetTimeoutMs & probes once', () => {
      const d = createDispatcher({ capacity: 10, failureThreshold: 1, resetTimeoutMs: 1000 });
      d.enqueue('t', 'f1', {}, 0);
      d.step(0, { failDownstream: true });
      assert.equal(d.getSnapshot(500).state, 'OPEN');
      assert.equal(d.getSnapshot(1000).state, 'HALF_OPEN');
      d.enqueue('t', 'ok1', {}, 1000);
      d.enqueue('t', 'ok2', {}, 1000);
      const res = d.step(1000, { failDownstream: false });
      assert.equal(res.delivered >= 1, true);
      assert.equal(d.getSnapshot(1000).state, 'CLOSED');
    }],

    ['10. HALF_OPEN probe failure immediately re-opens circuit', () => {
      const d = createDispatcher({ capacity: 10, failureThreshold: 1, resetTimeoutMs: 1000 });
      d.enqueue('t', 'f1', {}, 0);
      d.step(0, { failDownstream: true });
      d.enqueue('t', 'probe', {}, 1000);
      d.step(1000, { failDownstream: true });
      assert.equal(d.getSnapshot(1000).state, 'OPEN');
    }],

    ['11. Rejects non-monotonic clock regression or NaN cleanly', () => {
      const d = createDispatcher();
      d.enqueue('t', 'k1', {}, 500);
      assert.throws(() => d.step(100));
      assert.throws(() => d.step(Number.NaN));
    }],

    ['12. Snapshot exposes recentLog and accurate numeric counters', () => {
      const d = createDispatcher();
      d.enqueue('t', 'k1', { msg: 'hi' }, 10);
      d.step(10);
      const snap = d.getSnapshot(10);
      assert.ok(Array.isArray(snap.recentLog));
      assert.equal(typeof snap.tokensRemaining, 'number');
    }]
  ];
}

for (const h of HYBRIDS) {
  const { createDispatcher } = await import(h.path);
  const suite = buildHybridTests(createDispatcher);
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
  console.log(`\n=== ${h.id}: ${passed}/${suite.length} ENGINE TESTS PASSED ===`);
  for (const f of failures) console.log(f);
}
