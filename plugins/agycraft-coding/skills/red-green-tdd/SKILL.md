---
name: red-green-tdd
description: Adversarial Red-Green-Refactor workflow targeting edge cases in asynchronous state machines and concurrency primitives.
---

# Adversarial Red-Green TDD

1. Write failing tests first in `tests.test.js` using `node:test` and `node:assert/strict`.
2. Cover these minimum adversarial cases whenever applicable:
   - `nowMs = 0` boundary (preventing truthy `||` fallback bugs on epoch zero).
   - Non-finite (`NaN`, `Infinity`) and backward clock assertions across both mutators and readers.
   - Concurrent identical calls coalescing onto a single upstream execution without double-execution.
   - Failure and synchronous-throw cleanup so transient failures never permanently poison future retries.
   - Capacity limits prioritizing expired entries first and never evicting live in-flight work.
   - Epoch isolation guarding slow asynchronous completions from corrupting reset state.
3. Verify the suite fails on the missing implementation, implement cleanly, and re-run `node --check` and `node --test` after final edits.
