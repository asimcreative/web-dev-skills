#!/usr/bin/env node
// Read-only check of MX, SPF, DKIM and DMARC. Node 20+, no dependencies.
// Usage: node check-email-dns.mjs example.com [dkim-selector ...]
// Exit code: 0 no errors, 1 errors found, 2 usage.
import { Resolver } from 'node:dns/promises';

const [domain, ...selectors] = process.argv.slice(2);
if (!domain || !/^[a-z0-9.-]+\.[a-z0-9-]+$/i.test(domain)) {
  console.error('Usage: node check-email-dns.mjs example.com [dkim-selector ...]');
  process.exit(2);
}
const dns = new Resolver({ timeout: 4000, tries: 2 });
dns.setServers(['1.1.1.1', '8.8.8.8']);
let errors = 0;
const say = (level, text) => { if (level === 'ERROR') errors++; console.log(`${level.padEnd(5)} ${text}`); };
const none = new Set(['ENODATA', 'ENOTFOUND']);

async function txt(name) {
  try { return (await dns.resolveTxt(name)).map((parts) => parts.join('')); }
  catch (e) { if (none.has(e.code)) return []; throw e; }
}
const spfOf = async (name) => (await txt(name)).filter((r) => /^v=spf1( |$)/i.test(r));

// Counts the terms that cost a DNS lookup, following include and redirect (RFC 7208, 4.6.4).
async function countLookups(record, path) {
  let total = 0;
  const terms = record.split(/\s+/).slice(1);
  const hasAll = terms.some((t) => /^[+~?-]?all$/i.test(t));
  for (const term of terms) {
    const m = term.match(/^[+~?-]?(include|a|mx|ptr|exists|redirect)(?:[:=/]|$)(.*)$/i);
    if (!m) continue;
    const kind = m[1].toLowerCase();
    if (kind === 'redirect' && hasAll) continue;
    total++;
    if (kind !== 'include' && kind !== 'redirect') continue;
    const target = m[2].toLowerCase();
    if (target.includes('%')) { say('WARN', `SPF macro in ${term}: count it by hand`); continue; }
    if (path.includes(target)) { say('ERROR', `SPF loop through ${target}`); continue; }
    const nested = await spfOf(target);
    if (nested.length !== 1) { say('ERROR', `SPF ${kind} ${target} has ${nested.length} SPF records`); continue; }
    total += await countLookups(nested[0], [...path, target]);
  }
  return total;
}

try {
  const mx = await dns.resolveMx(domain).catch((e) => { if (none.has(e.code)) return []; throw e; });
  if (!mx.length) say('WARN', 'MX: none, the domain cannot receive mail reliably');
  for (const m of mx.sort((a, b) => a.priority - b.priority)) say('OK', `MX ${m.priority} ${m.exchange || '. (null MX, accepts no mail)'}`);

  const spf = await spfOf(domain);
  if (spf.length !== 1) say('ERROR', `SPF: ${spf.length} records, exactly 1 is needed`);
  else {
    console.log(`      ${spf[0]}`);
    const n = await countLookups(spf[0], [domain.toLowerCase()]);
    say(n > 10 ? 'ERROR' : n > 8 ? 'WARN' : 'OK', `SPF: ${n} of 10 DNS lookups`);
    if (/\s\+?all(\s|$)/i.test(spf[0])) say('ERROR', 'SPF: "+all" lets anyone send as this domain');
    else if (!/\s[~-]all(\s|$)|redirect=/i.test(spf[0])) say('WARN', 'SPF: does not end in ~all or -all');
  }

  const dmarc = (await txt(`_dmarc.${domain}`)).filter((r) => /^v=DMARC1\s*(;|$)/i.test(r));
  if (dmarc.length !== 1) say('ERROR', `DMARC: ${dmarc.length} records at _dmarc.${domain}, exactly 1 is needed`);
  else {
    say('OK', `DMARC: ${dmarc[0]}`);
    if (/;\s*p=none/i.test(dmarc[0])) say('WARN', 'DMARC: p=none only watches, it blocks nothing');
    if (!/;\s*rua=/i.test(dmarc[0])) say('WARN', 'DMARC: no rua, so no reports arrive');
    if (/;\s*pct=/i.test(dmarc[0])) say('WARN', 'DMARC: pct was removed in RFC 9989');
  }

  for (const s of selectors.length ? selectors : ['default']) {
    const rec = (await txt(`${s}._domainkey.${domain}`)).find((r) => /(^|;)\s*p=/.test(r));
    const key = rec?.match(/(?:^|;)\s*p=([^;]*)/)?.[1].replace(/\s+/g, '');
    if (rec === undefined && !selectors.length) say('WARN', `DKIM: no selector given and cPanel's usual "${s}" has no key`);
    else if (rec === undefined) say('ERROR', `DKIM: no key for selector "${s}"`);
    else if (!key) say('ERROR', `DKIM: selector "${s}" is revoked (empty p=)`);
    else say('OK', `DKIM: selector "${s}", ${Buffer.from(key, 'base64').length} byte public key (about 294 for RSA 2048, 162 for RSA 1024)`);
  }
} catch (e) {
  say('ERROR', `DNS query failed: ${e.code ?? e.message}`);
}
process.exit(errors ? 1 : 0);
