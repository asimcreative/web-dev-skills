---
name: laravel-logging
description: Sets up Laravel logging that people can search and that does not leak secrets, with channels, JSON format, request context carried into jobs, redaction and retention. Use when laravel.log is huge or unreadable, logs fill the disk, passwords or tokens appear in logs, a query error writes customer data into the log, "Permission denied" appears on storage/logs, or a request cannot be followed into its queued jobs. For exception reporting rules use laravel-error-handling.
license: MIT
---

# Laravel logging

Logs are read under pressure, during an incident, by someone searching for one request. They fail when they are too noisy to search, when they cannot link a request to its jobs, and when they quietly store passwords, tokens and customer data for years.

## 1. Check the current state

- `LOG_CHANNEL`, `LOG_STACK` and `LOG_LEVEL` on each server. The skeleton's `.env.example` sets `LOG_LEVEL=debug`, which often reaches production.
- Size of `storage/logs` and the oldest file. The `single` channel never rotates.
- Who owns the files (`ls -l storage/logs`). If cron or a deploy runs as root and creates today's file first, the web user cannot write to it and every request logs "Permission denied".
- Where logs go: files on the server, `stderr` for containers, or a log service.

## 2. Choose channels

| Setup | Channel |
| --- | --- |
| One server, files | `daily` with `LOG_DAILY_DAYS` (for example 14) |
| Containers or a platform that collects output | `stderr` with a JSON formatter |
| Log service | Its Monolog handler, plus `stderr` or `daily` as backup |
| Alerts | A `slack` or similar channel at `critical` only, inside the stack |

Production level `info` or `warning`. Turn `debug` on for a short time when needed, and off again.

## 3. JSON with context

```php
'json' => [
    'driver' => 'daily',
    'path' => storage_path('logs/laravel.json'),
    'days' => 14,
    'formatter' => Monolog\Formatter\JsonFormatter::class,
    'tap' => [App\Logging\RedactSecrets::class],
],
```

Add a request id once in middleware with the `Context` facade:

```php
Context::add('request_id', $request->header('X-Request-Id') ?: (string) Str::uuid());
```

Context is written into every log line as `extra` and travels with queued jobs dispatched during the request, so one search finds the request and all its jobs. Use `Context::addHidden()` for values jobs need that must not be logged.

Write messages as fixed text with data in context: `Log::info('Order paid', ['order_id' => $order->id])`, not `"Order {$id} paid"`. Fixed messages can be counted and grouped.

## 4. Redact secrets

```php
namespace App\Logging;

use Illuminate\Log\Logger;
use Monolog\LogRecord;

class RedactSecrets
{
    private const KEYS = '/pass(word|wd)?|secret|token|authorization|cookie|api_?key|card|cvv|otp|cnic/i';

    public function __invoke(Logger $logger): void
    {
        foreach ($logger->getLogger()->getHandlers() as $handler) {
            $handler->pushProcessor(fn (LogRecord $record) => $record->with(
                context: $this->clean($record->context),
                extra: $this->clean($record->extra),
            ));
        }
    }

    private function clean(array $data): array
    {
        foreach ($data as $key => $value) {
            if (is_string($key) && preg_match(self::KEYS, $key)) {
                $data[$key] = '[redacted]';
            } elseif (is_array($value)) {
                $data[$key] = $this->clean($value);
            }
        }

        return $data;
    }
}
```

Key-based redaction misses secrets inside message text and inside exception messages. Also:

- **Query errors contain values.** A failed insert logs its SQL with the bound values: emails, phone numbers, tokens. Laravel 13 has a connection option `mask_bindings_in_exception_messages` (off by default; the framework's own default config reads `DB_MASK_BINDINGS`, but the app skeleton does not list it yet) that keeps the values out; confirm your release has it, and set it per connection in `config/database.php`. On Laravel 12, wrap risky writes or keep sensitive columns encrypted.
- **Never log whole requests or models.** `Log::info('x', $request->all())` writes passwords; `['user' => $user]` writes every column. Log ids.
- **Outside API errors** often include the full response body. Log status and a request id from the provider.
- Mark secret function parameters with `#[\SensitiveParameter]` so they are hidden in stack traces.

## 5. Retention and disk

`daily` keeps the number of files set in `days`. For files written by several users, set `'permission' => 0664` on the channel and run every process (web, queue, cron) as the same user. Also rotate the other logs that grow: worker output files and `storage/logs/schedule-*.log`. If the disk is already full, see linux-disk-full.

## 6. Read logs well

`php artisan pail` tails logs in the terminal with filters (`--filter`, `--level`, `--user`). For JSON files on a server, `jq` answers most questions:

```bash
jq -c 'select(.extra.request_id == "9f3c...")' storage/logs/laravel-2026-12-21.json
```

## 7. Prove it

Log a test line with a fake password, token and card number in nested context, and grep the file: none may appear. Dispatch a job from a request and find both lines by one request id. Check the file owner after a cron run.

## Report

Give the channels and levels per environment, retention, the redaction rules and their known gaps, how to find one request across web and queue, and file ownership. Deleting existing log files that may be needed for an investigation needs the user's approval.
