# Contributing

Corrections matter most. If a skill is wrong or out of date, open an issue or a pull request with a link to the official documentation, or a short example that shows the problem.

## Add or change a skill

1. Add a line `name | what it covers` under the right category in `catalog/skills.txt`.
2. Write `plugins/<category>/skills/<name>/SKILL.md`. The frontmatter holds `name`, `description` and `license: MIT`, each on one line.
3. Run `npm install`, `npm run build`, then `npm test`. PHP 8.3 or newer must be on your PATH to check the PHP samples.

## What makes a good skill

- **It covers one job.** The description says what it does and when to use it, in words people really type, including error messages.
- **It adds something.** A coding agent already knows the basics. Write down the order of work, the facts to check first, the traps, and how to prove the result.
- **It is correct.** Check versions, limits and API names in the official documentation, and run the commands.
- **It is careful.** Ask the user before changing production data, sending messages, taking payments or deploying.
- **It is your own text.** Do not copy from other skill collections or documentation.

Contributions are released under the MIT license.
