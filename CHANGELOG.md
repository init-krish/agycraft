# Changelog

All notable releases and empirical benchmark milestones for AGYCraft are documented here.

## [1.0.0] - 2026-12-10

### Added
- Native Google Antigravity plugin profiles under `plugins/`:
  - `agycraft-coding`: Specification gate, read/write invariant parity, adversarial Red-Green TDD, and fresh-context review (`3` skills, `rules/AGENTS.md`).
  - `agycraft-ui`: Web standards guidance, static contrast and typography verification, compositor motion rules, and multi-viewport QA (`2` skills, `rules/AGENTS.md`).
  - `agycraft-hybrid`: Three-phase engine contract seam separating state machines from browser bindings (`1` skill, `rules/AGENTS.md`).
- Universal `skills/` export directory compatible with `npx skills add init-krish/agycraft`.
- Safe CLI helper (`bin/agycraft.js`) providing `init`, `doctor`, and `bench` without directly mutating user `config.json`.
- Standalone reproducible benchmark suites in `benchmarks/suites/` (`22` backend concurrency assertions + `12` hybrid dispatcher assertions) with `--json` and `--markdown` dynamic CI telemetry modes.
- Static HTML benchmark report and printable A4 executive PDF (`reports/benchmark-report.html`, `reports/AGYCraft-Benchmark-Report.pdf`).
- Automated GitHub Actions verification workflow (`.github/workflows/ci.yml`) and static benchmark report staging (`.github/workflows/pages.yml`).
