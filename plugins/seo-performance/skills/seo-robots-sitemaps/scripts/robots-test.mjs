#!/usr/bin/env node
// Says whether a robots.txt allows URLs for one crawler token, and which rule decided (RFC 9309 matching).
// Usage: node robots-test.mjs <robots.txt file or URL> <crawler token> <path or URL> [more]
import { readFileSync } from 'node:fs';

const [source, token, ...targets] = process.argv.slice(2);
if (!source || !token || !targets.length) { console.error('Usage: node robots-test.mjs <file or URL> <crawler token> <path or URL> [more]'); process.exit(2); }

let text;
if (/^https?:/i.test(source)) {
  const res = await fetch(source, { signal: AbortSignal.timeout(15000) });
  if (!res.ok) { console.error(`robots.txt returned ${res.status}${res.status >= 500 || res.status === 429 ? ': crawlers may stop crawling' : ': treated as no rules'}`); process.exit(2); }
  text = await res.text();
} else text = readFileSync(source, 'utf8');
if (Buffer.byteLength(text) > 500 * 1024) console.warn('Warning: over 500 KiB, the rest is ignored by Google');

const groups = [];
let group = null;
let lastWasAgent = false;
for (const raw of text.replace(/^﻿/, '').split(/\r\n|\r|\n/)) {
  const m = raw.replace(/#.*/, '').match(/^\s*([a-z-]+)\s*:\s*(.*?)\s*$/i);
  if (!m) continue;
  const field = m[1].toLowerCase();
  if (field === 'user-agent') {
    if (!lastWasAgent) groups.push(group = { agents: [], rules: [] });
    group.agents.push(m[2].match(/^(\*|[a-z_-]*)/i)[0].toLowerCase());
    lastWasAgent = true;
  } else if (field === 'allow' || field === 'disallow') {
    lastWasAgent = false;
    if (group && m[2]) group.rules.push({ allow: field === 'allow', path: m[2] });
  }
}

const name = token.toLowerCase();
const matching = groups.flatMap((g) => g.agents).filter((a) => a && a !== '*' && name.startsWith(a)).sort((a, b) => b.length - a.length);
const agent = matching[0] ?? '*';
const rules = groups.filter((g) => g.agents.includes(agent)).flatMap((g) => g.rules);

const encode = (s) => s.replace(/[^\x21-\x7e]+/g, encodeURIComponent).replace(/%[0-9a-f]{2}/gi, (x) => x.toUpperCase());
const toRegex = (path) => {
  const end = path.endsWith('$');
  const body = encode(end ? path.slice(0, -1) : path).split('*').map((p) => p.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')).join('.*');
  return new RegExp(`^${body}${end ? '$' : ''}`);
};

console.log(`Group used for ${token}: ${rules.length || groups.some((g) => g.agents.includes(agent)) ? agent : 'none'} (${rules.length} rules)`);
let blocked = 0;
for (const target of targets) {
  const url = new URL(target, 'https://example.com');
  const path = encode(url.pathname + url.search);
  const hit = rules.filter((r) => toRegex(r.path).test(path)).sort((a, b) => b.path.length - a.path.length || Number(b.allow) - Number(a.allow))[0];
  const allowed = path === '/robots.txt' || !hit || hit.allow;
  if (!allowed) blocked++;
  console.log(`${allowed ? 'allowed' : 'BLOCKED'}  ${path}  ${hit ? `${hit.allow ? 'Allow' : 'Disallow'}: ${hit.path}` : 'no matching rule'}`);
}
process.exitCode = blocked ? 1 : 0;
