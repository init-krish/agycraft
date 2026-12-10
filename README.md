<p align="center">
  <img src="./assets/banner.png" alt="AGYCraft -- Profile-Isolated Engineering Harness for Gemini 4 Hydrogen" width="100%" />
</p>

<p align="center">
  <a href="https://github.com/init-krish/agycraft/actions/workflows/ci.yml"><img src="https://img.shields.io/github/actions/workflow/status/init-krish/agycraft/ci.yml?branch=main&style=flat-square&label=CI%20%26%20Benchmarks&color=0B5D46" alt="CI Status" /></a>
  <a href="https://github.com/init-krish/agycraft/blob/main/LICENSE"><img src="https://img.shields.io/badge/License-MIT-111312?style=flat-square" alt="MIT License" /></a>
  <img src="https://img.shields.io/badge/Node-%3E%3D22-111312?style=flat-square" alt="Node 22+" />
  <img src="https://img.shields.io/badge/Target-Gemini%204%20Hydrogen-C83E1B?style=flat-square" alt="Gemini 4 Hydrogen" />
  <img src="https://img.shields.io/badge/agy%20plugin%20validate-0%20warnings-0B5D46?style=flat-square" alt="Antigravity Plugin Validated" />
</p>

<p align="center">
  <a href="#quickstart-install-select-mode-prompt">Quickstart</a> ·
  <a href="#scenario-playbook">Scenario Playbook</a> ·
  <a href="#empirical-benchmarks">Benchmarks</a> ·
  <a href="./reports/AGYCraft-Benchmark-Report.pdf">PDF Report</a> ·
  <a href="https://init-krish.github.io/agycraft/">Live HTML Report</a>
</p>

---

**Frontier engineering discipline for free-tier Gemini 4 Hydrogen in Google Antigravity.**

Moving from paid Opus 5.5 and Sonnet 5.5 onto free-tier Gemini 4 Hydrogen exposes two predictable bottlenecks: subtle edge-case defects under concurrency and generic boilerplate interfaces. AGYCraft closes much of that reliability gap using three isolated Antigravity profiles, upfront policy gates, and reproducible verification—without filling context windows with unused rules.

---

## Quickstart: Install, Select Mode, Prompt

Requires `Node >= 22`. Runs directly from GitHub with zero global package installation needed.

### 1. Install and Pick Your Active Profile

Run the interactive setup (`1` Coding, `2` UI, `3` Hybrid):

```bash
npx -y github:init-krish/agycraft init
```

Or install and activate one profile non-interactively (global `~/.gemini/config/plugins/` or add `--local` for workspace-only `.gemini/plugins/`):

```bash
npx -y github:init-krish/agycraft init --mode coding
```

### 2. Switch Modes Anytime (Only One Stays Active)

Switching profiles automatically activates the target mode and disables sibling profiles so UI rules never pollute backend sessions (and vice versa):

```bash
npx -y github:init-krish/agycraft mode coding    # Pure Coding (backend, CLIs, workers)
npx -y github:init-krish/agycraft mode ui        # Pure UI (pages, design systems, motion)
npx -y github:init-krish/agycraft mode hybrid    # Hybrid Full-Stack (engine seam + UI)
npx -y github:init-krish/agycraft doctor         # Inspect active mode and dependencies
```

Prefer configuring plugins manually in the Antigravity app?

```bash
git clone https://github.com/init-krish/agycraft.git
agy plugin validate ./agycraft/plugins/agycraft-coding --strict
agy plugin install ./agycraft/plugins/agycraft-coding
```

Then toggle profiles live inside Antigravity Customizations (keep only one AGYCraft profile enabled per task). For modular skills across Antigravity, Cursor, or Claude Code:

```bash
npx skills add init-krish/agycraft --agent antigravity-cli
```

---

## Scenario Playbook

Once a mode is active, paste the matching starter prompt into your Antigravity session with Gemini 4 Hydrogen:

| Scenario | Command to Set Mode | Ready-to-Use Agent Starter Prompt |
| :--- | :--- | :--- |
| **Backend API, CLI, or State Engine** | `npx -y github:init-krish/agycraft mode coding` | `Build [feature]. Follow agycraft-coding: draft SPEC.md and lock ambiguous defaults first, enforce read/write parity, run Red-Green TDD, and verify with node --check && node --test.` |
| **Web App, Dashboard, or UI Polish** | `npx -y github:init-krish/agycraft mode ui` | `Design [page/component]. Follow agycraft-ui: query modern-web-guidance first, enforce >=4.5:1 contrast and static lint (0 findings), use compositor motion, and inspect 1440px and 390px renders.` |
| **Full-Stack Engine + Browser UI** | `npx -y github:init-krish/agycraft mode hybrid` | `Build [app]. Follow agycraft-hybrid: Phase 1 SPEC.md contract seam -> Phase 2 pass engine unit tests -> Phase 3 static & multi-viewport UI verification + final engine re-test.` |

---

## Architecture: Isolated Context Profiles

Stacking every coding and design rule simultaneously burns reasoning budget and triggers context truncation. AGYCraft routes each session to one lean, validated bundle (`SKILL.md < 24 KB`):

<p align="center">
  <img src="./assets/architecture-diagram.png" alt="AGYCraft Isolated Profile Routing Architecture" width="100%" />
</p>

---

## Empirical Benchmarks

Every benchmark artifact and assertion script lives inside [`benchmarks/suites/`](./benchmarks/suites) and runs on every push via [GitHub Actions CI](./.github/workflows/ci.yml). No synthetic wins and no omitted failures.

<p align="center">
  <img src="./assets/benchmark-chart.png" alt="AGYCraft Empirical Comparison across Scenario 1 and Context Footprint" width="100%" />
</p>

### Scenario 1: Concurrent Engine and Fault Tolerance (`22` Blind Tests)

Zero-dependency Node.js module implementing `TokenBucketLimiter`, `CircuitBreaker`, `CircuitOpenError`, and `IdempotentExecutor` evaluated under clock regression, epoch isolation, synchronous throw recovery, and tight LRU limits.

| Arm | Configuration | Score | LOC | Trace | Key Behavior |
| :--- | :--- | :---: | :---: | :---: | :--- |
| **A** | Plain Baseline | 18/22 | 382 | 24.2 KB | Missed input validation (`04`, `14`), `maxEntries=1` live key (`21`), constructor clock (`22`) |
| **C** | Prompt Only | 19/22 | 469 | 34.0 KB | Improved bucket validation; still failed idempotency checks (`14`, `21`, `22`) |
| **D** | Combined Stack v1 | 20/22 | 405 | 46.9 KB | Fixed input guards; failed live in-flight preservation at `maxEntries=1` (`21`) |
| **E** | **AGYCraft Coding** | **20/22** | **403** | **33.3 KB** | **Fixed `maxEntries=1` concurrency (`21`) with 31% fewer LOC than B and 29% smaller trace than D.** Locked `ttlMs = 0` in `SPEC.md` (`14`). |
| **B** | Legacy Stack v1 | 21/22 | 585 | 28.9 KB | Highest pass count, at 45% larger code volume (`585 LOC`) |

*(Assertion `22` calls `getState()` after clock drift without an intervening mutator call; all five arms skipped sampling `nowMs()` inside the constructor and failed `22` identically—preserved unfiltered in [`grade-scenario-1.mjs`](./benchmarks/suites/scenario-1-coding/grade-scenario-1.mjs).)*

### Scenario 3: Hybrid Full-Stack Dispatcher and Interactive UI

| Arm | Engine Suite | Static UI Findings | Trace | Architectural Takeaway |
| :--- | :---: | :---: | :---: | :--- |
| **H1 (UI Stack Only)** | 11/12 | 3 defects (`2.4:1` & `4.4:1` contrast) | 56.9 KB | Engine stayed silent while UI shipped contrast and typography defects |
| **H2 (AGYCraft Hybrid)** | 9/12 | **0 defects** (`1440px` & `390px` clean) | 105.9 KB | UI passed zero findings; `SPEC.md` explicitly chose `rateLimitMode: 'drop'` over `defer` (`05`, `06`) |

---

## Dynamic CI Benchmarking and Staging

AGYCraft executes the full grading suite dynamically in GitHub Actions on Node `22` and `24`:

```bash
npm run bench -- --json       # Structured JSON telemetry
npm run bench -- --markdown   # Formatted CI Step Summary table
```

- **Continuous Integration ([`.github/workflows/ci.yml`](./.github/workflows/ci.yml)):** Runs syntax verification, CLI tests (`init`, `mode`, `doctor`, `--local`), standalone benchmarks, and uploads `benchmark-results.json` + `AGYCraft-Benchmark-Report.pdf` artifacts.
- **Report Staging ([`.github/workflows/pages.yml`](./.github/workflows/pages.yml)):** Deploys the live interactive report (`https://init-krish.github.io/agycraft/`), PDF download, self-hosted fonts, and JSON telemetry via GitHub Pages.

---

## Live UI Comparisons

Side-by-side interfaces generated from identical prompts (baseline defaults vs. UI profile):

- **PulseGrid Audio Synth Console:** [pulsegrid-ui-comparison.vercel.app](https://pulsegrid-ui-comparison.vercel.app/) (`/v1-no-plugins/` vs `/v2-with-plugins/`)
- **PaperDrop Editorial Edition:** [paperdrop-ui-comparison.vercel.app](https://paperdrop-ui-comparison.vercel.app/) (`/baseline/` vs `/crafted/`)
- **Benchmark Report (PDF):** [reports/AGYCraft-Benchmark-Report.pdf](./reports/AGYCraft-Benchmark-Report.pdf)

---

## Contributing and License

See [CONTRIBUTING.md](./CONTRIBUTING.md), [CHANGELOG.md](./CHANGELOG.md), and [THIRD_PARTY_NOTICES.md](./THIRD_PARTY_NOTICES.md).  
Released under the **MIT License** ([LICENSE](./LICENSE)) by **Krishnan Madhuratnam** (`github.com/init-krish`).
