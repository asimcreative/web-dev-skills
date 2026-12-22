---
name: cpanel-account-migration
description: Moves a cPanel account or a single site to another server or host with little downtime and no lost orders or email. Use when changing hosting, moving from shared hosting to a VPS, using the WHM Transfer Tool, a cpmove or full backup file, or rsync and mysqldump without root, and when a site breaks after a move. For DNS details alone use dns-changes-safely.
license: MIT
---

# cPanel account migration

Copying files is the easy half. Data is lost in the hours when some visitors reach the old server and some the new one, and when mail or DNS settings that lived only on the old server disappear with it.

## 1. Choose the method

| Access | Method |
| --- | --- |
| Root on both WHM servers | Transfer Tool. Live Transfer proxies web and mail from the old server during the change |
| Root only on the new one | Full Backup from the old cPanel, restored in WHM |
| No root on either | Ask the new host to restore a Full Backup, or copy files, databases and mail by hand |
| New server is not cPanel | By hand only |

- A user cannot restore a Full Backup from inside cPanel. Only WHM can. Do not plan on it without the new host's agreement.
- Live Transfer suspends the account on the source and changes its DNS. If Update DNS Zone is disabled, it creates no zone and no mail routing on the target.
- If a database with the same name exists on the target, the Transfer Tool renames the incoming one, and the site's config then points to the wrong name.

## 2. Inventory before touching anything

Write down, from the old account:

- Domains, subdomains, aliases and every document root.
- PHP version, extensions and PHP settings per domain (`memory_limit`, `upload_max_filesize`).
- `crontab -l`, saved to a file.
- Databases, users, and the server version: `SELECT VERSION();`.
- Mailboxes, forwarders, autoresponders, filters, routing, and who hosts mail.
- **The full DNS zone**, from whichever provider is authoritative. Export it. Records for verification, DKIM, CRM and subdomains on other servers are the ones that go missing.
- Who controls the registrar, and whether DNSSEC is on.
- Outside systems that know the old IP address: payment gateways, bank or API allowlists, remote MySQL, office firewalls. Changes there can take days, so start now.
- Total size and largest folders. Clean up first with the owner's approval.

Lower the TTL of A, AAAA and MX to 300 at least one old-TTL period before the switch.

## 3. Copy while the old site stays live

Run these on the new server, pulling from the old one:

```bash
rsync -aH --info=stats2 --exclude='.trash/' --exclude='error_log' olduser@old.example.net:public_html/ ~/public_html/
ssh olduser@old.example.net 'mysqldump --single-transaction --quick --routines --triggers --no-tablespaces olduser_shop | gzip -c' > ~/shop.sql.gz
gzip -t ~/shop.sql.gz && zcat ~/shop.sql.gz | tail -n 1
```

The last line of a complete dump starts with `-- Dump completed`. `gzip -t` alone does not notice a dump that failed half way. Keep the database password in `~/.my.cnf` on the old account, not on the command line.

- **Trailing slash on the rsync source** matters. Without it you get `public_html/public_html`.
- **`DEFINER` errors on import** (`SUPER` or `SET_USER_ID` privilege) come from views, triggers and routines owned by the old user. Recreate them under the new user; do not ignore the error, or the trigger is simply missing.
- **Unknown collation** `utf8mb4_0900_ai_ci` means MySQL 8 to MariaDB. `utf8mb4_uca1400_ai_ci` means the opposite. Choose a collation both have, and test sorting and unique keys.
- **Mail.** With cPanel on both sides, create the mailboxes first, then copy with an IMAP sync tool. It keeps folders and flags and can run again.
- **Absolute paths** change when the username changes. Search `.env`, `wp-config.php`, `.htaccess`, `.user.ini`, cron lines and serialized plugin options for `/home/olduser`.
- Leave all cron jobs on the new server **disabled** until the switch. Two servers sending the same reminder mails or renewing subscriptions is a real incident.

## 4. Test before DNS

```bash
curl -sI --resolve example.com:443:203.0.113.20 https://example.com/
curl -s --resolve example.com:443:203.0.113.20 https://example.com/ | head -n 20
```

Use a hosts file entry to browse the site. Check login, search, a file upload, one test order in the gateway's test mode, admin, and outgoing mail. Compare row counts of the main tables on both sides.

**Certificate.** Automatic certificates need the domain to resolve to the new server, or DNS validation. To avoid a warning at the switch, install a copy of the current certificate and key from the old server, and let the new one be issued afterwards.

## 5. The switch

Choose the quietest hour and write the plan with times. Then:

1. Put the old site in maintenance mode, or make checkout and forms read-only. This is the only sure way to lose no orders.
2. Stop cron and workers on the old server.
3. Take the final database dump, and run `rsync` again. Add `--delete` only after a dry run (`-n`), and never for folders that already hold new files.
4. Import, compare counts and the latest order ID, and clear caches.
5. Change A and AAAA. Forgetting AAAA sends IPv6 visitors to the old server for months.
6. Change MX only if mail moves. When the website moves and mail does not, keep MX and set Email Routing on the new server to Remote.
7. Enable cron on the new server. Take it out of maintenance.
8. On the old server, set Email Routing to Remote if mail moved. Otherwise it keeps delivering local mail to itself.

Some resolvers keep the old answer past the TTL, so leave the old site in maintenance, or proxy it to the new address. Never leave both writable.

**Rollback.** Until the first order on the new server, rollback is one DNS change. After that, going back loses data. Agree on that moment before starting.

## 6. After the switch

- Watch error logs and the old access log. Continued real traffic there shows a missed record, a hard-coded address or an outside service.
- Confirm certificate issue, SPF with the new IP address, DKIM (a new server means a new key unless it was copied), DMARC results and reverse DNS.
- Run the IMAP sync once more after two days.
- Check that backups run on the new server, and restore one file as a test.
- Keep the old account for at least two weeks, with its own backup, before cancelling. Do not cancel an account that also holds the domain registration or the DNS zone.

## Report

Give the method, the timeline with real downtime, the checks passed with row counts, records changed (old and new values), outside parties told, what remains, and the date the old account can be closed. The maintenance window, the DNS switch and closing the old account each need the user's approval.
