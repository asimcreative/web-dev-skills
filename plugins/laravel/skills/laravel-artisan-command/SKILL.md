---
name: laravel-artisan-command
description: Writes custom Artisan commands for Laravel 12 and 13 with clear arguments and options, a dry run, progress output, batching, single-instance locks and honest exit codes for cron and CI. Use when creating a maintenance, import, cleanup or sync command, when a scheduled command overlaps or runs twice, when cron reports success although the command failed, or when a command asks a question and hangs under no-interaction.
license: MIT
---

# Laravel Artisan command

Commands often run where nobody watches: cron, CI, deploy scripts. They fail by saying "done" after doing half the work, by waiting for an answer nobody gives, or by running twice at once. Design for an unattended run first.

## 1. Define the contract

Write the signature before the code: name in `group:action` form, required arguments, options with defaults, and what each exit code means. Decide if it changes data (then it needs `--dry-run`) and if two copies may run together (usually not).

```php
protected $signature = 'orders:close-stale
    {--days=30 : Close pending orders older than this}
    {--dry-run : Show what would change without writing}';

protected $description = 'Cancel pending orders that were never paid';
```

Laravel 13 also accepts the `#[Signature]` and `#[Description]` attributes on the class; Laravel 12 does not, so use the properties in code that must run on both.

## 2. Keep the command thin

Parse input, call an action class, print the result. The action can then be reused by a job, a controller and a test. Validate options yourself: `(int) $this->option('days')` turns `abc` into 0, which may mean "everything".

```php
public function handle(CloseStaleOrders $action): int
{
    $days = filter_var($this->option('days'), FILTER_VALIDATE_INT, ['options' => ['min_range' => 1]]);

    if ($days === false) {
        $this->error('--days must be a whole number of at least 1.');

        return self::INVALID;
    }

    $query = Order::query()
        ->where('status', OrderStatus::Pending)
        ->where('created_at', '<', now()->subDays($days));

    $total = $query->count();
    $this->info(($this->option('dry-run') ? 'Would close ' : 'Closing ')."{$total} orders.");

    if ($this->option('dry-run') || $total === 0) {
        return self::SUCCESS;
    }

    $failed = 0;
    $bar = $this->output->createProgressBar($total);

    foreach ($query->lazyById(500) as $order) {
        try {
            $action->handle($order);
        } catch (Throwable $e) {
            $failed++;
            report($e);
        }

        $bar->advance();
    }

    $bar->finish();
    $this->newLine();

    return $failed === 0 ? self::SUCCESS : self::FAILURE;
}
```

## 3. Exit codes

- Return `self::SUCCESS` (0), `self::FAILURE` (1) or `self::INVALID` (2) explicitly. Returning `false` or a string exits with 0, so cron and CI report success.
- `$this->fail('message')` stops and exits with 1.
- Partial failure is failure. Report counts, then return 1.
- Scheduled tasks can alert on this: `->onFailure(...)` or `->emailOutputOnFailure(...)` only see a non-zero code.

## 4. Running unattended

- With `--no-interaction` (cron, deploy scripts, `Artisan::call`), `confirm()` returns its default. Keep the default `false` for destructive questions, so an unattended run stops safely, and offer `--force` for the intended path.
- For commands that must never run in production without a prompt, use `ConfirmableTrait` and `if (! $this->confirmToProceed()) { return self::FAILURE; }`; it asks only in production and respects `--force`.
- To forbid a command in production entirely, use the `Prohibitable` trait and call `YourCommand::prohibit($this->app->isProduction())` in a provider.
- Do not rely on `$this->ask()` in scheduled commands. Everything must come from arguments and options.

## 5. One copy at a time

| Where it runs | Use |
| --- | --- |
| Schedule | `->withoutOverlapping()` and `->onOneServer()` with a shared cache store |
| Manual or deploy | Implement `Isolatable`, run with `--isolated` |

`--isolated` exits with 0 when another copy holds the lock. Pass a code (`--isolated=3`) if the caller must notice. The lock lives in the cache: with the `array` or a per-server `file` store, it protects nothing across servers.

## 6. Large data

- Iterate with `lazyById()` or `chunkById()`, never `get()` or `all()`.
- Do not pass a lazy collection to `withProgressBar()`. It calls `count()` on it, which runs every chunk query once just to count, before the real loop runs them again.
- Do not use `chunk()` while changing the column you filter on; it skips rows as the offset moves.
- Keep each unit of work in its own short transaction, so a failure at row 40,000 keeps the first 39,999 and the command can run again.
- Long runs hold memory from the query log and model events. Avoid `DB::enableQueryLog()`, and watch memory with `-v`.
- `trap(SIGTERM, ...)` lets a long command stop cleanly on deploy. It needs the `pcntl` extension, which Windows lacks.

## 7. Output

Use `info`, `warn`, `error` and `table` for people, and add a `--json` option if scripts read the output. Put detail behind `-v` (`$this->line($text, verbosity: 'v')`). Errors must also go to the log through `report()`, because cron output is often discarded.

## 8. Test it

```php
$this->artisan('orders:close-stale', ['--days' => 30, '--dry-run' => true])
    ->expectsOutputToContain('Would close 2 orders')
    ->assertSuccessful();

$this->artisan('orders:close-stale', ['--days' => 'abc'])->assertExitCode(2);
```

Also test: no rows, a failing row returns 1 and leaves others done, and a second run changes nothing.

## Report

Give the signature with an example call, what it changes, the dry-run output on real data, exit codes, the schedule entry and lock, and the tests. Running a data-changing command against production needs the user's approval, after a dry run they have seen.
