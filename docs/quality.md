# Testing and code quality skills for AI coding agents

Debugging, tests, review and documentation. This category has 15 free, open-source agent skills. Each one is a plain `SKILL.md` file you can read before you install it.

Install one skill, for example the first in the list:

```bash
npx skills add asimcreative/web-dev-skills --skill debug-root-cause
```

Install the whole category in Claude Code:

```text
/plugin marketplace add asimcreative/web-dev-skills
/plugin install quality@web-dev-skills
```

## All 15 Testing and code quality skills

| Skill | What it does |
| --- | --- |
| [debug-root-cause](../plugins/quality/skills/debug-root-cause/SKILL.md) | A method for finding the real cause of a bug |
| [debug-production-only-bug](../plugins/quality/skills/debug-production-only-bug/SKILL.md) | Bugs that never happen locally |
| [test-plan-writing](../plugins/quality/skills/test-plan-writing/SKILL.md) | Decide what to test for a feature |
| [test-legacy-characterization](../plugins/quality/skills/test-legacy-characterization/SKILL.md) | Pin old behavior before changing it |
| [test-flaky-fix](../plugins/quality/skills/test-flaky-fix/SKILL.md) | Find why tests fail at random |
| [test-playwright-e2e](../plugins/quality/skills/test-playwright-e2e/SKILL.md) | Browser tests that stay stable |
| [test-manual-qa-checklist](../plugins/quality/skills/test-manual-qa-checklist/SKILL.md) | Practical manual test before release |
| [test-load-testing](../plugins/quality/skills/test-load-testing/SKILL.md) | Load tests with safe limits and real goals |
| [code-review-pull-request](../plugins/quality/skills/code-review-pull-request/SKILL.md) | Useful review comments on any pull request |
| [code-refactor-safely](../plugins/quality/skills/code-refactor-safely/SKILL.md) | Small steps, same behavior |
| [code-dead-code-removal](../plugins/quality/skills/code-dead-code-removal/SKILL.md) | Prove code is unused, then delete it |
| [code-project-onboarding](../plugins/quality/skills/code-project-onboarding/SKILL.md) | Understand an unfamiliar codebase quickly |
| [docs-readme-writing](../plugins/quality/skills/docs-readme-writing/SKILL.md) | READMEs that help people start |
| [docs-architecture-decision](../plugins/quality/skills/docs-architecture-decision/SKILL.md) | Short decision records |
| [docs-developer-handover](../plugins/quality/skills/docs-developer-handover/SKILL.md) | Hand a project to the next developer |

[All categories](../README.md#skill-categories)
