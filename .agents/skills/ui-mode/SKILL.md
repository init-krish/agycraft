---
name: ui-mode
description: >-
  Use in UI Mode (Pure UI / Pure GUI) or during Hybrid Mode Phase 3 when designing, building,
  auditing, animating, or redesigning web pages, dashboards, or interactive components.
---

# AGYCraft UI Mode

Deliver distinctive, high-craft interfaces driven by explicit user visual direction, modern web standards, deterministic linting, compositor physics, and an iterative screenshot remake loop.

## Execution Sequence

1. **Interactive UI Direction & `DESIGN.md` Commitment (Before Writing CSS):**
   - **If the user already specified visual taste or signature motion** (e.g., `"frontier lab animation"`, `"torn-paper collage"`, `"bubble physics"`, `"Swiss hairline grid"`), lock that exact aesthetic into `DESIGN.md`.
   - **If the user left UI look/motion unspecified** and `ask_question` is available in an interactive chat: probe once (2 concise questions max) asking preferred **Aesthetic Direction** (e.g., *Swiss Technical Ledger*, *Hardware / Frontier Console*, *Tactile Print / Torn-Paper*, *Minimal Dark Studio*) and **Signature Motion Element** (e.g., *Live Ambient Background Canvas/SVG + Pause Control*, *Tactile `linear()` Spring Controls*, *Restrained State Transitions Only*).
   - Explicitly reject generic SaaS boilerplate inside `DESIGN.md`: **NO** cool gray `#f8fafc` backgrounds paired with `12px`-rounded white cards + 4-box KPI row + `#1e40af` cobalt buttons, **NO** dark-slate/cyan glow clichés, kickers above headings, or single-side rounded card bars.

2. **Web Standards & Motion Rules:**
   - Consult installed `modern-web-guidance` (or `npx -y modern-web-guidance@latest`) before dialogs (`<dialog>`, `@starting-style`), popovers, custom range sliders, tabs, or accordions (`<details>`).
   - Read [references/motion-physics.md](./references/motion-physics.md) and apply compositor-only motion (`transform`, `opacity`, `clip-path`), instant meter alignment (`scaleX`), fine-pointer hover gating, `prefers-reduced-motion`, and ambient pause toggles.

3. **Build & Run Deterministic Pre-Visual Checks:**
   - Check `IMPECCABLE=$(command -v impeccable || echo "$HOME/.local/bin/impeccable")`. When executable, run `"$IMPECCABLE" detect --json <html/css/js targets>` until `[]` (`0` findings).
   - Run `node --check` on client JavaScript (`app.js`).

4. **Mandatory Screenshot -> `unslop` Critique -> Remake Loop:**
   - Read [references/unslop-critique.md](./references/unslop-critique.md).
   - Capture desktop (`1440x900`, including modals/tabs/controls) and mobile (`390x844`) views via `browser` subagent or headless browser, then **read the screenshots directly**.
   - Score strictly against the 7-Pass Pixel Redline (template rejection, font/tabular pairing, Play/Pause & meter sync, modal padding, mobile scroll affordance, contrast, signature motion presence).
   - **If score `< 8/10` or ANY pass fails, refactor CSS/DOM architecture and re-capture screenshots before completing (max 2 remake passes).**
