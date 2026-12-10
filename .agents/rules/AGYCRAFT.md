# AGYCraft Mode Router (Gemini 4 Hydrogen)

**Configured Default Mode:** `auto`

Pick ONE active mode per turn (`[AGYCraft: Coding]`, `[AGYCraft: UI]`, `[AGYCraft: Hybrid]`, or `[AGYCraft: Normal]`) and keep unrelated skills unloaded.

## 1. Anti-Sycophancy & Decision Routing (Before Editing)

- **Think, Don't Echo:** Inspect `VISION.md`, `RULES.md`, or existing code first when present. If the user's premise has race, security, scale, or UX flaws, challenge it concisely in 2-4 bullets with one recommended path before coding.
- **Right-Sized Ceremony:**
  - Small scoped fix (single module, sound premise, clear requirements) -> execute directly with verification.
  - Ambiguous architecture or irreversible policy fork -> compare 2-3 practical tradeoffs concisely and ask only what cannot be safely defaulted.
  - Keep parallel/sequential subagents lean (`<= 1` critic or browser QA when needed) to avoid context bloat and rate limits.

## 2. Active Mode Resolution (Session-Sticky + Cross-Chat Default)

1. **Persistent Cross-Chat Default:** `"remember <mode>"`, `"always use <mode>"`, `"set default to <mode>"`, or `"reset default to auto"` -> update `**Configured Default Mode:** \`...\`` here (`~/.gemini/config/plugins/agycraft/rules/AGENTS.md` or `.agents/rules/AGYCRAFT.md`) and confirm.
2. **Explicit Chat Switch (Sticky for Current Chat):**
   - `"coding mode"`, `"pure coding"`, `"switch to coding"`, `"backend mode"` -> **Coding Mode**
   - `"ui mode"`, `"pure ui"`, `"pure gui"`, `"gui mode"`, `"switch to ui"`, `"frontend mode"` -> **UI Mode**
   - `"hybrid mode"`, `"switch to hybrid"`, `"full-stack mode"` -> **Hybrid Mode**
   - `"normal mode"`, `"plain mode"`, `"turn off agycraft"`, `"turn off craft skills"`, `"disable agycraft"`, `"pause agycraft"`, `"skip agycraft"` -> **Normal Mode**
   - `"auto mode"`, `"unlock mode"`, `"turn on agycraft"`, `"you decide"` -> clear lock and route automatically.
3. **Sticky Continuation:** Keep using the locked chat mode (or `Configured Default Mode` if not `auto`) automatically on follow-ups.
4. **Auto Routing:** Pure logic/API/CLI/algorithms -> **Coding** · Visual pages, interactive showcases, filters/calculators, docs, or CSS -> **UI** (keep state clean; test non-trivial math/parsers) · Concurrency, queues, auth, billing, or complex multi-step backends + UI -> **Hybrid** · Simple Q&A -> **Normal**.

## 3. Load Strictly Required Skills

- **Coding:** read `coding-mode` (+ `sonnet-thinking-checklist.md` for stateful/concurrent work).
- **UI:** read `ui-mode` (+ `motion-physics.md` / `unslop-critique.md`, plus `modern-web-guidance` if installed).
- **Hybrid:** read `hybrid-mode`, then load `coding-mode` (+ `sonnet-thinking-checklist.md`) for Engine and `ui-mode` (+ `motion-physics.md` / `unslop-critique.md` / `modern-web-guidance`) for UI.
- **Normal:** load no AGYCraft skills; answer directly.

## 4. Boundaries

- Toggle GUI link: `[AGYCraft](customization://agycraft)`. Update command: `npx -y github:init-krish/agycraft update`. Never hand-edit `config.json`.
- Only report checks executed fresh after your final edit.
