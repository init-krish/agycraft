# Third-Party Notices and Open-Source Attribution

AGYCraft (`github.com/init-krish/agycraft`) distributes its own MIT-licensed CLI helper, standalone benchmark runner, profiled rulebooks (`agycraft-coding`, `agycraft-ui`, `agycraft-hybrid`), and modular skills. It pairs cleanly with the following upstream open-source tools and research repositories under their respective licenses:

---

## MIT-Licensed Projects
1. **Superpowers** (`obra/superpowers`) -- https://github.com/obra/superpowers
   - Workflow patterns referenced: Red-Green-Refactor test discipline, fresh verification before completion, and bounded subagent delegation.
2. **Skills for Real Engineers** (`mattpocock/skills`) -- https://github.com/mattpocock/skills
   - Concepts referenced: Deep-module interface boundaries and domain-explicit contracts.
3. **Agent Skills** (`addyosmani/agent-skills`) -- https://github.com/addyosmani/agent-skills
   - Workflow patterns referenced: specification-first development, fresh-context adversarial review, systematic debugging, and multi-axis code quality checks.
4. **Compound Engineering Plugin** (`EveryInc/compound-engineering-plugin`) -- https://github.com/EveryInc/compound-engineering-plugin
   - Workflow loop referenced: post-task knowledge persistence across sessions.
5. **Animate / Motion Skills** (`emilkowalski/skills`) -- https://github.com/emilkowalski/skills
   - Principles referenced: compositor-only animation (`transform`, `opacity`, `clip-path`), spring timing curves, fine-pointer hover gating, and reduced-motion accessibility.
6. **ast-grep (`sg`)** (`ast-grep/ast-grep`) -- https://github.com/ast-grep/ast-grep
   - Deterministic structural AST query CLI.

## Apache-2.0-Licensed Projects
7. **Impeccable** (`pbakaus/impeccable`) -- https://github.com/pbakaus/impeccable
   - Design-system seeding and static contrast/typography verification (`impeccable detect --json`). Invoked cleanly via upstream tools.
8. **Modern Web Guidance** (`GoogleChrome/modern-web-guidance`) -- https://github.com/GoogleChrome/modern-web-guidance
   - Up-to-date HTML/CSS/ARIA browser implementation guidance (`npx modern-web-guidance@latest`).

## Creative Commons Attribution 4.0 (CC-BY-4.0)
9. **Unslop** (`heydamir/unslop`) -- https://github.com/heydamir/unslop
   - Attribution: Created by Damir Sokolovsky (`@heydamir`). Structured 7-pass visual redline critique and iterative remake methodology packaged inside `plugins/agycraft/skills/ui-mode/references/unslop-critique.md`.

## Benchmark Citation Note (Non-Redistributed)
- Scenario 1 included an external prompt-only comparison arm referencing public findings from `asgeirtj/system_prompts_leaks` (https://github.com/asgeirtj/system_prompts_leaks) solely to test compact behavioral rules versus baseline prompting. No proprietary third-party prompt text is packaged or redistributed inside AGYCraft.
