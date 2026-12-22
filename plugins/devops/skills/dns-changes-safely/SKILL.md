---
name: dns-changes-safely
description: Plans and carries out DNS changes such as moving a site to a new IP address, changing name servers or DNS provider, or editing MX, CNAME, CAA and DNSSEC records, with low TTLs, a copied zone and a rollback. Use for "DNS propagation", a site or email that broke after a DNS change, SERVFAIL after moving name servers, or a CNAME at the root domain. For mail records in cPanel use cpanel-email-dns.
license: MIT
---

# DNS changes without outages

There is no propagation. There are caches, each holding the old answer until its TTL ends. Plan around the TTLs that were active **before** the change, and the outage window becomes something you choose.

## 1. Learn who answers today

```bash
D=example.com
whois "$D" | grep -iE 'registrar:|name server|dnssec|status'
dig +short NS "$D"
dig NS "$D" @"$(dig +short NS "${D#*.}" | head -n 1)" +norecurse | grep -A5 AUTHORITY
dig +norecurse "$D" A @"$(dig +short NS "$D" | head -n 1)"
dig DS "$D" +short
```

- The registrar decides which name servers count. A zone edited at the host while the registrar points elsewhere changes nothing. Compare the delegation at the parent with the NS records inside the zone.
- Query the authoritative server directly (`@ns1...`, `+norecurse`) to see what is published. A public resolver shows only its cache.
- Record the TTL of every record you will touch, and the NS TTL at the parent. For `.com` that is often two days, and you cannot lower it.
- `DS` present means DNSSEC is on. It changes the plan in step 5.
- Find the people with registrar access and two-factor codes now, not during the change.

## 2. Export the whole zone first

Most broken moves lose a record nobody listed: a verification TXT, a DKIM key, an SPF include, an SRV record for Microsoft 365, a subdomain on another server. A DNS host cannot list its zone to outsiders, so export it from the provider's panel. Then add the new zone at the new provider **before** switching, and compare both with [scripts/compare-zones.mjs](scripts/compare-zones.mjs):

```bash
node scripts/compare-zones.mjs example.com ns1.old-dns.net ns1.new-dns.net shop s1._domainkey
```

It asks both servers the same questions for common names and the extra names you give. Names it does not know about must come from the export. Every difference must be explained before the switch.

## 3. Lower TTLs in advance

| Change | Lower first | How long before |
| --- | --- | --- |
| New IP address for a site | A and AAAA to 300 | At least the old TTL |
| Mail moves | MX to 300 | At least the old MX TTL |
| Name server change | Record TTLs in both zones; the NS TTL at the parent cannot be changed | Plan for the parent's NS TTL |
| A record that does not exist yet | Negative caching: the last number of the SOA record | Look before creating it |

If a record had a TTL of 86400, lowering it to 300 helps only after 86400 seconds have passed. Put that wait in the plan. Raise the values again a few days after the change, since very low TTLs make every outage at the DNS provider visible.

A name that was queried before it existed is cached as "does not exist" for the SOA minimum. That is why a new subdomain "works for some people".

## 4. Change records

- **Change A and AAAA together.** A forgotten AAAA sends IPv6 users to the old server, and it looks like a random failure for some networks.
- **A CNAME cannot stand beside other records** of the same name, and so it cannot be at the root of the domain, where SOA, NS and MX live. Use the provider's flattening or ALIAS feature, or A records.
- **MX points to a name, never an IP address or a CNAME.** With a proxying CDN, the mail host name must not be proxied.
- **A trailing dot** matters in zone files: `mail.example.com` without it becomes `mail.example.com.example.com`. Panels differ, so check the result with `dig`.
- **TXT records** for SPF and DMARC: one record per purpose and name. Adding a second SPF record breaks both.
- **CAA:** issuing fails at once for a CA that is not listed, including the one cPanel or the CDN uses. Add CAA only after checking which CAs issue for this domain today.
- Remove old records at the end, not at the start. An old IP address still answering is your rollback.

## 5. Changing name servers or DNS provider

1. Build the full zone at the new provider and compare it (step 2). Bring over DNSSEC keys or switch off DNSSEC first.
2. **DNSSEC.** If the parent has a DS record and the new provider signs with other keys, validating resolvers return SERVFAIL for the whole domain. The simple safe order: remove the DS at the registrar, wait for the DS TTL at the parent, change name servers, then enable DNSSEC at the new provider and add its DS. Providers that support a multi-signer move can avoid the unsigned period; follow their guide.
3. Change name servers at the registrar. Keep the old zone running and unchanged during the parent's NS TTL plus a margin. Resolvers keep asking it until their cached delegation ends.
4. Edits during this time must be made in both zones.
5. Delete the old zone only after a week of no queries (if the old provider shows that) or two NS TTLs at the least.

Glue records are needed only when the name servers are inside the domain itself, such as `ns1.example.com`.

## 6. Watch the change

```bash
for r in 1.1.1.1 8.8.8.8 9.9.9.9 208.67.222.222; do printf '%-16s %s\n' "$r" "$(dig +short A example.com @"$r" | tr '\n' ' ')"; done
dig +norecurse example.com A @ns1.new-dns.net
curl -sI --resolve example.com:443:203.0.113.20 https://example.com/ | head -n 1
```

A different answer on one resolver for the length of the old TTL is normal. After that it means the wrong zone, a resolver that ignores TTLs, or a forgotten record.

Some offices and phone networks keep answers longer than the TTL. Keep the old server answering, or redirecting to the new one, for a few days. Do not keep both writable.

**Local cache on the user's machine**: `ipconfig /flushdns` on Windows, `sudo resolvectl flush-caches` on Ubuntu. Browsers keep their own cache too.

## 7. Rollback

Write the old values down before changing anything. Rolling back a record takes as long as its new TTL, which is why it was lowered. Rolling back name servers takes up to the parent's NS TTL. That is the main reason to keep the old zone correct.

## Report

Give the records changed with old and new values and TTLs, the time of the change in UTC, the results from authoritative servers and public resolvers, the DNSSEC state, the old values for rollback, and the date to raise TTLs and remove old records. Changes at the registrar, name server or DNSSEC changes, and changes to MX or CAA need the user's approval.
