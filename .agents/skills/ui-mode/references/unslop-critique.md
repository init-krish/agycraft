# Unslop Visual Critique & Mandatory Remake Loop

Attribution: Structured layer-by-layer visual critique inspired by `unslop` (Damir Sokolovsky, `@heydamir`, CC-BY-4.0). Read screenshots directly with `read_file` and judge strictly against rendered pixels—never against your CSS intentions.

## Step 1 -- Capture Real Views
Capture and visually open at least:
1. Desktop `1440x900` (`full` + interactive states such as open modal/active tab)
2. Mobile `390x844` (header/controls + primary data/tab view)

## Step 2 -- 7-Pass Pixel Redline (Fail Any = Mandatory Remake)

Inspect each pass critically on the actual PNG images:

1. **Template & Boilerplate Rejection:**
   - Reject `#f8fafc` slate backgrounds paired with `12px`-rounded white cards + a 4-box KPI row across the top + cobalt `#1e40af` primary buttons unless the user explicitly requested that layout.
   - Reject dark `#0f172a` / `#111827` cards with purple/cyan glow blobs, eyebrow kickers above headings, single-side colored border strips on rounded boxes, and uniform icon + heading + paragraph card grids.
2. **Typography & Tabular Discipline:**
   - Verify non-default curated font pairing (no generic unstyled system sans where an editorial/industrial voice was chosen), crisp scale separation between display title and body labels, and `font-variant-numeric: tabular-nums` on telemetry numbers/clocks.
3. **Interactive Icon & State Parity:**
   - Check every toggle control visually: a `"Resume"` action must show a Play icon, `"Pause"` must show Pause bars; `aria-pressed` must match active visual state.
   - Verify progress bars/meters align flush with their numeric counters (`2/2` = 100% bar without transition lag gaps).
4. **Control & Modal Geometry:**
   - Focus rings must sit cleanly around buttons without colliding with parent wrapper borders.
   - Code/JSON `<pre>` blocks inside modals must have generous bottom padding so closing braces (`}`) never clip against container edges; modal action buttons (`Close`, `Copy`) must share a consistent control grammar.
5. **Mobile (`390x844`) Responsiveness:**
   - Zero horizontal page overflow; horizontally scrollable tab bars (`> 3` tabs) must include clear visual scroll affordances (fade/chevron/wrapping pill strip) so off-screen tabs aren't silently invisible.
   - Header control groups must align into clean balanced rows on narrow screens.
6. **Surface Craft & Contrast:**
   - Readable body copy and subtle metadata (`>= 4.5:1` contrast); semantic badges used sparingly rather than turning every status/priority cell into loud pill clutter.
7. **Domain Animation Presence Check:**
   - If the user requested atmospheric background motion, tactile paper/bubble elements, or signature transitions, confirm those animated elements are visibly rendered, smooth (compositor-only), and include a pause control.

## Step 3 -- Remake Decision Gate
- Score the current render `1–10` across the 7 passes honestly.
- **If score < 8/10 OR Pass 1 (`Template Rejection`), Pass 3 (`Icon/State`), or Pass 5 (`Mobile`) fails:**
  1. List every specific visual flaw concisely.
  2. Refactor layout architecture, color/typography tokens, and CSS/DOM controls—do **not** merely tweak padding by 2px if the overall structure looks generic.
  3. Re-run `impeccable detect --json`, re-capture `1440x900` + `390x844` screenshots, and re-inspect before moving to final tests. Maximum 2 full remake iterations per turn.
