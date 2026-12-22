---
name: php-cli-scripts
description: Writes PHP command line scripts and cron jobs that parse arguments strictly, report progress, stop cleanly on signals, never run twice at once and return correct exit codes. Use when a cron job silently does nothing, runs twice and doubles data, works by hand but not from cron, is killed during a deploy, cannot be stopped safely, or the user wants an import, cleanup or maintenance script. For Laravel commands use laravel-artisan-command; for the crontab line itself use cpanel-cron-setup.
license: MIT
---

# PHP CLI scripts

A script that works when you run it by hand can fail in four ways under cron: other environment, no one reading the output, a second copy starting before the first ends, and a kill in the middle of a write. Design for all four from the start.

## 1. Skeleton

```php
#!/usr/bin/env php
<?php

declare(strict_types=1);

if (PHP_SAPI !== 'cli') {
    http_response_code(404);
    exit;
}

require __DIR__ . '/../vendor/autoload.php';
date_default_timezone_set('UTC');

$options = getopt('', ['dry-run', 'limit:', 'help'], $restIndex);
$unknown = array_slice($argv, $restIndex);
if (isset($options['help']) || $unknown !== []) {
    fwrite(STDERR, "Usage: php bin/cleanup.php [--dry-run] [--limit=N]\n");
    exit($unknown === [] ? 0 : 64);
}
$dryRun = array_key_exists('dry-run', $options);
$limit = filter_var($options['limit'] ?? '1000', FILTER_VALIDATE_INT, ['options' => ['min_range' => 1]]);
if ($limit === false) {
    fwrite(STDERR, "--limit must be a positive number\n");
    exit(64);
}
```

- Block web access. A script in a public folder can be started by anyone with a browser.
- `getopt()` is easy to misread: a flag without a value is `false` (so test with `array_key_exists()`), unknown options are skipped silently, a missing required value drops the option, and parsing **stops at the first plain argument**, so options after a file name are ignored. Checking the rest of `$argv` as above catches most mistakes. For bigger tools use `symfony/console`.
- Work with absolute paths from `__DIR__`. Cron starts in the home folder, not in the script's folder.
- Set the time zone explicitly; the CLI `php.ini` may differ from the web one.

## 2. Exit codes and output

- `exit(0)` only when everything worked. Any failure ends with a non-zero code, so cron wrappers, CI and monitoring notice it. An uncaught exception gives 255, but with a custom exception handler PHP exits with 0 unless the handler calls `exit()`.
- Results to `STDOUT`, progress and errors to `STDERR`. Then `php script.php > result.csv` stays clean.
- Write one summary line at the end: processed, skipped, failed, time taken. That is the line someone reads in the cron mail or log.
- Do not use `echo` for errors and then exit 0. That is the "cron job silently does nothing" bug.

## 3. Never run twice at once

When a run takes longer than the cron interval, the next one starts on the same data. Take a lock that the operating system releases even if the script crashes:

```php
$lock = fopen(sys_get_temp_dir() . '/cleanup.lock', 'c');
if ($lock === false || !flock($lock, LOCK_EX | LOCK_NB)) {
    fwrite(STDERR, "Another run is still active, skipping.\n");
    exit(0);
}
```

Keep `$lock` in a variable until the end; the lock goes when the handle closes. On several servers a file lock does not help: use a database lock such as MySQL `GET_LOCK('cleanup', 0)`, or run the job on one server only. On Linux, `flock -n /tmp/cleanup.lock php bin/cleanup.php` in the crontab line does the same from outside.

## 4. Stop cleanly

Deploys, `systemctl stop` and supervisors send SIGTERM, wait a moment, then kill. Finish the current item and stop:

```php
$stop = false;
if (function_exists('pcntl_async_signals')) {
    pcntl_async_signals(true);
    pcntl_signal(SIGTERM, static function () use (&$stop): void { $stop = true; });
    pcntl_signal(SIGINT, static function () use (&$stop): void { $stop = true; });
}

foreach ($batches as $batch) {
    if ($stop) {
        fwrite(STDERR, "Stopping after current batch.\n");
        break;
    }
    processBatch($batch, $dryRun);
}
```

`pcntl` exists only on Linux and macOS CLI builds; on Windows the guard keeps the script working without it. Make each batch a transaction so a hard kill leaves nothing half-written.

## 5. Make it safe to run again

A failed run will be started again, by cron or by a person:

- Process in batches by key (`WHERE id > ? ORDER BY id LIMIT ?`), not by offset.
- Mark what is done, or make each step idempotent (`INSERT ... ON DUPLICATE KEY UPDATE`, "set status to sent where status is pending").
- Offer `--dry-run` for anything that deletes, sends or charges, and print what would happen.
- For long jobs, reconnect to the database between batches if the connection was idle, and free memory per batch.

## 6. Make cron run it the same way

Cron has a minimal `PATH`, another user, and maybe another PHP. Use full paths and log the output:

```text
*/15 * * * * /usr/bin/php8.4 /var/www/app/bin/cleanup.php --limit=500 >> /var/www/app/storage/logs/cleanup.log 2>&1
```

- `which php` in your shell may differ from `/usr/bin/php`. On shared hosting the PHP version for cron is often older than the website's.
- Test exactly as cron does: `env -i /usr/bin/php8.4 /var/www/app/bin/cleanup.php --dry-run`, as the same user.
- CLI `memory_limit` and `max_execution_time` (0, unlimited) come from the CLI `php.ini`. Set what the job needs at the top of the script, not server-wide.
- Monitor that it ran: a heartbeat URL called at the end, or an alert when the summary line is missing.

## Report

Give the command, options and exit codes, the lock method, how it behaves on SIGTERM and on a second start, the dry-run output on real data, and the crontab line. Running it against production data, and adding or changing a crontab, need the user's approval.
