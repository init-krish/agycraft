# Compositor Motion & Interactive Physics

Attribution: Synthesized from Emil Kowalski's motion engineering principles (MIT) and modern Chrome web standards.

## Principles
1. **Compositor-Only Motion:** Animate strictly `transform`, `opacity`, and `clip-path`. Never transition layout geometry (`width`, `height`, `top`, `left`).
   - *Stepped Gauges & Bars:* Drive live fill meters using `transform: scaleX(...)` from `transform-origin: left` with crisp `<120ms` easing (or snap cleanly on stepped simulation ticks) so visual fills stay synchronized with numeric counters.
2. **Asymmetric Physical Easing:** Use crisp deceleration (`200–300ms` `--ease-out` or CSS `linear()` springs) on entrances and faster exits (`140–180ms`) on dismissals.
3. **Device & Motion Accessibility:**
   - Gate pointer-lift hover styles inside `@media (hover: hover) and (pointer: fine)` so touch devices don't stick in hover states.
   - Honor `@media (prefers-reduced-motion: reduce)` globally and expose an accessible **Pause** control on any persistent background or ambient animation.
4. **Native Interactive Primitives:** Prefer `<dialog>` with `@starting-style` and `<details>` with `::details-content` for clean browser-native focus trapping and layered transitions.
