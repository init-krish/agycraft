---
name: ui-mode
description: >-
  Use in UI Mode (or Hybrid UI stage) to propagate visual craft from product domain, apply modern
  web APIs and physics motion, and validate rendered desktop/mobile captures against real defects.
---

# AGYCraft UI Mode

Propagate visual decisions from the product's actual domain and usage environment rather than falling back to off-the-shelf SaaS templates or mechanical checklists.

## Generative UI Propagation

1. **Propagate Taste & Contrast from the Domain (Before Writing CSS):**
   - Inspect existing `VISION.md` or design tokens if present. When the user already specified visual craft (e.g., paper-zine, sticker pop, industrial telemetry), build directly from it without writing a verbose `DESIGN.md`.
   - Break default LLM dark-navy/cobalt reflexes cleanly: evaluate **daylight precision ledger (`#F5F4F0` / hairline ink)** vs **warm charcoal telemetry** intentionally, anchor `>= 2.2x` display-to-body type contrast (`tabular-nums` on live data), and design **1 causal signature interaction** (hover/focus cross-highlighting dependency paths + breakdown rows, slice filter pills, or live SVG geometry) instead of static cards.
   - **Ask once only if genuinely open:** On vague/unspecified greenfield UIs, offer 2 crisp open choices (aesthetic mood + signature centerpiece/motion feel) via `ask_question`.

2. **Web Standards & Motion Physics:**
   - Consult installed `modern-web-guidance` (or `npx -y modern-web-guidance@latest`) before dialogs (`<dialog>`, `@starting-style`), popovers, custom range inputs, or accordions (`<details>`).
   - Read [references/motion-physics.md](./references/motion-physics.md) for compositor-only animation, proportional meter syncing, fine-pointer hover safety, reduced-motion, and ambient pause controls.

3. **Surgical Quality Gate & Executable DOM QA:**
   - Run `node --check` on client JS files (plus `node --test` for any non-trivial state/math helpers).
   - Run `$(command -v impeccable || echo "$HOME/.local/bin/impeccable") detect --json` when installed: eliminate all **functional defects** (`low-contrast`, `cramped-padding`, `undersized-ui-text`, accessibility bugs). Do **NOT** flatten bold intentional art direction (`hard-offset-shadow`, `cream-palette`, `bounce-easing`, display italics) just to chase stylistic advisories—waive intentional aesthetic tokens cleanly (`data-impeccable-ignore`).
   - Serve/stage locally and run one Chrome/Playwright capture + DOM assertion pass ([references/unslop-critique.md](./references/unslop-critique.md)) at `1440x900` and `390x844`, fixing any visual, truncation, header-bloat, or state-sync bugs in one crisp pass.
