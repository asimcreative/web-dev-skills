---
name: laravel-failed-jobs-triage
description: Diagnoses Laravel queue problems in production, covering failed jobs, jobs stuck in the queue, jobs that run twice, workers using old code, and growing backlogs, then retries or removes jobs safely. Use when failed_jobs is filling up, you see MaxAttemptsExceededException, "has been attempted too many times", TimeoutExceededException, emails not sending, Horizon showing long waits, or users receiving duplicates. For designing new jobs, see laravel-queued-jobs.
license: MIT
---

# Laravel failed jobs triage

`queue:retry all` is the most common response and often the most harmful. It re-runs jobs whose side effects may already have happened, and it hides the cause. Find out what failed and why before touching the queue.

## 1. Collect facts without changing anything

```bash
php artisan queue:failed
php artisan queue:monitor default,emails --max=100
php artisan about
ps aux | grep -E 'queue:work|horizon' | grep -v grep
```

For a failed job, read the full record:

```sql
SELECT uuid, connection, queue, failed_at, LEFT(exception, 2000) AS exception
FROM failed_jobs ORDER BY failed_at DESC LIMIT 20;
```

Group failures by job class and the first line of the exception. One class with one error is one bug, however many rows it has.

Also note: the queue driver, the number of workers and how they are supervised (Supervisor, systemd, Horizon, cron), the time of the last deploy, and whether `php artisan queue:restart` ran after it.

## 2. Read the exception

| Exception or symptom | Usual cause |
| --- | --- |
| `MaxAttemptsExceededException` with no other error | The job ran longer than `retry_after`, so another worker picked it up; or the worker was killed (memory, deploy, OOM killer) on each try |
| `TimeoutExceededException` | The job passed its `timeout`. Find the slow step, often an HTTP call with no timeout |
| `ModelNotFoundException` | The row was deleted before the job ran, or the job was dispatched before the transaction committed |
| `__PHP_Incomplete_Class` or "Unable to unserialize" | The class was renamed or moved, or a constructor changed, while old payloads were queued |
| Error in code you just changed | Workers kept running old code because they were not restarted |
| Duplicates with no failures | `retry_after` shorter than run time, or no idempotency guard in the job |
| Queue grows, no failures | Too few workers, a worker listening to the wrong queue name, or one slow job type blocking the rest |
| Nothing processes at all | No workers running, wrong `QUEUE_CONNECTION`, or `queue:pause` was used |

## 3. Check the configuration that causes most incidents

- `retry_after` in `config/queue.php` must be longer than the longest job `timeout` on that connection. Compare them.
- The Supervisor `stopwaitsecs` must be longer than the longest job, or deploys kill jobs halfway.
- `queue:restart` stores a signal in the cache. If the cache store is `array`, or differs between web and worker servers, workers never see it.
- The `timeout` only works when the `pcntl` extension is loaded.
- `--memory` (default 128 MB) stops a worker that leaks. Frequent restarts in the logs mean a leak or a too-small limit.
- A worker started with `--queue=high,default` never serves `emails`. List the queue names used by `dispatch()->onQueue()`, `$queue`, and on Laravel 13 `Queue::route()`.

## 4. Fix the cause, then deal with the backlog

Deploy the fix and run `php artisan queue:restart`. Then decide per job class:

| Situation | Action |
| --- | --- |
| Side effect did not happen, job is idempotent | `php artisan queue:retry --queue=name` or retry by UUID |
| Side effect may have happened (charge, email) and the job is not idempotent | Check each record against the provider or your log first; retry only the ones that did not happen |
| Job is obsolete (deleted records, superseded data) | `php artisan queue:forget <uuid>` |
| Thousands of identical failures after the fix | Retry in small groups and watch the error rate |

Retry one job by UUID first and watch it succeed before retrying the rest.

## 5. Stop it from coming back

- Add `failed()` to jobs where the user must know (refund not sent, export not made).
- Schedule `queue:prune-failed --hours=168` (or your retention) so the table does not grow forever.
- Alert on backlog with `queue:monitor` on a schedule, listening for `QueueBusy`, or with Horizon's wait-time notifications.
- Add an alert when the number of failed jobs grows, not only on each failure.

## Report

Give: the job classes affected and failure counts, the root cause with evidence (log lines, config values), the fix, what was retried or forgotten and why, and the checks added. Ask the user before retrying jobs with payment, email or other external side effects, before `queue:flush`, `queue:clear` or `queue:forget`, and before restarting production workers.
