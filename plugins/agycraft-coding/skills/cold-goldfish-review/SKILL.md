---
name: cold-goldfish-review
description: Fresh-context adversarial audit reviewing only SPEC.md and implementation diffs to detect edge-case regressions.
---

# Fresh-Context Adversarial Review

When reviewing stateful, concurrent, or high-impact changes:

1. Provide a read-only reviewer only `SPEC.md` and the current code or diff—never your working notes or rationalizations.
2. Inspect specifically for:
   - Unchecked boundary inputs (`0`, negative values, non-integers, empty strings).
   - Read-path vs write-path invariant drift.
   - Silent error swallowing or stale async epoch writes.
3. Convert every confirmed defect into a regression test first, fix once cleanly, and re-run full syntax and unit checks.
