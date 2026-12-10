---
name: hybrid-mode
description: >-
  Use in Hybrid Mode when building full-stack applications combining non-trivial stateful logic
  or engines with an interactive browser interface. Orchestrates coding-mode and ui-mode cleanly.
---

# AGYCraft Hybrid Mode

Sequential staged orchestration pairing **full `coding-mode`** discipline on the engine with **full `ui-mode`** craft on the browser interface. Staging loads only the needed skill per phase so context stays sharp and free-tier execution stays stable.

## Phase 1 -- Contract Seam & Ambiguity Lock (`SPEC.md`)
1. Isolate deterministic core logic (`engine.js` or domain modules, 100% DOM-free) from DOM/framework bindings (`index.html`, `app.js`).
2. Surface and lock every ambiguous policy decision (`drop` vs `defer`, `ttlMs = 0` behavior, eviction order, queue capacity limits, pure JSON `getSnapshot()` contract) before writing code. Ask once if core behavior is unspecified.

## Phase 2 -- Full Coding Stack (Load `coding-mode` Here)
1. Read and execute **`coding-mode`** (`SKILL.md`) completely for the engine:
   - Read exact files before reasoning; trace root causes cleanly.
   - Sample monotonic clocks at construction when getters check regression; enforce key, bounds, and clock parity identically across both mutators and inspection methods.
   - Write failing adversarial unit tests first (`nowMs = 0`, clock regression, request coalescing, rejection non-poisoning, epoch isolation, LRU/queue bounds).
2. Run `node --check` and full `node --test` and confirm **100% pass** before starting UI files.

## Phase 3 -- Engine Freeze & Full UI Stack (Load `ui-mode` Here)
1. **Stability Guard (`Engine Freeze`):** Treat the verified engine module as read-only during UI styling and layout work. Bind controls strictly through the exported contract (`SPEC.md` / `getSnapshot()`). Only modify the engine if a real contract gap appears—and update `SPEC.md` + unit tests first.
2. Read and execute **`ui-mode`** (`SKILL.md`) completely for the interface:
   - Consult `modern-web-guidance` before dialogs, sliders, tabs, or accordions.
   - Apply intentional typography and palette tokens (`>= 4.5:1` contrast, zero dark-slate/cyan boilerplate, zero kickers, zero single-side card accent bars) and compositor `linear()` motion with reduced-motion and pause controls.
   - Run static verification (`IMPECCABLE=$(command -v impeccable || echo "$HOME/.local/bin/impeccable")`, then `"$IMPECCABLE" detect --json ...`) until `[]` (`0` findings).
   - Run `node --check` on UI JS files and inspect desktop (`1440x900`) and mobile (`390x844`) renders cleanly (`<= 2` concurrent subagents max).

## Phase 4 -- Cross-Seam Final Re-Verification
- Never end right after CSS/DOM edits: re-run `node --check` on all JS modules AND full `node --test` on the engine suite **fresh after the very last edit** before completing.
- Report exact post-edit test counts, static lint output (`0` findings), and verified viewport QA results.
