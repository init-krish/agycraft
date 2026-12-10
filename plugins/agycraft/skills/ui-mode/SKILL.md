---
name: ui-mode
description: >-
  Use in UI Mode (Pure UI / Pure GUI) or during Hybrid Mode Phase 3 when designing, building,
  auditing, animating, or redesigning web pages, dashboards, or interactive components.
---

# AGYCraft UI Mode

Deliver deliberate, domain-crafted, high-contrast interfaces validated deterministically with static tooling and live multi-viewport screenshot QA.

## Execution Sequence

1. **Web Standards First (`modern-web-guidance`):**
   - Consult the installed `modern-web-guidance` skill (or run `npx -y modern-web-guidance@latest`) before implementing modals (`<dialog>`, `@starting-style`), popovers, range inputs, tabs, or accordions (`<details>`, `::details-content`).

2. **Visual System & Zero-Template Craft Floor:**
   - Commit upfront to an intentional visual identity, deliberate typography pairing (self-hosted `.woff2` or well-matched display + body faces), and high-contrast color tokens (`>= 4.5:1` on readable text and metadata).
   - Explicitly reject generic template defaults: dark-slate/navy cards with cyan glow blobs, uniform icon + heading + paragraph card grids, eyebrow kickers above headings, single-side colored accent bars on rounded boxes, and text glyphs/emojis replacing clean `<svg>` icons.

3. **Static Design Verification (`impeccable detect`):**
   - Check `IMPECCABLE=$(command -v impeccable || echo "$HOME/.local/bin/impeccable")`.
   - When executable, run `"$IMPECCABLE" detect --json <html/css/js targets>` and resolve every warning/antipattern until it returns `[]` (`0` findings). If unavailable locally, manually audit contrast, font scale, and layout against Step 2.

4. **Compositor Motion Physics:**
   - Animate strictly GPU-composited properties (`transform`, `opacity`, `clip-path`). Never animate layout geometry (`width`, `height`, `top`, `left`).
   - Pair interactions with physical deceleration curves (`--ease-out` or CSS `linear()` springs), gate hover effects under `@media (hover: hover) and (pointer: fine)`, honor `@media (prefers-reduced-motion: reduce)`, and provide a visible pause control on continuous ambient motion.

5. **Client Syntax & Multi-Viewport Browser QA Loop:**
   - Run `node --check` on any client JS files (`app.js`) so syntax defects fail fast before browser testing.
   - Inspect live desktop (`1440x900`) and mobile (`390x844`) captures directly (via the `browser` subagent or headless browser screenshot) verifying `0` console/HTTP errors, `0` horizontal overflow, zero label overlap, and crisp alignment before finishing.
