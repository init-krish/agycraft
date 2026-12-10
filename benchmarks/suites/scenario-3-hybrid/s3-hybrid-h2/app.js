import { createDispatcher } from './engine.js';

const STEP_DELTA_MS = 500;

const els = {
  simClock: document.getElementById('sim-clock'),
  headerCircuitPill: document.getElementById('header-circuit-pill'),
  headerCircuitState: document.getElementById('header-circuit-state'),
  headerEpoch: document.getElementById('header-epoch'),
  pauseMotionToggle: document.getElementById('pause-motion-toggle'),
  btnReset: document.getElementById('btn-reset'),

  topicSelect: document.getElementById('topic-select'),
  btnBurst: document.getElementById('btn-burst'),
  btnDedupe: document.getElementById('btn-dedupe'),
  btnStep: document.getElementById('btn-step'),
  faultToggle: document.getElementById('fault-toggle'),
  autotickToggle: document.getElementById('autotick-toggle'),

  sliderCapacity: document.getElementById('slider-capacity'),
  sliderRate: document.getElementById('slider-rate'),
  sliderThreshold: document.getElementById('slider-threshold'),
  sliderReset: document.getElementById('slider-reset'),
  sliderMaxQueue: document.getElementById('slider-maxqueue'),
  sliderTtl: document.getElementById('slider-ttl'),

  valCapacity: document.getElementById('val-capacity'),
  valRate: document.getElementById('val-rate'),
  valThreshold: document.getElementById('val-threshold'),
  valReset: document.getElementById('val-reset'),
  valMaxQueue: document.getElementById('val-maxqueue'),
  valTtl: document.getElementById('val-ttl'),

  metricTokens: document.getElementById('metric-tokens'),
  metricQueue: document.getElementById('metric-queue'),
  metricDelivered: document.getElementById('metric-delivered'),
  metricDeduped: document.getElementById('metric-deduped'),
  metricFailed: document.getElementById('metric-failed'),
  lastStepSummary: document.getElementById('last-step-summary'),

  circuitStreak: document.getElementById('circuit-streak'),
  circuitCooldown: document.getElementById('circuit-cooldown'),
  nodeClosed: document.getElementById('node-CLOSED'),
  nodeOpen: document.getElementById('node-OPEN'),
  nodeHalfOpen: document.getElementById('node-HALF_OPEN'),
  edgeCloseOpen: document.getElementById('edge-close-open'),
  edgeOpenHalf: document.getElementById('edge-open-half'),
  edgeHalfClose: document.getElementById('edge-half-close'),
  edgeHalfOpen: document.getElementById('edge-half-open'),

  topicBucketsList: document.getElementById('topic-buckets-list'),
  logCount: document.getElementById('log-count'),
  eventLog: document.getElementById('event-log'),
};

let simTimeMs = 0;
let batchSeq = 1;
let dedupeSeq = 1;
let autoTickTimer = null;
let previousState = 'CLOSED';
let activeTransitionEdge = null;
let lastOutcome = null;

function readPolicyConfig() {
  return {
    capacity: Number(els.sliderCapacity.value),
    refillRatePerSec: Number(els.sliderRate.value),
    failureThreshold: Number(els.sliderThreshold.value),
    resetTimeoutMs: Number(els.sliderReset.value),
    maxQueue: Number(els.sliderMaxQueue.value),
    dedupeTtlMs: Number(els.sliderTtl.value),
  };
}

let dispatcher = createDispatcher(readPolicyConfig());

function syncSliderVisual(input, outputEl, formatFn) {
  input.style.setProperty('--attr-min', input.min || '0');
  input.style.setProperty('--attr-max', input.max || '100');
  input.style.setProperty('--control-value', input.value);
  const text = formatFn(Number(input.value));
  outputEl.textContent = text;
  input.setAttribute('aria-valuetext', text);
}

function syncAllSliders() {
  syncSliderVisual(els.sliderCapacity, els.valCapacity, (v) => `${v} ${v === 1 ? 'token' : 'tokens'}`);
  syncSliderVisual(els.sliderRate, els.valRate, (v) => `${v.toFixed(1)} / sec`);
  syncSliderVisual(els.sliderThreshold, els.valThreshold, (v) => `${v} ${v === 1 ? 'failure' : 'failures'}`);
  syncSliderVisual(els.sliderReset, els.valReset, (v) => `${v} ms`);
  syncSliderVisual(els.sliderMaxQueue, els.valMaxQueue, (v) => `${v} jobs`);
  syncSliderVisual(els.sliderTtl, els.valTtl, (v) => `${v} ms`);
}

function updateTransitionHighlight(nextState) {
  if (nextState === previousState) {
    return;
  }
  const key = `${previousState}->${nextState}`;
  const map = {
    'CLOSED->OPEN': els.edgeCloseOpen,
    'OPEN->HALF_OPEN': els.edgeOpenHalf,
    'HALF_OPEN->CLOSED': els.edgeHalfClose,
    'HALF_OPEN->OPEN': els.edgeHalfOpen,
  };
  activeTransitionEdge = map[key] ?? null;
  previousState = nextState;
}

function renderTopicBuckets(topicBuckets) {
  const entries = Object.entries(topicBuckets);
  if (entries.length === 0) {
    els.topicBucketsList.replaceChildren();
    const empty = document.createElement('p');
    empty.className = 'empty-hint';
    empty.textContent = 'No topics active yet. Send a batch to initialize a topic bucket.';
    els.topicBucketsList.appendChild(empty);
    return;
  }

  const fragment = document.createDocumentFragment();
  for (const [topic, info] of entries) {
    const row = document.createElement('div');
    row.className = 'bucket-row';

    const head = document.createElement('div');
    head.className = 'bucket-head';

    const name = document.createElement('span');
    name.className = 'mono';
    name.textContent = topic;

    const stats = document.createElement('span');
    stats.className = 'mono tabular muted';
    stats.textContent = `${info.tokens.toFixed(1)}/${info.capacity} tok · ${info.queueDepth} q`;

    head.append(name, stats);

    const track = document.createElement('div');
    track.className = 'bucket-track';

    const fill = document.createElement('div');
    fill.className = 'bucket-fill';
    const ratio = info.capacity > 0 ? Math.max(0, Math.min(1, info.tokens / info.capacity)) : 0;
    fill.style.transform = `scaleX(${ratio})`;

    track.appendChild(fill);
    row.append(head, track);
    fragment.appendChild(row);
  }

  els.topicBucketsList.replaceChildren(fragment);
}

function renderLog(recentLog) {
  els.logCount.textContent = `${recentLog.length} ${recentLog.length === 1 ? 'event' : 'events'}`;

  if (recentLog.length === 0) {
    const empty = document.createElement('li');
    empty.className = 'log-empty';
    empty.textContent = 'Enqueue webhooks or click Step +500ms to inspect dispatch decisions.';
    els.eventLog.replaceChildren(empty);
    return;
  }

  const fragment = document.createDocumentFragment();
  for (let i = recentLog.length - 1; i >= 0; i -= 1) {
    const entry = recentLog[i];
    const li = document.createElement('li');
    li.className = 'log-item mono';

    const ts = document.createElement('span');
    ts.className = 'log-ts tabular';
    ts.textContent = `${entry.ts}ms`;

    const tag = document.createElement('span');
    tag.className = 'log-tag';
    tag.dataset.level = entry.level;
    tag.textContent = entry.event;

    const detail = document.createElement('span');
    detail.className = 'log-detail';
    const prefix = entry.topic ? `[${entry.topic}${entry.key ? `:${entry.key}` : ''}] ` : '';
    detail.textContent = `${prefix}${entry.detail}`;

    li.append(ts, tag, detail);
    fragment.appendChild(li);
  }

  els.eventLog.replaceChildren(fragment);
}

function render() {
  const cfg = readPolicyConfig();
  const snap = dispatcher.getSnapshot(simTimeMs);

  updateTransitionHighlight(snap.state);

  els.simClock.textContent = `${simTimeMs} ms`;
  els.headerCircuitPill.dataset.state = snap.state;
  els.headerCircuitState.textContent = snap.state;
  els.headerEpoch.textContent = `ep.${snap.epoch}`;

  els.metricTokens.textContent = snap.tokensRemaining.toFixed(1);
  els.metricQueue.textContent = `${snap.queueDepth} / ${cfg.maxQueue}`;
  els.metricDelivered.textContent = String(snap.deliveredCount);
  els.metricDeduped.textContent = String(snap.dedupedCount);
  els.metricFailed.textContent = String(snap.failedCount);

  if (lastOutcome) {
    els.lastStepSummary.textContent =
      `+${lastOutcome.delivered} delivered · ${lastOutcome.droppedRateLimited} rate-dropped · ` +
      `${lastOutcome.deferred} deferred · ${lastOutcome.circuitBlocked} circuit-blocked`;
  } else {
    els.lastStepSummary.textContent = 'No steps executed yet';
  }

  els.circuitStreak.textContent = `Failures: ${snap.consecutiveFailures} / ${cfg.failureThreshold}`;
  if (snap.state === 'OPEN') {
    els.circuitCooldown.textContent = `Cooldown: ${snap.resetRemainingMs}ms left`;
  } else if (snap.state === 'HALF_OPEN') {
    els.circuitCooldown.textContent = 'Cooldown: probe armed';
  } else {
    els.circuitCooldown.textContent = 'Cooldown: ready';
  }

  els.nodeClosed.classList.toggle('is-active', snap.state === 'CLOSED');
  els.nodeOpen.classList.toggle('is-active', snap.state === 'OPEN');
  els.nodeHalfOpen.classList.toggle('is-active', snap.state === 'HALF_OPEN');

  for (const edge of [els.edgeCloseOpen, els.edgeOpenHalf, els.edgeHalfClose, els.edgeHalfOpen]) {
    edge.classList.toggle('is-highlighted', edge === activeTransitionEdge);
  }

  renderTopicBuckets(snap.topicBuckets);
  renderLog(snap.recentLog);
}

function runStep() {
  simTimeMs += STEP_DELTA_MS;
  lastOutcome = dispatcher.step(simTimeMs, {
    failDownstream: els.faultToggle.checked,
  });
  render();
}

function handleBurst() {
  const topic = els.topicSelect.value;
  for (let i = 0; i < 8; i += 1) {
    const key = `wh_${batchSeq++}`;
    dispatcher.enqueue(topic, key, { batch: true, seq: batchSeq - 1 }, simTimeMs);
  }
  render();
}

function handleDedupeTest() {
  const topic = els.topicSelect.value;
  const key = `dedupe_${dedupeSeq++}`;
  for (let i = 0; i < 3; i += 1) {
    dispatcher.enqueue(topic, key, { attempt: i + 1 }, simTimeMs);
  }
  render();
}

function handleConfigChange() {
  syncAllSliders();
  dispatcher.updateConfig(readPolicyConfig(), simTimeMs);
  render();
}

function stopAutoTick() {
  if (autoTickTimer !== null) {
    clearInterval(autoTickTimer);
    autoTickTimer = null;
  }
}

function handleReset() {
  stopAutoTick();
  els.autotickToggle.checked = false;
  els.faultToggle.checked = false;
  simTimeMs = 0;
  batchSeq = 1;
  dedupeSeq = 1;
  previousState = 'CLOSED';
  activeTransitionEdge = null;
  lastOutcome = null;
  dispatcher = createDispatcher(readPolicyConfig());
  render();
}

els.btnBurst.addEventListener('click', handleBurst);
els.btnDedupe.addEventListener('click', handleDedupeTest);
els.btnStep.addEventListener('click', runStep);
els.btnReset.addEventListener('click', handleReset);

els.autotickToggle.addEventListener('change', () => {
  if (els.autotickToggle.checked) {
    stopAutoTick();
    autoTickTimer = setInterval(runStep, STEP_DELTA_MS);
  } else {
    stopAutoTick();
  }
});

els.pauseMotionToggle.addEventListener('change', () => {
  if (els.pauseMotionToggle.checked) {
    document.documentElement.dataset.motion = 'paused';
  } else {
    delete document.documentElement.dataset.motion;
  }
});

for (const slider of [
  els.sliderCapacity,
  els.sliderRate,
  els.sliderThreshold,
  els.sliderReset,
  els.sliderMaxQueue,
  els.sliderTtl,
]) {
  slider.addEventListener('input', handleConfigChange);
}

syncAllSliders();
render();
