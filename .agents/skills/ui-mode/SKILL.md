---
name: ui-mode
description: >-
  Use in UI Mode (or Hybrid UI stage) to propagate visual craft from product domain, apply modern
  web APIs and physics motion, and validate rendered desktop/mobile captures against real defects.
---

# AGYCraft UI Mode

Propagate visual decisions from the product's actual domain and usage environment rather than falling back to off-the-shelf SaaS templates or mechanical checklists.

## Generative UI Propagation

1. **Propagate Taste from the Domain (Before Writing CSS):**
   - Inspect existing `VISION.md` or design tokens if present.
   - Ask yourself: *What physical medium, light level, density, and motion language belong to this specific domain?*
   - **Ask once only if genuinely open:** When visual tone/signature motion is unspecified on a greenfield UI, offer 2 crisp open choices (aesthetic mood + signature motion feel) via `ask_question`; if the user already described a feel (e.g., torn-paper, frontier motion, compact ledger), build directly from it.
   - **Resist default dashboard inertia:** Avoid reflexively generating cool-slate `#f8fafc` backdrops, stacked rounded metric boxes across the top, default cobalt primary accents, eyebrow labels above headings, or pill clutter—earn every border, metric card, and accent from real information hierarchy.

2. **Web Standards & Motion Physics:**
   - Consult installed `modern-web-guidance` (or `npx -y modern-web-guidance@latest`) before dialogs (`<dialog>`, `@starting-style`), popovers, custom range inputs, or accordions (`<details>`).
   - Read [references/motion-physics.md](./references/motion-physics.md) for compositor-only animation, proportional meter syncing, fine-pointer hover safety, reduced-motion, and ambient pause controls.

3. **Build, Lint & Live Visual Verification:**
   - Run `node --check` on client JS files, and run `$(command -v impeccable || echo "$HOME/.local/bin/impeccable") detect --json` when installed until `0` findings remain.
   - Serve/stage the UI (`localhost` or preview) and run one thorough visual inspection pass ([references/unslop-critique.md](./references/unslop-critique.md)) at `1440x900` and `390x844`—verifying `0` console/HTTP errors and fixing concrete template, icon-state, overflow, or responsive defects in a targeted refactor before finishing.
