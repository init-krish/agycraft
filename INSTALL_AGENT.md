# Agent Installation & Update Instructions (For Gemini 4 Hydrogen)

Execute these exact steps when a user asks you to install or update **AGYCraft** from this repository. Do not improvise or copy unrelated repository directories.

## Step 1 -- Preserve Existing Default Mode (Updates Only)

If updating an existing installation, first read the current `**Configured Default Mode:** \`...\`` value inside `~/.gemini/config/plugins/agycraft/rules/AGENTS.md` (or `./.agents/rules/AGYCRAFT.md` for project installs) so the user's mode preference survives the update.

## Step 2 -- Choose Target Scope

- If the user asks for **this project only** (or does not want global changes): use **Workspace Scope** (`./.agents/`).
- Otherwise (default): use **Global Antigravity Plugin Scope** (`~/.gemini/config/plugins/agycraft/`).

## Step 3 -- Copy Strictly the Plugin Files

Never clone `benchmarks/`, `reports/`, `assets/` (except `plugins/agycraft/assets/logo.svg`), or `tests/` into Antigravity's plugin or `.agents/` folder.

**Option A -- Global Antigravity Plugin (Default):**
1. Clone cleanly into a temporary folder (`/tmp/agycraft-src`) from `https://github.com/init-krish/agycraft.git`.
2. Replace `~/.gemini/config/plugins/agycraft/` with the entire `plugins/agycraft/` directory (`plugin.json`, `assets/logo.svg`, `rules/AGENTS.md`, and `skills/` including all `references/` subdirectories).
3. Restore the preserved `**Configured Default Mode:** \`...\`` line if one was captured in Step 1.
4. Remove `/tmp/agycraft-src`.

**Option B -- Project-Local Workspace Setup:**
1. Copy `.agents/rules/AGYCRAFT.md` and `.agents/skills/` (including all `references/`) into the target workspace's `.agents/` directory, restoring any prior `Configured Default Mode`.

## Step 4 -- Rules and Validation

- **NEVER manually edit `~/.gemini/config/config.json`.**
- If `agy` is available on PATH, run:
  `agy plugin validate ~/.gemini/config/plugins/agycraft --strict`
  Confirm validation passes with zero errors and zero warnings.

## Step 5 -- Report Back to the User

Give the user:
1. `[AGYCraft](customization://agycraft)` link (for global installs) + installed version from `plugin.json`.
2. Confirmation of the active `Configured Default Mode` and in-chat commands (`Coding mode`, `UI mode`, `Hybrid mode`, `Normal mode`, `Auto mode`).
