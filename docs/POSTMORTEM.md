# AGYCraft Postmortem (`v1.3.0 -> v1.6.0`): Why Simply Installing Plugins Failed — and What Actually Worked

When moving from paid frontier models onto free-tier **Gemini 4 Hydrogen** inside Google Antigravity, our initial assumption matched what most developers try first:

> *Stack top coding rules + anti-slop linters + UI checklists into one plugin, and output quality will jump.*

**It didn't.** In blind head-to-head runs against unassisted Vanilla Gemini 4 Hydrogen, early versions of AGYCraft actually slowed runs down, inflated token usage by `5x`, and in one creative showcase (**Scenario 5**) produced *flatter* visuals than Vanilla.

What moved the needle wasn't adding more plugins — it was **systematic blind A/B testing, deleting bloated prompt weight, fixing linter censorship, and enforcing executable DOM + concurrency invariants**.

---

## Multi-Iteration Benchmark Timeline (Unfiltered Results)

Every arm below ran on **Gemini 4 Hydrogen** with identical task briefs against isolated Vanilla baselines (no plugins, skills, or `impeccable`).

### 1. Coding Rigor (`Scenario 4`: Circuit-Broken API Gateway — `14` Blind Invariants)

| Version / Arm | Blind Grader | Own `node --test` | `impeccable` | Key Finding |
| --- | :---: | :---: | :---: | --- |
| **Vanilla Baseline (`s4-baseline`)** | `13 / 14` | — | `0` | Failed `Test 11` (stale slow failure from pre-trip corrupted newly `CLOSED` circuit); inverted `aria-pressed` & dead signal dots in UI |
| **`AGYCraft v1.4.0`** | `13 / 14` | — | `0` | Fixed UI state sync & animated packet flow, but still bumped `epoch` only on `reset()` — failed `Test 11` identically |
| **`AGYCraft v1.6.0`** | `13 / 14` | **`11 / 11` pass** | **`0`** | **Exclusively solved `Test 11`** (bumped `epoch` across trip/recovery transitions); differed only on `Test 09` (`HALF_OPEN` updated on `tick()`/`submit()` rather than mutating inside read-only `getSnapshot()`) |

### 2. Creative UI & Complex Interactive Apps (`Scenarios 5, 6, 7`)

| Benchmark & Version | Total LOC | Persisted Tests | `impeccable detect --json` | `<h1>` / Mobile Header | Unfiltered Verdict |
| --- | :---: | :---: | :---: | :---: | --- |
| **S5 Vanilla** (`Gen Z Frontier AI Zine`) | `4,146` | `0` | `25` (`12` warnings) | — | Fast (`22` steps, `3m 56s`), bold SVG radar + scatter map, **but** no tests, overlapping bubble label, `"wins 1 evals"` typo |
| **S5 `AGYCraft v1.4.0`** | `4,646` | `8 / 8` | `0` | — | **Over-sanitized:** `83` steps (`7m 43s`, `2.49M` cache read); burned `24,514` tokens in `step 39` clearing style warnings into safer sliders |
| **S6 Vanilla** (`PromptForge Studio`) | `4,215` | `0` | `5` (`1` warning) | `1` / stacked | Default dark `#0b0f17` telemetry; 5th trace tab & KPI card clip right edge at `1440px`; mobile table clips card bounds (`376.8px` inside `366px`) |
| **S6 `AGYCraft v1.5.0`** | `3,974` | `7 / 7` | `0` | `2` / `400.5px` | Clean above-the-fold layout + SVG DAG + `Undo`, **but** still picked same dark palette, duplicate `<h1>` in `<dialog>`, truncated labels, `400.5px` mobile header |
| **S6 `AGYCraft v1.6.0`** | `4,412` | **`6 / 6`** | **`0`** | **`1` / `89.5px`** | **Daylight Precision Ledger** (`#F5F4F0`), `2.35x` scale ratio, `0` desktop title clipping, hover DAG cross-highlighting, `<dialog>` parent/child links *(missing per-action `Undo`)* |
| **S7 Vanilla** (`Keyframe Foundry`) | `3,675` | `0` | `48` (`45` quality defects) | `1` / `154.2px` | Dark glow card defaults (`27` undersized text, `8` tiny text, `6` dark-glow, `3` low contrast, flat hierarchy); exported CSS lines clip `<pre>` edge |
| **S7 `AGYCraft v1.6.0`** | **`3,360`** | **`6 / 6`** | **`0`** | **`1` / `104.3px`** | **Industrial Swiss Drafting Lab** (`#e9eae6` + `#151614` oscilloscope), `2.67x` scale ratio, wrapped crisp `WAAPI JS` export, stage filter tabs, draggable `P1`/`P2` SVG handles *(390px header toolbar clips right buttons)* |

---

## 4 Mistakes We Made — and How Each Version Fixed Them

### Mistake 1: Assuming More Rules & Bigger Checklists Mean Smarter Output (`v1.3.0`)
In `v1.3.0`, stacking verbose multi-stage decision trees and duplicated critique checklists pushed the plugin bundle to **`21,747 B`**. Instead of thinking deeper, Gemini 4 Hydrogen burned context tracking rules and bumped into rate limits earlier.
- **Fix (`v1.4.0`):** Cut total bundle size by **`-40.0%` (`13,057 B`)**, keeping only high-leverage boundary questions and domain-driven propagation.

### Mistake 2: Treating Linter Cleanliness (`impeccable == 0`) as Visual Design (`v1.4.0`)
On **Scenario 5**, forcing `impeccable detect --json` to `0` total findings **actively hurt visual quality**. `impeccable` flags intentional zine/tactile design signals (`hard-offset-shadow`, `cream-palette`, `bounce-easing`, display italics). In `step 39`, `s5-agycraft` spent **`24,514` output tokens** rewriting its styling down to polite neutral cards and range sliders — while Vanilla ignored the linter and built a richer comic radar duel and bubble scatter map in half the time (`22` steps vs `83`).
- **Fix (`v1.5.0`):** Cut output tokens by **`-38%`** (`59,712` in `s6-v15` vs `96,182` in `s5`), routed creative showcases out of heavyweight backend TDD boilerplate, and separated blocking **accessibility/layout bugs** (`0` allowed) from **stylistic advisories** (`data-impeccable-ignore` permitted when intentional).

### Mistake 3: Eyeballing Screenshots Instead of Asserting Structural DOM Invariants (`v1.5.0`)
In **Scenario 6**, `v1.5.0` fixed token efficiency and captured screenshots — yet still picked the exact same dark charcoal theme as Vanilla, slipped a duplicate `<h1>` inside `<dialog>`, ellipsis-clipped trace step names (`01 Warehouse Schema Plann...`) at `1440px`, and stacked `<header>` vertically to **`400.5px`** on a `390px` phone screen.
- **Fix (`v1.6.0`):** Added two surgical levers inside [ui-mode](../plugins/agycraft/skills/ui-mode/SKILL.md) and [unslop-critique.md](../plugins/agycraft/skills/ui-mode/references/unslop-critique.md):
  1. **Surface-polarity challenge + causal cross-highlighting:** Break default dark-navy SaaS sameness deliberately (`#F5F4F0` Daylight Ledger in `s6`, `#e9eae6` Drafting Studio in `s7`) with `>= 2.2x` headline/body scale ratio.
  2. **4 machine DOM assertions in Chrome QA:** `h1Count === 1`, zero desktop primary label truncation (`scrollWidth <= clientWidth`), mobile `<header>` height `<= 160px`, and zero `NaN`/`undefined` after live controls. Mobile headers dropped cleanly to **`89.5px` (`s6-v16`)** and **`104.3px` (`s7-v16`)**.

### Mistake 4: Leaving Concurrency Wording Ambiguous (`Scenario 4`)
[sonnet-thinking-checklist.md](../plugins/agycraft/skills/coding-mode/references/sonnet-thinking-checklist.md) originally asked whether slow completions from an *"older epoch/reset"* corrupt newer state — causing `s4-agycraft-v14` (just like Vanilla) to bump `epoch` **only** inside `reset()`, missing `Test 11` across circuit trip/recovery transitions.
- **Fix (`v1.6.0`):** Updated invariant #4 to bump monotonic epoch/generation tokens on **every phase transition (`reset`, `trip`/`open`, `recovery`, `failover`, `cancel`)**, making `v1.6.0` the only version to pass `Test 11`.

---

## Honest Trade-Offs (Where Vanilla Still Works — and Remaining Gaps)

- **When Vanilla wins cleanly:** If you already gave rich visual art direction in your prompt (e.g., *"Gen Z torn-paper zine with pastel bubbles"*) and just want a fast static prototype with no persisted unit tests, unassisted Gemini 4 Hydrogen is quick and expressive (`22` steps).
- **Where `AGYCraft v1.6.0` pays off:** Complex interactive tools, calculators, state machines, and vague prompts where Vanilla silently skips unit tests (`0` tests across Scenarios 5, 6, 7), falls back to low-contrast dark cards (`48` `impeccable` defects in `s7-vanilla`), or ships subtle concurrency and overflow bugs.
- **Known imperfections still caught in `v1.6.0`:** In `s7-agycraft-v16`, keeping the mobile `<header>` height compact (`104.3px`) clipped two right-side header toolbar buttons (`Compare A/B`, `Sampling Table`) inside the narrow `390px` header strip, and hovering `Solved Telemetry` rows highlighted the table row without mutating the SVG oscilloscope.

---

## 5 Takeaways for Tuning Free-Tier / Fast Models

1. **Orchestration > plugin count:** Two focused mechanisms (decoupled Stage 1 tests + 4 executable Chrome DOM assertions) beat 10 generic prompt plugins.
2. **Never use aesthetic linters blindly:** Enforce zero real bugs (`contrast`, `tiny text`, `overflow`), not zero stylistic advisories.
3. **Measure against blind baselines — including your own losses:** Without running `s5-vanilla`, we never would have caught `v1.4.0` censoring creativity.
4. **Assert layout geometry in numbers inside headless QA:** Checking `h1Count`, `headerHeight`, and `scrollWidth <= clientWidth` catches bugs eyeballs miss on screenshots.
5. **Persist unit tests for every math/state engine:** Across Scenarios 5, 6, and 7, Vanilla created **`0`** persisted unit test files every single time.
