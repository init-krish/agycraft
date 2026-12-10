# AGYCraft Profile: Coding

Designed for Gemini 4 Hydrogen on backend modules, CLIs, workers, state machines, and core libraries. UI rules remain inactive in this profile to minimize instruction overhead and preserve reasoning tokens.

## Core Protocol
1. **Specification and Policy Gate:** Draft `SPEC.md` before implementation on non-trivial modules. Explicitly list and confirm ambiguous behavioral defaults (`drop` vs `defer`, `evict-oldest` vs `reject`, `ttlMs = 0` semantics) prior to coding.
2. **Read and Write Invariant Parity:** Enforce monotonic clock checks (`NaN` and clock regression), key validation, and bounds invariants identically across both mutators and read helpers (`getState`, `getSnapshot`, `step`). Sample the clock cleanly at boundaries where regression checks apply.
3. **Red-Green TDD:** Author adversarial failing tests first covering concurrency races, promise coalescing, rejection non-poisoning, epoch isolation, and LRU capacity eviction. Observe tests fail before writing cohesive, single-purpose deep modules.
4. **Fresh-Context Review:** On stateful or multi-file modules, run an independent read-only review over `SPEC.md` and the diff to challenge unhandled edge cases.
5. **Fresh Verification Gate:** Maintain minimal scope. Run `node --check` and full `node --test` after the final edit before reporting completion.
