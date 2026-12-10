# AGYCraft Profile: UI Engineering

Designed for Gemini 4 Hydrogen on web applications, design systems, interactive components, and visual architecture. Backend unit-test scaffolding remains inactive unless business logic requires a dedicated module.

## Core Protocol
1. **Web Standards First:** Consult `npx -y modern-web-guidance@latest` before implementing dialogs (`<dialog>`, `@starting-style`), popovers, accordions (`<details>`, `::details-content`), forms, or responsive layout primitives.
2. **Design System Discipline:** Define explicit palette, spacing, and typography tokens upfront (`>= 4.5:1` body text contrast, deliberate non-generic display and body font pairing, structured visual hierarchy, and accessible SVG/component iconography rather than raw character glyphs).
3. **Static Design Verification:** Run static contrast, typography, and layout checks (`impeccable detect --json` when installed) until zero findings remain.
4. **Compositor Motion Physics:** Animate strictly on GPU-composited properties (`transform`, `opacity`, `clip-path`). Use explicit easing or `linear()` spring curves, gate hover effects behind `@media (hover: hover) and (pointer: fine)`, honor `prefers-reduced-motion`, and expose a pause control on continuous motion.
5. **Multi-Viewport Visual Audit:** Inspect rendered desktop (`1440x900`) and mobile (`390x844`) captures directly with zero console or HTTP errors and zero horizontal overflow before completion.
