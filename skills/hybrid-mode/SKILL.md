---
name: hybrid-mode
description: >-
  Use in Hybrid Mode when building full-stack applications combining non-trivial stateful logic
  or engines with an interactive browser interface. Orchestrates coding-mode and ui-mode cleanly.
---

# AGYCraft Hybrid Mode

Sequential four-phase orchestration combining the **full `coding-mode` stack** and the **full `ui-mode` stack** (including `DESIGN` discovery, `modern-web-guidance`, `impeccable`, `motion-physics`, and the **`unslop` screenshot remake loop**) joined by an explicit contract seam.

## Phase 1 -- Dual Contract Seam & UI Discovery (`SPEC.md` + `DESIGN.md`)
1. Isolate pure DOM-free core logic (`engine.js` or domain modules) from UI rendering (`index.html`, `styles.css`, `app.js`).
2. Surface and lock ambiguous engine policies (`drop` vs `defer`, `ttlMs = 0`, eviction order, queue caps, pure JSON `getSnapshot()`).
3. If the user did not specify the UI visual aesthetic or signature animation (e.g., frontier background motion, torn-paper, bubble physics, industrial hairline workbench), probe cleanly alongside or before Phase 3 via `ask_question` and lock `DESIGN.md` so the UI never defaults to generic 4-card SaaS boilerplate.

## Phase 2 -- Full Coding Stack (Load `coding-mode` Here)
1. Read and execute **`coding-mode`** (`SKILL.md` + `references/sonnet-thinking-checklist.md`) completely for the engine:
   - Read before edit; trace root causes cleanly; enforce constructor + read/write clock, key, and bounds parity.
   - Author failing adversarial unit tests first (`nowMs = 0`, clock regression, coalescing, non-poisoning, epoch isolation, capacity caps).
2. Run `node --check` and full `node --test` and confirm **100% pass** before creating UI files.

## Phase 3 -- Engine Freeze & Full UI Stack (Load `ui-mode` Here)
1. **Stability Guard (`Engine Freeze`):** Keep verified engine modules read-only while building UI; wire DOM strictly to `SPEC.md` / `getSnapshot()`. If a contract gap requires an engine edit, update `SPEC.md` + unit tests first.
2. Read and execute **`ui-mode`** (`SKILL.md` + `references/motion-physics.md` + `references/unslop-critique.md`) completely:
   - Consult `modern-web-guidance` for native controls/dialogs.
   - Build non-template surfaces matching `DESIGN.md` (no `#f8fafc` + 4-KPI-card cobalt-blue clone, no stale toggle icons, no laggy `width` transitions, no overflowing mobile tabs without scroll cues).
   - Run `"${IMPECCABLE}" detect --json` (checking `$HOME/.local/bin/impeccable`) to `[]` and `node --check` on client JS.
   - Run the **Mandatory Screenshot -> 7-Pass `unslop` Critique -> Remake Loop** at `1440x900` and `390x844` (`<= 2` concurrent subagents max), refactoring until visual craft scores `>= 8/10` with zero interactive or layout defects.

## Phase 4 -- Cross-Seam Final Re-Verification
- Re-run `node --check` across all JS files AND full `node --test` on the engine suite **fresh after the very last UI/remake edit** before reporting completion.
