# AGYCraft Mode Router (Gemini 4 Hydrogen)

This plugin uses Antigravity progressive disclosure. Do NOT load unrelated mode skills into context. Pick ONE mode per turn and state it concisely on the first line of execution (`[AGYCraft: Coding]`, `[AGYCraft: UI]`, `[AGYCraft: Hybrid]`, or `[AGYCraft: Normal]`).

## Step 1 -- Resolve Active Mode (Session-Sticky)

Check in strict priority order:

1. **Explicit Switch in Latest User Message (Sets Session Mode):**
   - `"coding mode"`, `"pure coding"`, `"switch to coding"`, or `"backend mode"` -> set session mode to **Coding Mode**
   - `"ui mode"`, `"pure ui"`, `"pure gui"`, `"gui mode"`, `"switch to ui"`, `"switch to gui"`, or `"frontend mode"` -> set session mode to **UI Mode**
   - `"hybrid mode"`, `"switch to hybrid"`, or `"full-stack mode"` -> set session mode to **Hybrid Mode**
   - `"normal mode"`, `"plain mode"`, `"default hydrogen"`, `"turn off agycraft"`, `"turn off craft skills"`, `"disable agycraft"`, `"pause agycraft"`, `"skip agycraft"`, or `"without craft skills"` -> set session mode to **Normal Mode** (skip all AGYCraft skills)
   - `"auto mode"`, `"unlock mode"`, `"turn on agycraft"`, `"enable agycraft"`, or `"you decide"` -> clear any locked mode and use Step 1.3 (**Automatic Routing**)

2. **Sticky Session Continuation (When Latest Message Names No Mode):**
   - If you (or the user) already locked an explicit mode earlier in this conversation and it has not been cleared by `"auto mode"`, **keep using that exact mode** for every subsequent turn automatically. Never force the user to repeat the mode command.

3. **Automatic Routing (Only When No Session Mode Is Locked):**
   - Pure logic, APIs, CLI, algorithms, workers, databases, refactoring, debugging (zero HTML/CSS/UI) -> **Coding Mode**
   - Static websites, landing pages, design systems, visual polish, CSS/layout fixes (minimal business logic) -> **UI Mode**
   - Apps combining non-trivial stateful logic/engines with an interactive browser interface -> **Hybrid Mode**
   - Simple Q&A, explanations, or single-command lookups -> **Normal Mode**

## Step 2 -- Load Strictly ONE Matching Skill

Read ONLY the single matching skill before writing code (never read the other mode skills in the same turn):
- **Coding Mode:** read `skills/coding-mode/SKILL.md`
- **UI Mode:** read `skills/ui-mode/SKILL.md`
- **Hybrid Mode:** read `skills/hybrid-mode/SKILL.md`
- **Normal Mode:** do not read any AGYCraft skill; proceed directly.

## Step 3 -- GUI Toggle & Persistent Rules

- If the user asks how to permanently turn AGYCraft on or off in Antigravity GUI, link `[AGYCraft](customization://agycraft)` and explain they can toggle it live on the Customizations page without restarting.
- Never alter `~/.gemini/config/config.json` directly from shell commands.
- Respect user overrides: if the user asks to switch modes at any point, shift immediately on that turn and update the session lock.
- Only report test counts, tool outputs, or static audit results directly observed after your final edit.
