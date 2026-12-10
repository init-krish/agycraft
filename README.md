<p align="center">
  <img src="./assets/banner.png" alt="AGYCraft -- Unified Progressive-Disclosure Harness for Gemini 4 Hydrogen" width="100%" />
</p>

<p align="center">
  <a href="https://github.com/init-krish/agycraft/actions/workflows/ci.yml"><img src="https://img.shields.io/github/actions/workflow/status/init-krish/agycraft/ci.yml?branch=main&style=flat-square&label=CI%20%26%20Benchmarks&color=0B5D46" alt="CI Status" /></a>
  <a href="https://github.com/init-krish/agycraft/blob/main/LICENSE"><img src="https://img.shields.io/badge/License-MIT-111312?style=flat-square" alt="MIT License" /></a>
  <img src="https://img.shields.io/badge/Antigravity%20GUI-Zero%20Node%20Required-111312?style=flat-square" alt="Zero Node GUI" />
  <img src="https://img.shields.io/badge/Target-Gemini%204%20Hydrogen-C83E1B?style=flat-square" alt="Gemini 4 Hydrogen" />
  <img src="https://img.shields.io/badge/agy%20plugin%20validate-0%20warnings-0B5D46?style=flat-square" alt="Antigravity Plugin Validated" />
</p>

<p align="center">
  <a href="#quickstart-for-antigravity-gui-zero-nodejs-needed">GUI Quickstart</a> ·
  <a href="./GUIDE.md">User Guide</a> ·
  <a href="#switching-modes--turning-skills-onoff">Mode & Toggle Guide</a> ·
  <a href="#empirical-benchmarks">Benchmarks</a> ·
  <a href="./docs/POSTMORTEM.md">Engineering Postmortem</a> ·
  <a href="./reports/AGYCraft-Benchmark-Report.pdf">PDF Report</a> ·
  <a href="https://init-krish.github.io/agycraft/">Live HTML Report</a>
</p>

---

**Frontier engineering discipline for free-tier Gemini 4 Hydrogen in Google Antigravity.**

Moving from paid Opus 5.5 and Sonnet 5.5 onto free-tier Gemini 4 Hydrogen exposes two predictable bottlenecks: subtle concurrency defects and generic boilerplate interfaces. AGYCraft solves both with **one unified progressive-disclosure plugin** (`plugins/agycraft/`): Antigravity only loads the exact mode skill your prompt needs, keeping context lean and behavior predictable.

---

## Quickstart for Antigravity GUI (Zero Node.js Needed)

No Node version upgrade, no `npm install`, and no manual `config.json` edits required.

### Option A -- Tell Gemini 4 Hydrogen to Install It (Fastest)

Paste this prompt directly into your Antigravity GUI session:

```text
Install AGYCraft from https://github.com/init-krish/agycraft following INSTALL_AGENT.md strictly.
```

Hydrogen reads [`INSTALL_AGENT.md`](./INSTALL_AGENT.md), copies **only** `plugins/agycraft/` into `~/.gemini/config/plugins/agycraft/` (or `.agents/` for project-only install), validates the manifest, and activates the unified router automatically without copying benchmark bloat.

### Option B -- Native Plugin or Cross-Agent Skills CLI

```bash
# Antigravity native plugin install / update
git clone https://github.com/init-krish/agycraft.git
agy plugin install ./agycraft/plugins/agycraft

# Or update an existing install while preserving Configured Default Mode
npx -y github:init-krish/agycraft update

# Or install skills directly across Antigravity, Cursor, and Claude Code
npx skills add init-krish/agycraft --agent antigravity-cli

# Or one-command CLI helper (Node >= 18)
npx -y github:init-krish/agycraft init
```

---

## Switching Modes & Turning Skills On/Off

Once installed, **one single plugin toggle (`AGYCraft`)** lives in Antigravity **Customizations -> Plugins** (flip it ON/OFF live anytime with no restart). Tell Gemini 4 Hydrogen **once** (*"Use hybrid mode for this chat"*, or *"Always use hybrid mode"* to persist across new chats), and it stays locked dynamically until you switch modes or say `"Auto mode"`:

| Mode | Exact Chat Command to Give Gemini 4 Hydrogen | What Loads into Context | Ready-to-Use Prompt Example |
| :--- | :--- | :--- | :--- |
| **Coding Mode** | `Coding mode:` or `Switch to coding mode` | `coding-mode` + invariant propagation checklist + Red-Green TDD + optional single critic | `Switch to coding mode: build an idempotent webhook retry worker.` |
| **GUI / UI Mode** | `GUI mode:` or `Switch to UI mode` | `ui-mode` + domain-propagated aesthetics + `modern-web-guidance` + `motion-physics` + inspect-and-fix QA | `Switch to GUI mode: build a frontier-lab page with ambient canvas motion.` |
| **Hybrid Mode** | `Hybrid mode:` or `Turn on hybrid mode` | Stage 1 Engine TDD -> Stage 2 Engine Freeze + Domain UI & Staging QA -> Stage 3 Cross-Seam Re-test | `Turn on hybrid mode: build a queue monitor with a tested JS engine.` |
| **Normal (Off)** | `Normal mode:` or `Turn off craft skills` | **Zero AGYCraft skills** (default Hydrogen speed) | `Turn off craft skills and explain CSS stacking contexts quickly.` |
| **Auto (Default)** | `Auto mode:` *(or omit any mode prefix)* | Hydrogen inspects your prompt and turns ON only 1 matching skill | `Build a CLI rate limiter` *(Hydrogen auto-picks Coding Mode)* |

Hydrogen announces `[AGYCraft: Coding]`, `[AGYCraft: UI]`, `[AGYCraft: Hybrid]`, or `[AGYCraft: Normal]` on its first line so you immediately see which mode shifted on. Full walkthrough + GUI toggle details: **[GUIDE.md](./GUIDE.md)**.

---

## Architecture: Unified Progressive-Disclosure Router

Stacking every coding and design instruction unconditionally wastes context budget. Antigravity loads only the `< 2 KB` router at startup and expands individual `< 4 KB` mode skills strictly on demand:

<p align="center">
  <img src="./assets/architecture-diagram.png" alt="AGYCraft Unified Progressive-Disclosure Architecture" width="100%" />
</p>

---

## Empirical Benchmarks

Every benchmark artifact and assertion script lives inside [`benchmarks/suites/`](./benchmarks/suites) and runs on Node `20`, `22`, and `24` via [GitHub Actions CI](./.github/workflows/ci.yml). No synthetic wins and no omitted failures. See also **[docs/POSTMORTEM.md](./docs/POSTMORTEM.md)** for the unfiltered `v1.3 -> v1.6` engineering postmortem across Scenarios 4–7.

<p align="center">
  <img src="./assets/benchmark-chart.png" alt="AGYCraft Empirical Comparison across Scenario 1 and Context Footprint" width="100%" />
</p>

### Scenario 1: Concurrent Engine and Fault Tolerance (`22` Blind Tests)

Zero-dependency Node.js module implementing `TokenBucketLimiter`, `CircuitBreaker`, `CircuitOpenError`, and `IdempotentExecutor` evaluated under clock regression, epoch isolation, synchronous throw recovery, and tight LRU limits.

| Arm | Configuration | Score | LOC | Trace | Key Behavior |
| :--- | :--- | :---: | :---: | :---: | :--- |
| **A** | Baseline | 18/22 | 382 | 24.2KB | Missed input validation (`04`, `14`), `maxEntries=1` live key (`21`), constructor clock (`22`) |
| **C** | Prompt Only | 19/22 | 469 | 34.0KB | Improved bucket validation; still failed idempotency checks (`14`, `21`, `22`) |
| **D** | Combined v1 | 20/22 | 405 | 46.9KB | Fixed input guards; failed live in-flight preservation at `maxEntries=1` (`21`) |
| **E** | **AGYCraft Coding** | **20/22** | **403** | **33.3KB** | **Fixed `maxEntries=1` concurrency (`21`) cleanly with 31% fewer LOC than B and 29% smaller trace than D.** Locked `ttlMs = 0` in `SPEC.md` (`14`). |
| **B** | Legacy Stack v1 | 21/22 | 585 | 28.9KB | Highest pass count, at 45% larger code volume (`585 LOC`) |

*(Assertion `22` calls `getState()` after clock drift without an intervening mutator call; all five arms skipped constructor clock sampling and failed `22` identically—preserved unfiltered in [`grade-scenario-1.mjs`](./benchmarks/suites/scenario-1-coding/grade-scenario-1.mjs).)*

### Scenario 3: Hybrid Full-Stack Dispatcher and Interactive UI

| Arm | Engine | Static UI Findings | Trace | Architectural Takeaway |
| :--- | :---: | :---: | :---: | :--- |
| **H1 (UI Only)** | 11/12 | 3 defects (`2.4:1` & `4.4:1` contrast) | 56.9KB | Engine stayed silent while UI shipped contrast and typography defects |
| **H2 (Hybrid)** | 9/12 | **0 defects** (`1440px` / `390px`) | 105.9KB | UI passed zero findings; `SPEC.md` explicitly locked `rateLimitMode: 'drop'` over `defer` (`05`, `06`) |

---

## Reproducing Benchmarks Locally (`Node >= 18`)

```bash
git clone https://github.com/init-krish/agycraft.git
cd agycraft
npm test                        # Verify unified installer + dynamic JSON suite
npm run bench -- --json         # Machine-readable benchmark output
npm run bench -- --markdown     # Formatted telemetry summary table
```

- **Continuous Integration ([`.github/workflows/ci.yml`](./.github/workflows/ci.yml)):** Verified across Node `20`, `22`, and `24` with live `$GITHUB_STEP_SUMMARY` tables and downloadable PDF/JSON artifacts.
- **Report Staging ([`.github/workflows/pages.yml`](./.github/workflows/pages.yml)):** Deploys [`https://init-krish.github.io/agycraft/`](https://init-krish.github.io/agycraft/) and [`AGYCraft-Benchmark-Report.pdf`](./reports/AGYCraft-Benchmark-Report.pdf) cleanly via GitHub Pages.

---

## Live UI Comparisons

- **PulseGrid Audio Synth Console:** [pulsegrid-ui-comparison.vercel.app](https://pulsegrid-ui-comparison.vercel.app/) (`/v1-no-plugins/` vs `/v2-with-plugins/`)
- **PaperDrop Editorial Edition:** [paperdrop-ui-comparison.vercel.app](https://paperdrop-ui-comparison.vercel.app/) (`/baseline/` vs `/crafted/`)
- **Contributing & Attribution:** [CONTRIBUTING.md](./CONTRIBUTING.md) · [CHANGELOG.md](./CHANGELOG.md) · [THIRD_PARTY_NOTICES.md](./THIRD_PARTY_NOTICES.md) · **MIT License** ([LICENSE](./LICENSE)) by **Krishnan Madhuratnam** (`github.com/init-krish`).
