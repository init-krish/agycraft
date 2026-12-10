---
name: hybrid-mode
description: >-
  Use in Hybrid Mode for full-stack apps pairing stateful logic engines with interactive UIs.
  Keeps Engine TDD lean first, freezes the engine contract, then runs domain-propagated UI & staging QA.
---

# AGYCraft Hybrid Mode

Two clean decoupled stages prevent UI noise from polluting backend invariants and keep creative visuals bold and fast—without over-engineering boilerplate.

## Stage 1 -- Lean Core Engine & Edge-Case Proof (Load `coding-mode` Here)
1. Isolate DOM-free core engine logic (`engine.js`) from UI bindings (`index.html`, `app.js`) behind a crisp contract (`getSnapshot()` + action methods). Keep Stage 1 lean (`~200–600 LOC` for most apps)—do not bloat catalog getters when simple pure helpers suffice; reserve deep state machines for concurrency, queues, billing, or multi-step invariants.
2. Execute **`coding-mode`** (`SKILL.md` + `sonnet-thinking-checklist.md`) with UI rules **still unloaded**: test the tricky failure modes (`NaN`/boundary inputs, zero values, async races, snapshot safety), implement cleanly, and pass `node --check && node --test` (`100%`) quickly before shifting to UI.

## Stage 2 -- Engine Freeze, Bold UI Craft & Visual QA (Load `ui-mode` Here)
1. **Engine Freeze:** Keep tested engine modules read-only while designing the UI; wire views to public state/actions. Any contract tweak updates tests first.
2. Execute **`ui-mode`** (`SKILL.md` + `motion-physics.md` + `unslop-critique.md` + `modern-web-guidance`): build a bespoke visual identity + **at least one signature interactive visual centerpiece** (SVG diagram, custom chart, live spatial widget), clear functional `impeccable` defects without sanitizing bold art choices, stage locally, and run one `1440x900` & `390x844` capture pass to catch visual overlap, state-sync, or overflow bugs.

## Stage 3 -- Final Cross-Seam Re-Check
- Re-run `node --check` across all JS files, full `node --test` on the engine suite, and confirm the staged endpoint stays error-free **fresh after the final edit** before finishing.
