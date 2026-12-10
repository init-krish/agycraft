import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { createDispatcher } from './engine.js';

describe('RelayGate engine', () => {
  it('initializes with default options and handles nowMs = 0', () => {
    const d = createDispatcher();
    const snap = d.getSnapshot(0);

    assert.equal(snap.state, 'CLOSED');
    assert.equal(snap.tokensRemaining, 5);
    assert.equal(snap.queueDepth, 0);
    assert.equal(snap.deliveredCount, 0);
    assert.equal(snap.dedupedCount, 0);
    assert.equal(snap.failedCount, 0);
    assert.deepEqual(snap.recentLog, []);
  });

  it('validates constructor options and call arguments', () => {
    assert.throws(() => createDispatcher({ capacity: 0 }), RangeError);
    assert.throws(() => createDispatcher({ refillRatePerSec: -1 }), RangeError);
    assert.throws(() => createDispatcher({ failureThreshold: 0 }), RangeError);
    assert.throws(() => createDispatcher({ resetTimeoutMs: -5 }), RangeError);
    assert.throws(() => createDispatcher({ maxQueue: 0 }), RangeError);
    assert.throws(() => createDispatcher({ dedupeTtlMs: -1 }), RangeError);

    const d = createDispatcher();
    assert.throws(() => d.enqueue('', 'k1', {}, 0), TypeError);
    assert.throws(() => d.enqueue('orders', '', {}, 0), TypeError);
    assert.throws(() => d.enqueue('orders', 'k1', {}, -1), RangeError);
    assert.throws(() => d.step(Number.NaN), RangeError);
  });

  it('coalesces active in-queue duplicates and cached TTL duplicates with exact boundary expiry', () => {
    const d = createDispatcher({ capacity: 5, dedupeTtlMs: 1000 });

    const r1 = d.enqueue('orders', 'evt_1', { seq: 1 }, 0);
    assert.equal(r1.accepted, true);
    assert.equal(r1.deduped, false);

    // Active duplicate while still queued
    const r2 = d.enqueue('orders', 'evt_1', { seq: 2 }, 100);
    assert.equal(r2.accepted, false);
    assert.equal(r2.deduped, true);
    assert.equal(r2.reason, 'active_duplicate');

    // Different topic with same idempotencyKey is isolated per topic
    const rOtherTopic = d.enqueue('audit', 'evt_1', { seq: 1 }, 100);
    assert.equal(rOtherTopic.accepted, true);

    assert.equal(d.getSnapshot(100).queueDepth, 2);
    assert.equal(d.getSnapshot(100).dedupedCount, 1);

    // Even if queued longer than dedupeTtlMs, an active un-delivered job still coalesces
    const rStillActive = d.enqueue('orders', 'evt_1', { seq: 3 }, 2500);
    assert.equal(rStillActive.accepted, false);
    assert.equal(rStillActive.deduped, true);
    assert.equal(rStillActive.reason, 'active_duplicate');

    // Deliver both at t = 3000
    const stepRes = d.step(3000);
    assert.equal(stepRes.delivered, 2);
    assert.equal(d.getSnapshot(3000).queueDepth, 0);

    // Cached duplicate at t = 3999 (elapsed 999 < 1000) -> deduped
    const rCached = d.enqueue('orders', 'evt_1', { seq: 4 }, 3999);
    assert.equal(rCached.accepted, false);
    assert.equal(rCached.deduped, true);
    assert.equal(rCached.reason, 'cached_duplicate');

    // Exact TTL boundary at t = 4000 (elapsed 1000 >= 1000) -> expired, accepted
    const rExpired = d.enqueue('orders', 'evt_1', { seq: 5 }, 4000);
    assert.equal(rExpired.accepted, true);
    assert.equal(rExpired.deduped, false);
  });

  it('enforces per-topic token-bucket rate limits and fractional refill accumulation', () => {
    const d = createDispatcher({ capacity: 3, refillRatePerSec: 2 });

    for (let i = 0; i < 5; i += 1) {
      d.enqueue('payments', `pay_${i}`, { i }, 0);
    }
    // Separate topic has its own fresh bucket of 3 tokens
    for (let i = 0; i < 2; i += 1) {
      d.enqueue('alerts', `alt_${i}`, { i }, 0);
    }

    const s0 = d.step(0);
    assert.deepEqual(s0, {
      delivered: 5, // 3 payments + 2 alerts
      droppedRateLimited: 2, // 2 excess payments dropped
      deferred: 0,
      circuitBlocked: 0,
    });

    // At t = 250ms, payments has +0.5 tokens (< 1)
    d.enqueue('payments', 'pay_frac_1', {}, 250);
    const s250 = d.step(250);
    assert.equal(s250.delivered, 0);
    assert.equal(s250.droppedRateLimited, 1);

    // Dropped job should NOT poison dedupe cache (caller can retry after 429)
    const retryAfterDrop = d.enqueue('payments', 'pay_frac_1', {}, 500);
    assert.equal(retryAfterDrop.accepted, true);

    // At t = 500ms, another +0.5 tokens -> total 1.0 token, delivers 1
    const s500 = d.step(500);
    assert.equal(s500.delivered, 1);
    assert.equal(d.getSnapshot(500).topicBuckets.payments.tokens, 0);
  });

  it('clamps non-monotonic clocks safely without losing or creating negative tokens', () => {
    const d = createDispatcher({ capacity: 2, refillRatePerSec: 2 });
    d.enqueue('webhooks', 'k1', {}, 1000);
    d.enqueue('webhooks', 'k2', {}, 1000);
    d.step(1000); // consumes both -> 0 tokens at 1000ms

    // Out-of-order earlier timestamp
    const snapEarly = d.getSnapshot(500);
    assert.equal(snapEarly.tokensRemaining, 0);

    d.enqueue('webhooks', 'k3', {}, 800);
    const stepEarly = d.step(800);
    assert.equal(stepEarly.delivered, 0);
    assert.equal(stepEarly.droppedRateLimited, 1);
  });

  it('enforces maxQueue backpressure and allows active duplicates even when queue is full', () => {
    const d = createDispatcher({ maxQueue: 3 });

    assert.equal(d.enqueue('t', 'k1', {}, 0).accepted, true);
    assert.equal(d.enqueue('t', 'k2', {}, 0).accepted, true);
    assert.equal(d.enqueue('t', 'k3', {}, 0).accepted, true);

    // Active duplicate must still coalesce at capacity
    const dup = d.enqueue('t', 'k2', {}, 10);
    assert.equal(dup.accepted, false);
    assert.equal(dup.deduped, true);
    assert.equal(d.getSnapshot(10).queueDepth, 3);

    // New distinct key is rejected by backpressure
    const full = d.enqueue('t', 'k4', {}, 10);
    assert.equal(full.accepted, false);
    assert.equal(full.deduped, false);
    assert.equal(full.reason, 'max_queue');
    assert.equal(d.getSnapshot(10).queueDepth, 3);

    // Rejected key was not recorded as delivered/active, so after drain it can be enqueued
    d.step(10);
    assert.equal(d.enqueue('t', 'k4', {}, 20).accepted, true);
  });

  it('supports maxQueue evict-oldest overflow policy and cleans evicted active keys', () => {
    const d = createDispatcher({ maxQueue: 2, overflowPolicy: 'evict-oldest' });

    d.enqueue('t', 'k1', {}, 0);
    d.enqueue('t', 'k2', {}, 0);
    const res = d.enqueue('t', 'k3', {}, 0);

    assert.equal(res.accepted, true);
    assert.equal(res.evicted, true);
    assert.equal(d.getSnapshot(0).queueDepth, 2);

    // Evicted k1 must no longer be active/deduped; k2 and k3 remain
    const stepRes = d.step(0);
    assert.equal(stepRes.delivered, 2);

    // k1 can be enqueued again since it was evicted, not delivered
    const reEnqueueK1 = d.enqueue('t', 'k1', {}, 10);
    assert.equal(reEnqueueK1.accepted, true);
    assert.equal(reEnqueueK1.deduped, false);
  });

  it('trips circuit to OPEN after consecutive 503 failures without burning tokens while OPEN', () => {
    const d = createDispatcher({
      capacity: 10,
      refillRatePerSec: 1,
      failureThreshold: 3,
      resetTimeoutMs: 3000,
    });

    // Enqueue 6 jobs
    for (let i = 0; i < 6; i += 1) {
      d.enqueue('webhooks', `k_${i}`, { i }, 0);
    }

    // Step with failDownstream = true: first 3 fail and trip circuit to OPEN; remaining 3 are circuitBlocked
    const s1 = d.step(0, { failDownstream: true });
    assert.deepEqual(s1, {
      delivered: 0,
      droppedRateLimited: 0,
      deferred: 3, // the 3 failed jobs stay queued for retry
      circuitBlocked: 3, // the 3 unattempted jobs blocked by OPEN circuit
    });

    const snap1 = d.getSnapshot(0);
    assert.equal(snap1.state, 'OPEN');
    assert.equal(snap1.failedCount, 3);
    assert.equal(snap1.queueDepth, 6);
    // Only 3 tokens consumed by the 3 failed attempts; blocked jobs did not burn tokens
    assert.equal(snap1.tokensRemaining, 7);

    // Step at t = 2999ms (1ms before resetTimeoutMs): still OPEN, burns 0 tokens
    const sBefore = d.step(2999, { failDownstream: false });
    assert.deepEqual(sBefore, {
      delivered: 0,
      droppedRateLimited: 0,
      deferred: 0,
      circuitBlocked: 6,
    });
    assert.equal(d.getSnapshot(2999).state, 'OPEN');
    // Tokens refilled while OPEN: 7 + 2.999 = 9.999 -> rounded/exact <= 10
    assert.ok(d.getSnapshot(2999).tokensRemaining > 9.99);
  });

  it('recovers via HALF_OPEN single-probe invariant and re-opens on probe failure', () => {
    const d = createDispatcher({
      capacity: 10,
      refillRatePerSec: 2,
      failureThreshold: 2,
      resetTimeoutMs: 3000,
    });

    for (let i = 0; i < 4; i += 1) {
      d.enqueue('webhooks', `job_${i}`, { i }, 0);
    }

    // Trip circuit at t = 0
    d.step(0, { failDownstream: true });
    assert.equal(d.getSnapshot(0).state, 'OPEN');
    const epochAfterTrip = d.getSnapshot(0).epoch;

    // At t = 3000ms, snapshot reflects HALF_OPEN readiness
    assert.equal(d.getSnapshot(3000).state, 'HALF_OPEN');

    // Probe fails at t = 3000ms: ONLY 1 probe attempts, fails, and re-opens circuit
    const probeFail = d.step(3000, { failDownstream: true });
    assert.deepEqual(probeFail, {
      delivered: 0,
      droppedRateLimited: 0,
      deferred: 1,
      circuitBlocked: 3,
    });
    const snapReopen = d.getSnapshot(3000);
    assert.equal(snapReopen.state, 'OPEN');
    assert.equal(snapReopen.failedCount, 3); // 2 + 1
    assert.ok(snapReopen.epoch > epochAfterTrip);

    // Wait another 3000ms -> t = 6000ms; probe succeeds!
    const probeOk = d.step(6000, { failDownstream: false });
    assert.deepEqual(probeOk, {
      delivered: 1, // single canary probe delivered
      droppedRateLimited: 0,
      deferred: 3, // remaining 3 deferred until next tick after recovery
      circuitBlocked: 0,
    });
    assert.equal(d.getSnapshot(6000).state, 'CLOSED');
    assert.equal(d.getSnapshot(6000).queueDepth, 3);

    // Next step drains remaining 3 jobs normally in CLOSED state
    const drain = d.step(6000, { failDownstream: false });
    assert.equal(drain.delivered, 3);
    assert.equal(d.getSnapshot(6000).queueDepth, 0);
    assert.equal(d.getSnapshot(6000).deliveredCount, 4);
  });

  it('does not trip circuit when HALF_OPEN probe cannot acquire a rate-limit token', () => {
    const d = createDispatcher({
      capacity: 2,
      refillRatePerSec: 1,
      failureThreshold: 2,
      resetTimeoutMs: 1000,
    });

    d.enqueue('webhooks', 'a', {}, 0);
    d.enqueue('webhooks', 'b', {}, 0);
    // Consumes 2 tokens and trips circuit at t = 0
    d.step(0, { failDownstream: true });
    assert.equal(d.getSnapshot(0).state, 'OPEN');
    assert.equal(d.getSnapshot(0).tokensRemaining, 0);

    // Lower capacity or advance with 0 refill by testing refillRatePerSec = 0
    const dZero = createDispatcher({
      capacity: 1,
      refillRatePerSec: 0,
      failureThreshold: 1,
      resetTimeoutMs: 1000,
    });
    dZero.enqueue('webhooks', 'x', {}, 0);
    dZero.step(0, { failDownstream: true }); // consumes only token, trips OPEN
    assert.equal(dZero.getSnapshot(0).state, 'OPEN');

    // At t = 1000ms, transitions to HALF_OPEN, but topic has 0 tokens
    const s = dZero.step(1000, { failDownstream: false });
    assert.equal(s.droppedRateLimited, 1);
    assert.equal(s.delivered, 0);
    // Still HALF_OPEN because no probe hit downstream
    assert.equal(dZero.getSnapshot(1000).state, 'HALF_OPEN');
  });

  it('resets consecutive failure streak on a successful delivery before failureThreshold', () => {
    const d = createDispatcher({ capacity: 10, failureThreshold: 3 });

    d.enqueue('t', '1', {}, 0);
    d.enqueue('t', '2', {}, 0);
    d.step(0, { failDownstream: true }); // 2 consecutive failures
    assert.equal(d.getSnapshot(0).state, 'CLOSED');
    assert.equal(d.getSnapshot(0).consecutiveFailures, 2);

    // Now downstream succeeds: clears queue and resets consecutiveFailures to 0
    d.step(100, { failDownstream: false });
    assert.equal(d.getSnapshot(100).consecutiveFailures, 0);

    // 2 more failures must NOT trip (since threshold is 3)
    d.enqueue('t', '3', {}, 200);
    d.enqueue('t', '4', {}, 200);
    d.step(200, { failDownstream: true });
    assert.equal(d.getSnapshot(200).state, 'CLOSED');
    assert.equal(d.getSnapshot(200).consecutiveFailures, 2);
  });

  it('supports updateConfig clamping, non-retroactive rate updates, and immutable recentLog copies', () => {
    const d = createDispatcher({ capacity: 10, refillRatePerSec: 2 });
    d.enqueue('t', 'k1', {}, 0);
    d.enqueue('t', 'k2', {}, 0);
    d.step(0); // 8 tokens remaining at t = 0

    // At t = 1000, with old rate 2/s -> 10 tokens; first drain down to 0 at t=0
    const d2 = createDispatcher({ capacity: 10, refillRatePerSec: 2 });
    for (let i = 0; i < 10; i += 1) d2.enqueue('t', `j_${i}`, {}, 0);
    d2.step(0); // 0 tokens at t = 0
    // Change rate at t = 1000ms: only 2 tokens accrued during [0, 1000], not 10
    d2.updateConfig({ refillRatePerSec: 10 }, 1000);
    assert.equal(d2.getSnapshot(1000).tokensRemaining, 2);

    d.updateConfig({ capacity: 2, refillRatePerSec: 4 }, 0);
    const snap = d.getSnapshot(0);
    assert.equal(snap.tokensRemaining, 2);

    const originalLen = snap.recentLog.length;
    snap.recentLog.push({ hacked: true });
    assert.equal(d.getSnapshot(0).recentLog.length, originalLen);
  });

  it('deduplicates active jobs even when dedupeTtlMs is 0, then allows immediate re-enqueue after delivery', () => {
    const d = createDispatcher({ dedupeTtlMs: 0 });
    assert.equal(d.enqueue('t', 'k1', {}, 0).accepted, true);
    assert.equal(d.enqueue('t', 'k1', {}, 50).deduped, true);

    assert.equal(d.step(100).delivered, 1);
    assert.equal(d.enqueue('t', 'k1', {}, 100).accepted, true);
  });
});
