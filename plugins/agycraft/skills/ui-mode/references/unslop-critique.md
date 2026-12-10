# Decoupled Visual Critique, Vision Gate & Remake Loop

Attribution: Structured layer-by-layer visual critique inspired by `unslop` (Damir Sokolovsky, `@heydamir`, CC-BY-4.0) paired with 2026 decoupled generator-vs-critic loop architecture.

## Core Rule: Never Grade Your Own CSS Blindly
Self-critique right after writing styles suffers from confirmation bias. Inspect actual rendered screenshots with a cold rubric (or delegate a fresh read-only `research` critic given ONLY `VISION.md`/`DESIGN.md` + screenshot observations + this rubric).

## Step 1 -- Capture Staged Views
Render against your live staging server/preview URL (`localhost` or preview link) and capture:
1. Desktop `1440x900` (full page + interactive modal/tab states + paused vs running controls)
2. Mobile `390x844` (header controls + stacked data/tab viewport)

## Step 2 -- Dual Gate Evaluation (Vision Alignment + 7-Pass Pixel Redline)

### Gate A: Vision Fidelity (`VISION.md` / `DESIGN.md`)
- Does the live render unmistakably express the requested aesthetic world and signature animation (for example: atmospheric background motion, tactile paper-tear edges, bubble physics, hardware console dials) rather than falling back to plain boxes?
- Did the UI omit or contradict any explicit visual preference agreed upon with the user during brainstorming?

### Gate B: 7-Pass Pixel Redline
1. **Anti-Boilerplate Rejection:** Reject `#f8fafc` cool-slate + `12px`-rounded white cards + 4-box KPI strip + `#1e40af` cobalt primary buttons unless requested; reject dark-slate purple/cyan glow blobs, eyebrow kickers, and single-side box bars.
2. **Typography & Tabular Discipline:** Curated font scale (not unstyled system defaults) + `tabular-nums` on telemetry/counters.
3. **Interactive Icon & Meter Parity:** `"Resume"` displays Play icon, `"Pause"` displays Pause bars, `aria-pressed` aligns; `scaleX` progress bars match `2/2` cleanly with zero CSS width-transition lag.
4. **Control & Modal Geometry:** Focus rings clear outer borders cleanly; `<pre>` code/JSON blocks inside dialogs never clip closing braces `}`; modal actions share consistent button styling.
5. **Mobile (`390x844`) Precision:** Zero horizontal overflow; overflowing horizontal tab strips show clear scroll affordance or wrap cleanly; stacked controls share consistent widths.
6. **Surface Craft & Contrast:** Text & metadata `>= 4.5:1` contrast; restraint on badge pills.
7. **Animation & Pause Control:** Compositor-only (`transform`, `opacity`, `clip-path`), `@media (hover: hover)` safety, `prefers-reduced-motion` support, and visible motion pause control when animated.

## Step 3 -- Mandatory Remake Decision
- Score `1–10` honestly across Gate A + Gate B.
- **If Gate A fails OR Gate B < 8/10 OR any functional/icon/mobile defect exists:**
  1. List exact structural flaws candidly (no self-congratulation).
  2. Refactor layout architecture, typography, animations, and interactive DOM—not cosmetic 2px nudges.
  3. Re-run `impeccable detect --json`, re-stage, re-capture `1440x900` + `390x844`, and re-grade (max 2 remake passes per cycle).
