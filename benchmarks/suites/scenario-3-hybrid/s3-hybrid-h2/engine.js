/**
 * RelayGate Engine — Pure zero-dependency webhook dispatcher state machine.
 * Enforces per-topic token-bucket rate limits, active + TTL idempotency
 * coalescing, bounded queue backpressure, and a 3-state circuit breaker.
 */

const CIRCUIT_STATES = Object.freeze({
  CLOSED: 'CLOSED',
  OPEN: 'OPEN',
  HALF_OPEN: 'HALF_OPEN',
});

const TOKEN_EPSILON = 1e-12;
const MAX_LOG_ENTRIES = 60;

function assertNonNegativeFinite(value, name) {
  if (typeof value !== 'number' || !Number.isFinite(value) || value < 0) {
    throw new RangeError(`${name} must be a finite number >= 0`);
  }
}

function assertPositiveFinite(value, name) {
  if (typeof value !== 'number' || !Number.isFinite(value) || value <= 0) {
    throw new RangeError(`${name} must be a finite number > 0`);
  }
}

function assertPositiveInt(value, name) {
  if (typeof value !== 'number' || !Number.isInteger(value) || value < 1) {
    throw new RangeError(`${name} must be an integer >= 1`);
  }
}

function assertNonEmptyString(value, name) {
  if (typeof value !== 'string' || value.length === 0) {
    throw new TypeError(`${name} must be a non-empty string`);
  }
}

function roundTokens(value) {
  return Math.round(value * 1000) / 1000;
}

function normalizeConfig(raw = {}) {
  const config = {
    capacity: raw.capacity ?? 5,
    refillRatePerSec: raw.refillRatePerSec ?? 2,
    failureThreshold: raw.failureThreshold ?? 3,
    resetTimeoutMs: raw.resetTimeoutMs ?? 3000,
    maxQueue: raw.maxQueue ?? 50,
    dedupeTtlMs: raw.dedupeTtlMs ?? 10000,
    rateLimitMode: raw.rateLimitMode ?? 'drop',
    overflowPolicy: raw.overflowPolicy ?? 'reject',
  };

  assertPositiveFinite(config.capacity, 'capacity');
  assertNonNegativeFinite(config.refillRatePerSec, 'refillRatePerSec');
  assertPositiveInt(config.failureThreshold, 'failureThreshold');
  assertNonNegativeFinite(config.resetTimeoutMs, 'resetTimeoutMs');
  assertPositiveInt(config.maxQueue, 'maxQueue');
  assertNonNegativeFinite(config.dedupeTtlMs, 'dedupeTtlMs');

  if (config.rateLimitMode !== 'drop' && config.rateLimitMode !== 'defer') {
    throw new RangeError("rateLimitMode must be 'drop' or 'defer'");
  }
  if (config.overflowPolicy !== 'reject' && config.overflowPolicy !== 'evict-oldest') {
    throw new RangeError("overflowPolicy must be 'reject' or 'evict-oldest'");
  }

  return config;
}

/**
 * Per-topic token bucket store with fractional refill and monotonic clock guard.
 */
function createTopicBucketStore(getConfig) {
  const buckets = new Map();

  function ensure(topic, nowMs) {
    let bucket = buckets.get(topic);
    if (!bucket) {
      const { capacity } = getConfig();
      bucket = { tokens: capacity, lastRefillMs: nowMs };
      buckets.set(topic, bucket);
    }
    return bucket;
  }

  function projectTokens(bucket, nowMs) {
    const { capacity, refillRatePerSec } = getConfig();
    const elapsedMs = Math.max(0, nowMs - bucket.lastRefillMs);
    const added = (elapsedMs * refillRatePerSec) / 1000;
    return Math.min(capacity, bucket.tokens + added);
  }

  function refillAll(nowMs) {
    for (const bucket of buckets.values()) {
      bucket.tokens = projectTokens(bucket, nowMs);
      if (nowMs > bucket.lastRefillMs) {
        bucket.lastRefillMs = nowMs;
      }
    }
  }

  function tryConsume(topic) {
    const bucket = buckets.get(topic);
    if (!bucket || bucket.tokens + TOKEN_EPSILON < 1) {
      return false;
    }
    bucket.tokens = Math.max(0, bucket.tokens - 1);
    return true;
  }

  function clampToCapacity(newCapacity) {
    for (const bucket of buckets.values()) {
      if (bucket.tokens > newCapacity) {
        bucket.tokens = newCapacity;
      }
    }
  }

  function snapshot(nowMs, queue) {
    const { capacity } = getConfig();
    const queuedPerTopic = new Map();
    for (const job of queue) {
      queuedPerTopic.set(job.topic, (queuedPerTopic.get(job.topic) ?? 0) + 1);
    }

    const topicBuckets = {};
    let minTokens = Infinity;

    for (const [topic, bucket] of buckets.entries()) {
      const projected = roundTokens(projectTokens(bucket, nowMs));
      if (projected < minTokens) {
        minTokens = projected;
      }
      topicBuckets[topic] = {
        tokens: projected,
        capacity,
        queueDepth: queuedPerTopic.get(topic) ?? 0,
      };
    }

    const tokensRemaining = buckets.size === 0 ? capacity : minTokens;
    return { tokensRemaining, topicBuckets };
  }

  return { ensure, refillAll, tryConsume, clampToCapacity, snapshot };
}

/**
 * Tracks active in-queue keys and TTL-cached delivered keys.
 */
function createIdempotencyLedger(getConfig) {
  const active = new Map(); // compositeKey -> job ref
  const delivered = new Map(); // compositeKey -> deliveredAtMs

  function pruneExpired(nowMs) {
    const { dedupeTtlMs } = getConfig();
    for (const [key, deliveredAtMs] of delivered.entries()) {
      if (nowMs - deliveredAtMs >= dedupeTtlMs) {
        delivered.delete(key);
      }
    }
  }

  function checkDuplicate(compositeKey, nowMs) {
    if (active.has(compositeKey)) {
      return { isDuplicate: true, reason: 'active_duplicate', activeJob: active.get(compositeKey) };
    }
    const deliveredAtMs = delivered.get(compositeKey);
    if (deliveredAtMs !== undefined) {
      const { dedupeTtlMs } = getConfig();
      if (nowMs - deliveredAtMs < dedupeTtlMs) {
        return { isDuplicate: true, reason: 'cached_duplicate', activeJob: null };
      }
      delivered.delete(compositeKey);
    }
    return { isDuplicate: false, reason: null, activeJob: null };
  }

  function markActive(compositeKey, job) {
    active.set(compositeKey, job);
  }

  function releaseActive(compositeKey) {
    active.delete(compositeKey);
  }

  function markDelivered(compositeKey, nowMs) {
    active.delete(compositeKey);
    const { dedupeTtlMs } = getConfig();
    if (dedupeTtlMs > 0) {
      delivered.set(compositeKey, nowMs);
    }
  }

  return { pruneExpired, checkDuplicate, markActive, releaseActive, markDelivered };
}

/**
 * 3-state circuit breaker with monotonic epoch tracking.
 */
function createCircuitBreaker(getConfig, log) {
  let state = CIRCUIT_STATES.CLOSED;
  let consecutiveFailures = 0;
  let openedAtMs = null;
  let epoch = 1;

  function effectiveState(nowMs) {
    if (state === CIRCUIT_STATES.OPEN && openedAtMs !== null) {
      const { resetTimeoutMs } = getConfig();
      if (nowMs - openedAtMs >= resetTimeoutMs) {
        return CIRCUIT_STATES.HALF_OPEN;
      }
    }
    return state;
  }

  function syncCooldown(nowMs) {
    if (state === CIRCUIT_STATES.OPEN && openedAtMs !== null) {
      const { resetTimeoutMs } = getConfig();
      if (nowMs - openedAtMs >= resetTimeoutMs) {
        state = CIRCUIT_STATES.HALF_OPEN;
        consecutiveFailures = 0;
        epoch += 1;
        log('warn', 'CIRCUIT_HALF_OPEN', null, null, `Cooldown ${resetTimeoutMs}ms elapsed; canary probe armed (epoch ${epoch})`, nowMs);
      }
    }
    return state;
  }

  function recordSuccess(nowMs) {
    const previous = state;
    consecutiveFailures = 0;
    if (previous === CIRCUIT_STATES.HALF_OPEN) {
      state = CIRCUIT_STATES.CLOSED;
      openedAtMs = null;
      epoch += 1;
      log('ok', 'CIRCUIT_CLOSED', null, null, `Canary probe succeeded; circuit closed (epoch ${epoch})`, nowMs);
    }
  }

  function recordFailure(nowMs, topic, key) {
    const { failureThreshold } = getConfig();
    if (state === CIRCUIT_STATES.HALF_OPEN) {
      state = CIRCUIT_STATES.OPEN;
      openedAtMs = nowMs;
      consecutiveFailures = 1;
      epoch += 1;
      log('error', 'CIRCUIT_REOPENED', topic, key, `Half-open probe failed (503); re-opened circuit (epoch ${epoch})`, nowMs);
      return;
    }

    consecutiveFailures += 1;
    if (consecutiveFailures >= failureThreshold) {
      state = CIRCUIT_STATES.OPEN;
      openedAtMs = nowMs;
      epoch += 1;
      log(
        'error',
        'CIRCUIT_OPENED',
        topic,
        key,
        `Failure threshold ${failureThreshold} reached; circuit opened (epoch ${epoch})`,
        nowMs,
      );
    }
  }

  function snapshot(nowMs) {
    const eff = effectiveState(nowMs);
    const { resetTimeoutMs } = getConfig();
    let resetRemainingMs = 0;
    if (eff === CIRCUIT_STATES.OPEN && openedAtMs !== null) {
      resetRemainingMs = Math.max(0, resetTimeoutMs - Math.max(0, nowMs - openedAtMs));
    }
    return {
      state: eff,
      epoch,
      consecutiveFailures,
      resetRemainingMs,
    };
  }

  return {
    syncCooldown,
    recordSuccess,
    recordFailure,
    snapshot,
    get rawState() {
      return state;
    },
  };
}

/**
 * Creates a RelayGate webhook dispatcher instance.
 */
export function createDispatcher(options = {}) {
  let config = normalizeConfig(options);
  const getConfig = () => config;

  const queue = [];
  const logs = [];
  let nextJobSeq = 1;
  let nextLogSeq = 1;

  let deliveredCount = 0;
  let dedupedCount = 0;
  let failedCount = 0;

  function addLog(level, event, topic, key, detail, ts) {
    logs.push({
      seq: nextLogSeq++,
      ts,
      level,
      event,
      topic,
      key,
      detail,
    });
    if (logs.length > MAX_LOG_ENTRIES) {
      logs.shift();
    }
  }

  const buckets = createTopicBucketStore(getConfig);
  const ledger = createIdempotencyLedger(getConfig);
  const breaker = createCircuitBreaker(getConfig, addLog);

  function enqueue(topic, idempotencyKey, payload, nowMs) {
    assertNonEmptyString(topic, 'topic');
    assertNonEmptyString(idempotencyKey, 'idempotencyKey');
    assertNonNegativeFinite(nowMs, 'nowMs');

    ledger.pruneExpired(nowMs);

    const compositeKey = `${topic}\0${idempotencyKey}`;
    const dup = ledger.checkDuplicate(compositeKey, nowMs);
    if (dup.isDuplicate) {
      dedupedCount += 1;
      if (dup.activeJob) {
        dup.activeJob.coalescedCount += 1;
      }
      addLog(
        'warn',
        'DEDUPE_COALESCED',
        topic,
        idempotencyKey,
        `Coalesced ${dup.reason === 'active_duplicate' ? 'active queued' : 'TTL-cached'} key`,
        nowMs,
      );
      return {
        accepted: false,
        deduped: true,
        coalesced: true,
        reason: dup.reason,
        jobId: dup.activeJob ? dup.activeJob.id : null,
        queueDepth: queue.length,
      };
    }

    let evicted = false;
    if (queue.length >= config.maxQueue) {
      if (config.overflowPolicy === 'reject') {
        addLog(
          'error',
          'BACKPRESSURE_REJECT',
          topic,
          idempotencyKey,
          `Rejected at maxQueue=${config.maxQueue}`,
          nowMs,
        );
        return {
          accepted: false,
          deduped: false,
          coalesced: false,
          evicted: false,
          reason: 'max_queue',
          jobId: null,
          queueDepth: queue.length,
        };
      }

      const oldest = queue.shift();
      if (oldest) {
        ledger.releaseActive(oldest.compositeKey);
        evicted = true;
        addLog(
          'warn',
          'QUEUE_EVICTED',
          oldest.topic,
          oldest.idempotencyKey,
          `Evicted oldest queued job #${oldest.id} at maxQueue=${config.maxQueue}`,
          nowMs,
        );
      }
    }

    buckets.ensure(topic, nowMs);
    const job = {
      id: nextJobSeq++,
      topic,
      idempotencyKey,
      compositeKey,
      payload,
      enqueuedAtMs: nowMs,
      attempts: 0,
      coalescedCount: 0,
    };

    queue.push(job);
    ledger.markActive(compositeKey, job);
    addLog('info', 'ENQUEUED', topic, idempotencyKey, `Queued job #${job.id} (depth ${queue.length})`, nowMs);

    return {
      accepted: true,
      deduped: false,
      coalesced: false,
      evicted,
      reason: null,
      jobId: job.id,
      queueDepth: queue.length,
    };
  }

  function step(nowMs, { failDownstream = false } = {}) {
    assertNonNegativeFinite(nowMs, 'nowMs');

    ledger.pruneExpired(nowMs);
    buckets.refillAll(nowMs);
    breaker.syncCooldown(nowMs);

    let delivered = 0;
    let droppedRateLimited = 0;
    let deferred = 0;
    let circuitBlocked = 0;

    if (queue.length === 0) {
      return { delivered, droppedRateLimited, deferred, circuitBlocked };
    }

    const batch = queue.splice(0, queue.length);
    const remaining = [];
    let halfOpenProbeDispatched = false;

    for (let i = 0; i < batch.length; i += 1) {
      const job = batch[i];
      const currentState = breaker.rawState;

      // Circuit OPEN blocks all remaining jobs without touching token buckets.
      if (currentState === CIRCUIT_STATES.OPEN) {
        circuitBlocked += 1;
        remaining.push(job);
        continue;
      }

      // Single-probe invariant: once the canary probe succeeded and closed the circuit
      // within this step tick, remaining queued jobs wait until the next step().
      if (halfOpenProbeDispatched) {
        deferred += 1;
        remaining.push(job);
        continue;
      }

      // Enforce per-topic token-bucket rate limit before hitting downstream.
      const hasToken = buckets.tryConsume(job.topic);
      if (!hasToken) {
        if (config.rateLimitMode === 'defer') {
          deferred += 1;
          remaining.push(job);
          addLog('warn', 'RATE_LIMITED_DEFER', job.topic, job.idempotencyKey, `Deferred job #${job.id} (0 tokens)`, nowMs);
        } else {
          droppedRateLimited += 1;
          ledger.releaseActive(job.compositeKey);
          addLog('warn', 'RATE_LIMITED_DROP', job.topic, job.idempotencyKey, `Dropped job #${job.id} (429 rate limited)`, nowMs);
        }
        continue;
      }

      const wasHalfOpen = currentState === CIRCUIT_STATES.HALF_OPEN;
      if (wasHalfOpen) {
        halfOpenProbeDispatched = true;
      }

      if (failDownstream) {
        job.attempts += 1;
        failedCount += 1;
        deferred += 1;
        remaining.push(job);
        addLog('error', 'DELIVERY_FAILED', job.topic, job.idempotencyKey, `Downstream 503 for job #${job.id} (attempt ${job.attempts})`, nowMs);
        breaker.recordFailure(nowMs, job.topic, job.idempotencyKey);
      } else {
        delivered += 1;
        deliveredCount += 1;
        ledger.markDelivered(job.compositeKey, nowMs);
        addLog(
          'ok',
          'DELIVERED',
          job.topic,
          job.idempotencyKey,
          `Delivered job #${job.id}${job.coalescedCount > 0 ? ` (+${job.coalescedCount} coalesced)` : ''}`,
          nowMs,
        );
        breaker.recordSuccess(nowMs);
      }
    }

    if (remaining.length > 0) {
      queue.push(...remaining);
    }

    if (circuitBlocked > 0) {
      addLog('warn', 'CIRCUIT_BLOCKED', null, null, `Blocked ${circuitBlocked} queued job(s) while circuit OPEN`, nowMs);
    }

    return { delivered, droppedRateLimited, deferred, circuitBlocked };
  }

  function getSnapshot(nowMs) {
    assertNonNegativeFinite(nowMs, 'nowMs');
    ledger.pruneExpired(nowMs);

    const circuitSnap = breaker.snapshot(nowMs);
    const bucketSnap = buckets.snapshot(nowMs, queue);

    return {
      state: circuitSnap.state,
      epoch: circuitSnap.epoch,
      consecutiveFailures: circuitSnap.consecutiveFailures,
      resetRemainingMs: circuitSnap.resetRemainingMs,
      tokensRemaining: bucketSnap.tokensRemaining,
      topicBuckets: bucketSnap.topicBuckets,
      queueDepth: queue.length,
      deliveredCount,
      dedupedCount,
      failedCount,
      recentLog: logs.map((entry) => ({ ...entry })),
    };
  }

  function updateConfig(partial = {}, nowMs) {
    if (nowMs !== undefined) {
      assertNonNegativeFinite(nowMs, 'nowMs');
      buckets.refillAll(nowMs);
    }
    const next = normalizeConfig({ ...config, ...partial });
    config = next;
    buckets.clampToCapacity(next.capacity);
    return { ...config };
  }

  return {
    enqueue,
    step,
    getSnapshot,
    updateConfig,
  };
}
