#!/usr/bin/env node
// Checks every skill. Usage: node scripts/validate.mjs [category ...] [--complete]
import { existsSync, mkdtempSync, readFileSync, readdirSync, rmSync, statSync, writeFileSync } from 'node:fs';
import { spawnSync } from 'node:child_process';
import { tmpdir } from 'node:os';
import { dirname, join, relative, resolve } from 'node:path';
import { loadCatalog, readSkill, root } from './lib.mjs';

const args = process.argv.slice(2);
const only = args.filter((a) => !a.startsWith('--'));
const complete = args.includes('--complete');
const catalog = loadCatalog();
const errors = [];
const skills = [];
const snippets = [];
const fail = (where, message) => errors.push(`${where}: ${message}`);

const FILLER = /\b(leverage|utili[sz]e|seamless(ly)?|delve|cutting-edge|game-?changer|best-in-class|robust solution|in today's|unlock the|supercharge|elevate your|it'?s important to note)\b/i;
const PRIVATE = /(AppData|C:\\Users|\/c\/Users|scratchpad)/i;
const ATTRIBUTION = /\b(claude|anthropic|openai|chatgpt|copilot|gemini|codex)\b/i;

function walk(dir) {
  return readdirSync(dir).flatMap((f) => (statSync(join(dir, f)).isDirectory() ? walk(join(dir, f)) : [join(dir, f)]));
}

for (const category of catalog) {
  if (only.length && !only.includes(category.id)) continue;
  const base = join(root, 'plugins', category.id, 'skills');
  const present = existsSync(base) ? readdirSync(base) : [];
  for (const dir of present) {
    const where = `${category.id}/${dir}`;
    if (!category.skills.some((s) => s.name === dir)) fail(where, 'not in catalog/skills.txt for this category');
    const path = join(base, dir);
    if (!existsSync(join(path, 'SKILL.md'))) { fail(where, 'SKILL.md is missing'); continue; }
    const skill = readSkill(join(path, 'SKILL.md'));
    if (skill.error) { fail(where, skill.error); continue; }
    const { meta, body } = skill;
    if (meta.name !== dir) fail(where, `name "${meta.name}" does not match the folder`);
    if (!/^[a-z0-9]+(-[a-z0-9]+)*$/.test(dir) || dir.length > 64) fail(where, 'invalid name');
    for (const key of Object.keys(meta)) if (!['name', 'description', 'license', 'compatibility'].includes(key)) fail(where, `unexpected frontmatter key ${key}`);
    if (meta.license !== 'MIT') fail(where, 'license must be MIT');
    const d = meta.description ?? '';
    if (d.length < 150 || d.length > 700) fail(where, `description has ${d.length} characters (150 to 700)`);
    if (!/\bUse (when|for|this|to|before|after|if)\b/.test(d)) fail(where, 'description must say when to use it ("Use when ...")');
    const lines = body.trim().split('\n').length;
    if (lines < 35 || lines > 260) fail(where, `body has ${lines} lines (35 to 260)`);
    if ((body.replace(/```[\s\S]*?```/g, '').match(/^# /gm) ?? []).length !== 1) fail(where, 'needs exactly one # heading');
    for (const file of walk(path)) {
      const text = readFileSync(file, 'utf8');
      const name = relative(path, file);
      if (text.includes('\r')) fail(where, `${name} has CRLF line endings`);
      if (PRIVATE.test(text)) fail(where, `${name} contains a local path`);
      if (ATTRIBUTION.test(text)) fail(where, `${name} names an AI product; skills must work in any agent`);
      if (FILLER.test(text)) fail(where, `${name} has filler wording: "${text.match(FILLER)[0]}"`);
      if (/\u2014/.test(text)) fail(where, `${name} uses an em dash`);
      if (/\b(TODO|FIXME|lorem ipsum)\b/.test(text) && file.endsWith('.md') && !/debug|review|cleanup/.test(dir)) fail(where, `${name} has placeholder text`);
      if (file.endsWith('.md')) {
        const prose = text.replace(/```[\s\S]*?```/g, '').replace(/`[^`\n]*`/g, '');
        for (const [, target] of prose.matchAll(/\]\(([^)#\s]+)(?:#[^)]*)?\)/g)) {
          if (/^(https?:|mailto:)/.test(target)) continue;
          if (!existsSync(resolve(dirname(file), target))) fail(where, `${name} links to missing ${target}`);
        }
        if ((text.match(/^```/gm) ?? []).length % 2) fail(where, `${name} has an unclosed code fence`);
        for (const [i, m] of [...text.matchAll(/^```([\w-]*)[^\n]*\n([\s\S]*?)^```/gm)].entries()) snippets.push({ where: `${where}/${name} block ${i + 1}`, lang: m[1], code: m[2] });
      } else {
        const lang = { php: 'php', js: 'js', mjs: 'js', sh: 'bash', json: 'json', py: 'py' }[file.split('.').pop()];
        if (lang) snippets.push({ where: `${where}/${name}`, lang, code: text });
      }
    }
    skills.push({ where, name: dir, body, description: d });
  }
  if (complete) for (const s of category.skills) if (!present.includes(s.name)) fail(`${category.id}/${s.name}`, 'missing');
}

// Syntax: a snippet may be a class body, a few statements or a full file, so try each shape before failing it.
const tmp = mkdtempSync(join(tmpdir(), 'skills-'));
const run = (cmd, argv) => spawnSync(cmd, argv, { encoding: 'utf8' });
const has = (cmd, flag = '--version') => run(cmd, [flag]).status === 0;
const shapes = {
  php: (c) => (/<\?(php|=)/.test(c) ? [c] : [`<?php\n${c}`, `<?php\nclass Snippet {\n${c}\n}`, `<?php\nreturn [\n${c}\n];`, `<?php\n$x = $y\n${c};`]),
  js: (c) => [c, `async function snippet() {\n${c}\n}`, `const snippet = {\n${c}\n};`, `class Snippet {\n${c}\n}`],
};
const php = has('php'); const bash = has('bash');
if (!php) console.warn('php not found: PHP snippets are not checked');
let checked = 0;
const lint = (lang, code) => {
  if (lang === 'php' && php) {
    writeFileSync(join(tmp, 'a.php'), code);
    const r = run('php', ['-d', 'display_errors=1', '-l', join(tmp, 'a.php')]);
    return r.status === 0 ? null : (r.stdout + r.stderr).trim().split('\n')[0];
  }
  if (lang === 'js') {
    writeFileSync(join(tmp, 'a.mjs'), code);
    const r = run(process.execPath, ['--check', join(tmp, 'a.mjs')]);
    return r.status === 0 ? null : (r.stderr.match(/SyntaxError.*/) ?? ['syntax error'])[0];
  }
  return null;
};
for (const { where, lang, code } of snippets) {
  const kind = { php: 'php', js: 'js', javascript: 'js', mjs: 'js' }[lang];
  if (kind) {
    const results = shapes[kind](code).map((c) => lint(kind, c));
    checked++;
    if (!results.includes(null)) fail(where, `${lang} does not parse: ${results[0]}`);
  } else if (lang === 'json') {
    checked++;
    try { JSON.parse(code); } catch (e) { fail(where, `json does not parse: ${e.message}`); }
  } else if ((lang === 'bash' || lang === 'sh') && bash) {
    checked++;
    const r = spawnSync('bash', ['-n'], { input: code, encoding: 'utf8' });
    if (r.status !== 0) fail(where, `bash does not parse: ${r.stderr.trim().split('\n')[0]}`);
  } else if (lang === '') fail(where, 'code fence needs a language (use "text" for plain output)');
}
rmSync(tmp, { recursive: true, force: true });

// Near duplicates: share of 8-word runs that two skills have in common.
const shingles = skills.map(({ body }) => {
  const words = body.toLowerCase().match(/[a-z0-9]+/g) ?? [];
  return new Set(words.slice(0, -7).map((_, i) => words.slice(i, i + 8).join(' ')));
});
for (let a = 0; a < skills.length; a++) for (let b = a + 1; b < skills.length; b++) {
  let shared = 0;
  for (const s of shingles[a]) if (shingles[b].has(s)) shared++;
  const share = shared / Math.min(shingles[a].size, shingles[b].size);
  if (share > 0.12) fail(skills[a].where, `${Math.round(share * 100)}% of its text also appears in ${skills[b].where}`);
}

console.log(`${skills.length} skills, ${checked} code samples checked, ${errors.length} problems`);
for (const e of errors) console.log(`- ${e}`);
process.exit(errors.length ? 1 : 0);
