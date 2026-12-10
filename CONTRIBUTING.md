# Contributing to AGYCraft

Contributions are evaluated strictly on empirical merit, determinism, and minimal context overhead.

## Principles
1. **Context Budget:** Every `SKILL.md` file must stay concise and strictly under `24,000` bytes so Antigravity loads the complete instruction set without truncation.
2. **Evidence Over Claims:** Any new rulebook change, profile, or optimization must include reproducible benchmark deltas from `npm run bench -- --json`.
3. **Clean Attribution:** Retain MIT, Apache-2.0, and CC-BY-4.0 headers properly. Never include unverified proprietary prompt text.
4. **No Unsolicited `config.json` Edits:** CLI extensions must install into workspace `.gemini/plugins/` or target directories without rewriting host user settings directly.

## Local Verification Checklist
Before opening a pull request, verify all checks locally:

```bash
npm run check
npm test
npm run bench
agy plugin validate ./plugins/agycraft-coding --strict
agy plugin validate ./plugins/agycraft-ui --strict
agy plugin validate ./plugins/agycraft-hybrid --strict
```
