---
name: design-audit
description: Structured UI design-system tokens, contrast enforcement, modern web APIs, and static audit loop.
---

# Design System and Static Audit

1. Query `npx -y modern-web-guidance@latest` before implementing dialogs, popovers, accordions, custom controls, or view transitions.
2. Define CSS custom properties upfront (`DESIGN.md` or `<style>` root tokens):
   - Body copy contrast ratio `>= 4.5:1` and muted metadata `>= 4.5:1` where legible text sits.
   - Deliberate font pairing tailored to product domain rather than default generic sans stacks.
   - Crisp inline `<svg>` or icon components instead of text characters as controls.
3. Execute static verification (`impeccable detect --json` or equivalent linter) until findings count equals `0`.
4. Verify rendered desktop (`1440x900`) and mobile (`390x844`) layouts for zero horizontal overflow and zero console errors.
