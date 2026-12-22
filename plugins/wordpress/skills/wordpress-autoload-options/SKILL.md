---
name: wordpress-autoload-options
description: Finds and safely reduces oversized autoloaded options in the WordPress options table. Use when Site Health says "Autoloaded options could affect performance", when every page including wp-admin is slow, when Redis or Memcached rejects the alloptions item, when wp_options is huge, or after removing plugins that left data behind. Covers the autoload values on, off, auto, auto-on and auto-off. For revisions, transients rows and orphans, use wordpress-database-cleanup.
license: MIT
---

# WordPress autoloaded options

All autoloaded options are read in one query and kept in memory on every request, cached or not, logged in or not. Removing the wrong one breaks a plugin; turning off autoload on the wrong one adds a query to every page.

## 1. Facts to collect

```bash
wp option list --autoload=on --format=total_bytes
wp option list --autoload=on --format=count
wp cache type
wp db query "SELECT option_name, LENGTH(option_value) AS bytes, autoload FROM $(wp db prefix)options WHERE autoload IN ('yes','on','auto-on','auto') ORDER BY bytes DESC LIMIT 25"
```

`wp option list --orderby` sorts by value, not by size, so rank with SQL as above.

Site Health warns above 800 KB in total. There is no exact safe number, but under a few hundred KB is normal and several MB is a clear problem. With Memcached, the whole set is one item and fails above its item size limit (1 MB by default), so the set cannot be stored there and is read from the database again on every request.

## 2. Know the autoload values

| Value | Meaning | Loaded on every request |
| --- | --- | --- |
| `yes`, `on` | Explicitly on | Yes |
| `no`, `off` | Explicitly off | No |
| `auto` | No choice given, WordPress decides | Yes |
| `auto-on` | WordPress decided yes | Yes |
| `auto-off` | WordPress decided no, because the value was over 150,000 bytes when saved | No |

`yes` and `no` come from versions before 6.6. Always match all four "loaded" values in SQL, as above. A query for `autoload = 'yes'` misses most of them on current sites.

## 3. Identify the owner of each large option

For each of the top 25:

```bash
wp option get NAME --format=json | head -c 600
grep -rn "NAME" wp-content/plugins wp-content/themes wp-content/mu-plugins --include=*.php -l
wp plugin list --fields=name,status
```

Classify:

| Finding | Action |
| --- | --- |
| Belongs to a deleted plugin or theme | Export, then delete |
| Belongs to an inactive plugin | Ask: will it come back? If not, uninstall it properly |
| Active plugin, used on every page (main settings) | Leave on |
| Active plugin, logs, caches, reports, import state | Turn autoload off, then tell the plugin author |
| `_transient_*` with autoload on | A transient set without expiry. Delete it; fix the code that sets it |
| `cron` very large | Thousands of events. Fix the scheduler, see wordpress-cron-jobs |
| `rewrite_rules` very large | Too many post types or rules. `wp rewrite flush` once, then find the generator |
| Name not found anywhere | Option name built dynamically. Search for the prefix |

Never delete core options (`siteurl`, `home`, `active_plugins`, `cron`, `{prefix}user_roles`, `rewrite_rules`, `sidebars_widgets`, `widget_*`, `theme_mods_*`).

## 4. Change safely

Export first:

```bash
wp db export before-autoload-$(date +%F).sql --tables=$(wp db prefix)options
wp option list --autoload=on --fields=option_name,autoload --format=csv > autoload-before.csv
```

Then:

```bash
wp option set-autoload acme_import_log off
wp option delete old_plugin_settings
```

In code (WordPress 6.4+), and as the lasting fix in your own plugin:

```php
update_option( 'acme_import_log', $log, false );
wp_set_options_autoload( array( 'acme_report_cache', 'acme_import_log' ), false );
```

Turning autoload off does not stop the plugin from reading the option; it just reads it with its own query when needed. If the plugin reads it on every page anyway, you gain little. Check with Query Monitor that no new query per page appears.

After changes, refresh the cached copy if a persistent cache is in use:

```bash
wp cache delete alloptions options
```

## 5. Prevent regrowth

- For your own code: give every large or rarely used option `false` for autoload, and store logs and growing lists in a custom table, not in an option.
- Set an expiry on every transient.
- Re-run the total size monthly, or add it to monitoring.

## Report

Give total autoload size and count before and after, the list of changed or deleted options with the reason and owner of each, the backup file name, and the measured change in server time on an uncached page. Deleting options on a live site needs the user's approval; turning autoload off is reversible, deleting is not without the backup.
