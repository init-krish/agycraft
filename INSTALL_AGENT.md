# Agent Installation Instructions (For Gemini 4 Hydrogen)

Execute these exact steps when a user asks you to install **AGYCraft** from this repository. Do not improvise or copy unrelated repository directories.

## Step 1 -- Choose Target Scope

- If the user asks for **this project only** (or does not want global changes): use **Workspace Scope** (`./.agents/`).
- Otherwise (default): use **Global Antigravity Plugin Scope** (`~/.gemini/config/plugins/agycraft/`).

## Step 2 -- Copy Strictly the Plugin Files

Never clone `benchmarks/`, `reports/`, `assets/` (except `plugins/agycraft/assets/logo.svg`), or `tests/` into Antigravity's plugin or `.agents/` folder.

**Option A -- Global Antigravity Plugin (Default):**
1. Clone the repository into a temporary folder (for example `/tmp/agycraft-src`), or read directly if already local.
2. Copy **only** `plugins/agycraft/` contents to `~/.gemini/config/plugins/agycraft/`:
   - `plugin.json`
   - `assets/logo.svg`
   - `rules/AGENTS.md`
   - `skills/coding-mode/SKILL.md`
   - `skills/ui-mode/SKILL.md`
   - `skills/hybrid-mode/SKILL.md`
3. Remove the temporary clone if you created one.

**Option B -- Project-Local Workspace Setup:**
1. Copy **only** `.agents/rules/AGYCRAFT.md` and `.agents/skills/{coding-mode,ui-mode,hybrid-mode}/SKILL.md` into the target workspace's `.agents/` directory.

## Step 3 -- Rules and Validation

- **NEVER manually edit `~/.gemini/config/config.json`.** Antigravity discovers plugins automatically and manages toggles through the UI or `agy` CLI.
- If `agy` is available on PATH, run:
  `agy plugin validate ~/.gemini/config/plugins/agycraft --strict`
  Confirm validation passes with zero errors and zero warnings.

## Step 4 -- Report Back to the User

Give the user:
1. `[AGYCraft](customization://agycraft)` link (when installed globally) so they can toggle it live on or off in Customizations with zero restart.
2. Confirm they can switch modes anytime directly in chat by saying:
   - **`Coding mode:`** (backend, APIs, CLI, algorithms)
   - **`UI mode:`** (pages, design systems, visual redesigns, CSS)
   - **`Hybrid mode:`** (stateful engine + browser interface)
   - **`Normal mode:`** (bypass AGYCraft rules and use standard model behavior)
   - Or send any prompt without a prefix for automatic mode selection.
