---
name: coding-mode
description: >-
  Use in Coding Mode (Pure Coding) when the user asks to build or refactor backend modules,
  CLIs, concurrency primitives, state machines, APIs, or algorithms without UI rules overhead.
---

# AGYCraft Coding Mode

Focus strictly on correctness, clean module boundaries, and zero-defect edge-case handling. Keep UI skills unloaded.

## Execution Sequence

1. **Specification and Ambiguity Gate (`SPEC.md`):**
   - Before writing implementation code on non-trivial modules, write a concise `SPEC.md` specifying public exports, errors, and state transitions.
   - Surface and lock ambiguous policy defaults explicitly (`drop` vs `defer`, `evict-oldest` vs `reject`, `ttlMs = 0` behavior, constructor vs lazy clock sampling). Ask once if critical semantics are unspecified.

2. **Read and Write Invariant Parity:**
   - Validate clock values (`NaN`, non-finite, monotonic regression), empty/non-string keys, and numeric bounds identically across **both** mutators and read helpers (`getState`, `getSnapshot`, `peek`).

3. **Adversarial Red-Green TDD:**
   - Write failing tests first (`*.test.js` / `*.test.ts`) covering:
     - Zero-epoch inputs (`nowMs = 0`, falsy cached results `0`, `false`, `""`, `null`)
     - Concurrent duplicate request coalescing onto a single execution
     - Async rejection & synchronous throw non-poisoning (clean key cleanup)
     - Slow async completion epoch isolation after state transitions
     - Capacity bounds (expired entries evicted before live keys; active in-flight entries preserved)
   - Run the test file and confirm expected failures, then write minimal cohesive code until all pass.

4. **Fresh-Context Verification:**
   - On multi-file or stateful changes, launch one read-only review pass checking `SPEC.md` against the diff to catch edge cases.
   - Run `node --check` and full `node --test` fresh after the final edit before claiming done.
