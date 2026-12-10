---
name: engine-ui-seam
description: Three-phase architecture isolating deterministic stateful engines from browser DOM layers.
---

# Engine-to-UI Contract Seam

1. **Contract Phase (`SPEC.md`):** Document state transitions, queue bounds, overflow policy (`drop` vs `defer`), and pure serialization (`getSnapshot()`) before authoring UI code.
2. **Engine Phase (`engine.js`):** Implement pure ES modules with zero DOM dependencies. Pass complete `node --test` adversarial verification before opening HTML or CSS files.
3. **UI Integration Phase:** Render declarative views from `engine.getSnapshot()`, execute `impeccable detect --json` until `0` findings, verify desktop (`1440x900`) and mobile (`390x844`) views, and re-run `node --test` after final edits.
