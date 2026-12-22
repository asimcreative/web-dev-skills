#!/usr/bin/env node
// Lists JS and CSS files of a build with raw, gzip and brotli size.
// Usage: node bundle-size.mjs <dir> [--top 20] [--max-gzip <kB for all files>]
import { readFileSync, readdirSync, statSync } from 'node:fs';
import { extname, join } from 'node:path';
import { parseArgs } from 'node:util';
import { brotliCompressSync, constants, gzipSync } from 'node:zlib';

const usage = (message) => {
  console.error(`${message}\nUsage: node bundle-size.mjs <dir> [--top 20] [--max-gzip <kB>]`);
  process.exit(2);
};

let parsed;
try {
  parsed = parseArgs({ allowPositionals: true, options: { top: { type: 'string', default: '20' }, 'max-gzip': { type: 'string' } } });
} catch (e) {
  usage(e.message);
}
const { values, positionals: [dir] } = parsed;
const top = Number(values.top);
const max = values['max-gzip'] === undefined ? Infinity : Number(values['max-gzip']);
if (!dir || !statSync(dir, { throwIfNoEntry: false })?.isDirectory()) usage(`Not a folder: ${dir ?? '(missing)'}`);
if (!(top > 0) || !(max > 0)) usage('--top and --max-gzip need a positive number');

const rows = readdirSync(dir, { recursive: true, withFileTypes: true })
  .filter((f) => f.isFile() && ['.js', '.mjs', '.css'].includes(extname(f.name)))
  .map((f) => {
    const name = join(f.parentPath, f.name);
    const data = readFileSync(name);
    return {
      name,
      raw: data.length,
      gzip: gzipSync(data, { level: 9 }).length,
      brotli: brotliCompressSync(data, { params: { [constants.BROTLI_PARAM_QUALITY]: 11 } }).length,
    };
  })
  .sort((a, b) => b.gzip - a.gzip);
if (!rows.length) usage(`No .js, .mjs or .css files in ${dir}`);

const kb = (n) => (n / 1000).toFixed(1).padStart(9);
const line = (r) => console.log(`${kb(r.raw)}${kb(r.gzip)}${kb(r.brotli)}  ${r.name}`);
console.log('   raw kB  gzip kB    br kB  file');
rows.slice(0, top).forEach(line);
const total = rows.reduce((t, r) => ({ raw: t.raw + r.raw, gzip: t.gzip + r.gzip, brotli: t.brotli + r.brotli }), { raw: 0, gzip: 0, brotli: 0 });
line({ ...total, name: `TOTAL (${rows.length} files)` });

if (total.gzip / 1000 > max) {
  console.error(`Over budget: ${(total.gzip / 1000).toFixed(1)} kB gzip, limit ${max} kB`);
  process.exitCode = 1;
}
