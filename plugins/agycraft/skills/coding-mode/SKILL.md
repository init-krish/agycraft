---
name: coding-mode
description: >-
  Use in Coding Mode for backend modules, CLIs, concurrency, state machines, APIs, and
  algorithms via invariant propagation, Red-Green TDD, and fresh verification.
---

# AGYCraft Coding Mode

Guide behavior through engineering propagation rather than rigid checklists. UI skills remain unloaded.

## Propagation Sequence

1. **Locate & Ground First:** Read target files, callers, and error types before forming conclusions. Never invent symbols or helper APIs from memory.
2. **Derive the Contract & Ambiguities:** On multi-file or stateful modules, state the exported contract and ambiguous runtime semantics concisely (e.g. backpressure strategy, invalid-input policy, zero/empty semantics) in `SPEC.md` or inline—asking only for truly unresolvable product choices.
3. **Propagate Boundary Invariants:** Consult [references/sonnet-thinking-checklist.md](./references/sonnet-thinking-checklist.md) so every invariant checks domain bounds, read/write symmetry, partial-failure recovery, and concurrent interleaving cleanly.
4. **Red-Green Verification:** Author adversarial unit tests covering happy paths, falsy/boundary values, concurrent races, and failure retries; observe tests fail first, then write minimal, modular code until green.
5. **Independent Sanity Check & Fresh Proof:** On high-risk stateful code, review the diff cold against the contract (`1` decoupled read-only check when complex), then run syntax checks (`node --check`) and the full test suite (`node --test`) fresh after the final edit.
