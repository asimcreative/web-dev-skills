---
name: cpanel-email-dns
description: Sets up and repairs mail for a domain hosted on cPanel, covering mailboxes, email routing, SPF, DKIM, DMARC and reverse DNS. Use when mail goes to spam or bounces with 550 5.7.26, 550 5.7.515, "SPF check failed" or "No such user here", when moving mail to Google Workspace or Microsoft 365, or when website contact forms are not delivered. For planning the DNS change itself use dns-changes-safely.
license: MIT
---

# Email and DNS on cPanel

Mail problems on cPanel usually have one of three causes: the record was added in a zone nobody reads, a second SPF record was created, or the website sends through a path the records do not cover.

## 1. Find the real DNS and every sender

```bash
dig +short NS example.com
dig +short MX example.com
dig +short TXT example.com
dig +short TXT _dmarc.example.com
dig +short TXT default._domainkey.example.com
```

**If the name servers are not the cPanel server's, the Zone Editor and the Repair button in Email Deliverability change nothing on the internet.** Copy the suggested names and values to the real DNS provider. cPanel still shows green or red for its local copy, so judge by `dig`, not by the screen.

List everything that sends as this domain: mailboxes, the website, invoices, newsletters, help desk, CRM. Each needs SPF or DKIM, and a forgotten one breaks later when the policy becomes strict.

[scripts/check-email-dns.mjs](scripts/check-email-dns.mjs) reads all of these records and counts SPF lookups. It only makes DNS queries:

```bash
node scripts/check-email-dns.mjs example.com default google
```

## 2. What receivers require

| Sender | Gmail | Outlook.com consumer mail |
| --- | --- | --- |
| Everyone | SPF or DKIM, matching forward and reverse DNS, TLS, spam rate below 0.3% | SPF, DKIM and DMARC recommended |
| About 5,000 or more a day | SPF and DKIM and DMARC (at least `p=none`), From aligned, one-click unsubscribe on marketing mail | SPF and DKIM and DMARC, aligned |

Failures show as `5.7.26` at Gmail and `550 5.7.515` at Outlook.com. Set up all three for every domain, whatever its volume. These rules change, so confirm the current sender guidelines before quoting them to a client.

## 3. The records

**SPF: one TXT record on the name, never two.** Two records are a permanent error, the same as a broken one. Merge new services into the existing record:

```text
v=spf1 ip4:203.0.113.10 include:_spf.google.com ~all
```

- At most 10 terms may cost a DNS lookup, counted through nested includes: `include`, `a`, `mx`, `ptr`, `exists`, `redirect`. `ip4` and `ip6` are free. Over 10 is a permanent error and SPF fails for all mail.
- Remove includes for services no longer used before trying anything clever. Flattening an include into addresses breaks silently when the provider changes them.
- SPF checks the envelope sender, not the visible From. A newsletter service using its own bounce domain passes SPF without helping your DMARC. It needs its own DKIM setup.

**DKIM.** cPanel publishes selector `default`. Outside providers use their own selectors, and several can exist side by side. Use 2048-bit keys. A long key is split into quoted parts of at most 255 characters inside one TXT record; two separate records break it. Some DNS panels add the domain to the name, giving `default._domainkey.example.com.example.com`.

**DMARC.** Passes when SPF or DKIM passes and its domain aligns with the visible From. Go in steps:

1. `v=DMARC1; p=none; rua=mailto:dmarc@example.com` for a few weeks, and read the reports.
2. Fix each legitimate source that fails, then `p=quarantine`.
3. `p=reject` when every real source passes with DKIM. Forwarding breaks SPF, so SPF alone is not enough here.

The current standard, RFC 9989 (May 2026), dropped `pct`. Do not plan a rollout around percentages; `t=y` marks a policy as being tested. If reports go to another domain, that domain must publish `example.com._report._dmarc.<their domain>` with `v=DMARC1`, or many receivers send nothing.

**Reverse DNS.** The PTR belongs to whoever owns the IP address, so only the host can set it. It must name a host that resolves back to the same address. No record in the domain's zone fixes this.

## 4. Email routing in cPanel

Set this whenever mail is hosted elsewhere, and check it after every move:

| MX points to | Email Routing |
| --- | --- |
| This cPanel server | Local Mail Exchanger |
| Google, Microsoft or another host | Remote Mail Exchanger |

With the wrong value, mail from outside arrives correctly but mail **sent from this server** to the same domain is delivered locally or rejected with "No such user here". The typical report is "contact form mails never reach us, everything else works". The old server after a migration needs Remote too.

## 5. Mail sent by the website

- Send through authenticated SMTP with a real mailbox or a mail service. PHP `mail()` uses an envelope sender such as `user@server.host.com`, which cannot align.
- From must be an address on your own domain. Put the visitor's address in `Reply-To`. A form that sends "from" a visitor's Gmail address fails DMARC by design.
- Shared hosts limit messages per hour, and a shared IP carries its neighbours' reputation. Send newsletters and order mail in volume through a mail service.
- A sudden queue of thousands means a leaked mailbox password or an abused form. Change the password and stop the script before asking for delisting.

## 6. Moving mail to another provider

1. Create every mailbox and alias at the new provider first. List forwarders and catch-all rules in cPanel; people forget them.
2. Lower the MX TTL a day ahead.
3. Add the provider's DKIM and add its include to the existing SPF.
4. Change MX, and remove the old MX hosts. A leftover one at a higher number still receives mail.
5. Set routing to Remote. Copy old mail by IMAP, then copy again after the TTL has passed.
6. Keep the old mailboxes for a few weeks. Remove the old server from SPF only when the website no longer sends from it.

## 7. Prove it

Send one real message from each source to a Gmail and an Outlook.com address, open the original and read `Authentication-Results`. You need `spf=pass`, `dkim=pass` and `dmarc=pass`, with `header.d` or `smtp.mailfrom` on your domain. Test receiving from outside, and from the website to a mailbox on its own domain.

A correct setup does not guarantee the inbox. If everything passes and mail still goes to spam, look at content, list quality and IP reputation.

## Report

Show the records before and after, where they were changed, the sources found and which pass, the DMARC stage and the date to review it, and what only the host can fix. Get approval before changing MX, deleting mailboxes or publishing `p=quarantine` or `p=reject`: each can lose mail.
