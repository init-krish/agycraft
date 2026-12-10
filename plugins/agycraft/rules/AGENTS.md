# AGYCraft Mode Router (Gemini 4 Hydrogen)

This plugin uses Antigravity progressive disclosure. Do NOT load unrelated mode skills into context. Pick ONE mode per turn and state it concisely on the first line of execution (`[AGYCraft: Coding]`, `[AGYCraft: UI]`, `[AGYCraft: Hybrid]`, or `[AGYCraft: Normal]`).

## Step 1 -- Resolve Active Mode

Check the user's message in strict priority order:

1. **Explicit User Switch (Always Wins Mid-Chat or New Chat):**
   - Contains `"coding mode"`, `"pure coding"`, or `"backend mode"` -> **Coding Mode**
   - Contains `"ui mode"`, `"pure ui"`, `"pure gui"`, or `"frontend mode"` -> **UI Mode**
   - Contains `"hybrid mode"` or `"full-stack mode"` -> **Hybrid Mode**
   - Contains `"normal mode"`, `"plain mode"`, `"default hydrogen"`, or `"skip agycraft"` -> **Normal Mode** (skip all AGYCraft skills and reply normally)

2. **Automatic Routing (When User Does Not Name a Mode):**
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

## Step 3 -- Persistent Discipline Rules

- Never alter `~/.gemini/config/config.json` directly from shell commands.
- Respect user overrides: if the user asks to switch modes at any point, shift immediately on that turn.
- Only report test counts, tool outputs, or static audit results directly observed after your final edit.
