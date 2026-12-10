---
name: coding-mode
description: >-
  Use in Coding Mode (Pure Coding) for backend modules, CLIs, concurrency, state machines, APIs,
  or algorithms with anti-sycophancy brainstorming, decision trees, TDD, and decoupled review.
---

# AGYCraft Coding Mode

Pairs anti-sycophancy technical judgment with a strict decision tree, frontier boundary discipline, adversarial TDD, and decoupled review. UI skills remain unloaded.

## Step 1 -- Governance Check & Decision Tree

1. Read [references/decision-tree-brainstorm.md](./references/decision-tree-brainstorm.md) on non-trivial requests and inspect any workspace `VISION.md`, `RULES.md`, `AGENTS.md`, or `package.json` first.
2. **Never blindly accept a flawed premise:** If the requested design has scaling limits, security holes, race hazards, or unneeded complexity, challenge it respectfully with 2–3 concrete options (`Recommended Practical Path` vs `Minimal` vs `Scale`).
3. **Clarify & Lock (`SPEC.md`):** Use `ask_question` once for unresolved forks (`drop` vs `defer`, `ttlMs = 0`, clock sampling policy) and write a concise `SPEC.md` before coding.

## Step 2 -- Thinking & Boundary Discipline

1. **Read Exact Code Before Reasoning:** Locate callers, error contracts, and existing utilities (`sg` / `rg`) first.
2. **Root-Cause Over Symptom Patching:** Trace structural invariants end-to-end instead of adding ad-hoc conditionals.
3. **Deep Checklist:** Consult [references/sonnet-thinking-checklist.md](./references/sonnet-thinking-checklist.md) for clock safety, zero/falsy inputs, async failure cleanup, epoch tokens, and bounded eviction order.
4. **Read/Write Parity:** Validate finite monotonic clocks (`NaN`, regression), keys, and bounds identically across both mutators and getters (`getState`, `getSnapshot`).

## Step 3 -- Adversarial Red-Green TDD

1. Write failing tests (`*.test.js` / `*.test.ts`) first covering `nowMs = 0`, falsy values, concurrent deduplication, sync/async non-poisoning, epoch isolation, and LRU eviction.
2. Observe assertions fail, then implement clean, minimal, modular code until all tests pass.

## Step 4 -- Decoupled Critic & Fresh Staging Gate

1. On stateful or multi-file work, run a fresh-context read-only review (`research` subagent seeing ONLY `VISION.md`, `SPEC.md`, and the diff) to challenge hidden flaws, convert findings into tests, and fix cleanly.
2. Run `node --check` and full `node --test` (plus staging/build smoke checks if configured) **fresh after your final edit** before claiming done.
