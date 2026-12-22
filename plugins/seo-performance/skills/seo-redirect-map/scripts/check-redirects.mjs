#!/usr/bin/env node
// Checks a redirect map (CSV: old_url,new_url[,status]) and, unless --static, tests it over HTTP.
// Usage: node check-redirects.mjs map.csv [--static] [--old-origin https://staging.example.com] [--new-origin https://...]
import { readFileSync } from 'node:fs';

const args = process.argv.slice(2);
const option = (name) => (args.includes(name) ? args[args.indexOf(name) + 1] : null);
const file = args.find((a, i) => !a.startsWith('--') && !['--old-origin', '--new-origin'].includes(args[i - 1]));
if (!file) { console.error('Usage: node check-redirects.mjs map.csv [--static] [--old-origin URL] [--new-origin URL]'); process.exit(2); }

const parseLine = (line) => [...line.matchAll(/(?:^|,)(?:"((?:[^"]|"")*)"|([^,]*))/g)].map((m) => (m[1] ?? m[2] ?? '').replaceAll('""', '"').trim());
const problems = [];
const rows = [];
const seen = new Map();
readFileSync(file, 'utf8').replace(/^﻿/, '').split(/\r?\n/).forEach((line, i) => {
  if (!line.trim()) return;
  const [from, to = '', status = '301'] = parseLine(line);
  if (i === 0 && !URL.canParse(from)) return; // header row
  if (!URL.canParse(from)) return problems.push(`line ${i + 1}: old URL is not absolute: ${from}`);
  const gone = status === '410' || status === '404';
  if (!gone && !URL.canParse(to)) return problems.push(`line ${i + 1}: new URL is not absolute: ${to}`);
  const row = { line: i + 1, from: new URL(from).href, to: gone ? null : new URL(to).href, status: Number(status || 301) };
  if (seen.has(row.from)) problems.push(`line ${row.line}: duplicate of line ${seen.get(row.from).line}: ${row.from}`);
  else { seen.set(row.from, row); rows.push(row); }
});

const targets = new Map();
for (const row of rows) {
  if (!row.to) continue;
  if (row.to === row.from) problems.push(`line ${row.line}: redirects to itself: ${row.from}`);
  else if (seen.has(row.to)) problems.push(`line ${row.line}: chain or loop, the target is also an old URL: ${row.to}`);
  targets.set(row.to, (targets.get(row.to) ?? 0) + 1);
}
for (const [to, count] of targets) if (new URL(to).pathname === '/' && count > 3) problems.push(`${count} old URLs go to the home page ${to}; map them to equivalents or return 410`);

const swap = (url, origin) => (origin ? new URL(new URL(url).pathname + new URL(url).search, origin).href : url);
const get = (url) => fetch(url, { redirect: 'manual', signal: AbortSignal.timeout(15000), headers: { 'user-agent': 'redirect-map-check/1.0' } });

async function test(row) {
  let url = swap(row.from, option('--old-origin'));
  const want = row.to && swap(row.to, option('--new-origin'));
  try {
    let res = await get(url);
    await res.body?.cancel();
    if (!row.to) return res.status === row.status ? null : `expected ${row.status}, got ${res.status}`;
    if (res.status !== row.status) return `expected ${row.status}, got ${res.status}`;
    let hops = 0;
    while (res.status >= 300 && res.status < 400 && res.headers.get('location')) {
      if (++hops > 5) return 'more than 5 hops';
      url = new URL(res.headers.get('location'), url).href;
      res = await get(url);
      await res.body?.cancel();
    }
    if (url !== want) return `ends at ${url}, expected ${want}`;
    if (res.status !== 200) return `target returns ${res.status}`;
    return hops > 1 ? `${hops} hops, should be 1` : null;
  } catch (error) { return `request failed: ${error.cause?.code ?? error.name}`; }
}

if (!args.includes('--static')) {
  const queue = [...rows];
  await Promise.all(Array.from({ length: 5 }, async () => {
    for (let row; (row = queue.shift());) {
      const issue = await test(row);
      if (issue) problems.push(`line ${row.line}: ${row.from}: ${issue}`);
    }
  }));
}
console.log(`${rows.length} rules checked, ${problems.length} problems`);
for (const p of problems) console.log(`- ${p}`);
process.exitCode = problems.length ? 1 : 0;
