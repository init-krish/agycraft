import { createDispatcher } from './engine.js';

const STEP_MS = 500;
const KNOWN_TOPICS = ['webhooks', 'billing', 'alerts'];

let simNowMs = 0;
let eventCounter = 0;
let dedupeSequence = 0;
let autoTickTimer = null;
let clearedLogId = 0;
let activeLogFilter = 'all';
let prevCircuitState = 'CLOSED';
let hotEdgeId = null;
let lastStepStats = null;

const el = {
  simClock: document.getElementById('sim-clock'),
  headerStatePill: document.getElementById('header-state-pill'),
  headerStateText: document.getElementById('header-state-text'),
  btnStep: document.getElementById('btn-step'),
  btnAutotick: document.getElementById('btn-autotick'),
  autotickLabel: document.getElementById('autotick-label'),
  btnReset: document.getElementById('btn-reset'),

  topicSelect: document.getElementById('topic-select'),
  activeTopicBadge: document.getElementById('active-topic-badge'),
  btnBurst8: document.getElementById('btn-burst-8'),
  btnTestDedupe: document.getElementById('btn-test-dedupe'),
  btnSendOne: document.getElementById('btn-send-one'),
  lastActionNote: document.getElementById('last-action-note'),

  toggleFault503: document.getElementById('toggle-fault-503'),
  faultStatusTag: document.getElementById('fault-status-tag'),

  sliderCapacity: document.getElementById('slider-capacity'),
  sliderRefill: document.getElementById('slider-refill'),
  sliderThreshold: document.getElementById('slider-threshold'),
  sliderResetMs: document.getElementById('slider-reset-ms'),
  valCapacity: document.getElementById('val-capacity'),
  valRefill: document.getElementById('val-refill'),
  valThreshold: document.getElementById('val-threshold'),
  valResetMs: document.getElementById('val-reset-ms'),

  metricState: document.getElementById('metric-state'),
  metricStateSub: document.getElementById('metric-state-sub'),
  metricTokenTopic: document.getElementById('metric-token-topic'),
  metricTokens: document.getElementById('metric-tokens'),
  tokenSlots: document.getElementById('token-slots'),
  metricQueue: document.getElementById('metric-queue'),
  metricStepDelta: document.getElementById('metric-step-delta'),
  metricDelivered: document.getElementById('metric-delivered'),
  metricDeduped: document.getElementById('metric-deduped'),
  metricFailed: document.getElementById('metric-failed'),

  cooldownReadout: document.getElementById('cooldown-readout'),
  svgLabelThreshold: document.getElementById('svg-label-threshold'),
  svgLabelTimeout: document.getElementById('svg-label-timeout'),
  svgClosedSub: document.getElementById('svg-closed-sub'),
  svgOpenSub: document.getElementById('svg-open-sub'),
  svgHalfSub: document.getElementById('svg-half-sub'),
  nodeClosed: document.getElementById('node-CLOSED'),
  nodeOpen: document.getElementById('node-OPEN'),
  nodeHalfOpen: document.getElementById('node-HALF_OPEN'),
  edges: {
    'closed-open': document.getElementById('edge-closed-open'),
    'open-half': document.getElementById('edge-open-half'),
    'half-open': document.getElementById('edge-half-open'),
    'half-closed': document.getElementById('edge-half-closed'),
  },

  topicMatrix: document.getElementById('topic-matrix'),
  logList: document.getElementById('log-list'),
  btnClearLogs: document.getElementById('btn-clear-logs'),
  filterButtons: Array.from(document.querySelectorAll('.filter-btn')),
};

function readSliderConfig() {
  return {
    capacity: Number(el.sliderCapacity.value),
    refillRatePerSec: Number(el.sliderRefill.value),
    failureThreshold: Number(el.sliderThreshold.value),
    resetTimeoutMs: Number(el.sliderResetMs.value),
    maxQueue: 50,
    dedupeTtlMs: 10000,
  };
}

let dispatcher = createDispatcher(readSliderConfig());

function syncRangeSliderVisual(input) {
  input.style.setProperty('--attr-min', input.min || '0');
  input.style.setProperty('--attr-max', input.max || '100');
  input.style.setProperty('--control-value', input.value);
}

function syncAllSlidersUI() {
  const cfg = readSliderConfig();

  syncRangeSliderVisual(el.sliderCapacity);
  el.valCapacity.textContent = `${cfg.capacity} ${cfg.capacity === 1 ? 'token' : 'tokens'}`;
  el.sliderCapacity.setAttribute('aria-valuetext', el.valCapacity.textContent);

  syncRangeSliderVisual(el.sliderRefill);
  el.valRefill.textContent = `${cfg.refillRatePerSec.toFixed(1)} / sec`;
  el.sliderRefill.setAttribute('aria-valuetext', `${cfg.refillRatePerSec.toFixed(1)} tokens per second`);

  syncRangeSliderVisual(el.sliderThreshold);
  el.valThreshold.textContent = `${cfg.failureThreshold} ${cfg.failureThreshold === 1 ? 'fail' : 'fails'}`;
  el.sliderThreshold.setAttribute('aria-valuetext', `${cfg.failureThreshold} consecutive failures`);

  syncRangeSliderVisual(el.sliderResetMs);
  el.valResetMs.textContent = `${cfg.resetTimeoutMs} ms`;
  el.sliderResetMs.setAttribute('aria-valuetext', `${cfg.resetTimeoutMs} milliseconds`);
}

function updateTransitionEdgeHighlight(nextState) {
  if (nextState === prevCircuitState) {
    return;
  }
  const transitionMap = {
    'CLOSED->OPEN': 'closed-open',
    'OPEN->HALF_OPEN': 'open-half',
    'HALF_OPEN->OPEN': 'half-open',
    'HALF_OPEN->CLOSED': 'half-closed',
  };
  hotEdgeId = transitionMap[`${prevCircuitState}->${nextState}`] || null;
  prevCircuitState = nextState;
}

function matchesLogFilter(entry) {
  if (entry.id <= clearedLogId) return false;
  if (activeLogFilter === 'all') return true;
  if (activeLogFilter === 'DELIVERED') {
    return entry.event === 'DELIVERED' || entry.event === 'CIRCUIT_CLOSED';
  }
  if (activeLogFilter === 'DEDUPED') {
    return entry.event === 'DEDUPED';
  }
  if (activeLogFilter === 'RATE') {
    return entry.event === 'RATE_DROPPED' || entry.event === 'BACKPRESSURE' || entry.event === 'ENQUEUED';
  }
  if (activeLogFilter === 'FAULT') {
    return (
      entry.event === 'DOWNSTREAM_503' ||
      entry.event === 'CIRCUIT_OPEN' ||
      entry.event === 'CIRCUIT_HALF_OPEN' ||
      entry.event === 'CIRCUIT_REOPENED'
    );
  }
  return true;
}

function renderTokenSlots(tokens, capacity) {
  el.tokenSlots.innerHTML = '';
  const slotCount = Math.min(15, Math.max(1, capacity));
  for (let i = 0; i < slotCount; i += 1) {
    const slot = document.createElement('div');
    slot.className = 'token-slot';
    const fillAmount = Math.max(0, Math.min(1, tokens - i));
    if (fillAmount > 0) {
      const fill = document.createElement('div');
      fill.className = 'token-slot-fill';
      fill.style.transform = `scaleX(${fillAmount.toFixed(3)})`;
      slot.appendChild(fill);
    }
    el.tokenSlots.appendChild(slot);
  }
}

function renderTopicMatrix(snapshot, activeTopic) {
  el.topicMatrix.innerHTML = '';
  for (const topic of KNOWN_TOPICS) {
    const stats = snapshot.topics[topic] || {
      tokensRemaining: snapshot.capacity,
      queueDepth: 0,
    };

    const row = document.createElement('div');
    row.className = `topic-row${topic === activeTopic ? ' is-selected' : ''}`;

    const top = document.createElement('div');
    top.className = 'topic-row-top';

    const name = document.createElement('span');
    name.className = 'topic-name';
    name.textContent = topic;

    const info = document.createElement('span');
    info.className = 'topic-stats';
    info.textContent = `${stats.tokensRemaining.toFixed(1)} tok · q:${stats.queueDepth}`;

    top.append(name, info);

    const track = document.createElement('div');
    track.className = 'topic-bar-track';

    const fill = document.createElement('div');
    fill.className = 'topic-bar-fill';
    const ratio = Math.max(0, Math.min(1, stats.tokensRemaining / Math.max(1, snapshot.capacity)));
    fill.style.transform = `scaleX(${ratio.toFixed(3)})`;

    track.appendChild(fill);
    row.append(top, track);
    el.topicMatrix.appendChild(row);
  }
}

function renderLogs(recentLog) {
  const visible = recentLog.filter(matchesLogFilter);
  el.logList.innerHTML = '';

  if (visible.length === 0) {
    const empty = document.createElement('div');
    empty.className = 'log-empty';
    empty.textContent = 'No events matching current view. Send webhooks or step simulation.';
    el.logList.appendChild(empty);
    return;
  }

  for (const entry of visible) {
    const row = document.createElement('div');
    row.className = 'log-entry';

    const time = document.createElement('span');
    time.className = 'log-time';
    time.textContent = `T+${entry.timeMs}ms`;

    const tag = document.createElement('span');
    tag.className = `log-tag log-tag-${entry.level}`;
    tag.textContent = entry.event;

    const topic = document.createElement('span');
    topic.className = 'log-topic';
    topic.textContent = entry.topic;

    const key = document.createElement('span');
    key.className = 'log-key';
    key.textContent = entry.key;

    const msg = document.createElement('span');
    msg.className = 'log-msg';
    msg.textContent = entry.message;

    row.append(time, tag, topic, key, msg);
    el.logList.appendChild(row);
  }
}

function render() {
  const activeTopic = el.topicSelect.value;
  const snapshot = dispatcher.getSnapshot(simNowMs, activeTopic);
  updateTransitionEdgeHighlight(snapshot.state);

  const stateLower = snapshot.state.toLowerCase();

  // Header
  el.simClock.textContent = `T+${simNowMs}ms`;
  el.headerStateText.textContent = snapshot.state;
  el.headerStatePill.className = `state-pill state-${stateLower}`;
  el.activeTopicBadge.textContent = `topic: ${activeTopic}`;

  // Fault indicator
  const faultOn = el.toggleFault503.checked;
  el.faultStatusTag.textContent = faultOn ? '503 FAULT' : '200 OK';
  el.faultStatusTag.className = `fault-tag ${faultOn ? 'fault-tripped' : 'fault-ok'}`;

  // Telemetry Strip
  el.metricState.textContent = snapshot.state;
  el.metricState.className = `metric-value state-text-${stateLower}`;
  el.metricStateSub.textContent = `streak ${snapshot.consecutiveFailures} / ${snapshot.failureThreshold}`;

  el.metricTokenTopic.textContent = activeTopic;
  el.metricTokens.textContent = `${snapshot.tokensRemaining.toFixed(1)} / ${snapshot.capacity}`;
  renderTokenSlots(snapshot.tokensRemaining, snapshot.capacity);

  el.metricQueue.textContent = `${snapshot.queueDepth} / ${snapshot.maxQueue}`;
  if (lastStepStats) {
    el.metricStepDelta.textContent =
      `del:${lastStepStats.delivered} def:${lastStepStats.deferred} blk:${lastStepStats.circuitBlocked} drp:${lastStepStats.droppedRateLimited}`;
  } else {
    el.metricStepDelta.textContent = 'last step: idle';
  }

  el.metricDelivered.textContent = String(snapshot.deliveredCount);
  el.metricDeduped.textContent = String(snapshot.dedupedCount);
  el.metricFailed.textContent = String(snapshot.failedCount);

  // SVG Circuit Diagram
  el.svgLabelThreshold.textContent = `failures >= ${snapshot.failureThreshold} (503)`;
  el.svgLabelTimeout.textContent = `elapsed >= ${snapshot.resetTimeoutMs}ms`;

  el.nodeClosed.classList.toggle('is-active', snapshot.state === 'CLOSED');
  el.nodeOpen.classList.toggle('is-active', snapshot.state === 'OPEN');
  el.nodeHalfOpen.classList.toggle('is-active', snapshot.state === 'HALF_OPEN');

  el.svgClosedSub.textContent =
    snapshot.state === 'CLOSED'
      ? `Streak ${snapshot.consecutiveFailures}/${snapshot.failureThreshold}`
      : 'Nominal dispatch';
  el.svgOpenSub.textContent =
    snapshot.state === 'OPEN'
      ? `${snapshot.openRemainingMs}ms until probe`
      : 'Blocking requests';
  el.svgHalfSub.textContent =
    snapshot.state === 'HALF_OPEN'
      ? 'Next job probes 200/503'
      : 'Single probe gate';

  el.cooldownReadout.textContent =
    snapshot.state === 'OPEN'
      ? `cooldown remaining: ${snapshot.openRemainingMs}ms`
      : snapshot.state === 'HALF_OPEN'
        ? 'probe gate armed (1 job / step)'
        : `failure streak: ${snapshot.consecutiveFailures}/${snapshot.failureThreshold}`;

  for (const [edgeKey, edgeEl] of Object.entries(el.edges)) {
    edgeEl.classList.remove('is-hot', 'is-hot-open', 'is-hot-closed');
    if (edgeKey === hotEdgeId) {
      if (edgeKey === 'closed-open' || edgeKey === 'half-open') {
        edgeEl.classList.add('is-hot-open');
      } else if (edgeKey === 'half-closed') {
        edgeEl.classList.add('is-hot-closed');
      } else {
        edgeEl.classList.add('is-hot');
      }
    }
  }

  renderTopicMatrix(snapshot, activeTopic);
  renderLogs(snapshot.recentLog);
}

function runSimulationStep() {
  simNowMs += STEP_MS;
  lastStepStats = dispatcher.step(simNowMs, {
    failDownstream: el.toggleFault503.checked,
  });
  render();
}

function setAutoTick(enabled) {
  if (autoTickTimer !== null) {
    clearInterval(autoTickTimer);
    autoTickTimer = null;
  }
  if (enabled) {
    autoTickTimer = setInterval(runSimulationStep, STEP_MS);
  }
  el.btnAutotick.setAttribute('aria-pressed', String(enabled));
  el.autotickLabel.textContent = enabled ? 'Auto-Tick: On' : 'Auto-Tick: Off';
}

// Event Listeners
el.btnStep.addEventListener('click', runSimulationStep);

el.btnAutotick.addEventListener('click', () => {
  const isRunning = el.btnAutotick.getAttribute('aria-pressed') === 'true';
  setAutoTick(!isRunning);
});

el.btnReset.addEventListener('click', () => {
  setAutoTick(false);
  simNowMs = 0;
  eventCounter = 0;
  dedupeSequence = 0;
  clearedLogId = 0;
  prevCircuitState = 'CLOSED';
  hotEdgeId = null;
  lastStepStats = null;
  dispatcher = createDispatcher(readSliderConfig());
  el.lastActionNote.textContent = 'Dispatcher and simulation clock reset.';
  render();
});

el.topicSelect.addEventListener('change', render);

el.btnBurst8.addEventListener('click', () => {
  const topic = el.topicSelect.value;
  let accepted = 0;
  let backpressured = 0;
  for (let i = 0; i < 8; i += 1) {
    eventCounter += 1;
    const key = `evt_${String(eventCounter).padStart(4, '0')}`;
    const res = dispatcher.enqueue(
      topic,
      key,
      { event: 'webhook.dispatch', seq: eventCounter },
      simNowMs
    );
    if (res.accepted) accepted += 1;
    if (res.backpressured) backpressured += 1;
  }
  el.lastActionNote.textContent =
    backpressured > 0
      ? `Queued ${accepted} on "${topic}"; ${backpressured} rejected by maxQueue backpressure.`
      : `Queued ${accepted} distinct webhooks on "${topic}". Step to drain.`;
  render();
});

el.btnTestDedupe.addEventListener('click', () => {
  const topic = el.topicSelect.value;
  dedupeSequence += 1;
  const sharedKey = `dup_key_${String(dedupeSequence).padStart(3, '0')}`;
  // First send 1 original, then 3 duplicates with the identical idempotencyKey
  dispatcher.enqueue(topic, sharedKey, { test: 'dedupe', attempt: 1 }, simNowMs);
  let coalesced = 0;
  for (let i = 2; i <= 4; i += 1) {
    const res = dispatcher.enqueue(topic, sharedKey, { test: 'dedupe', attempt: i }, simNowMs);
    if (res.deduped) coalesced += 1;
  }
  el.lastActionNote.textContent =
    `Sent 4 jobs with key "${sharedKey}": 1 queued, ${coalesced} coalesced.`;
  render();
});

el.btnSendOne.addEventListener('click', () => {
  const topic = el.topicSelect.value;
  eventCounter += 1;
  const key = `evt_${String(eventCounter).padStart(4, '0')}`;
  const res = dispatcher.enqueue(topic, key, { seq: eventCounter }, simNowMs);
  el.lastActionNote.textContent = res.accepted
    ? `Enqueued "${key}" on "${topic}".`
    : `Rejected "${key}" (${res.reason}).`;
  render();
});

el.toggleFault503.addEventListener('change', render);

for (const slider of [
  el.sliderCapacity,
  el.sliderRefill,
  el.sliderThreshold,
  el.sliderResetMs,
]) {
  slider.addEventListener('input', () => {
    syncAllSlidersUI();
    dispatcher.updateConfig(readSliderConfig());
    render();
  });
}

el.btnClearLogs.addEventListener('click', () => {
  const snapshot = dispatcher.getSnapshot(simNowMs);
  if (snapshot.recentLog.length > 0) {
    clearedLogId = snapshot.recentLog[0].id;
  }
  render();
});

for (const btn of el.filterButtons) {
  btn.addEventListener('click', () => {
    activeLogFilter = btn.dataset.filter || 'all';
    for (const other of el.filterButtons) {
      other.classList.toggle('is-active', other === btn);
    }
    render();
  });
}

syncAllSlidersUI();
render();
