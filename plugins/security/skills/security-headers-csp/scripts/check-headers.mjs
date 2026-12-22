#!/usr/bin/env node
// Checks the security headers of a page you own. It sends two normal GET requests and nothing else.
// Usage: node check-headers.mjs https://example.com/page
// Exit code: 0 when nothing needs attention, 1 when there are findings, 2 when the page cannot be read.
const url = process.argv[2];
if (!/^https?:\/\//.test(url ?? '')) {
  console.error('Usage: node check-headers.mjs https://example.com/page');
  process.exit(2);
}

const get = () => fetch(url, { headers: { 'user-agent': 'check-headers' }, signal: AbortSignal.timeout(15000) });
let first, second;
try {
  first = await get();
  await first.arrayBuffer();
  second = await get();
  await second.arrayBuffer();
} catch (error) {
  console.error(`Cannot read ${url}: ${error.cause?.code ?? error.message}`);
  process.exit(2);
}

const findings = [];
const note = (text) => findings.push(text);
const header = (name) => first.headers.get(name);

// CSP. Several headers arrive joined with a comma, and each one is a policy of its own.
const parse = (value) =>
  (value ?? '').split(',').filter((p) => p.trim()).map((policy) => {
    const directives = {};
    for (const part of policy.split(';')) {
      const [name, ...sources] = part.trim().split(/\s+/);
      if (name && !(name.toLowerCase() in directives)) directives[name.toLowerCase()] = sources;
    }
    return directives;
  });

const enforced = parse(header('content-security-policy'));
const reportOnly = parse(header('content-security-policy-report-only'));
if (!enforced.length) note(reportOnly.length ? 'CSP is report-only, so nothing is blocked yet' : 'Content-Security-Policy is missing');

for (const [index, policy] of [...enforced, ...reportOnly].entries()) {
  const label = index < enforced.length ? 'CSP' : 'CSP (report-only)';
  const script = policy['script-src'] ?? policy['default-src'];
  if (!script) {
    note(`${label}: no script-src or default-src, so any script can load`);
  } else {
    const hasNonceOrHash = script.some((s) => /^'(nonce|sha256|sha384|sha512)-/i.test(s));
    const strictDynamic = hasNonceOrHash && script.includes("'strict-dynamic'");
    if (script.includes("'unsafe-inline'") && !hasNonceOrHash) note(`${label}: script-src allows 'unsafe-inline' without a nonce or hash`);
    if (script.includes("'unsafe-eval'")) note(`${label}: script-src allows 'unsafe-eval'`);
    const wide = script.filter((s) => /^(\*|https?:|data:|blob:)$/i.test(s));
    if (wide.length && !strictDynamic) note(`${label}: script-src allows very wide sources: ${wide.join(' ')}`);
  }
  const object = policy['object-src'] ?? policy['default-src'];
  if (script && !object?.includes("'none'") && !object?.includes("'self'")) note(`${label}: add object-src 'none'`);
  for (const name of script ? ['base-uri', 'form-action', 'frame-ancestors'] : []) {
    if (!policy[name]) note(`${label}: ${name} is not set and does not fall back to default-src`);
  }
}

const nonces = (response) =>
  ['content-security-policy', 'content-security-policy-report-only']
    .flatMap((n) => [...(response.headers.get(n) ?? '').matchAll(/'nonce-([^']+)'/gi)].map((m) => m[1]));
const reused = nonces(first).filter((n) => nonces(second).includes(n));
if (reused.length) note('CSP: the same nonce was sent twice. The page is cached or the nonce is fixed, so it does not protect');

// Other headers
if (!enforced.some((p) => p['frame-ancestors']) && !header('x-frame-options')) note('No frame protection: set frame-ancestors');
if ((header('x-content-type-options') ?? '').toLowerCase() !== 'nosniff') note('X-Content-Type-Options is not "nosniff" (missing or sent twice)');
if (!header('referrer-policy')) note('Referrer-Policy is missing');
if (!header('permissions-policy')) note('Permissions-Policy is missing (low priority)');
if (new URL(first.url).protocol === 'https:') {
  const age = Number(/max-age="?(\d+)/i.exec(header('strict-transport-security') ?? '')?.[1] ?? 0);
  if (!age) note('Strict-Transport-Security is missing');
  else if (age < 31536000) note(`Strict-Transport-Security max-age is ${age}; the goal is 31536000 after a stepped rollout`);
} else {
  note('The final page is served over plain HTTP');
}
for (const name of ['x-powered-by', 'server']) {
  if (/\d/.test(header(name) ?? '')) note(`${name} shows a version: ${header(name)} (low priority)`);
}

// Cookies: names only, values are never printed.
for (const cookie of first.headers.getSetCookie()) {
  const name = cookie.split('=')[0];
  const missing = ['Secure', 'HttpOnly', 'SameSite'].filter((flag) => !new RegExp(`;\\s*${flag}`, 'i').test(cookie));
  if (missing.length) note(`Cookie ${name} has no ${missing.join(', ')} (check whether a script needs to read it)`);
}

console.log(`${first.status} ${first.url}`);
console.log(findings.length ? findings.map((f) => `- ${f}`).join('\n') : 'No findings');
process.exit(findings.length ? 1 : 0);
