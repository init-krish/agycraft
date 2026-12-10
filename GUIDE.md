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

## 2. Switching Between All 4 Modes in Chat (Set Once Per Chat)

**Sticky Session Mode:** Tell Gemini 4 Hydrogen once at the start of a thread (for example, *"Use hybrid mode for this entire chat"*), and it **stays locked in that mode for every follow-up message** until you switch (`"Switch to UI mode"`, `"Normal mode"`) or say `"Auto mode"` to return to per-message detection. Look for `[AGYCraft: <Mode>]` on Hydrogen's first line to verify the active mode:

| Goal | Exact Phrase to Tell Gemini 4 Hydrogen | What Happens Next |
| :--- | :--- | :--- |
| **Pure Coding Mode** | `"Switch to coding mode: build a retry queue with tests."` | Prints `[AGYCraft: Coding]`, loads **only** `coding-mode` (`SPEC.md`, parity, Red-Green TDD), and keeps UI skills unloaded. |
| **Pure GUI / UI Mode** | `"Switch to GUI mode: redesign our pricing section cleanly."` | Prints `[AGYCraft: UI]`, loads **only** `ui-mode` (web standards, contrast, motion, desktop/mobile QA). |
| **Hybrid Mode** | `"Turn on hybrid mode: build a local rate-limiter simulator + live dashboard."` | Prints `[AGYCraft: Hybrid]`, isolates backend engine state + unit tests first, then builds & audits the UI, then re-runs engine tests. |
| **Normal Mode (Off)** | `"Normal mode: summarize this diff quickly."` *(or `"Turn off AGYCraft"`)* | Prints `[AGYCraft: Normal]`, bypasses all AGYCraft skills, and answers directly. |

---

## 3. Auto-Decide Prompt Template (Copy & Paste Anytime)

If you don't want to pick a mode manually when starting a new thread in Antigravity GUI, use this exact starter prompt:

```text
Follow AGYCraft's router strictly: inspect my task below, pick ONE mode (Coding, UI, Hybrid, or Normal), state [AGYCraft: <Mode>] on the first line, and execute only that mode's workflow.

Task: [Describe what you want to build or fix]
```
