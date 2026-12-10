---
name: coding-mode
description: >-
  Use in Coding Mode (Pure Coding) when the user asks to build or refactor backend modules,
  CLIs, concurrency primitives, state machines, APIs, or algorithms without UI rules overhead.
---

# AGYCraft Coding Mode

Combines structured frontier thinking discipline (read-before-edit, hypothesis-driven debugging, scope restraint) with specification gates, invariant parity, and adversarial Red-Green TDD. UI skills stay unloaded.

## Thinking & Reasoning Discipline (Before Writing Code)

1. **Read Exact Code Before Reasoning:** Locate callers, exported contracts, and shared helpers first (`sg` / `rg`). Never invent field names or APIs without inspecting the actual file.
2. **Root-Cause Over Symptom Patching:** Trace failing invariants end-to-end and fix structural causes cleanly rather than layering conditionals.
3. **Minimal Scope & Reversibility:** Keep interfaces cohesive and shallow-nested; reject speculative knobs or duplicate helpers.
4. **Deep Boundary Checklist:** For concurrent, timed, or stateful modules, consult [references/sonnet-thinking-checklist.md](./references/sonnet-thinking-checklist.md) before authoring tests.
5. **Honest Evidence Gate:** Report only verified counts, file paths, and observed outputs executed fresh after your final edit.

## Execution Sequence

1. **Specification and Ambiguity Gate (`SPEC.md`):**
   - Author a concise `SPEC.md` before implementation on non-trivial modules.
   - Surface and lock ambiguous policy defaults upfront (`drop` vs `defer`, `evict-oldest` vs `reject`, `ttlMs = 0` behavior, constructor vs lazy clock sampling). Sample `nowMs()` at construction whenever initial reads check monotonic clock drift.

2. **Read and Write Invariant Parity:**
   - Enforce finite/monotonic clock checks (`NaN`, `Infinity`, backward drift), non-empty string keys, and bounds identically across mutators and inspection helpers (`getState`, `getSnapshot`, `peek`).

3. **Adversarial Red-Green TDD:**
   - Write failing tests first (`*.test.js` / `*.test.ts`) covering zero-epoch timestamps (`0`), falsy cached results, concurrent request coalescing, rejection/throw cleanup, epoch isolation, and expired-first capacity eviction.
   - Watch assertions fail, then implement clean minimal code until all pass.

4. **Fresh-Context Verification:**
   - On complex or multi-file changes, run one independent read-only review pass against `SPEC.md` + diff, then run `node --check` and full `node --test` fresh after the final edit.
