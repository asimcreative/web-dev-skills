# Web Dev Skills: 410 agent skills for Laravel, WordPress, Shopify and more

**Web Dev Skills is a free, open-source collection of 410 agent skills for web developers.** Each skill is a `SKILL.md` file that teaches a coding agent how to do one real job well, such as adding a column to a live Laravel table, finding why WooCommerce customers cannot check out, or fixing a 502 error in Nginx. The skills use the open [Agent Skills](https://agentskills.io) format, so they work in Claude Code, Codex, Cursor, GitHub Copilot and other agents that support it.

[![CI](https://github.com/asimcreative/web-dev-skills/actions/workflows/ci.yml/badge.svg)](https://github.com/asimcreative/web-dev-skills/actions/workflows/ci.yml) [![Skills: 410](https://img.shields.io/badge/skills-410-0c6b4e.svg)](#skill-categories) [![License: MIT](https://img.shields.io/badge/license-MIT-blue.svg)](LICENSE) [![PRs welcome](https://img.shields.io/badge/PRs-welcome-brightgreen.svg)](CONTRIBUTING.md)

**[Search all 410 skills on the website](https://asimcreative.github.io/web-dev-skills/)**

If these skills save you time, a ⭐ star on GitHub helps other people find them.

[![The Web Dev Skills website, with a search box and skills listed by category](site/social.png)](https://asimcreative.github.io/web-dev-skills/)

## Install

Choose skills from a list, for any supported agent (needs Node.js 22.20 or newer):

```bash
npx skills add asimcreative/web-dev-skills
```

Install one skill by name:

```bash
npx skills add asimcreative/web-dev-skills --skill laravel-safe-migrations
```

In Claude Code, add the marketplace once, then install the categories you use:

```text
/plugin marketplace add asimcreative/web-dev-skills
/plugin install laravel@web-dev-skills
```

To install by hand, copy a skill folder into your agent's skills folder, for example `.claude/skills/`.

**Install only what you need.** Every installed skill adds its description to the agent's context. One or two categories work better than all 410 skills.

## Skill categories

<!-- CATEGORIES:START -->
| Category | Skills | Install in Claude Code | What it covers |
| --- | --- | --- | --- |
| [Laravel](docs/laravel.md) | 55 | `/plugin install laravel@web-dev-skills` | Build, review, speed up and ship Laravel 12 and 13 applications |
| [PHP](docs/php.md) | 25 | `/plugin install php@web-dev-skills` | Modern, safe and testable PHP 8 code |
| [Database](docs/database.md) | 25 | `/plugin install database@web-dev-skills` | MySQL and SQL design, speed and recovery |
| [WordPress](docs/wordpress.md) | 35 | `/plugin install wordpress@web-dev-skills` | Themes, plugins, blocks, speed and repair |
| [WooCommerce](docs/woocommerce.md) | 25 | `/plugin install woocommerce@web-dev-skills` | Stores, checkout, orders and extensions |
| [Shopify](docs/shopify.md) | 35 | `/plugin install shopify@web-dev-skills` | Themes, Liquid, apps and store operations |
| [HTML, CSS and UI](docs/css-ui.md) | 30 | `/plugin install css-ui@web-dev-skills` | Layout, components, accessibility and design polish |
| [JavaScript, React and Next.js](docs/javascript.md) | 30 | `/plugin install javascript@web-dev-skills` | Browser and Node code that holds up |
| [APIs and integrations](docs/api.md) | 20 | `/plugin install api@web-dev-skills` | Design APIs and connect to outside services |
| [Security](docs/security.md) | 20 | `/plugin install security@web-dev-skills` | Defensive review and hardening of your own applications |
| [Servers and deployment](docs/devops.md) | 35 | `/plugin install devops@web-dev-skills` | cPanel, Linux, Nginx, Docker, Git and CI |
| [SEO and performance](docs/seo-performance.md) | 25 | `/plugin install seo-performance@web-dev-skills` | Technical SEO, Core Web Vitals and measurement |
| [Testing and code quality](docs/quality.md) | 15 | `/plugin install quality@web-dev-skills` | Debugging, tests, review and documentation |
| [Pakistan and Urdu](docs/pakistan.md) | 20 | `/plugin install pakistan@web-dev-skills` | Local payments, formats, language and delivery |
| [Freelance and client work](docs/freelance.md) | 15 | `/plugin install freelance@web-dev-skills` | Scope, price, communicate and deliver |
<!-- CATEGORIES:END -->

## Good skills to try first

| Your problem | Skill |
| --- | --- |
| A Laravel page is slow | [laravel-slow-query-fix](plugins/laravel/skills/laravel-slow-query-fix/SKILL.md) |
| A migration has to run on a big live table | [laravel-safe-migrations](plugins/laravel/skills/laravel-safe-migrations/SKILL.md) |
| Customers cannot place orders | [woocommerce-checkout-debug](plugins/woocommerce/skills/woocommerce-checkout-debug/SKILL.md) |
| A WordPress site was hacked | [wordpress-hacked-site-recovery](plugins/wordpress/skills/wordpress-hacked-site-recovery/SKILL.md) |
| A Shopify theme is slow | [shopify-theme-speed](plugins/shopify/skills/shopify-theme-speed/SKILL.md) |
| Nginx returns 502 or 504 | [nginx-502-504-debug](plugins/devops/skills/nginx-502-504-debug/SKILL.md) |
| Search traffic dropped | [seo-traffic-drop](plugins/seo-performance/skills/seo-traffic-drop/SKILL.md) |
| Cash on delivery orders turn out fake | [pakistan-cod-order-verification](plugins/pakistan/skills/pakistan-cod-order-verification/SKILL.md) |

## How a skill works

1. The agent sees only the name and description of each installed skill.
2. When your request matches a description, the agent loads the full instructions. "Rename this column on production" loads `laravel-safe-migrations`.
3. The agent follows the steps, checks the result, and reports what it did.

You can also name a skill yourself: "Use the mysql-explain-reader skill on this query."

## What is in each skill

- **A clear trigger:** the situations, symptoms and error messages it is for.
- **The order of work:** what to find out first and what to do next.
- **Known traps:** mistakes that cause real failures.
- **Proof:** a command or check that shows the work is right.
- **Limits:** what needs your approval, such as production data, payments, messages and deploys.

## Quality checks

`npm test` runs on every change. It checks the format of all skills, every relative link, the syntax of PHP, JavaScript, JSON and Bash samples, and how much text any two skills share. It cannot prove that advice is right for your project, so review what your agent does, especially on production.

## FAQ

### What are agent skills?

An agent skill is a folder with a `SKILL.md` file: a short description that says when it applies, and instructions for doing one kind of task well. The agent loads the instructions only when a task matches.

### Which tools can use these skills?

Any agent that supports the open Agent Skills format, including Claude Code, Codex, Cursor and GitHub Copilot. The files are plain Markdown, so you can also paste one into any assistant.

### Should I install all 410 skills?

No. Install the category or the single skills you need. A smaller set is faster and is chosen more accurately.

### Are the skills free for commercial work?

Yes. The MIT license covers personal, client and commercial projects.

### Do the skills send my code anywhere?

No. A skill is a text file, and the few helper scripts run on your computer. Your agent and its provider handle your code as they normally do.

### How do I update the skills?

Run `npx skills update`, or `/plugin marketplace update web-dev-skills` in Claude Code.

### Can I suggest a skill?

Yes. [Open an issue](https://github.com/asimcreative/web-dev-skills/issues) with the job you want done, or read [CONTRIBUTING.md](CONTRIBUTING.md).

## See also

- [laravel-best-practices](https://github.com/asimcreative/laravel-best-practices): 74 practices with bad and good code
- [wordpress-developer-handbook](https://github.com/asimcreative/wordpress-developer-handbook) and [shopify-developer-handbook](https://github.com/asimcreative/shopify-developer-handbook)
- [pakistan-validators](https://github.com/asimcreative/pakistan-validators): CNIC, mobile, IBAN and NTN checks in TypeScript

If a skill saved you time, a star helps other developers find it.

## License and author

[MIT](LICENSE). Made by [Muhammad Asim Saleem](https://www.asimsaleem.dev), a full-stack developer working with Laravel, WordPress and Shopify.
