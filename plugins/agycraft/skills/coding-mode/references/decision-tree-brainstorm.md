# Anti-Sycophancy Brainstorming & Decision-Making Tree

Never blindly validate flawed user premises or rush straight into implementation when architecture, scope, or practicality is unverified.

## 1. Context & Governance Check First
Look for existing project guidance before deciding:
- `VISION.md` (product intent, aesthetic voice, UX/scale boundaries)
- `RULES.md` / `AGENTS.md` (engineering constraints, stack conventions)
- Project index / manifest (`package.json`, directory tree, existing helpers)

## 2. Routing Decision Tree

```text
Incoming Task
 ├── Small, isolated fix (< 20 LOC, single file, zero ambiguity, sound premise)?
 │    └── YES -> Sanity-check assumptions -> implement via TDD/check -> verify fresh.
 └── NO (New module, architecture, UI surface, flawed premise, or ambiguous scope) ->
      1. [Critical Challenge]: Identify missing edge cases, scale traps, or impractical user suggestions directly.
      2. [Brainstorm Stage]: Spawn 1 concise read-only `research` brainstormer (or compare 2-3 paths in-thread if subagents are unavailable/trivial):
         - Option A (Recommended Practical Architecture): balanced maintainability + performance
         - Option B (Minimal MVP): fastest scope if deadlines/tokens dominate
         - Option C (Full-Scale Alternative): when explicit scale/isolation demands it
      3. [Clarify Forks Once]: Use `ask_question` (<= 3 crisp questions) when architectural defaults (`drop` vs `defer`) or UI aesthetics/animations are unspecified.
      4. [Lock Governance]: Write or update concise `VISION.md` / `SPEC.md` before coding.
```

## 3. Brainstorming Subagent Brief Template
Keep subagent fan-out bounded (`<= 2` concurrent on free-tier quota). When using a brainstorming/skeptic `research` subagent, send ONLY the user idea + `VISION.md` + `package.json`:
> *"Challenge this proposal skeptically. Identify the 3 highest-risk practical flaws, list 2 concrete architectural alternatives with tradeoffs, and return the sharpest clarifying questions needed before implementation."*
