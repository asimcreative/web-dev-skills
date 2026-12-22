---
name: wordpress-migration
description: Moves a WordPress site to a new host, domain, folder or HTTPS with serialized data, JSON-encoded builder data and multisite tables intact. Use when changing hosting, moving from staging or localhost to live, switching http to https or www, when after a move images point to the old domain, Elementor or another builder shows the old URL, widgets vanished, the login redirects back to the old site, or "Error establishing a database connection" appears. For DNS steps, use dns-changes-safely.
license: MIT
---

# WordPress migration

A raw find and replace in an SQL file corrupts serialized PHP values, because each string stores its own length. Widgets, theme settings and builder pages then disappear without an error. Move the data with tools that understand it, and check the result against the old site before switching DNS.

## 1. Facts to collect

- Old and new URL exactly, including `www`, `https` and any subfolder. Write them without a trailing slash.
- Single site or multisite (`wp config get MULTISITE`), subdomains or folders.
- WordPress, PHP and database versions on both servers: `wp cli info`, `wp db query "SELECT VERSION()"`.
- Size of the database and of `wp-content/uploads`.
- Things tied to the server: cron entries, `.htaccess` or Nginx rules, `.user.ini`, object cache, email sending, SSL.
- Content that keeps changing (orders, form entries, comments). It decides how long the freeze is.

## 2. Copy

```bash
wp db export site.sql --default-character-set=utf8mb4
tar -czf wp-content.tgz wp-content --exclude='wp-content/cache' --exclude='wp-content/upgrade'
```

Copy `wp-config.php` values by hand rather than the file: new database credentials, but keep the same salts, `$table_prefix`, and on WordPress 7.2 the same `WP_SECRETS_KEY`. Without that key, every secret stored through the Secrets API is unreadable on the new server.

Import:

```bash
wp db import site.sql
wp option get siteurl
```

Errors to expect:

| Error | Cause | Fix |
| --- | --- | --- |
| `Unknown collation: 'utf8mb4_0900_ai_ci'` | Export from MySQL 8, import into MariaDB or MySQL 5.7 | Export with a compatible collation, or replace it in the file with `utf8mb4_unicode_ci` before import (text only, safe) |
| `Unknown collation: 'utf8mb4_uca1400_ai_ci'` | Export from newer MariaDB into MySQL | Same, the other way |
| `max_allowed_packet` | Large rows | Raise it for the import, or export with `--net_buffer_length` smaller |
| Database connection error | Wrong host (often `localhost` vs a socket or `127.0.0.1`) or user rights | Test with the `mysql` client using the same values |

## 3. Replace URLs correctly

Always dry-run first, and read the table counts:

```bash
wp search-replace 'https://old.example' 'https://new.example' --all-tables-with-prefix --skip-columns=guid --dry-run --report-changed-only
wp search-replace 'https://old.example' 'https://new.example' --all-tables-with-prefix --skip-columns=guid --report-changed-only
```

- `--all-tables-with-prefix` includes plugin tables. Without it, only core tables change.
- Skip `guid`: it identifies posts in feeds, it is not a link.
- Replace each variant that exists: `http://old`, `https://old`, `//old`, `www.` forms. Search for each first with `--dry-run`.
- JSON with escaped slashes (`https:\/\/old.example`, used by Elementor and other builders): WP-CLI 3.0 replaces it in the same run. WP-CLI 2.x does not; run a second replace with the escaped strings, and check with a dry run that the count is no longer zero.
- WP-CLI 3.0 unserializes only plain objects. It warns "Skipping an uninitialized class" for data saved as objects of a plugin class, and leaves those values unchanged. List them and fix them with the plugin's own tool or by hand.
- URL-encoded copies (`https%3A%2F%2Fold.example`) are not matched. Search for them separately; they are often in share links and can stay.
- Never run a replace on the database of the **old** site by mistake: check `wp option get home` first.

For a subfolder move, replace the server path too if it appears in the database:

```bash
wp db search '/home/olduser/public_html' --all-tables --stats
```

Builders cache generated files. After the replace:

```bash
wp elementor flush-css
wp rewrite flush
wp cache flush
```

Use the equivalent for other builders and caching plugins, and clear the CDN.

## 4. Multisite

The network URL is also in `wp_site`, `wp_blogs`, `wp_sitemeta` and the constants `DOMAIN_CURRENT_SITE` and `PATH_CURRENT_SITE` in `wp-config.php`. Run the replace with `--network`, update the `domain` and `path` columns of `wp_blogs` and `wp_site` for each site, then visit each site's dashboard. A redirect loop to the old domain or "Error establishing a database connection" on a network usually means these do not match.

## 5. Test before DNS

Point the domain to the new server only on your own computer (hosts file) and check:

- Home, a post, a page built with the builder, search, a form submission, login and logout.
- Images in the media library and on pages, file permissions for uploads (upload a test image).
- Mixed content warnings in the browser console after HTTPS changes.
- `wp db search 'old.example' --all-tables-with-prefix --stats` shows only what you chose to keep.
- Cron runs and email sends from the new server.

## 6. Switch

1. Lower DNS TTL a day ahead.
2. Freeze content on the old site (maintenance mode, or disable checkout and forms), then do a final database sync if content changed since the copy.
3. Switch DNS, issue SSL on the new server, add redirects from any old domain with the full path kept (301).
4. Disable cron and outgoing email on the old server, so it does not send duplicate reminders or orders, and keep it for a week.
5. In Search Console, add the new property and use the change of address tool for a domain change.

## Report

Give the old and new URLs, what was replaced with the counts per table, anything left on purpose, test results, the DNS switch time, and where the old copy and backups are. The final content freeze, DNS switch and turning off the old site need the user's approval and a planned time.
