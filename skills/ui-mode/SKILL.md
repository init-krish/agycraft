---
name: ui-mode
description: >-
  Use in UI Mode (Pure UI / Pure GUI) or Hybrid Mode Phase 3 for interactive web pages,
  dashboards, or design systems with brainstorming, DESIGN/VISION gating, impeccable, and unslop remake loops.
---

# AGYCraft UI Mode

Combines anti-sycophancy UX brainstorming, explicit `VISION.md`/`DESIGN.md` alignment, modern web standards, deterministic static checks, compositor physics, and a decoupled visual remake loop on live staging.

## Step 1 -- Governance Check, Brainstorming & `DESIGN.md`

1. Read existing workspace `VISION.md`, `RULES.md`, or design system tokens first if present.
2. **Challenge Weak UX Premises:** If a requested layout creates overcrowding, low readability, redundant chrome, or generic boilerplate, propose practical improvements upfront rather than nodding blindly.
3. **Interactive Discovery (`ask_question` when unspecified):**
   - If aesthetic taste and signature animation are unspecified (or `VISION.md` is absent), ask 2 crisp questions upfront: preferred **Visual World** (*Swiss Technical Ledger*, *Hardware/Frontier Console*, *Tactile Paper-Tear / Bubble Pop*, *Obsidian Studio*) and **Signature Motion** (*Ambient Frontier Canvas + Pause Control*, *Tactile `linear()` Spring Controls*, *Restrained State Transitions*).
   - Lock chosen tokens, typography pairing, anti-SaaS-template rules (ban `#f8fafc` 4-KPI-card cobalt-blue clone unless explicitly requested), and signature animation into `DESIGN.md` (and `VISION.md` if creating a new project).

## Step 2 -- Web Standards & Compositor Motion

1. Consult installed `modern-web-guidance` (or `npx -y modern-web-guidance@latest`) before dialogs (`<dialog>`, `@starting-style`), popovers, custom controls, tabs, or `<details>`.
2. Read [references/motion-physics.md](./references/motion-physics.md) and enforce GPU-only animations (`transform`, `opacity`, `clip-path`), instant `scaleX` progress fills, matching Play/Pause SVG states, fine-pointer hover gating, `prefers-reduced-motion`, and an ambient pause toggle.

## Step 3 -- Build, Static Lint & Stage

1. Check `IMPECCABLE=$(command -v impeccable || echo "$HOME/.local/bin/impeccable")`. Run `"$IMPECCABLE" detect --json <files>` until `[]` (`0` findings).
2. Run `node --check` on client JS (`app.js`), then serve/stage on a clean local or preview URL (`localhost:<port>`).

## Step 4 -- Decoupled Visual Critic & Mandatory Remake Loop

1. Read [references/unslop-critique.md](./references/unslop-critique.md).
2. Capture `1440x900` (desktop + interactive modals/tabs) and `390x844` (mobile) screenshots against the staged URL using `browser` subagent, verifying `0` console and `0` HTTP `4xx/5xx` errors.
3. Inspect the PNGs coldly (or delegate a read-only `research` critic given ONLY `VISION.md`/`DESIGN.md` + pixel findings + `unslop-critique.md`) against **Vision Fidelity (Gate A)** and **7-Pass Pixel Redline (Gate B)**.
4. **Mandatory Remake Rule:** If Vision Fidelity fails OR Gate B scores `< 8/10` OR any Play/Pause/meter/modal/mobile bug appears, refactor layout/CSS/DOM cleanly, re-run `impeccable detect --json`, re-stage, and re-screenshot until passing (max 2 remake cycles).
