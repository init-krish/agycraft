# Distilled Frontier Thinking & Boundary Checklist

Designed to pair specification discipline with low-bloat engineering rigor:

## Pre-Edit Verification
1. Inspect exact call sites, constructor signatures, error types, and helper modules via `read_file` / search (`sg` or `rg`) before proposing edits.
2. Never introduce unrequested compatibility shims, extra boolean feature flags, or fallback guesses on ambiguous semantics—lock ambiguous policies cleanly inside `SPEC.md`.

## High-Value Edge-Case Invariants
- **Clock Safety:** Sample `nowMs()` at construction if `getState()` / `getSnapshot()` enforces monotonic drift; check `!Number.isFinite(now) || now < lastNow` on every public entry point (mutators and readers alike).
- **Zero & Falsy Inputs:** Check `ttlMs === 0` vs `ttlMs <= 0` policy explicitly; test falsy cached values (`0`, `false`, `""`, `null`) using sentinel/existence checks (`Map.has`) rather than truthiness.
- **Async Failure Isolation:** Always delete pending in-flight entries in `catch`/`finally` (including synchronous throws inside `fn()`) so failed keys never poison subsequent retries.
- **Epoch Tokens:** Capture local `const callEpoch = this.#epoch` before `await` so slow completions from superseded epochs cannot mutate tripped/reset states.
- **Bounded Eviction Order:** Always purge expired records *before* evicting live records, and preserve active in-flight operations when capacity is tight.
