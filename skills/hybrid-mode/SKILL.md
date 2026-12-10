---
name: hybrid-mode
description: >-
  Use in Hybrid Mode for full-stack apps pairing stateful logic engines with interactive UIs.
  Keeps Engine TDD lean first, freezes the engine contract, then runs domain-propagated UI & staging QA.
---

# AGYCraft Hybrid Mode

Two clean decoupled stages prevent UI noise from polluting backend invariants and prevent DOM tweaks from breaking tested logic—without multi-subagent stalls.

## Stage 1 -- Pure Engine & TDD First (Load `coding-mode` Here)
1. Isolate DOM-free core engine state (`engine.js`) from UI bindings (`index.html`, `app.js`) behind an explicit contract (`getSnapshot()` + action methods). Clarify only truly ambiguous engine defaults upfront.
2. Execute **`coding-mode`** (`SKILL.md` + `sonnet-thinking-checklist.md`) with UI rules/discoveries **still unloaded**: propagate invariants, write adversarial tests first, implement cleanly, and pass `node --check && node --test` (`100%`) before starting UI files.

## Stage 2 -- Engine Freeze, UI Propagation & Staging QA (Load `ui-mode` Here)
1. **Engine Freeze:** Keep tested engine modules read-only while designing the UI; wire views strictly to public state/actions. Any discovered contract change updates engine tests first.
2. Execute **`ui-mode`** (`SKILL.md` + `motion-physics.md` + `unslop-critique.md` + `modern-web-guidance`): propagate aesthetic tokens from the domain (asking once only if style/motion is open), verify `node --check` + optional `impeccable detect --json`, stage locally (`localhost` / preview), and inspect `1440x900` & `390x844` renders via `1` browser QA pass—fixing concrete defects cleanly.

## Stage 3 -- Final Cross-Seam Re-Check
- Re-run `node --check` across all JS files, full `node --test` on the engine suite, and confirm the staged endpoint stays error-free **fresh after the final edit** before finishing.
