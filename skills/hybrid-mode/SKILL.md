---
name: hybrid-mode
description: >-
  Use in Hybrid Mode when building full-stack applications combining non-trivial stateful logic
  or engines with an interactive browser interface.
---

# AGYCraft Hybrid Mode

Strict phase separation prevents UI layout bugs from masking logic errors and prevents engine edits from breaking DOM bindings silently.

## Phase 1 -- Contract Seam (`SPEC.md`)
1. Define clean module isolation between deterministic engine logic (`engine.js`) and UI rendering (`index.html`, `app.js`).
2. Explicitly document and lock policy defaults (`drop` vs `defer`, eviction order, queue capacity limits, pure JSON `getSnapshot()`) before implementing either side.

## Phase 2 -- Engine TDD & Parity Verification
1. Author failing adversarial engine unit tests first (`nowMs = 0`, monotonic clock checks on both mutators and getters, deduplication, failure cleanup, boundary caps).
2. Implement pure DOM-free engine modules and verify full `node --test` passes **before** opening HTML or CSS files.

## Phase 3 -- UI Engineering & Dual Re-Verification
1. Bind interactive controls to the verified engine under modern web standards, `>= 4.5:1` contrast, compositor-only motion, and `impeccable detect --json` at `0` findings.
2. Inspect desktop (`1440x900`) and mobile (`390x844`) renders for zero overflow and console/HTTP errors.
3. Re-run `node --check` and full `node --test` on the engine suite after all final edits.
