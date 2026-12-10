# Compositor Motion & Interactive Micro-Physics

Attribution: Motion constraints synthesized from Emil Kowalski's motion engineering principles (MIT) alongside Chrome modern web standards.

## Core Timing & Curve Rules
1. **Compositor-Only Properties:** Animate exclusively `transform`, `opacity`, and `clip-path`. Avoid transitioning `width`, `height`, `top`, `left`, or `box-shadow` continuously.
   - *Data Meter Fix:* For progress fills (`Worker Slots`, queue gauges), drive progress via `transform: scaleX(...)` from `transform-origin: left` with crisp `<120ms` ease-out—or snap cleanly on stepped simulation ticks so bars never visually trail instantaneous counters (`2/2`).
2. **Physics Curves:** Pair button presses, drawer reveals, and modal entrances with asymmetric curves: crisp deceleration enter (`200-320ms`) and faster exit (`140-180ms`), or CSS `linear()` springs for tactile pop elements.
3. **Touch & Reduced-Motion Safety:**
   - Wrap hover transforms strictly inside `@media (hover: hover) and (pointer: fine)` so mobile taps never get stuck in hover state.
   - Wrap non-essential motion inside `@media (prefers-reduced-motion: reduce) { *, *::before, *::after { animation-duration: 0.01ms !important; transition-duration: 0.01ms !important; } }`.
4. **Signature Ambient Motion (When Requested):**
   - For frontier-lab backgrounds, torn-paper collages, or tactile bubble physics, render GPU-friendly SVG/Canvas/transform layers with subtle depth (`opacity` / `translate3d` / `rotate`) and always include an accessible **Pause Motion** toggle.
5. **Native Web API Dialogs & Disclosures:**
   - Use native `<dialog>` with `@starting-style` for entry fades and `::backdrop` blur/dim, plus native `<details>` with `::details-content` for accordions when applicable.
