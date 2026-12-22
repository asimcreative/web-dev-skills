---
name: wordpress-hardening-checklist
description: Applies sensible WordPress security hardening without locking out owners, editors, apps or integrations. Use when asked to "secure" a site, after cleaning a hack, before handover or launch, when a security plugin or scan lists warnings, or when deciding about XML-RPC, REST users, file editing, login limits, two-factor and security headers. For cleaning an infected site, use wordpress-hacked-site-recovery.
license: MIT
---

# WordPress hardening checklist

Hardening lists often break things the owner relies on: the mobile app, Jetpack, a payment callback, the editor's own login. Learn what the site uses first, then apply each measure with a test and a way back.

## 1. Inventory before changing anything

- Who logs in, from where, how (password, single sign-on, app).
- What calls the site: payment and courier webhooks, the WordPress mobile app or Jetpack (XML-RPC), apps using application passwords, uptime monitors, a headless front end (REST).
- Hosting: who controls the server, firewall or CDN in front, whether WP-CLI and SSH exist.
- Backups: where they are, and whether a restore was ever tested. Do this before anything else.

## 2. Accounts first, they matter most

```bash
wp user list --role=administrator --fields=ID,user_login,user_email,user_registered
wp user list --fields=ID,user_login,roles --format=csv | grep -v subscriber
wp option get users_can_register && wp option get default_role
```

- One administrator per real person, no shared logins. Demote people who only edit content.
- `users_can_register` on with `default_role` above subscriber is a critical finding.
- Two-factor for every administrator and shop manager, using a maintained plugin. Store recovery codes with the owner.
- Passwords are hashed with bcrypt since WordPress 6.8; old hashes upgrade at the next login. Nothing to do unless a plugin replaced `wp_hash_password()`.
- Limit login attempts at the server, CDN or with a plugin. WordPress core has no limit.

## 3. Updates and code

- Core minor updates automatic. Plugins: automatic for well-maintained ones, or a weekly routine with a staging check.
- Remove inactive plugins and themes; they are still reachable and still exploitable. Keep one default theme for recovery.
- No nulled or pirated code. Replace any found.

## 4. wp-config.php

```php
define( 'DISALLOW_FILE_EDIT', true );
define( 'FORCE_SSL_ADMIN', true );
define( 'WP_DEBUG_DISPLAY', false );
```

`DISALLOW_FILE_EDIT` removes the theme and plugin editors. `DISALLOW_FILE_MODS` also blocks installs and **all automatic updates**, so use it only when deploys come from Git or CI. Set `WP_ENVIRONMENT_TYPE` to `production` on live; from 7.2, `local` turns `WP_DEBUG` on by default.

Make sure the salts are real random values, and on WordPress 7.2 that `WP_SECRETS_KEY` is set (Site Health reports it). Never change that key without the documented rotation, or stored secrets stop decrypting.

## 5. Measures with trade-offs

| Measure | Breaks | Decide |
| --- | --- | --- |
| Disable XML-RPC | Jetpack, the WordPress mobile app, some old publishing tools | Off if none are used; otherwise rate limit `xmlrpc.php` |
| Hide `/wp/v2/users` from visitors | Headless front ends that list authors | Usually yes; usernames help password guessing |
| Block `?author=N` | Nothing visible | Yes |
| Disable application passwords | REST integrations and apps using them | Only if none are listed under users |
| Rename the login URL | Some caching, some plugins, users' bookmarks | Optional. It cuts noise, not risk |
| Block PHP in `uploads` | Rare plugins that run code there (a bug anyway) | Yes, at the server level |
| Security headers | Embeds, iframes, third-party scripts | `nosniff`, `Referrer-Policy`, `X-Frame-Options: SAMEORIGIN` are safe. Roll out a CSP in report-only mode first |

Application passwords only work over HTTPS (or with environment type `local`); from 7.2 WordPress emails the user when one is created.

For uploads on Nginx:

```text
location ~* /wp-content/uploads/.*\.(php|phtml|phar)$ { deny all; }
```

On Apache put `<FilesMatch "\.(php|phtml|phar)$"> Require all denied </FilesMatch>` in `wp-content/uploads/.htaccess`.

## 6. Files and server

- Files owned by the site user, directories 755, files 644, `wp-config.php` 640 or 600. Never 777.
- PHP writes only to `wp-content/uploads`, cache folders, and where the update method needs it.
- Supported PHP version, `display_errors` off, `expose_php` off.
- Database user has rights to its own database only.
- Off-site backups the site itself cannot delete, and a restore test.

## 7. Verify without locking anyone out

Keep a second admin session or SSH open while changing login rules. After each change:

```bash
curl -s -o /dev/null -w "%{http_code}\n" https://example.com/xmlrpc.php
curl -s https://example.com/wp-json/wp/v2/users | head -c 200
curl -sI https://example.com/ | grep -iE 'x-frame|x-content|referrer|strict-transport'
curl -s -o /dev/null -w "%{http_code}\n" https://example.com/wp-content/uploads/test.php
```

Then test the real flows: login with 2FA, password reset email, editor saving a post, checkout with the live gateway's test mode, every webhook from step 1. Add HSTS last, with a short max-age, because it cannot be undone quickly in visitors' browsers.

## Report

Give a checklist with status per item (done, skipped with reason, needs owner), what each change might affect, and how to revert it. Name the one or two remaining biggest risks. Changing live login rules, removing users, and enabling HSTS need the owner's approval, and someone with access must be available while they go live.
