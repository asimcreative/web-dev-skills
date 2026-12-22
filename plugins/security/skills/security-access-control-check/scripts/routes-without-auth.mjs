#!/usr/bin/env node
// Lists Laravel routes that have no authentication middleware.
// Usage: php artisan route:list --json > routes.json && node routes-without-auth.mjs routes.json [extra-guard ...]
// Exit code: 0 when none are found, 1 when some are listed, 2 on bad input.
import { readFileSync } from 'node:fs';

const [file, ...extra] = process.argv.slice(2);
if (!file) {
  console.error('Usage: node routes-without-auth.mjs routes.json [extra-guard ...]');
  process.exit(2);
}

let routes;
try {
  const raw = readFileSync(file);
  // Windows PowerShell may redirect as UTF-16 or add a byte order mark.
  const text = raw[0] === 0xff && raw[1] === 0xfe ? raw.toString('utf16le') : raw.toString('utf8');
  routes = JSON.parse(text.replace(/^﻿/, ''));
  if (!Array.isArray(routes)) throw new Error('expected a JSON array of routes');
} catch (error) {
  console.error(`Cannot read ${file}: ${error.message}`);
  process.exit(2);
}

// "guest", "throttle" and "verified" are not login checks. A bare "can:" fails for guests in most apps, so it counts.
const guards = [
  /^auth(:|\.basic|$)/,
  /\\Authenticate(WithBasicAuth)?(:|$)/,
  /^(can|role|permission|role_or_permission|ability|abilities):/,
  /\\(Authorize|RoleMiddleware|PermissionMiddleware)(:|$)/,
];
const isGuard = (name) =>
  guards.some((g) => g.test(name)) ||
  extra.some((e) => name === e || name.startsWith(`${e}:`) || name.endsWith(`\\${e}`));
const list = (value) =>
  (Array.isArray(value) ? value : String(value ?? '').split('\n')).map((m) => String(m).trim()).filter(Boolean);

const open = routes
  .filter((r) => !list(r.middleware).some(isGuard))
  .map((r) => ({ ...r, writes: String(r.method).split('|').some((m) => !['GET', 'HEAD', 'OPTIONS'].includes(m)) }))
  .sort((a, b) => b.writes - a.writes || String(a.uri).localeCompare(String(b.uri)));

console.log(`${routes.length} routes, ${open.length} without an authentication guard`);
for (const r of open) {
  const signed = list(r.middleware).some((m) => /^signed|\\ValidateSignature/.test(m)) ? '  [signed URL]' : '';
  console.log(`${r.writes ? 'WRITE' : 'read '}  ${String(r.method).padEnd(16)} /${String(r.uri).replace(/^\//, '')}  ${r.action ?? ''}${signed}`);
}
process.exit(open.length ? 1 : 0);
