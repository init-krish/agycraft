---
name: motion-physics
description: Compositor-only UI motion, spring easing curves, touch-safe hover gating, and reduced-motion accessibility.
---

# Compositor Motion Engineering

1. Animate strictly on GPU-composited properties (`transform`, `opacity`, `clip-path`). Avoid animating layout geometry (`width`, `height`, `top`, `left`).
2. Pair micro-interactions with physical easing (`--ease-out` curves or CSS `linear()` springs) and fast exit transitions.
3. Gate pointer hover effects under `@media (hover: hover) and (pointer: fine)` so touch devices do not get stuck in hover states.
4. Respect `@media (prefers-reduced-motion: reduce)` and provide a visible pause control for ambient continuous animations.
