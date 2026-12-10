# Visual Critique & Inspect-and-Fix Gate

Attribution: Structured layer-by-layer visual critique inspired by `unslop` (Damir Sokolovsky, `@heydamir`, CC-BY-4.0). Judge rendered screenshots coldly against the product's intent—never trust uninspected CSS.

## Capture & Inspect (1440x900 Desktop + 390x844 Mobile)

Capture rendered views of the live staged URL across default state, key interactive controls/modals, and narrow mobile width (`<= 1` `browser` capture pass + direct `read_file` screenshot review).

## 6 Concrete Quality Checks + Executable DOM Assertions

Assert all 4 machine checks inside your `1440x900` & `390x844` browser pass before reviewing screenshots:
- `document.querySelectorAll('h1').length === 1` (use `<h2>` inside `<dialog>`/drawers).
- Primary row/timeline titles do not ellipsis-truncate (`scrollWidth <= clientWidth`) on `1440x900`.
- Mobile `<header>` height `<= 160px` on `390x844` (use compact horizontal-scroll `tablist` pills rather than multi-row vertical pill stacking).
- `0` page-wide horizontal overflow, `0` console/HTTP errors, and `0` `NaN`/`undefined` text after live interactions.

Visual review checks:
1. **Bespoke Visual Ambition & Typographic Hierarchy:** Confirm layout, surface polarity, `>= 2.2x` headline/body scale jump, and causal cross-filtering/hover links read as bespoke—not default blue-dark template cards.
2. **Zero Collisions & Pluralization Glitches:** Verify SVG/chart labels never collide, code blocks scroll cleanly without clipping, and counts (`1 eval`, `0` items) read grammatically cleanly.
3. **State & Icon Fidelity:** Verify play/pause icons, `aria-pressed`, sliders, and meters stay synchronized across tabs and viewport resizes.
4. **Interactive & Container Geometry:** Check focus outlines clear borders cleanly, tables fit cleanly inside mobile card bounds, and modal `<dialog>` actions stay framed.
5. **Contrast & Motion Safety:** Confirm `>= 4.5:1` contrast, compositor-only motion (`prefers-reduced-motion`), and a working pause toggle for continuous background motion.

## Action Rule
Fix failed DOM assertions and concrete visual/legibility defects structurally in one targeted cleanup pass—never flatten expressive styling just to appease generic advisories—then re-verify static checks and capture once before finishing.
