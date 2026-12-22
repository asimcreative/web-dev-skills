#!/usr/bin/env node
// Regenerates plugin manifests, the marketplace file and the skill lists. Usage: node scripts/build.mjs [--check]
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { loadCatalog, readSkill, root } from './lib.mjs';

const check = process.argv.includes('--check');
const version = JSON.parse(readFileSync(join(root, 'package.json'), 'utf8')).version;
const author = { name: 'Muhammad Asim Saleem', url: 'https://www.asimsaleem.dev' };
const repository = 'https://github.com/asimcreative/web-dev-skills';
const stale = [];

function write(path, text) {
  const file = join(root, path);
  if (existsSync(file) && readFileSync(file, 'utf8') === text) return;
  stale.push(path);
  if (check) return;
  mkdirSync(dirname(file), { recursive: true });
  writeFileSync(file, text);
}
const json = (value) => `${JSON.stringify(value, null, 2)}\n`;

const categories = loadCatalog().map((c) => ({
  ...c,
  skills: c.skills.filter((s) => existsSync(join(root, 'plugins', c.id, 'skills', s.name, 'SKILL.md')))
    .map((s) => ({ ...s, description: readSkill(join(root, 'plugins', c.id, 'skills', s.name, 'SKILL.md')).meta.description })),
})).filter((c) => c.skills.length);
const total = categories.reduce((n, c) => n + c.skills.length, 0);
const sentence = (text) => `${text[0].toUpperCase()}${text.slice(1)}`;

for (const c of categories) {
  write(`plugins/${c.id}/.claude-plugin/plugin.json`, json({
    name: c.id, version, description: `${c.summary}. ${c.skills.length} skills.`, author, homepage: `${repository}/blob/main/docs/${c.id}.md`, repository, license: 'MIT',
  }));
  write(`docs/${c.id}.md`, `# ${c.title} skills for AI coding agents

${c.summary}. This category has ${c.skills.length} free, open-source agent skills. Each one is a plain \`SKILL.md\` file you can read before you install it.

Install one skill, for example the first in the list:

\`\`\`bash
npx skills add asimcreative/web-dev-skills --skill ${c.skills[0].name}
\`\`\`

Install the whole category in Claude Code:

\`\`\`text
/plugin marketplace add asimcreative/web-dev-skills
/plugin install ${c.id}@web-dev-skills
\`\`\`

## All ${c.skills.length} ${c.title} skills

| Skill | What it does |
| --- | --- |
${c.skills.map((s) => `| [${s.name}](../plugins/${c.id}/skills/${s.name}/SKILL.md) | ${sentence(s.scope)} |`).join('\n')}

[All categories](../README.md#skill-categories)
`);
}
write('.claude-plugin/marketplace.json', json({
  name: 'web-dev-skills',
  description: `${total} skills for web developers: Laravel, PHP, WordPress, WooCommerce, Shopify, front end, security, servers and SEO.`,
  owner: author,
  plugins: categories.map((c) => ({ name: c.id, source: `./plugins/${c.id}`, description: `${c.summary}. ${c.skills.length} skills.`, category: 'development' })),
}));

if (existsSync(join(root, 'README.md'))) {
  const table = `| Category | Skills | Install in Claude Code | What it covers |\n| --- | --- | --- | --- |\n${categories.map((c) => `| [${c.title}](docs/${c.id}.md) | ${c.skills.length} | \`/plugin install ${c.id}@web-dev-skills\` | ${c.summary} |`).join('\n')}`;
  const readme = readFileSync(join(root, 'README.md'), 'utf8');
  write('README.md', readme.replace(/(<!-- CATEGORIES:START -->\n)[\s\S]*?(\n<!-- CATEGORIES:END -->)/, (_, a, b) => a + table + b));
  if (!readme.includes(`${total} `)) console.warn(`README does not mention the total, ${total}`);
}
console.log(`${total} skills in ${categories.length} categories${stale.length ? `; ${check ? 'out of date' : 'updated'}: ${stale.length} files` : '; everything up to date'}`);
if (check && stale.length) { console.log(stale.join('\n')); process.exit(1); }
