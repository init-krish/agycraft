/**
 * RelayGate core dispatcher engine.
 * Zero-dependency ES module implementing per-topic token-bucket rate limiting,
 * idempotency deduplication, bounded queue backpressure, and a 3-state circuit breaker.
 */

const CIRCUIT_STATES = Object.freeze({
  CLOSED: 'CLOSED',
  OPEN: 'OPEN',
  HALF_OPEN: 'HALF_OPEN',
});

const MAX_DEFER_STEPS = 4;
const MAX_LOG_ENTRIES = 120;

/**
 * Creates a deterministic webhook/event dispatcher instance.
 *
 * @param {object} [options]
 * @param {number} [options.capacity=5] Max burst tokens per topic bucket.
 * @param {number} [options.refillRatePerSec=2] Token refill rate per second per topic.
 * @param {number} [options.failureThreshold=3] Consecutive downstream failures before opening circuit.
 * @param {number} [options.resetTimeoutMs=3000] Cooldown in OPEN state before transitioning to HALF_OPEN.
 * @param {number} [options.maxQueue=50] Maximum total queued jobs across all topics.
 * @param {number} [options.dedupeTtlMs=10000] TTL for delivered idempotency keys.
 */
export function createDispatcher({
  capacity = 5,
  refillRatePerSec = 2,
  failureThreshold = 3,
  resetTimeoutMs = 3000,
  maxQueue = 50,
  dedupeTtlMs = 10000,
} = {}) {
  const config = {
    capacity: Math.max(1, Number(capacity) || 5),
    refillRatePerSec: Math.max(0, Number(refillRatePerSec) ?? 2),
    failureThreshold: Math.max(1, Number(failureThreshold) || 3),
    resetTimeoutMs: Math.max(100, Number(resetTimeoutMs) || 3000),
    maxQueue: Math.max(1, Number(maxQueue) || 50),
    dedupeTtlMs: Math.max(0, Number(dedupeTtlMs) ?? 10000),
  };

  /** @type {Map<string, Array<{ topic: string, idempotencyKey: string, payload: unknown, enqueuedAtMs: number, deferCount: number }>>} */
  const topicQueues = new Map();

  /** @type {Map<string, { tokens: number, lastRefillMs: number }>} */
  const topicBuckets = new Map();

  /** @type {Set<string>} */
  const activeKeys = new Set();

  /** @type {Map<string, number>} key -> expiresAtMs */
  const dedupeCache = new Map();

  let state = CIRCUIT_STATES.CLOSED;
  let consecutiveFailures = 0;
  let openedAtMs = null;

  let deliveredCount = 0;
  let dedupedCount = 0;
  let failedCount = 0;
  let logSeq = 0;
  let lastActiveTopic = null;

  /** @type {Array<{ id: number, timeMs: number, level: string, event: string, topic: string, key: string, message: string }>} */
  const recentLog = [];

  function resolveNow(nowMs) {
    return typeof nowMs === 'number' && Number.isFinite(nowMs) ? nowMs : Date.now();
  }

  function pushLog(timeMs, level, event, topic, key, message) {
    logSeq += 1;
    recentLog.unshift({
      id: logSeq,
      timeMs,
      level,
      event,
      topic: topic || '-',
      key: key || '-',
      message,
    });
    if (recentLog.length > MAX_LOG_ENTRIES) {
      recentLog.length = MAX_LOG_ENTRIES;
    }
  }

  function pruneDedupeCache(now) {
    for (const [key, expiresAtMs] of dedupeCache.entries()) {
      if (now >= expiresAtMs) {
        dedupeCache.delete(key);
      }
    }
  }

  function ensureBucket(topic, now) {
    let bucket = topicBuckets.get(topic);
    if (!bucket) {
      bucket = {
        tokens: config.capacity,
        lastRefillMs: now,
      };
      topicBuckets.set(topic, bucket);
      return bucket;
    }

    const elapsedMs = Math.max(0, now - bucket.lastRefillMs);
    if (elapsedMs > 0) {
      const gained = (elapsedMs / 1000) * config.refillRatePerSec;
      bucket.tokens = Math.min(config.capacity, bucket.tokens + gained);
      bucket.lastRefillMs = now;
    } else if (bucket.tokens > config.capacity) {
      bucket.tokens = config.capacity;
    }
    return bucket;
  }

  function syncCircuitState(now) {
    if (state === CIRCUIT_STATES.OPEN && openedAtMs !== null) {
      if (now - openedAtMs >= config.resetTimeoutMs) {
        state = CIRCUIT_STATES.HALF_OPEN;
        pushLog(
          now,
          'warn',
          'CIRCUIT_HALF_OPEN',
          'circuit',
          '-',
          `Reset timeout (${config.resetTimeoutMs}ms) elapsed; probing downstream`
        );
      }
    }
  }

  function getTotalQueueDepth() {
    let total = 0;
    for (const queue of topicQueues.values()) {
      total += queue.length;
    }
    return total;
  }

  function getOrCreateQueue(topic) {
    let queue = topicQueues.get(topic);
    if (!queue) {
      queue = [];
      topicQueues.set(topic, queue);
    }
    return queue;
  }

  /**
   * Enqueues a job for a topic, coalescing duplicate active or cached idempotency keys
   * and enforcing maxQueue backpressure.
   */
  function enqueue(topic, idempotencyKey, payload, nowMs) {
    const now = resolveNow(nowMs);
    const normalizedTopic = String(topic || 'default');
    const hasKey = idempotencyKey !== undefined && idempotencyKey !== null && idempotencyKey !== '';
    const normalizedKey = hasKey ? String(idempotencyKey) : '';

    lastActiveTopic = normalizedTopic;
    ensureBucket(normalizedTopic, now);
    pruneDedupeCache(now);

    if (hasKey && (activeKeys.has(normalizedKey) || dedupeCache.has(normalizedKey))) {
      dedupedCount += 1;
      const source = activeKeys.has(normalizedKey) ? 'active queue' : 'TTL cache';
      pushLog(
        now,
        'muted',
        'DEDUPED',
        normalizedTopic,
        normalizedKey,
        `Coalesced duplicate idempotency key (${source})`
      );
      return {
        accepted: false,
        deduped: true,
        backpressured: false,
        reason: 'duplicate',
      };
    }

    if (getTotalQueueDepth() >= config.maxQueue) {
      pushLog(
        now,
        'error',
        'BACKPRESSURE',
        normalizedTopic,
        normalizedKey || '-',
        `Queue full (${config.maxQueue}/${config.maxQueue}); rejected job`
      );
      return {
        accepted: false,
        deduped: false,
        backpressured: true,
        reason: 'max_queue',
      };
    }

    const queue = getOrCreateQueue(normalizedTopic);
    queue.push({
      topic: normalizedTopic,
      idempotencyKey: normalizedKey,
      payload: payload ?? {},
      enqueuedAtMs: now,
      deferCount: 0,
    });

    if (hasKey) {
      activeKeys.add(normalizedKey);
    }

    pushLog(
      now,
      'info',
      'ENQUEUED',
      normalizedTopic,
      normalizedKey || '-',
      `Queued on "${normalizedTopic}" (depth ${getTotalQueueDepth()}/${config.maxQueue})`
    );

    return {
      accepted: true,
      deduped: false,
      backpressured: false,
      reason: null,
    };
  }

  function processJobInStep(job, bucket, now, failDownstream, stepStats, probeTracker) {
    if (state === CIRCUIT_STATES.OPEN) {
      stepStats.circuitBlocked += 1;
      return { keepInQueue: true };
    }

    if (state === CIRCUIT_STATES.HALF_OPEN && probeTracker.used) {
      stepStats.deferred += 1;
      return { keepInQueue: true };
    }

    if (bucket.tokens < 1) {
      job.deferCount += 1;
      if (job.deferCount > MAX_DEFER_STEPS) {
        if (job.idempotencyKey) {
          activeKeys.delete(job.idempotencyKey);
        }
        stepStats.droppedRateLimited += 1;
        pushLog(
          now,
          'warn',
          'RATE_DROPPED',
          job.topic,
          job.idempotencyKey || '-',
          `Dropped after ${MAX_DEFER_STEPS} rate-limited deferrals`
        );
        return { keepInQueue: false };
      }
      stepStats.deferred += 1;
      return { keepInQueue: true };
    }

    // Consume one token and attempt downstream delivery.
    bucket.tokens -= 1;
    const isProbe = state === CIRCUIT_STATES.HALF_OPEN;
    if (isProbe) {
      probeTracker.used = true;
    }

    if (failDownstream) {
      failedCount += 1;
      consecutiveFailures += 1;
      if (job.idempotencyKey) {
        activeKeys.delete(job.idempotencyKey);
      }

      if (isProbe) {
        state = CIRCUIT_STATES.OPEN;
        openedAtMs = now;
        pushLog(
          now,
          'error',
          'CIRCUIT_REOPENED',
          job.topic,
          job.idempotencyKey || '-',
          `Half-open probe failed (503); circuit re-opened for ${config.resetTimeoutMs}ms`
        );
      } else {
        pushLog(
          now,
          'error',
          'DOWNSTREAM_503',
          job.topic,
          job.idempotencyKey || '-',
          `Delivery failed (streak ${consecutiveFailures}/${config.failureThreshold})`
        );
        if (consecutiveFailures >= config.failureThreshold) {
          state = CIRCUIT_STATES.OPEN;
          openedAtMs = now;
          pushLog(
            now,
            'error',
            'CIRCUIT_OPEN',
            'circuit',
            '-',
            `Failure threshold reached (${consecutiveFailures}); circuit OPEN`
          );
        }
      }
      return { keepInQueue: false };
    }

    // Downstream delivery succeeded.
    deliveredCount += 1;
    stepStats.delivered += 1;
    consecutiveFailures = 0;

    if (job.idempotencyKey) {
      activeKeys.delete(job.idempotencyKey);
      if (config.dedupeTtlMs > 0) {
        dedupeCache.set(job.idempotencyKey, now + config.dedupeTtlMs);
      }
    }

    if (isProbe) {
      state = CIRCUIT_STATES.CLOSED;
      openedAtMs = null;
      pushLog(
        now,
        'success',
        'CIRCUIT_CLOSED',
        job.topic,
        job.idempotencyKey || '-',
        'Half-open probe succeeded; circuit recovered to CLOSED'
      );
    } else {
      pushLog(
        now,
        'success',
        'DELIVERED',
        job.topic,
        job.idempotencyKey || '-',
        `Delivered (tokens left ${bucket.tokens.toFixed(1)}/${config.capacity})`
      );
    }

    return { keepInQueue: false };
  }

  /**
   * Advances the dispatcher at `nowMs`, draining deliverable jobs fairly across topics
   * while honoring per-topic token buckets and the 3-state circuit breaker.
   */
  function step(nowMs, { failDownstream = false } = {}) {
    const now = resolveNow(nowMs);
    pruneDedupeCache(now);
    syncCircuitState(now);

    const stepStats = {
      delivered: 0,
      droppedRateLimited: 0,
      deferred: 0,
      circuitBlocked: 0,
    };

    const probeTracker = { used: false };

    // Snapshot per-topic pending counts so deferred jobs are not revisited in the same step.
    const topicWork = [];
    for (const [topic, queue] of topicQueues.entries()) {
      ensureBucket(topic, now);
      if (queue.length > 0) {
        topicWork.push({
          topic,
          queue,
          bucket: topicBuckets.get(topic),
          remainingToInspect: queue.length,
        });
      }
    }

    let madePass = true;
    while (madePass) {
      madePass = false;
      for (const entry of topicWork) {
        if (entry.remainingToInspect <= 0 || entry.queue.length === 0) {
          continue;
        }
        madePass = true;
        entry.remainingToInspect -= 1;

        const job = entry.queue.shift();
        const { keepInQueue } = processJobInStep(
          job,
          entry.bucket,
          now,
          failDownstream,
          stepStats,
          probeTracker
        );
        if (keepInQueue) {
          entry.queue.push(job);
        }
      }
    }

    return stepStats;
  }

  /**
   * Returns a synchronized point-in-time snapshot of dispatcher state.
   */
  function getSnapshot(nowMs, topicFilter) {
    const now = resolveNow(nowMs);
    pruneDedupeCache(now);
    syncCircuitState(now);

    for (const topic of topicQueues.keys()) {
      ensureBucket(topic, now);
    }

    const targetTopic =
      topicFilter ||
      (lastActiveTopic && topicBuckets.has(lastActiveTopic) ? lastActiveTopic : null) ||
      topicBuckets.keys().next().value ||
      null;

    const primaryBucket = targetTopic ? ensureBucket(targetTopic, now) : null;
    const tokensRemaining = primaryBucket
      ? Number(primaryBucket.tokens.toFixed(2))
      : config.capacity;

    const topics = {};
    for (const [topic, bucket] of topicBuckets.entries()) {
      const queue = topicQueues.get(topic);
      topics[topic] = {
        tokensRemaining: Number(bucket.tokens.toFixed(2)),
        queueDepth: queue ? queue.length : 0,
      };
    }

    const openRemainingMs =
      state === CIRCUIT_STATES.OPEN && openedAtMs !== null
        ? Math.max(0, config.resetTimeoutMs - (now - openedAtMs))
        : 0;

    return {
      state,
      tokensRemaining,
      queueDepth: getTotalQueueDepth(),
      deliveredCount,
      dedupedCount,
      failedCount,
      recentLog: recentLog.slice(),
      // Extended telemetry for UI inspection without affecting required fields
      consecutiveFailures,
      failureThreshold: config.failureThreshold,
      capacity: config.capacity,
      refillRatePerSec: config.refillRatePerSec,
      resetTimeoutMs: config.resetTimeoutMs,
      maxQueue: config.maxQueue,
      openRemainingMs,
      activeDedupeKeys: activeKeys.size + dedupeCache.size,
      topics,
    };
  }

  /**
   * Allows live parameter adjustments from UI controls while preserving active queue & circuit state.
   */
  function updateConfig(partial = {}) {
    if (partial.capacity !== undefined) {
      config.capacity = Math.max(1, Number(partial.capacity) || 1);
      for (const bucket of topicBuckets.values()) {
        bucket.tokens = Math.min(bucket.tokens, config.capacity);
      }
    }
    if (partial.refillRatePerSec !== undefined) {
      config.refillRatePerSec = Math.max(0, Number(partial.refillRatePerSec) || 0);
    }
    if (partial.failureThreshold !== undefined) {
      config.failureThreshold = Math.max(1, Number(partial.failureThreshold) || 1);
    }
    if (partial.resetTimeoutMs !== undefined) {
      config.resetTimeoutMs = Math.max(100, Number(partial.resetTimeoutMs) || 100);
    }
  }

  return {
    enqueue,
    step,
    getSnapshot,
    updateConfig,
  };
}
