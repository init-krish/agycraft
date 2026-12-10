# AGYCraft User Guide: Turning Skills On/Off and Switching Modes

Once AGYCraft is installed in Google Antigravity, you control everything either with **one GUI toggle** or directly inside **chat with Gemini 4 Hydrogen**.

---

## 1. Two Ways to Toggle AGYCraft On & Off

### Method A -- GUI Plugin Switch (Global On / Off)
Use this when you want AGYCraft completely active or completely inactive across all chats:
1. Open **Customizations -> Plugins** inside Google Antigravity (or click `[AGYCraft](customization://agycraft)` if your agent links it).
2. Flip the **AGYCraft** switch **ON** or **OFF**.
3. It takes effect immediately on your next message with **no restart required**.

### Method B -- Chat Commands While Plugin Stays ON (Recommended)
Keep the AGYCraft plugin **ON**, and simply tell Gemini 4 Hydrogen in plain English what you want in that chat:

- **Turn craft skills OFF for one task / quick chat:**
  > `"Normal mode: explain how WebSockets reconnect"`  
  > `"Turn off craft skills and answer directly: ..."`  
  Hydrogen skips all mode workflows (`[AGYCraft: Normal]`) and uses default speed.

- **Let Hydrogen decide automatically (Auto Mode):**
  > `"Auto mode: build a CLI cache with TTL tests"`  
  *(Or omit any prefix -- Hydrogen automatically picks **Coding**, **UI**, **Hybrid**, or **Normal** based on what you asked.)*

- **Re-enable after pausing in the same thread:**
  > `"Turn on AGYCraft and switch to Hybrid mode for the dashboard."`

---

## 2. Switching Modes in Chat & Locking Across Future Chats

* **One Chat (Sticky Session):** Tell Gemini 4 Hydrogen once in a thread (*"Use hybrid mode for this chat"*), and it stays locked in that mode for every follow-up message until you switch or say `"Auto mode"`.
* **All Future Chats (Persistent Default):** Tell Gemini 4 Hydrogen *"Remember hybrid mode for new chats"* (or `"Always use coding mode"`, `"Reset default to auto"`). It updates `Configured Default Mode` cleanly inside AGYCraft's rule file so every brand-new conversation starts in your chosen mode automatically with zero extra prompts.

Look for `[AGYCraft: <Mode>]` on Hydrogen's first line to verify the active mode:

| Goal | Exact Phrase to Tell Gemini 4 Hydrogen | What Happens Next |
| :--- | :--- | :--- |
| **Pure Coding Mode** | `"Switch to coding mode: build a retry queue with tests."` | Prints `[AGYCraft: Coding]`, loads **only** `coding-mode` (`SPEC.md`, parity, Red-Green TDD), and keeps UI skills unloaded. |
| **Pure GUI / UI Mode** | `"Switch to GUI mode: redesign our pricing section cleanly."` | Prints `[AGYCraft: UI]`, loads **only** `ui-mode` (web standards, contrast, motion, desktop/mobile QA). |
| **Hybrid Mode** | `"Turn on hybrid mode: build a task scheduler + UI."` | Prints `[AGYCraft: Hybrid]`, locks `SPEC.md` + `DESIGN.md` (asking UI taste/animation if unspecified), runs **full `coding-mode`** TDD + thinking checklist -> freezes engine -> runs **full `ui-mode`** (`modern-web-guidance`, `impeccable detect`, `motion-physics`, **7-pass `unslop` screenshot remake loop**) -> re-runs engine tests. |
| **Normal Mode (Off)** | `"Normal mode: summarize this diff quickly."` *(or `"Turn off AGYCraft"`)* | Prints `[AGYCraft: Normal]`, bypasses all AGYCraft skills, and answers directly. |

---

## 3. Auto-Decide Prompt Template (Copy & Paste Anytime)

If you don't want to pick a mode manually when starting a new thread in Antigravity GUI, use this exact starter prompt:

```text
Follow AGYCraft's router strictly: inspect my task below, pick ONE mode (Coding, UI, Hybrid, or Normal), state [AGYCraft: <Mode>] on the first line, and execute only that mode's workflow.

Task: [Describe what you want to build or fix]
```

---

## 4. Updating AGYCraft Without Losing Your Mode Preference

Antigravity does not auto-poll GitHub repositories by default so updates remain predictable and safe. Pick any option below:

* **Tell Gemini 4 Hydrogen in Chat (Zero CLI):**
  > `"Update AGYCraft to the latest version from https://github.com/init-krish/agycraft following INSTALL_AGENT.md and preserve my Configured Default Mode."`
* **One-Line CLI Update:**
  ```bash
  npx -y github:init-krish/agycraft update
  ```
* **Optional Scheduled Auto-Update (macOS/Linux `cron`):**
  If you want automatic background updates (for example every Sunday at 09:00):
  ```bash
  0 9 * * 0 npx -y github:init-krish/agycraft update >/dev/null 2>&1
  ```
