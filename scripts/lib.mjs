import { readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

export const root = join(dirname(fileURLToPath(import.meta.url)), '..');

/** catalog/skills.txt: "# id | Title | summary" starts a category, "name | scope" is a skill in it. */
export function loadCatalog() {
  const categories = [];
  for (const line of readFileSync(join(root, 'catalog/skills.txt'), 'utf8').split(/\r?\n/)) {
    if (!line.trim()) continue;
    const parts = line.replace(/^# /, '').split(' | ').map((p) => p.trim());
    if (line.startsWith('# ')) categories.push({ id: parts[0], title: parts[1], summary: parts[2], skills: [] });
    else categories.at(-1).skills.push({ name: parts[0], scope: parts[1] });
  }
  return categories;
}

/** Reads the simple one-line "key: value" frontmatter this repository allows. */
export function readSkill(file) {
  const match = readFileSync(file, 'utf8').match(/^---\n([\s\S]*?)\n---\n([\s\S]*)$/);
  if (!match) return { error: 'frontmatter is missing or malformed' };
  const meta = {};
  for (const line of match[1].split('\n')) {
    const pair = line.match(/^([a-z-]+): (.+)$/);
    if (!pair) return { error: `frontmatter line is not "key: value": ${line.slice(0, 60)}` };
    let value = pair[2].trim();
    const quoted = /^"(.*)"$/.exec(value) ?? /^'(.*)'$/.exec(value);
    if (quoted) value = value.startsWith("'") ? quoted[1].replaceAll("''", "'") : JSON.parse(value);
    else if (/: | #|^[&*!|>%@`[{"']/.test(value)) return { error: `quote the ${pair[1]} value: it is not plain YAML` };
    meta[pair[1]] = value;
  }
  return { meta, body: match[2] };
}
