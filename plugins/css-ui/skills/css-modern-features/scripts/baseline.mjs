#!/usr/bin/env node
// Baseline status of web features from the web-features data set (the source behind Baseline labels).
// Usage: node baseline.mjs <feature-id> [...]   |   node baseline.mjs --search <word>
// Add --data <file> to read a saved copy of web-features data.json instead of downloading it.
import { readFileSync } from 'node:fs';

const args = process.argv.slice(2);
const take = (flag) => {
  const i = args.indexOf(flag);
  return i === -1 ? undefined : args.splice(i, 2)[1];
};
const file = take('--data');
const search = take('--search');
if (!args.length && !search) {
  console.error('Usage: node baseline.mjs container-queries subgrid  |  node baseline.mjs --search anchor  [--data data.json]');
  process.exit(2);
}

const URL = 'https://unpkg.com/web-features/data.json';
let data;
try {
  data = file
    ? JSON.parse(readFileSync(file, 'utf8'))
    : await (await fetch(URL, { signal: AbortSignal.timeout(60_000) })).json();
} catch (e) {
  console.error(`Could not load the data (${e.message}). Download ${URL} and pass it with --data.`);
  process.exit(2);
}
const features = Object.entries(data.features ?? {}).filter(([, f]) => f.kind === 'feature' && f.status);

const core = ['chrome', 'edge', 'firefox', 'safari', 'chrome_android', 'firefox_android', 'safari_ios'];
const line = (id, f) => {
  const s = f.status;
  const label = s.baseline === 'high' ? `widely available since ${s.baseline_high_date}`
    : s.baseline === 'low' ? `newly available since ${s.baseline_low_date}`
    : 'limited availability';
  const have = core.filter((b) => s.support?.[b]).map((b) => `${b} ${s.support[b]}`);
  const missing = core.filter((b) => !s.support?.[b]);
  return `${id.padEnd(34)} ${label}\n${' '.repeat(35)}${have.join(', ') || 'no browser'}${missing.length ? `\n${' '.repeat(35)}missing: ${missing.join(', ')}` : ''}`;
};

if (search) {
  const word = search.toLowerCase();
  const hits = features.filter(([id, f]) => id.includes(word) || String(f.name).toLowerCase().includes(word));
  for (const [id, f] of hits) console.log(line(id, f));
  if (!hits.length) { console.log(`No feature matches "${search}".`); process.exit(1); }
  process.exit(0);
}

let unknown = 0;
for (const id of args) {
  const f = data.features[id];
  if (f?.kind === 'feature' && f.status) console.log(line(id, f));
  else { unknown = 1; console.log(`${id.padEnd(34)} unknown id, try --search`); }
}
process.exit(unknown);
