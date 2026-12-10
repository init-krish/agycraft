---
name: coding-mode
description: >-
  Use in Coding Mode (Pure Coding) when the user asks to build or refactor backend modules,
  CLIs, concurrency primitives, state machines, APIs, or algorithms without UI rules overhead.
---

# AGYCraft Coding Mode

Combines structured frontier thinking discipline (read-before-edit, hypothesis-driven debugging, strict scope restraint) with specification gates, invariant parity, and adversarial Red-Green TDD. UI skills stay unloaded.

## Thinking & Reasoning Discipline (Before Writing Code)

1. **Read Exact Code Before Reasoning:** Locate callers, exported contracts, and shared helpers first. Never assume an API or invent field names without inspecting the actual file.
2. **Root-Cause Over Symptom Patching:** When fixing bugs, trace why the invariant failed end-to-end and address the structural root cause rather than adding one-off conditionals.
3. **Minimal Scope & Reversibility:** Keep interfaces cohesive and shallow-nested. Reject speculative flags, duplicate helper logic, and unrelated edits outside the task.
4. **Honest Evidence Gate:** Report only exact counts, file paths, and observed outputs produced after your final edit. Never extrapolate skipped or cached runs as full passes.

## Execution Sequence

1. **Specification and Ambiguity Gate (`SPEC.md`):**
   - Author a concise `SPEC.md` before implementation on non-trivial modules.
   - Surface and lock ambiguous policy defaults upfront (`drop` vs `defer`, `evict-oldest` vs `reject`, `ttlMs = 0` behavior, constructor vs lazy clock sampling). If initial `getState()` checks monotonic clocks, sample `nowMs()` at construction so baseline reads catch subsequent clock drift.

2. **Read and Write Invariant Parity:**
   - Enforce finite/monotonic clock checks (`NaN`, `Infinity`, backward drift), non-empty string keys, and integer/finite numeric bounds identically across mutators and inspection helpers (`getState`, `getSnapshot`, `peek`).

3. **Adversarial Red-Green TDD:**
   - Write failing tests first (`*.test.js` / `*.test.ts`) covering:
     - Zero-epoch timestamps (`nowMs = 0`) and falsy cached values (`0`, `false`, `""`, `null`)
     - Concurrent duplicate request coalescing (single upstream invocation)
     - Async rejection & synchronous throw cleanup (zero key poisoning on retry)
     - Epoch isolation guarding slow in-flight completions across state resets
     - Capacity bounds evicting expired entries first while preserving live in-flight operations
   - Run the test suite to observe expected failure, then implement minimal clean code until all assertions pass.

4. **Fresh-Context Verification:**
   - On stateful or multi-file changes, run one independent read-only review pass against `SPEC.md` and the diff to challenge unhandled boundaries.
   - Re-run `node --check` and full `node --test` fresh after the final edit before completing.
