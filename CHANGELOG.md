# Changelog

All notable releases and empirical benchmark milestones for AGYCraft are documented here.

## [1.6.0] - 2026-12-10

### Improved (Phase-Boundary Epoch Isolation, Causal UI & Executable DOM QA)
- Upgraded `coding-mode/references/sonnet-thinking-checklist.md` invariant #4 to require incrementing monotonic generation/epoch tokens across every phase boundary (`reset`, `trip`/`open`, `recovery`, `failover`, `cancel`), catching stale async probe/promise leakage missed in earlier baselines.
- Upgraded `ui-mode/SKILL.md` to break default dark-slate SaaS reflexes cleanly (`>= 2.2x` display/body typographic scale, deliberate daylight vs charcoal surface polarity, and causal cross-highlighting across charts/tables).
- Upgraded `ui-mode/references/unslop-critique.md` with 4 executable headless DOM assertions (`h1` count `=== 1`, zero desktop row truncation, mobile `<header>` height `<= 160px`, zero `NaN`/`undefined`).

## [1.5.0] - 2026-12-10

### Improved (Surgical Defect Gate & Right-Sized Hybrid Routing)
- Updated `AGENTS.md` and `hybrid-mode/SKILL.md` so creative showcases & docs route directly to lean UI engineering instead of bloated boilerplate TDD.
- Split `impeccable detect --json` into blocking functional defects (`0` allowed) vs stylistic advisories (`data-impeccable-ignore` permitted for intentional bold art direction).

## [1.4.0] - 2026-12-10

### Improved (Thinking Propagation & Bloat Reduction)
- Audited `v1.3.0` via a decoupled critic and cut total plugin rule/skill byte weight dramatically by eliminating duplicate rules, overfitted benchmark hints, and multi-subagent bottlenecks (`<= 1` critic/QA subagent per task).
- Replaced benchmark-specific trivia in `sonnet-thinking-checklist.md` with 5 universal invariant-propagation questions and shifted `ui-mode` from rigid preset menus to domain-driven visual propagation + concrete inspect-and-fix gates.
- Uncoupled `hybrid-mode` Stage 1 so engine TDD runs lean before any UI aesthetic discovery begins, matching Coding Arm E context discipline.

## [1.3.0] - 2026-12-10

### Added
- **Anti-Sycophancy & Decision-Making Tree Architecture (`decision-tree-brainstorm.md`):** Before coding or styling, Hydrogen inspects workspace `VISION.md` / `RULES.md` / project index, challenges impractical premises directly, runs bounded brainstorming comparing concrete options, and locks choices via `ask_question`.
- **Decoupled Generator-vs-Critic Visual Gate (`unslop-critique.md` + Staging Verification):** Added dual UI validation against both `VISION.md`/`DESIGN.md` alignment and the 7-Pass Pixel Redline on staged URLs before finishing, mirroring coding's Cold Goldfish decoupled review.

## [1.2.0] - 2026-12-10

### Added
- Packaged full modular `references/` inside `plugins/agycraft/skills/` (`unslop-critique.md` CC-BY-4.0 visual redline + mandatory `< 8/10` screenshot remake loop, `motion-physics.md` MIT compositor/spring rules, `sonnet-thinking-checklist.md` boundary verification guide).
- Added interactive UI taste & signature animation probe (`DESIGN.md`) before CSS styling in `ui-mode` and `hybrid-mode` when aesthetics are unspecified, explicitly rejecting light `#f8fafc` 4-KPI-card SaaS templates.
- Added `agycraft update` CLI subcommand and chat-driven update rules preserving `Configured Default Mode`.

## [1.1.5] - 2026-12-10

### Improved
- Code-reviewed Hybrid orchestration for runtime stability: replaced relative `skills/...` paths with loader-safe skill names in `AGENTS.md` and `hybrid-mode/SKILL.md`, added a **Phase 3 Engine Freeze** stability guard preventing UI edits from breaking tested engine logic, added `node --check` for client UI JS, and capped concurrent subagent fan-out (`<= 2`) for free-tier rate-limit stability.

## [1.1.4] - 2026-12-10

### Improved
- Closed the Hybrid Mode skill gap: `hybrid-mode/SKILL.md` and `AGENTS.md` now orchestrate the **full `coding-mode` stack** during Phase 2 (engine thinking, parity, TDD) and the **full `ui-mode` stack** during Phase 3 (`modern-web-guidance`, `impeccable detect --json` fallback lookup, `linear()` compositor motion, and 1440px/390px visual QA) with a Phase 4 cross-seam engine test re-run.
- Enriched `ui-mode/SKILL.md` with the complete zero-template visual craft floor and static detector path resolution.

## [1.1.3] - 2026-12-10

### Improved
- Added zero-latency cross-chat persistent default support (`Configured Default Mode`) in `rules/AGENTS.md` and `.agents/rules/AGYCRAFT.md` (updated cleanly via chat phrases like `"Always use hybrid mode"` or CLI `agycraft mode <mode>`).

## [1.1.2] - 2026-12-10

### Improved
- Added session-sticky mode persistence to `rules/AGENTS.md` (and `.agents/rules/AGYCRAFT.md`) so declaring a mode once keeps it active across the entire conversation until switched or unlocked via `"Auto mode"`.

## [1.1.1] - 2026-12-10

### Improved
- Enriched `coding-mode/SKILL.md` with structured frontier thinking discipline distilled from multi-arm trials (read-before-edit, root-cause tracing, constructor clock parity, and strict scope restraint, authored cleanly under MIT).

## [1.1.0] - 2026-12-10

### Changed
- Consolidated fragmented plugin profiles into a single unified progressive-disclosure plugin (`plugins/agycraft/`) with an explicit `< 2 KB` Gemini 4 Hydrogen router (`rules/AGENTS.md`) and three on-demand skills (`coding-mode`, `ui-mode`, `hybrid-mode`) plus an instant `Normal mode` bypass.
- Added workspace-ready `.agents/` bundle mirror (`AGYCRAFT.md` + modular skills) for zero-CLI project installation.
- Added `INSTALL_AGENT.md` deterministic agent installation instructions to prevent benchmark/test bloat from entering user plugin folders.
- Dropped CLI and benchmark Node requirement from `>= 22` down to `>= 18` LTS (`Promise.withResolvers` fallback in Scenario 1 grader, `fileURLToPath` in CLI tests, Node `20`/`22`/`24` CI matrix).

## [1.0.0] - 2026-12-10

### Added
- Initial reproducible benchmark suites in `benchmarks/suites/` (`22` concurrency assertions + `12` hybrid assertions), Swiss-ledger HTML & PDF report generation (`reports/AGYCraft-Benchmark-Report.pdf`), and GitHub Actions + Pages staging workflows.
