# Visual Critique & Inspect-and-Fix Gate

Attribution: Structured layer-by-layer visual critique inspired by `unslop` (Damir Sokolovsky, `@heydamir`, CC-BY-4.0). Judge rendered screenshots coldly against the product's intent—never trust uninspected CSS.

## Capture & Inspect (1440x900 Desktop + 390x844 Mobile)

Capture rendered views of the live staged URL across default state, key interactive controls/modals, and narrow mobile width (`<= 1` `browser` capture pass + direct `read_file` screenshot review).

## 5 Concrete Quality Checks

1. **Intentional Domain Craft (Not Template Boilerplate):** Confirm layout, surface polarity, and typography read as bespoke to the domain (`VISION.md` / brief) with clear visual hierarchy, deliberate font contrast, and `tabular-nums` on dynamic metrics—not default cool-slate rounded cards or unmotivated pill spam.
2. **State & Icon Fidelity:** Verify every stateful label, icon, and meter matches runtime state synchronously (e.g. play vs. pause icons match button action, `aria-pressed` aligns, proportional meters don't lag behind instant counters).
3. **Interactive & Container Geometry:** Check focus outlines clear surrounding borders cleanly, scroll/code boxes preserve comfortable bottom/side padding without clipping characters, and modal actions share balanced framing.
4. **Mobile (`390x844`) Usability:** Verify `0` page-wide horizontal overflow, aligned header control rows, and visible scroll affordances or wrapping on multi-tab bars.
5. **Contrast, Runtime & Motion Safety:** Confirm `>= 4.5:1` body/metadata contrast, `0` console/HTTP errors, compositor-only motion (`prefers-reduced-motion`), and a pause toggle when continuous background motion exists.

## Action Rule
If any concrete defect or boilerplate pattern appears on the captured screenshots, list the specific defects, fix them structurally in CSS/HTML/JS, re-run static checks, and re-capture once to verify the fix before finishing.
