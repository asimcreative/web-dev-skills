---
name: wordpress-database-cleanup
description: Removes WordPress database bloat safely, including revisions, trash, spam, expired transients, orphaned meta, old plugin tables and scheduler logs, with a backup and counts before and after. Use when wp_posts, wp_postmeta or wp_options is huge, backups or migrations are too large, a host warns about database size, or the user asks to "optimize the database". For autoloaded options, use wordpress-autoload-options.
license: MIT
---

# WordPress database cleanup

Cleanup plugins delete in bulk with one click and no record. The risks are deleting data a plugin still needs (meta that looks orphaned, a table of an inactive plugin) and locking a busy table for minutes. Count first, keep what you delete, and go table by table.

## 1. Measure

```bash
wp db size --tables --orderby=size --order=desc --human-readable | head -20
wp post list --post_type=any --post_status=any --format=count
wp db query "SELECT post_type, post_status, COUNT(*) AS n FROM $(wp db prefix)posts GROUP BY post_type, post_status ORDER BY n DESC LIMIT 20"
wp db query "SELECT meta_key, COUNT(*) AS n, ROUND(SUM(LENGTH(meta_value))/1048576,1) AS mb FROM $(wp db prefix)postmeta GROUP BY meta_key ORDER BY mb DESC LIMIT 20"
```

Look at the largest tables first. Cleaning 2,000 revisions from a database where an Action Scheduler log holds 2 GB changes nothing.

## 2. Back up and agree the list

```bash
wp db export before-cleanup-$(date +%F).sql
```

Confirm the export file is complete (size, last line). Show the user a table of each category, its count and size, and what is proposed. Get approval for each category on a live site.

## 3. Safe categories

**Revisions.** Keep recent ones; editors use them.

```bash
wp post revision prune --latest=5 --yes          # WP-CLI 3.0 and later
```

On WP-CLI 2.x, delete in batches with `wp post list --post_type=revision --format=ids` and `wp post delete ... --force`. Limit future growth with `define( 'WP_POST_REVISIONS', 10 );` in `wp-config.php`.

**Trash, spam and auto-drafts.** WordPress empties trash after `EMPTY_TRASH_DAYS` (30 by default) and deletes auto-drafts older than a week, but only when cron runs.

```bash
wp post delete $(wp post list --post_status=trash --post_type=any --format=ids) --force
wp comment delete $(wp comment list --status=spam --format=ids) --force
```

If the list is empty the command fails with a usage error, which is harmless. For tens of thousands, pipe IDs in batches with `xargs -n 500`.

**Expired transients.**

```bash
wp transient delete --expired
```

With a persistent object cache, transients rows left in the options table are dead. Delete them with `wp transient delete --all` only after confirming `wp cache type` is not `Default`.

**Orphaned meta.** Count, keep a copy, delete, compare:

```sql
SELECT COUNT(*) FROM wp_postmeta m LEFT JOIN wp_posts p ON p.ID = m.post_id WHERE p.ID IS NULL;
CREATE TABLE zz_postmeta_removed AS
  SELECT m.* FROM wp_postmeta m LEFT JOIN wp_posts p ON p.ID = m.post_id WHERE p.ID IS NULL;
DELETE m FROM wp_postmeta m JOIN zz_postmeta_removed r ON r.meta_id = m.meta_id;
```

Use the real prefix. Do the same for `commentmeta` against `comments`, `termmeta` against `terms`, and `usermeta` against `users`. For `term_relationships`, exclude `link_category` and any taxonomy a plugin attaches to non-post objects. WooCommerce with HPOS stores orders outside `wp_posts`; their meta lives in `wc_orders_meta`, so do not use these queries on it.

## 4. Categories that need care

| Data | Rule |
| --- | --- |
| Tables of removed plugins | Confirm the plugin is gone from every site using this database (staging may share it). Rename to `zz_old_name` first, wait a week, then drop |
| `actionscheduler_actions` and `_logs` | Delete completed and canceled rows only, by date, in batches. Failed ones are evidence |
| WooCommerce sessions, `wc_` log tables | Use WooCommerce tools (Status, Tools) where available |
| Media without a parent | Not unused. Images are often used in content or by builders. Do not delete by "unattached" |
| Users without orders or posts | Personal data and possibly customers. Only on a clear request |
| Unused terms | `wp term prune` (WP-CLI 3.0) removes terms with 0 **or 1** published posts. Run it with `--dry-run` and review; empty categories may be planned |

For large deletes, run SQL with `LIMIT 5000` in a loop, so each statement holds locks briefly:

```sql
DELETE FROM wp_actionscheduler_actions
WHERE status IN ('complete','canceled') AND scheduled_date_gmt < NOW() - INTERVAL 30 DAY
LIMIT 5000;
```

Then delete log rows whose `action_id` no longer exists.

## 5. Reclaim disk space

Deleted rows free space inside InnoDB files but not on disk. `wp db optimize` rebuilds each table: on a large table this takes time, needs free disk equal to the table size, and may block writes. Run it per table at a quiet time, only on tables that shrank a lot:

```bash
wp db query "SELECT table_name, ROUND(data_free/1048576) AS free_mb FROM information_schema.tables WHERE table_schema = DATABASE() ORDER BY data_free DESC LIMIT 10"
wp db query "OPTIMIZE TABLE wp_postmeta"
```

## 6. Verify

- Same counts query as step 1, with the difference per category.
- Front end, a few edit screens, the shop or forms work. Check the plugins whose data was touched.
- Keep the `zz_` copies and the export for an agreed time, then delete them.

## Report

Give a table: category, rows removed, size before and after, method, and where the copy is kept. Name what was left on purpose and why. Every delete on a live database, dropping tables and running `OPTIMIZE` on large tables need the user's approval first.
