---
name: spec-gate
description: Specification-first policy contract and invariant parity gate before writing concurrent or stateful code.
---

# Specification and Policy Gate

Before writing implementation code for any non-trivial or stateful module:

1. Create `SPEC.md` defining:
   - Public exports, constructors, method signatures, and error classes.
   - Explicit resolution of ambiguous policy choices (for example: `ttlMs = 0` behavior, overflow strategy `drop` vs `defer` vs `reject`, constructor clock sampling vs lazy clock read).
2. Confirm read/write invariant parity:
   - Validation applied on write methods must hold identically on inspection methods (`getState`, `getSnapshot`, `peek`).
3. Keep interfaces cohesive and shallow-nested; do not introduce speculative configuration knobs outside `SPEC.md`.
