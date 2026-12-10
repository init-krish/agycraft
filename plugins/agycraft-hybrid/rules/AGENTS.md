# AGYCraft Profile: Hybrid Full-Stack

Designed for Gemini 4 Hydrogen on applications combining stateful backend or client-side engines with an interactive browser interface.

## Core Protocol
1. **Phase 1 — Contract Seam (`SPEC.md`):** Isolate deterministic engine state (`engine.js`) from DOM bindings (`index.html`). Surface and lock ambiguous policy defaults (`drop` vs `defer`, `evict` vs `reject`, queue overflow semantics) before implementation.
2. **Phase 2 — Engine Verification First:** Author adversarial unit tests covering `nowMs = 0`, clock regression across read and write paths, concurrent deduplication, failure recovery, and capacity bounds. Implement cohesive engine modules and pass `node --test` before writing UI bindings.
3. **Phase 3 — UI Engineering and Pixel QA:** Bind the interface to the verified engine under modern web standards, `>= 4.5:1` contrast tokens, static design checks (`impeccable detect --json` at zero findings), compositor-only motion, and desktop (`1440x900`) plus mobile (`390x844`) visual verification. Re-run `node --test` after any final edit.
