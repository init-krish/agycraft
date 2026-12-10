---
name: hybrid-mode
description: >-
  Use in Hybrid Mode when building full-stack applications combining non-trivial stateful logic
  or engines with an interactive browser interface. Orchestrates full coding-mode + full ui-mode.
---

# AGYCraft Hybrid Mode

Executes **full `coding-mode`** discipline on the stateful engine and **full `ui-mode`** craft on the browser layer, joined by a clean contract seam so neither layer compromises the other.

## Phase 1 -- Contract Seam & Ambiguity Lock (`SPEC.md`)
1. Enforce strict module separation: keep deterministic engine state (`engine.js` / core module) 100% DOM-free and separate from rendering bindings (`index.html`, `app.js`).
2. Explicitly document and lock every ambiguous policy decision (`drop` vs `defer`, `ttlMs = 0` semantics, eviction order, queue caps, pure JSON `getSnapshot()` contract) before writing engine or UI code. Ask once if a core product behavior is unspecified.

## Phase 2 -- Full Coding Stack (`skills/coding-mode/SKILL.md`)
1. Read and follow **`skills/coding-mode/SKILL.md`** completely for the engine:
   - Read exact files before reasoning; trace root causes cleanly.
   - Sample monotonic clocks at construction when read helpers check regression; enforce key/bounds/clock parity identically on both mutators and getters.
   - Author failing adversarial tests first (`nowMs = 0`, clock regression, request coalescing, rejection non-poisoning, epoch isolation, capacity caps).
2. Pass `node --check` and complete `node --test` on the engine suite **before** creating or styling any HTML or CSS files.

## Phase 3 -- Full UI Stack (`skills/ui-mode/SKILL.md`)
1. Read and follow **`skills/ui-mode/SKILL.md`** completely for the interface:
   - Query `modern-web-guidance` before dialogs, sliders, tabs, or accordions.
   - Bind interactive controls cleanly to `engine.getSnapshot()` without duplicating business state in the DOM.
   - Apply non-template visual tokens (`>= 4.5:1` contrast, zero kickers, zero single-side box bars, zero dark-slate/cyan boilerplate) and compositor-only `linear()` spring motion with reduced-motion + pause controls.
   - Run static verification (`command -v impeccable || "$HOME/.local/bin/impeccable"` -> `detect --json`) until `[]` (`0` findings).
   - Inspect real rendered screenshots at desktop (`1440x900`) and mobile (`390x844`) for zero overflow, zero console/HTTP errors, and responsive layout polish.

## Phase 4 -- Cross-Seam Final Verification
- UI glue edits often introduce subtle state regressions: re-run `node --check` across all JS modules AND re-run full `node --test` on the engine suite **fresh after your very last edit** before claiming done.
- Report exact post-edit test counts, `detect --json` status, and desktop/mobile inspection results.
