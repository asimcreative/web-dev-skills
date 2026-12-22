---
name: wordpress-hacked-site-recovery
description: Contains, cleans and closes the entry point of a compromised WordPress site the user owns or manages. Use when the site redirects visitors to spam or scam pages, Google shows "This site may be hacked" or a red warning, unknown admin users or files appear, the host suspends the account for malware, Japanese or pharma spam pages get indexed, or files come back after deleting them. For general hardening of a clean site, use wordpress-hardening-checklist.
license: MIT
---

# WordPress hacked site recovery

Deleting the files a scanner flags usually brings the infection back within days. A clean result needs four parts in order: contain, preserve evidence, rebuild from known-good sources, and close the way in.

## 1. Contain without destroying evidence

- Take a full copy of files and database **as they are** and store it off the server. It is evidence and the only way to answer "what did they get".
- Put the site in maintenance mode at the server or CDN level, or block public traffic, if it is serving malware or redirects.
- Change the hosting panel, SFTP/SSH, database and email passwords from a clean computer. If the attacker has the panel, nothing else matters.
- Ask the host for access logs covering at least the last 30 days. They rotate.

Do not restore an old backup first and investigate later: you lose the evidence and probably restore the hole.

## 2. Find what was changed

```bash
wp core verify-checksums --include-root
wp plugin verify-checksums --all
wp plugin list --fields=name,status,version,update_version
wp theme list --fields=name,status,version
wp user list --role=administrator --fields=ID,user_login,user_email,user_registered
find . -name '*.php' -newer wp-config.php -not -path './wp-content/cache/*' | head -100
find wp-content/uploads -type f \( -name '*.php*' -o -name '*.phtml' -o -name '.htaccess' \)
ls -la wp-content/mu-plugins wp-content/*.php .user.ini php.ini .htaccess 2>/dev/null
```

`verify-checksums` only covers core and plugins from WordPress.org. Premium plugins and themes must be compared with a fresh download from the vendor. Modification times can be faked; treat `-newer` as a lead, not proof.

Places that survive a "clean":

| Place | What to look for |
| --- | --- |
| `wp-content/mu-plugins`, drop-ins (`db.php`, `object-cache.php`, `advanced-cache.php`) | Files the user did not install. They load before plugins and do not appear in the plugin list |
| `.user.ini`, `php.ini`, `.htaccess` in any folder | `auto_prepend_file`, rewrite rules to other domains, `php_value` |
| `wp-config.php` | `include` lines, code above `<?php` or after the require |
| `{prefix}options` | `siteurl`, `home`, `active_plugins`, widget text, injected `<script>` in theme options |
| `{prefix}posts` | `<script`, `<iframe`, `eval(`, hidden links, unknown pages |
| `{prefix}users` and `usermeta` | Extra admins, admins with an odd `{prefix}capabilities` value, application passwords |
| Cron | `wp cron event list` hooks with unknown names |
| Server | Crontab of the site user, other sites in the same account |

```bash
wp db query "SELECT ID, post_type, post_status, post_title FROM $(wp db prefix)posts WHERE post_content REGEXP '<script|<iframe|eval\\(|base64_decode' LIMIT 50"
wp db query "SELECT user_id, meta_value FROM $(wp db prefix)usermeta WHERE meta_key = '$(wp db prefix)capabilities' AND meta_value LIKE '%administrator%'"
```

## 3. Find the entry point

Search the access logs around the time of the first changed file. Common ways in: a known vulnerable plugin version (check each plugin against a vulnerability database), a nulled or pirated theme or plugin, a reused or leaked admin password, an old site in another folder of the same account, file permissions writable by other accounts, and stolen session cookies.

Write down the entry point with its evidence. If it cannot be found, say so plainly and treat every credential as exposed.

## 4. Rebuild from clean sources

1. Replace WordPress core: `wp core download --force --skip-content --version=$(wp core version)`.
2. Delete and reinstall every plugin and theme from the official source. Remove anything inactive, nulled or abandoned.
3. Keep only `wp-content/uploads` (after removing every PHP file and unknown `.htaccess` in it) and a reviewed `wp-config.php`.
4. Clean the database rows found in step 2.
5. Reset all users' passwords, delete unknown users after moving their content, and delete all application passwords:

```bash
wp user list --field=ID | xargs -I{} wp user application-password list {} --fields=uuid,name,created --format=csv
wp user list --field=ID | xargs -I{} wp user application-password delete {} --all
wp config shuffle-salts
wp user list --field=ID | xargs -n 1 wp user session destroy --all
```

New salts log everyone out. Do not regenerate `WP_SECRETS_KEY` (WordPress 7.2) the same way: secrets stored with the old key become unreadable. Rotate the stored secrets themselves (API keys at each provider) instead, then save the new values.

6. Rotate every API key and SMTP password that was in `wp-config.php`, options or plugin settings.

## 5. Close and watch

- Update everything, apply wordpress-hardening-checklist, and set correct file ownership so PHP cannot write outside `wp-content/uploads` and the cache.
- Run the checks in step 2 again daily for two weeks. Reinfection within days means a missed backdoor or the entry point is still open.
- In Google Search Console, check Security issues, remove spam URLs, and request a review only after the site is clean. Submit a sitemap so real pages are recrawled.

## Report

Write a short incident report: timeline, entry point and evidence (or "not found"), what was changed, what was cleaned or replaced, what data may have been exposed (users, orders, personal data), credentials rotated, and what to watch. If personal data may have been accessed, tell the owner that legal notice duties may apply. Deleting users, restoring backups, notifying customers and requesting a search engine review need the owner's approval.
