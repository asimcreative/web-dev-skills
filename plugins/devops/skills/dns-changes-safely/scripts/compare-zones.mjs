#!/usr/bin/env node
// Compares DNS answers between two servers before a name server change. Read-only.
// Node 20+, no dependencies.
// Usage: node compare-zones.mjs example.com OLD_SERVER NEW_SERVER [name ...]
//   OLD_SERVER, NEW_SERVER: host name or IP address of an authoritative name server
//   name: extra names to check, relative to the domain ("shop", "s1._domainkey")
// Exit code: 0 same answers, 1 differences or failed queries, 2 usage.
import { Resolver, lookup } from 'node:dns/promises';
import { isIP } from 'node:net';

const [domain, oldServer, newServer, ...extra] = process.argv.slice(2);
if (!domain?.includes('.') || !oldServer || !newServer) {
  console.error('Usage: node compare-zones.mjs example.com OLD_SERVER NEW_SERVER [name ...]');
  process.exit(2);
}
const types = ['A', 'AAAA', 'CNAME', 'MX', 'TXT', 'CAA', 'SRV'];
const common = ['@', 'www', 'mail', 'ftp', 'smtp', 'imap', 'autodiscover', 'autoconfig', 'api', 'app', 'staging',
  '_dmarc', 'default._domainkey', 'google._domainkey', 'selector1._domainkey', 'selector2._domainkey'];
const names = [...new Set([...common, ...extra])].map((n) => (n === '@' ? domain : `${n}.${domain}`));

async function connect(server) {
  const address = isIP(server) ? server : (await lookup(server)).address;
  const r = new Resolver({ timeout: 4000, tries: 2 });
  r.setServers([isIP(address) === 6 ? `[${address}]` : address]);
  return r;
}
const format = (type, v) => {
  if (type === 'MX') return `${v.priority} ${v.exchange.toLowerCase()}`;
  if (type === 'TXT') return v.join('');
  if (type === 'SRV') return `${v.priority} ${v.weight} ${v.port} ${v.name.toLowerCase()}`;
  if (type === 'CAA') { const { critical, ...rest } = v; return `${critical} ${Object.entries(rest).filter(([k]) => k !== 'type').flat().join(' ')}`; }
  return String(v).toLowerCase();
};
async function ask(resolver, name, type) {
  try { return (await resolver.resolve(name, type)).map((v) => format(type, v)).sort(); }
  catch (e) {
    if (e.code === 'ENODATA' || e.code === 'ENOTFOUND') return [];
    return [`QUERY FAILED ${e.code}`];
  }
}

let resolvers;
try { resolvers = await Promise.all([connect(oldServer), connect(newServer)]); }
catch (e) { console.error(`Cannot find the address of a server: ${e.message}`); process.exit(2); }

let same = 0; let different = 0;
for (const name of names) {
  for (const type of types) {
    const [a, b] = await Promise.all(resolvers.map((r) => ask(r, name, type)));
    const failed = [...a, ...b].some((v) => v.startsWith('QUERY FAILED'));
    if (!a.length && !b.length) continue;
    if (!failed && a.join('\n') === b.join('\n')) { same++; continue; }
    different++;
    console.log(`${name} ${type}\n  old: ${a.join(' | ') || '(none)'}\n  new: ${b.join(' | ') || '(none)'}`);
  }
}
console.log(`${same} record sets are the same, ${different} differ. Only the listed names were checked: ${names.length}.`);
if (!same && !different) console.log('Nothing was found on either server. Check the domain and server names.');
process.exit(different || !same ? 1 : 0);
