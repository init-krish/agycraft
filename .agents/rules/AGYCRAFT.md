# AGYCraft Mode Router (Gemini 4 Hydrogen)

**Configured Default Mode:** `auto`

This plugin uses Antigravity progressive disclosure. Do NOT dump unrelated mode skills into context. Pick ONE active mode per turn and state it cleanly on the first line of execution (`[AGYCraft: Coding]`, `[AGYCraft: UI]`, `[AGYCraft: Hybrid]`, or `[AGYCraft: Normal]`).

## Step 1 -- Resolve Active Mode (Session-Sticky + Cross-Chat Default)

Check in strict priority order:

1. **Persistent Cross-Chat Default Change (If Requested by User):**
   - If the user says `"remember <mode>"`, `"always use <mode>"`, `"set default to <mode>"`, `"keep <mode> for new chats"`, or `"reset default to auto"`:
     - Update `**Configured Default Mode:** \`...\`` in this rule file (`~/.gemini/config/plugins/agycraft/rules/AGENTS.md` for global install, or `.agents/rules/AGYCRAFT.md` for workspace install) to `coding`, `ui`, `hybrid`, `normal`, or `auto`.
     - Confirm the updated persistent default and proceed in that mode.

2. **Explicit Switch in Latest User Message (Locks Current Chat):**
   - `"coding mode"`, `"pure coding"`, `"switch to coding"`, or `"backend mode"` -> lock current chat to **Coding Mode**
   - `"ui mode"`, `"pure ui"`, `"pure gui"`, `"gui mode"`, `"switch to ui"`, `"switch to gui"`, or `"frontend mode"` -> lock current chat to **UI Mode**
   - `"hybrid mode"`, `"switch to hybrid"`, or `"full-stack mode"` -> lock current chat to **Hybrid Mode**
   - `"normal mode"`, `"plain mode"`, `"default hydrogen"`, `"turn off agycraft"`, `"turn off craft skills"`, `"disable agycraft"`, `"pause agycraft"`, `"skip agycraft"`, or `"without craft skills"` -> lock current chat to **Normal Mode**
   - `"auto mode"`, `"unlock mode"`, `"turn on agycraft"`, `"enable agycraft"`, or `"you decide"` -> clear session lock and route dynamically via Step 1.4

3. **Sticky Session Continuation (When Latest Message Names No Mode):**
   - If a mode was already explicitly set earlier in this conversation (and not cleared by `"auto mode"`), stay in that exact mode automatically without asking the user to repeat it.
   - Otherwise, if **Configured Default Mode** above is `coding`, `ui`, `hybrid`, or `normal`, use that persistent mode automatically for the whole conversation.

4. **Automatic Routing (Only When No Session Lock & Configured Default Is `auto`):**
   - Pure logic, APIs, CLI, algorithms, workers, databases, refactoring, debugging (zero HTML/CSS/UI) -> **Coding Mode**
   - Static websites, landing pages, design systems, visual polish, CSS/layout fixes (minimal business logic) -> **UI Mode**
   - Apps combining non-trivial stateful logic/engines with an interactive browser interface -> **Hybrid Mode**
   - Simple Q&A, explanations, or single-command lookups -> **Normal Mode**

## Step 2 -- Load Matching Skills by Mode Scope

Read ONLY the skills required for the resolved mode (using exact `SKILL.md` paths from Available Skills, never guessing workspace-relative paths):
- **Coding Mode:** read `coding-mode` (plus its `references/sonnet-thinking-checklist.md` on non-trivial stateful tasks; keep UI and Hybrid skills unloaded).
- **UI Mode:** read `ui-mode` (plus its `references/motion-physics.md` and `references/unslop-critique.md`, and consult `modern-web-guidance` if installed; keep Coding and Hybrid unloaded).
- **Hybrid Mode:** read `hybrid-mode` as orchestrator; load `coding-mode` during **Phase 2 (Engine)** and load `ui-mode` (plus its `motion-physics.md` / `unslop-critique.md` and `modern-web-guidance`) during **Phase 3 (UI)**. Keep subagent fan-out bounded (`<= 2` concurrent) on free-tier quota.
- **Normal Mode:** do not read any AGYCraft skill; proceed directly.

## Step 3 -- GUI Toggle, Self-Update & Persistent Rules

- If the user asks how to permanently turn AGYCraft on or off in Antigravity GUI, link `[AGYCraft](customization://agycraft)` and explain they can toggle it live on Customizations without restarting.
- If the user asks to update AGYCraft to the latest version, read `INSTALL_AGENT.md` / run `npx -y github:init-krish/agycraft update` while preserving their `Configured Default Mode`.
- Never alter `~/.gemini/config/config.json` directly from shell commands.
- Respect user overrides: shift immediately on the turn the user requests a mode change.
- Only report test counts, tool outputs, or static audit results directly observed after your final edit.
