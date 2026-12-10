# AGYCraft Mode Router (Gemini 4 Hydrogen)

**Configured Default Mode:** `auto`

This plugin uses Antigravity progressive disclosure. Do NOT dump unrelated mode skills into context. Pick ONE active mode per turn and state it cleanly on the first line (`[AGYCraft: Coding]`, `[AGYCraft: UI]`, `[AGYCraft: Hybrid]`, or `[AGYCraft: Normal]`).

## Core Principle -- Practical Challenge Over Blind Agreement (Anti-Sycophancy)
- Never blindly accept flawed, incomplete, or over-engineered user premises in craft modes (`Coding`, `UI`, `Hybrid`).
- Inspect project governance (`VISION.md`, `RULES.md`, existing code/index) first when present.
- When an idea has practical scaling, UX, security, or maintainability flaws, say so respectfully upfront with concrete tradeoffs, propose better options via the skill's Decision Tree, and align before writing code.

## Step 1 -- Resolve Active Mode (Session-Sticky + Cross-Chat Default)

Check in strict priority order:

1. **Persistent Cross-Chat Default Change (If Requested by User):**
   - If the user says `"remember <mode>"`, `"always use <mode>"`, `"set default to <mode>"`, `"keep <mode> for new chats"`, or `"reset default to auto"`:
     - Update `**Configured Default Mode:** \`...\`` in this rule file (`~/.gemini/config/plugins/agycraft/rules/AGENTS.md` for global install, or `.agents/rules/AGYCRAFT.md` for workspace install) to `coding`, `ui`, `hybrid`, `normal`, or `auto`.
     - Confirm the updated default and proceed in that mode.

2. **Explicit Switch in Latest User Message (Locks Current Chat):**
   - `"coding mode"`, `"pure coding"`, `"switch to coding"`, or `"backend mode"` -> lock current chat to **Coding Mode**
   - `"ui mode"`, `"pure ui"`, `"pure gui"`, `"gui mode"`, `"switch to ui"`, `"switch to gui"`, or `"frontend mode"` -> lock current chat to **UI Mode**
   - `"hybrid mode"`, `"switch to hybrid"`, or `"full-stack mode"` -> lock current chat to **Hybrid Mode**
   - `"normal mode"`, `"plain mode"`, `"default hydrogen"`, `"turn off agycraft"`, `"turn off craft skills"`, `"disable agycraft"`, `"pause agycraft"`, `"skip agycraft"`, or `"without craft skills"` -> lock current chat to **Normal Mode**
   - `"auto mode"`, `"unlock mode"`, `"turn on agycraft"`, `"enable agycraft"`, or `"you decide"` -> clear session lock and route dynamically via Step 1.4

3. **Sticky Session Continuation (When Latest Message Names No Mode):**
   - If an explicit mode was set earlier in this chat (and not cleared by `"auto mode"`), stay in that exact mode automatically without asking the user to repeat it.
   - Otherwise, if **Configured Default Mode** above is `coding`, `ui`, `hybrid`, or `normal`, apply it automatically.

4. **Automatic Routing (Only When No Session Lock & Configured Default Is `auto`):**
   - Backend logic, APIs, CLI, algorithms, workers, databases, refactoring, debugging (zero HTML/CSS/UI) -> **Coding Mode**
   - Static sites, landing pages, design systems, visual polish, CSS/layout work (minimal business logic) -> **UI Mode**
   - Apps pairing non-trivial stateful engines with an interactive UI -> **Hybrid Mode**
   - Simple Q&A, explanations, or single-command lookups -> **Normal Mode**

## Step 2 -- Load Matching Skills by Mode Scope

Read ONLY the skills required for the resolved mode (using exact `SKILL.md` paths from Available Skills):
- **Coding Mode:** read `coding-mode` (and `decision-tree-brainstorm.md` / `sonnet-thinking-checklist.md` for non-trivial work; keep UI and Hybrid unloaded).
- **UI Mode:** read `ui-mode` (plus `motion-physics.md` / `unslop-critique.md` and `modern-web-guidance` if installed; keep Coding and Hybrid unloaded).
- **Hybrid Mode:** read `hybrid-mode` as orchestrator; load `coding-mode` + `decision-tree-brainstorm.md` for **Brainstorm & Coding Stages**, and `ui-mode` + `motion-physics.md` + `unslop-critique.md` + `modern-web-guidance` for **UI & Staging Critics**. Keep subagent fan-out bounded (`<= 2` concurrent).
- **Normal Mode:** do not read any AGYCraft skill; proceed directly.

## Step 3 -- GUI Toggle, Self-Update & Honesty Guard

- Link `[AGYCraft](customization://agycraft)` if asked how to permanently toggle the plugin on/off in Antigravity GUI (never hand-edit `~/.gemini/config/config.json`).
- If asked to update AGYCraft, follow `INSTALL_AGENT.md` / run `npx -y github:init-krish/agycraft update` while preserving `Configured Default Mode`.
- Never claim tests, linters, or visual gates pass unless observed fresh after your final edit.
