<p align="center">
  <img src="./assets/banner.svg" alt="AGYCraft -- Profile-Isolated Engineering Harness for Gemini 4 Hydrogen" width="100%" />
</p>

<p align="center">
  <a href="https://github.com/init-krish/agycraft/actions/workflows/ci.yml"><img src="https://img.shields.io/github/actions/workflow/status/init-krish/agycraft/ci.yml?branch=main&style=flat-square&label=CI%20%26%20Benchmarks&color=0F766E" alt="CI Status" /></a>
  <a href="https://github.com/init-krish/agycraft/blob/main/LICENSE"><img src="https://img.shields.io/badge/License-MIT-0F172A?style=flat-square" alt="MIT License" /></a>
  <img src="https://img.shields.io/badge/Node-%3E%3D20-0F172A?style=flat-square" alt="Node 20+" />
  <img src="https://img.shields.io/badge/Target-Gemini%204%20Hydrogen-14B8A6?style=flat-square" alt="Gemini 4 Hydrogen" />
  <img src="https://img.shields.io/badge/agy%20plugin%20validate-0%20warnings-0F766E?style=flat-square" alt="Antigravity Plugin Validated" />
</p>

<p align="center">
  <a href="#install-in-10-seconds">Quick Install</a> ·
  <a href="#empirical-benchmarks">Benchmarks</a> ·
  <a href="./reports/AGYCraft-Benchmark-Report.pdf">PDF Report</a> ·
  <a href="https://init-krish.github.io/agycraft/">Live HTML Report</a> ·
  <a href="#live-ui-comparisons">Live UI Demos</a>
</p>

---

**Frontier engineering discipline for free-tier Gemini 4 Hydrogen in Google Antigravity.**

Moving from paid Opus 5.5 and Sonnet 5.5 onto free-tier Gemini 4 Hydrogen makes two failure modes obvious quickly: silent edge-case bugs under concurrency and repetitive boilerplate interfaces. AGYCraft closes much of that daily reliability gap using isolated Antigravity profiles, strict specification gates, and reproducible verification—without filling context windows with irrelevant rules.

---

## Install in 10 Seconds

Pick only the profile your current task actually needs:

**1. Native Antigravity Plugins (Recommended)**

```bash
git clone https://github.com/init-krish/agycraft.git
agy plugin validate ./agycraft/plugins/agycraft-coding --strict
agy plugin install ./agycraft/plugins/agycraft-coding
```

Swap `agycraft-coding` for `agycraft-ui` or `agycraft-hybrid` anytime, then toggle live inside Antigravity Customizations.

**2. Universal Skills CLI**

```bash
npx skills add init-krish/agycraft --agent antigravity-cli
```

**3. Local CLI Helper and Benchmark Runner (`Node >= 20`)**

```bash
npx agycraft init --mode coding --local
npx agycraft doctor
npm run bench
```

---

## Architecture: Isolated Context Profiles

Stacking backend TDD gates and UI design rules in a single system prompt burns reasoning budget and triggers context truncation. AGYCraft routes each task to one lean bundle:

```mermaid
flowchart LR
    Task["Developer Task"] --> Router{"Profile Scope"}
    Router -->|"Backend / CLI / State"| Coding["agycraft-coding\nSPEC Gate + Parity + TDD\n~33.3 KB trace"]
    Router -->|"Design System / Web UI"| UI["agycraft-ui\nWeb Standards + Contrast QA\n~56.9 KB trace"]
    Router -->|"Engine + Browser UI"| Hybrid["agycraft-hybrid\nContract Seam + Engine TDD + Pixel QA\n~105.9 KB trace"]
    Coding --> Gate["node --check & node --test"]
    UI --> Visual["Static Lint + 1440px / 390px Capture"]
    Hybrid --> Visual
```

| Profile | Plugin Path | Active Workflow | Validated Components |
| :--- | :--- | :--- | :--- |
| **Coding** | `plugins/agycraft-coding` | `SPEC.md` gate, read/write invariant parity, adversarial TDD, fresh review | `1` rule · `3` skills (`0` warnings) |
| **UI** | `plugins/agycraft-ui` | Modern web standards, `>=4.5:1` contrast, compositor motion, multi-viewport QA | `1` rule · `2` skills (`0` warnings) |
| **Hybrid** | `plugins/agycraft-hybrid` | Phase 1 contract seam, Phase 2 engine verification, Phase 3 visual audit | `1` rule · `1` skill (`0` warnings) |

---

## Empirical Benchmarks

Every benchmark file and assertion suite lives in [`benchmarks/suites/`](./benchmarks/suites) and runs automatically on every push via [GitHub Actions CI](./.github/workflows/ci.yml). No synthetic wins and no omitted failures.

<p align="center">
  <img src="./assets/benchmark-chart.svg" alt="AGYCraft Empirical Comparison across Scenario 1 and Context Footprint" width="100%" />
</p>

### Scenario 1: Concurrent Engine and Fault Tolerance (`22` Blind Adversarial Tests)

Zero-dependency Node.js module implementing `TokenBucketLimiter`, `CircuitBreaker`, `CircuitOpenError`, and `IdempotentExecutor` tested against clock regression, epoch isolation, synchronous throw recovery, and tight LRU capacity.

| Arm | Harness Configuration | Blind Score | Code Size | Transcript Size | Unfiltered Notes |
| :--- | :--- | :---: | :---: | :---: | :--- |
| **A** | Plain Baseline | `18 / 22` | `382 LOC` | `24,226 B` | Failed input guards (`04`, `14`), tight `maxEntries=1` live key (`21`), constructor clock (`22`) |
| **C** | Compact System Prompt Only | `19 / 22` | `469 LOC` | `33,983 B` | Improved bucket guards; still failed idempotency checks (`14`, `21`, `22`) |
| **D** | Combined Stack v1 | `20 / 22` | `405 LOC` | `46,942 B` | Fixed input validation; failed live in-flight preservation at `maxEntries=1` (`21`) |
| **E** | **AGYCraft Coding Profile** | **`20 / 22`** | **`403 LOC`** | **`33,302 B`** | **Fixed live `maxEntries=1` concurrency (`21`) cleanly with 31% less code than B and 29% smaller trace than D.** `SPEC.md` deliberately accepted `ttlMs = 0` (`14`). |
| **B** | Full Legacy Stack v1 | `21 / 22` | `585 LOC` | `28,932 B` | Highest raw score, at 45% greater code verbosity (`585 LOC`) |

*(All five arms missed assertion `22` because `new CircuitBreaker()` did not sample `nowMs()` at construction time prior to calling `getState()`—documented verbatim in [`grade-scenario-1.mjs`](./benchmarks/suites/scenario-1-coding/grade-scenario-1.mjs).)*

### Scenario 3: Hybrid Full-Stack Dispatcher and Interactive UI

| Arm | Engine Suite (`12` Tests) | Static UI & Contrast Check | Viewport QA (`1440px` / `390px`) | Transcript Footprint | Key Architectural Takeaway |
| :--- | :---: | :---: | :---: | :---: | :--- |
| **H1** | `11 / 12` | `3` findings (`2.4:1` & `4.4:1` contrast, generic font) | `0` console / overflow errors | `56,858 B` | Engine stayed clean silently while UI shipped contrast defects |
| **H2** | `9 / 12` | **`0` findings** | `0` console / overflow errors | `105,946 B` | Static contrast passed at zero findings; `SPEC.md` explicitly locked `rateLimitMode: 'drop'` rather than silently guessing `defer` (`05`, `06`) |

---

## Dynamic CI Benchmarking and Staging

AGYCraft executes the benchmark grader dynamically inside GitHub Actions on Node `20` and `22`:

```bash
npm run bench -- --json       # Structured JSON telemetry for CI & regression checks
npm run bench -- --markdown   # Formatted table written to $GITHUB_STEP_SUMMARY
```

- **Continuous Integration ([`.github/workflows/ci.yml`](./.github/workflows/ci.yml)):** Runs syntax checks, CLI tests, standalone grading suites, and publishes downloadable `benchmark-results.json` and `AGYCraft-Benchmark-Report.pdf` build artifacts.
- **Report Staging ([`.github/workflows/pages.yml`](./.github/workflows/pages.yml)):** Automatically stages `reports/benchmark-report.html`, `AGYCraft-Benchmark-Report.pdf`, and dynamic `benchmark-results.json` for GitHub Pages (`Settings -> Pages -> Source: GitHub Actions`).

---

## Live UI Comparisons

Side-by-side web interfaces built under identical prompts comparing unassisted baseline defaults against the UI engineering workflow:

- **PulseGrid Audio Synth Console:** [pulsegrid-ui-comparison.vercel.app](https://pulsegrid-ui-comparison.vercel.app/) (`/v1-no-plugins/` vs `/v2-with-plugins/`)
- **PaperDrop Editorial Edition:** [paperdrop-ui-comparison.vercel.app](https://paperdrop-ui-comparison.vercel.app/) (`/baseline/` vs `/crafted/`)
- **Benchmark Report (PDF):** [reports/AGYCraft-Benchmark-Report.pdf](./reports/AGYCraft-Benchmark-Report.pdf)

---

## Contributing and License

See [CONTRIBUTING.md](./CONTRIBUTING.md), [CHANGELOG.md](./CHANGELOG.md), and [THIRD_PARTY_NOTICES.md](./THIRD_PARTY_NOTICES.md).  
Released under the **MIT License** ([LICENSE](./LICENSE)) by **Krishnan Madhuratnam** (`github.com/init-krish`).
