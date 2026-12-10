---
name: ui-mode
description: >-
  Use in UI Mode (Pure UI / Pure GUI) when the user asks to design, build, audit, animate,
  or redesign web pages, dashboards, or interactive components without backend TDD overhead.
---

# AGYCraft UI Mode

Deliver deliberate, readable, high-contrast interfaces validated in headless or live browser captures.

## Execution Sequence

1. **Web Standards First:**
   - Consult `npx -y modern-web-guidance@latest` before implementing modals (`<dialog>`, `@starting-style`), popovers, custom range inputs, or accordions (`<details>`, `::details-content`).

2. **Visual System and Contrast Discipline:**
   - Commit to a specific, non-generic palette and typography pairing before styling. Avoid ungrounded dark-slate/navy gradient clichés and decorative floating glow elements.
   - Maintain `>= 4.5:1` contrast on readable body text and metadata; avoid kickers above headings, single-side colored border accents on rounded boxes, and text characters/emojis standing in for icons (use crisp inline SVG icons).

3. **Static Design Verification:**
   - If `impeccable` is installed locally, run `impeccable detect --json` on your HTML/CSS/JS targets and resolve findings until it reports `[]` (`0` defects).

4. **Compositor Motion Physics:**
   - Animate strictly GPU-composited properties (`transform`, `opacity`, `clip-path`).
   - Use physical deceleration curves (`--ease-out` or CSS `linear()` springs), gate hover effects behind `@media (hover: hover) and (pointer: fine)`, respect `prefers-reduced-motion`, and include a pause control on continuous ambient motion.

5. **Multi-Viewport Browser QA:**
   - Inspect both desktop (`1440x900`) and mobile (`390x844`) renders directly (screenshot audit) verifying `0` console/HTTP errors, `0` horizontal overflow, and clean typography alignment before finishing.
