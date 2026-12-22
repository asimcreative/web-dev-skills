#!/usr/bin/env node
// Lists presets that a block theme uses but nothing defines.
// Usage: node check-presets.mjs path/to/theme [path/to/parent-theme]
import { existsSync, readFileSync, readdirSync } from 'node:fs';
import { extname, join, relative, resolve } from 'node:path';

const dirs = process.argv.slice(2).map((d) => resolve(d));
if (!dirs.length || !existsSync(join(dirs[0], 'theme.json'))) {
  console.error('Usage: node check-presets.mjs path/to/theme [path/to/parent-theme]');
  process.exit(2);
}

// Presets shipped by WordPress 7.2, and the setting that turns them off.
const core = {
  color: ['black', 'cyan-bluish-gray', 'white', 'pale-pink', 'vivid-red', 'luminous-vivid-orange', 'luminous-vivid-amber', 'light-green-cyan', 'vivid-green-cyan', 'pale-cyan-blue', 'vivid-cyan-blue', 'vivid-purple'],
  gradient: ['vivid-cyan-blue-to-vivid-purple', 'light-green-cyan-to-vivid-green-cyan', 'luminous-vivid-amber-to-luminous-vivid-orange', 'luminous-vivid-orange-to-vivid-red', 'very-light-gray-to-cyan-bluish-gray', 'cool-to-warm-spectrum', 'blush-light-purple', 'blush-bordeaux', 'luminous-dusk', 'pale-ocean', 'electric-grass', 'midnight'],
  'font-size': ['small', 'medium', 'large', 'x-large'],
  spacing: ['20', '30', '40', '50', '60', '70', '80'],
  shadow: ['natural', 'deep', 'sharp', 'outlined', 'crisp'],
};
const paths = {
  color: ['color', 'palette', 'defaultPalette'],
  gradient: ['color', 'gradients', 'defaultGradients'],
  'font-size': ['typography', 'fontSizes', 'defaultFontSizes'],
  'font-family': ['typography', 'fontFamilies', null],
  spacing: ['spacing', 'spacingSizes', 'defaultSpacingSizes'],
  shadow: ['shadow', 'presets', 'defaultPresets'],
};
// Same idea as core: split letters and digits, lower case, join with hyphens.
const kebab = (s) => (String(s).replace(/([a-z])([A-Z])/g, '$1 $2').match(/[A-Za-z]+|\d+/g) ?? []).join('-').toLowerCase();

const json = (file) => {
  try { return JSON.parse(readFileSync(file, 'utf8')); } catch (e) { console.error(`${file}: ${e.message}`); process.exit(2); }
};
const themes = dirs.map((d) => json(join(d, 'theme.json')));
const clashes = [];
const defined = {};
for (const [type, [group, list, flag]] of Object.entries(paths)) {
  // The first theme that sets a list or a flag wins: a child replaces the parent.
  const own = themes.map((t) => t.settings?.[group]?.[list]).find(Array.isArray) ?? [];
  const useCore = !flag || (themes.map((t) => t.settings?.[group]?.[flag]).find((v) => v !== undefined) ?? true);
  const slugs = own.map((p) => String(p.slug));
  if (useCore) for (const s of slugs) if (core[type]?.includes(s)) clashes.push(`${type} "${s}" is ignored: core owns this slug while ${group}.${flag} is on`);
  defined[type] = new Set([...slugs.map(kebab), ...(useCore ? (core[type] ?? []).map(kebab) : [])]);
}
for (const t of themes) for (const block of Object.values(t.settings?.blocks ?? {})) {
  for (const [type, [group, list]] of Object.entries(paths)) for (const p of block?.[group]?.[list] ?? []) defined[type].add(kebab(p.slug));
}

const attributes = { backgroundColor: 'color', textColor: 'color', borderColor: 'color', overlayColor: 'color', iconColor: 'color', gradient: 'gradient', fontSize: 'font-size', fontFamily: 'font-family' };
const missing = new Map();
const use = (type, slug, file) => {
  if (!defined[type] || defined[type].has(kebab(slug))) return;
  const key = `${type} "${slug}"`;
  if (!missing.has(key)) missing.set(key, new Set());
  missing.get(key).add(file);
};
const walk = (dir) => readdirSync(dir, { withFileTypes: true }).flatMap((e) => {
  if (['node_modules', 'vendor', '.git', 'tests'].includes(e.name)) return [];
  const path = join(dir, e.name);
  return e.isDirectory() ? walk(path) : ['.json', '.html', '.php', '.css'].includes(extname(e.name)) ? [path] : [];
});
for (const dir of dirs) for (const path of walk(dir)) {
  const file = dirs.length > 1 ? relative(join(dir, '..'), path) : relative(dir, path);
  const text = readFileSync(path, 'utf8');
  for (const [, type, slug] of text.matchAll(/var:preset\|([a-z-]+)\|([A-Za-z0-9_-]+)/g)) use(type, slug, file);
  for (const [, type, slug] of text.matchAll(/--wp--preset--([a-z]+(?:-[a-z]+)*)--([a-z0-9-]+)/g)) use(type, slug, file);
  if (/\.(html|php)$/.test(path)) for (const [, name, slug] of text.matchAll(/"([a-zA-Z]+)":"([A-Za-z0-9_-]+)"/g)) if (attributes[name]) use(attributes[name], slug, file);
}

for (const c of clashes) console.log(`CLASH   ${c}`);
for (const [key, files] of missing) console.log(`MISSING ${key} in ${[...files].slice(0, 4).join(', ')}${files.size > 4 ? ` and ${files.size - 4} more` : ''}`);
console.log(`${missing.size} missing presets, ${clashes.length} slug clashes`);
process.exit(missing.size || clashes.length ? 1 : 0);
