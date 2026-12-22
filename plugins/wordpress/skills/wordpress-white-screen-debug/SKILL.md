---
name: wordpress-white-screen-debug
description: Finds and fixes the cause of a WordPress white screen, "There has been a critical error on this website", HTTP 500 or a site stuck in maintenance, including plugin and theme conflicts and recovery mode. Use when the site or wp-admin is blank or broken after an update, a plugin install, a PHP version change or a migration, when the recovery mode email never came, or when "Briefly unavailable for scheduled maintenance" stays. For general PHP 500 errors outside WordPress, use php-error-debugging.
license: MIT
---

# WordPress white screen debugging

Guessing is the slow path: deactivating plugins one by one on a live shop, or reinstalling core. The actual error message is almost always in a log already. Get it first, then make the smallest change that brings the site back.

## 1. Get the real error

In this order, stop at the first that gives a file and line:

1. The hosting error log, or `error_log` files in the site root and `wp-admin`.
2. The recovery mode email. WordPress sends it only when the fatal error happens on a protected screen: `wp-login.php` or wp-admin. A crash seen only on the front end sends nothing, so open `/wp-login.php` once to trigger it. It goes to the admin email (or `RECOVERY_MODE_EMAIL`), at most once a day.
3. WP-CLI, which prints the fatal error. WP-CLI 3.0 also suggests which plugin to skip:

```bash
wp option get home
wp plugin list --skip-plugins --skip-themes --fields=name,status,version,update_version
```

4. Turn on logging without showing errors to visitors:

```php
define( 'WP_DEBUG', true );
define( 'WP_DEBUG_LOG', '/home/USER/logs/wp-debug.log' );
define( 'WP_DEBUG_DISPLAY', false );
@ini_set( 'display_errors', '0' );
```

A path outside the web root keeps the log private. `WP_DEBUG_LOG` set to `true` writes to `wp-content/debug.log`, which anyone can download unless the server blocks it.

## 2. Read the error

| Message contains | Usual cause | Fix |
| --- | --- | --- |
| `Call to undefined function` or `Class "X" not found` | Plugin depends on another plugin, or an incomplete update | Install or activate the dependency, or reinstall the plugin |
| `Cannot redeclare` | Two plugins bundle the same library, or a plugin uploaded twice under different folder names | Remove the duplicate |
| `Allowed memory size of N bytes exhausted` | A loop or huge query; sometimes a real need | Find the caller in the trace. Raise `WP_MEMORY_LIMIT` only if the work is legitimate |
| `Maximum execution time` | Remote call without timeout, import on page load | Move to background, add timeouts |
| `syntax error, unexpected` | Code needs a newer PHP, or a broken edit | Check plugin's "Requires PHP" against the running version |
| `Deprecated` or `Warning` only | Not the cause of a white screen | Note them, keep looking |
| `Error establishing a database connection` | Credentials, host, or database down | See step 5 |

The path in the message names the plugin or theme (`wp-content/plugins/NAME/...`). A fatal error inside core files usually means a plugin passed bad data, or core files are incomplete. Check the trace and run `wp core verify-checksums`.

## 3. Bring the site back with the smallest change

```bash
wp plugin deactivate PLUGIN --skip-plugins
wp theme activate twentytwentyfive --skip-themes
```

Use any bundled default theme that `wp theme list --skip-themes` shows. Switching a block theme to a classic one, or back, changes menus and widgets, so prefer deactivating the plugin.

Without shell access, rename the plugin folder over SFTP or the file manager (`plugin` to `plugin.off`); WordPress skips a missing plugin at once and records the deactivation when the Plugins screen is opened. Rename the whole `plugins` folder only as a last resort: it deactivates everything, and some plugins lose settings or scheduled work when reactivated.

Recovery mode: the link in the email logs the admin in with the broken plugin paused for that session only. The site stays broken for visitors until the plugin is deactivated, updated or fixed. Use it to deactivate, then exit recovery mode.

## 4. If there is no message

- Blank page with status 200: output buffering or a theme that ends early. Compare with a default theme via WP-CLI: `wp eval 'echo wp_get_theme();'`.
- `.maintenance` file in the root after a failed update: the site shows the maintenance message. WordPress ignores it after 10 minutes, but delete it and rerun the failed update.
- Works in WP-CLI, fails on the web: different PHP version, different user permissions, OPcache holding old files (restart PHP-FPM or reset OPcache), or `.htaccess` and `.user.ini` changes.
- Only wp-admin fails: an admin-only plugin, or a fatal on `admin_init`.
- Only after login: user-specific data, or the admin bar of a plugin.

## 5. Find a conflict on a copy

Never bisect plugins on a live shop. On staging:

```bash
wp plugin list --status=active --field=name > active.txt
wp plugin deactivate --all --skip-plugins
```

Activate half the list, test, then halve the group that breaks it. Ten rounds cover a thousand plugins. Restore the exact list afterwards:

```bash
xargs -a active.txt wp plugin activate
```

For a database connection error: check `DB_HOST`, `DB_NAME`, `DB_USER`, `DB_PASSWORD` in `wp-config.php`, connect with the same values (`mysql -h HOST -u USER -p NAME`), then run `wp db check`. A crashed table shows up there.

## 6. After the fix

- Turn `WP_DEBUG` back off on live and delete any public `debug.log`.
- Record the plugin version that broke, and pin or replace it. Tell the plugin author with the error and versions.
- If an automatic update caused it, decide with the user whether that plugin keeps auto-updates, and whether a staging check is needed first.

## Report

Give the exact error message, file and line, the cause, what was changed to restore the site, what is still disabled, and the permanent fix. Deactivating plugins on a live site may stop payments, forms or bookings: name what the plugin does and get approval before disabling it, unless the site is already completely down.
