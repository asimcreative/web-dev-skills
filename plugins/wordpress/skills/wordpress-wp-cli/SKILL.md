---
name: wordpress-wp-cli
description: Uses WP-CLI for bulk changes, maintenance and custom commands on WordPress sites, safely and repeatably. Use when updating thousands of posts, users or meta, running maintenance across many sites or servers, writing a custom wp command with dry run and batches, when a WP-CLI script runs out of memory, behaves differently from the browser, or says "This does not seem to be a WordPress installation", or after upgrading to WP-CLI 3.
license: MIT
---

# WordPress WP-CLI

WP-CLI runs the full site, with every plugin loaded, on the live database. A loop that looks harmless on five test posts can send emails, fire webhooks or exhaust memory on fifty thousand. Read first, dry-run second, write in batches last.

## 1. Orient before acting

```bash
wp cli version
wp cli info
wp core version
wp option get home
wp eval 'echo wp_get_environment_type(), PHP_EOL;'
```

Confirm you are on the intended site and environment. On a server with several sites, pass `--path` explicitly in scripts. On multisite, add `--url` or the command acts on the main site.

WP-CLI 3.0 (December 2026) changed defaults that break old scripts:

| Change | Effect |
| --- | --- |
| `memory_limit` no longer forced to unlimited | Large loops can run out of memory. Use `php -d memory_limit=1G "$(command -v wp)" ...` or batch |
| `--context` defaults to `auto` | Admin-only code may now load for some commands |
| Plugins and themes under Git are skipped by `plugin update` | Use `--include-vcs` only on purpose |
| `wp plugin status` deprecated | Use `wp plugin list` |
| `--due-now` respects the cron lock; `wp search-replace` handles JSON-escaped URLs and unserializes only plain objects | See wordpress-cron-jobs and wordpress-migration |
| `WP_CLI_SKIP_PROMPT` renamed `WP_CLI_ERROR_RERUN` | Update CI variables |

## 2. Run as the right user, with the right PHP

Run as the user that owns the files (`sudo -u www-data -- wp ...`), not root: files created as root break updates and uploads later. The CLI PHP may differ from the web PHP in version, extensions and `memory_limit`; compare `wp cli info` with Site Health.

If a plugin crashes WP-CLI, skip it for that call: `--skip-plugins=broken-plugin`. To skip everything except what the task needs, use `--skip-plugins --skip-themes` and load only what is required.

## 3. Read before writing

```bash
wp post list --post_type=product --post_status=any --format=count
wp post list --post_type=product --meta_key=acme_code --meta_compare='NOT EXISTS' --format=count
wp db query "SELECT meta_value, COUNT(*) FROM $(wp db prefix)postmeta WHERE meta_key = '_stock_status' GROUP BY meta_value"
```

Save the list of IDs you are about to change, and a backup of the rows:

```bash
wp post list --post_type=product --format=ids > ids-$(date +%F).txt
wp db export before-bulk.sql --tables=$(wp db prefix)posts,$(wp db prefix)postmeta
```

## 4. Bulk changes from the shell

```bash
xargs -n 200 wp post update --post_status=draft --defer-term-counting < ids-2026-12-22.txt
```

- `xargs -n 200` keeps each process small and restarts PHP regularly, which avoids memory growth.
- Many commands accept several IDs; one process for 200 IDs is far faster than 200 processes.
- `--defer-term-counting` makes post deletes and updates much faster on large sites.
- `--format=ids` and `--porcelain` give plain output for piping. Table output is for humans.
- Stop on the first failure in scripts: `set -euo pipefail`, and check exit codes. WP-CLI exits 1 on `WP_CLI::error()`.

Remember every hook fires. Updating orders or users can send customer emails and trigger integrations. For a data fix that must not notify anyone, either write SQL with care (and clear caches after), or remove the specific hooks inside a custom command.

## 5. A custom command for anything repeated

Write a command instead of a long `wp eval`. A tested example is in [scripts/acme-codes-command.php](scripts/acme-codes-command.php). Its pattern:

- Docblock options with defaults; WP-CLI validates them and builds `wp help` from them.
- A `--dry-run` flag that runs the same selection and counts, without writing.
- Keyset batches (`ID > last_id ORDER BY ID LIMIT n`), not offsets, because changed rows shift offsets.
- A query that finds only unfinished rows, so running it again is safe and resumes after a crash.
- `WP_CLI\Utils\wp_clear_object_cache()` between batches to release memory.

Load it with `wp --require=path/to/command.php acme-codes fill --dry-run`, or register it from a plugin inside `if ( defined( 'WP_CLI' ) && WP_CLI )`.

For progress on long runs use `WP_CLI\Utils\make_progress_bar()`. For output that scripts read, use `WP_CLI\Utils\format_items()` with a `--format` option.

## 6. Many sites and servers

```yaml
# wp-cli.yml in the project
@staging:
  ssh: deploy@staging.example.com/var/www/example
@live:
  ssh: deploy@example.com/var/www/example
@both:
  - @staging
  - @live
```

```bash
wp @staging plugin list --update=available
wp @live core verify-checksums
```

Run against staging first, always. For a network, loop `wp site list --field=url` and pass `--url`.

## Report

Give the commands run, counts before and after, the dry-run output, the backup file, and anything that fired as a side effect (emails, webhooks). Bulk writes, deletes and updates on a live site need the user's approval after they have seen the dry-run numbers.
