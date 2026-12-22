---
name: laravel-task-scheduler
description: Sets up and fixes Laravel scheduled tasks, covering the cron entry, overlapping runs, multiple servers, time zones and daylight saving, output, failures and monitoring. Use when a scheduled command never runs, runs twice or on every server, stops after a crash, runs at the wrong hour, the cron line is missing on a new server, or you need to know when a nightly task silently failed.
license: MIT
---

# Laravel task scheduler

The scheduler fails quietly. If cron is missing, nothing runs and nothing complains. If a lock is stale, the task is skipped every minute. Every task that matters needs a way to tell you it did not run.

## 1. Check that the scheduler itself runs

```bash
crontab -l -u www-data
php artisan schedule:list
php artisan schedule:test
```

One cron entry per app, as the user that owns the files:

```bash
* * * * * cd /var/www/app/current && php artisan schedule:run >> /dev/null 2>&1
```

Common reasons nothing runs: cron is under `root` and cannot write logs or cache; `php` in cron is a different version from the shell; the path points to an old release directory; `schedule:run` exits at once because the app is in maintenance mode (tasks need `evenInMaintenanceMode()`).

Tasks are defined in `routes/console.php` with the `Schedule` facade, or in `bootstrap/app.php` with `withSchedule()`. Older apps use `app/Console/Kernel.php`.

## 2. Define each task with the right options

```php
Schedule::command('reports:daily')
    ->dailyAt('02:30')
    ->timezone('Asia/Karachi')
    ->withoutOverlapping(120)
    ->onOneServer()
    ->runInBackground()
    ->appendOutputTo(storage_path('logs/reports-daily.log'))
    ->onFailure(fn () => Log::error('reports:daily failed'))
    ->pingOnSuccess(config('services.heartbeat.reports_daily'));
```

| Option | Use it when | Trap |
| --- | --- | --- |
| `withoutOverlapping($minutes)` | The task can run longer than its interval | The lock lasts 1440 minutes by default. After a crash the task is skipped for a day; pass a sensible expiry or clear it with `schedule:clear-cache` |
| `onOneServer()` | More than one server runs cron | Needs a shared cache (Redis, database, memcached, DynamoDB). Closures need `->name()` |
| `runInBackground()` | Several long tasks share a minute | Then `onSuccess` and `onFailure` run in a separate process |
| `timezone()` | Business hours matter | Daylight saving can skip or repeat a run; avoid times between 01:00 and 03:00 in zones with DST |
| `environments('production')` | Tasks that send mail or charge | Keeps staging quiet |

## 3. Make failures visible

- `onFailure()` fires when the command's exit code is not 0. Commands must return `Command::FAILURE` on errors instead of catching and logging only.
- Use a heartbeat service with `pingOnSuccess()` or `thenPing()`. The service alerts when the ping does not arrive, which also catches "cron is not running", the one failure the app cannot report itself.
- Send output to a file or `emailOutputOnFailure()`. Without it, errors printed by the command vanish into `/dev/null`.

## 4. Keep tasks short

The scheduler process should start work, not do it. For anything longer than a minute or two, have the task dispatch a job: `Schedule::job(new RebuildSearchIndex)->hourly()`. Then queue retries, timeouts and monitoring apply.

Sub-minute tasks (`everyTenSeconds()`) keep `schedule:run` alive for the whole minute. Run `php artisan schedule:interrupt` in the deploy script so the old code stops.

## 5. Deploys and pauses

- New tasks appear on the next minute after deploy. Removed tasks stop at once.
- Laravel 13 has `schedule:pause` and `schedule:continue` to stop all tasks during maintenance, with `evenWhenPaused()` for exceptions. On 12, use an environment check or remove the cron line.

## 6. Test

```php
public function test_daily_report_is_scheduled_once_per_day_on_one_server(): void
{
    $event = collect(app(Schedule::class)->events())
        ->first(fn ($e) => str_contains($e->command, 'reports:daily'));

    $this->assertNotNull($event);
    $this->assertSame('30 2 * * *', $event->expression);
    $this->assertTrue($event->onOneServer);
}
```

Test the command itself separately with `$this->artisan('reports:daily')->assertSuccessful()`.

## Report

List each task with its schedule, time zone, overlap and server rules, where output goes, how failure is detected, and the cron entry per server. Ask before adding cron entries on production servers or changing tasks that send mail, charge customers or delete data.
