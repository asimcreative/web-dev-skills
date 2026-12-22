#!/usr/bin/env node
// Checks a plugin folder before it is zipped for WordPress.org.
// Usage: node check-release.mjs path/to/plugin-slug
import { existsSync, readFileSync, readdirSync, statSync } from 'node:fs';
import { basename, join, relative, resolve } from 'node:path';

const dir = resolve(process.argv[2] ?? '.');
if (!existsSync(dir) || !statSync(dir).isDirectory()) {
  console.error('Usage: node check-release.mjs path/to/plugin-slug');
  process.exit(2);
}
const slug = basename(dir);
const errors = [];
const warnings = [];
const field = (text, name) => text.match(new RegExp(`^[ \\t/*#@]*${name}:[ \\t]*(.+?)[ \\t]*(?:\\*/)?\\r?$`, 'mi'))?.[1] ?? '';

// Main file: the PHP file in the top folder that has a Plugin Name header.
const mains = readdirSync(dir)
  .filter((f) => f.endsWith('.php'))
  .map((f) => ({ f, head: readFileSync(join(dir, f), 'utf8').slice(0, 8192) }))
  .filter(({ head }) => field(head, 'Plugin Name'));
if (mains.length !== 1) errors.push(`expected one file with a Plugin Name header in the top folder, found ${mains.length}`);
const head = mains[0]?.head ?? '';
const version = field(head, 'Version');
if (mains.length && !version) errors.push('Version header is missing');
if (mains.length && !field(head, 'License')) errors.push('License header is missing');
const domain = field(head, 'Text Domain');
if (domain && domain !== slug) errors.push(`Text Domain "${domain}" does not match the folder "${slug}"`);
if (/wordpress|plugin/.test(slug)) errors.push(`slug "${slug}" contains "wordpress" or "plugin"`);

const readmePath = join(dir, 'readme.txt');
if (!existsSync(readmePath)) errors.push('readme.txt is missing');
else {
  const readme = readFileSync(readmePath, 'utf8');
  const top = readme.split(/^==\s[^=]/m)[0];
  const stable = field(top, 'Stable tag');
  if (!/^[\d.]+$/.test(stable)) errors.push(`Stable tag "${stable}" must be digits and periods`);
  else if (stable !== version) errors.push(`Stable tag ${stable} differs from the Version header ${version || '(none)'}`);
  const tested = field(top, 'Tested up to');
  if (!/^\d+\.\d+(\.\d+)?$/.test(tested)) errors.push(`Tested up to "${tested}" must be a version number`);
  if (!field(top, 'License')) errors.push('readme.txt has no License');
  if (!field(top, 'Contributors')) errors.push('readme.txt has no Contributors');
  const tags = field(top, 'Tags').split(',').map((t) => t.trim()).filter(Boolean);
  if (tags.length < 1 || tags.length > 5) errors.push(`readme.txt has ${tags.length} tags, use 1 to 5`);
  const short = top.split(/\r?\n\s*\r?\n/).slice(1).join(' ').trim();
  if (!short) errors.push('readme.txt has no short description');
  else if (short.length > 150) errors.push(`short description has ${short.length} characters, the limit is 150`);
  if (Buffer.byteLength(readme) > 10240) warnings.push('readme.txt is over 10 KB');
  if (version && !readme.includes(`= ${version}`)) warnings.push(`changelog has no entry for ${version}`);
}

const banned = /^(node_modules|tests?|\.git|\.github|\.svn|\.idea|\.vscode|\.env.*|\.DS_Store|Thumbs\.db|phpunit\.xml.*|.+\.(zip|tar|gz|rar|7z|phar|log|sql|bak))$/i;
let bytes = 0;
(function walk(folder) {
  for (const entry of readdirSync(folder, { withFileTypes: true })) {
    const path = join(folder, entry.name);
    if (banned.test(entry.name)) { errors.push(`remove ${relative(dir, path)}`); continue; }
    if (entry.isDirectory()) walk(path);
    else if (entry.isFile()) {
      bytes += statSync(path).size;
      if (/\.php$/i.test(entry.name) && !relative(dir, path).split(/[\\/]/).includes('vendor') && /<<<\s*['"]?\w/.test(readFileSync(path, 'utf8'))) {
        warnings.push(`${relative(dir, path)} seems to use HEREDOC or NOWDOC`);
      }
    }
  }
})(dir);
const mb = bytes / 1024 / 1024;
if (mb > 10) warnings.push(`files total ${mb.toFixed(1)} MB unpacked, the zip limit is 10 MB`);

for (const e of errors) console.log(`ERROR   ${e}`);
for (const w of warnings) console.log(`WARNING ${w}`);
console.log(`${slug} ${version || '(no version)'}: ${errors.length} errors, ${warnings.length} warnings, ${mb.toFixed(2)} MB unpacked`);
process.exit(errors.length ? 1 : 0);
