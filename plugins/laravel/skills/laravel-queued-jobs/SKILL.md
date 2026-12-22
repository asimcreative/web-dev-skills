---
name: laravel-queued-jobs
description: Designs Laravel queued jobs that are safe to retry, time out cleanly and do no harm when they run twice, with correct tries, backoff, unique locks, middleware and dispatch timing. Use when writing a new job, moving slow work out of a request, a job sends duplicate emails or charges, a job runs before its database row exists, or choosing tries, timeout and retry_after values. For diagnosing jobs already failing in production, see laravel-failed-jobs-triage.
license: MIT
---

# Laravel queued jobs

Queues deliver at least once. A worker can die after the charge but before the job is marked done, and the job runs again. Design every job for that, then tune the numbers so it happens rarely.

## 1. Decide what the job owns

- **Input:** pass IDs or models, not large arrays. Models are re-fetched when the job runs, so the job sees current data. If the row may be deleted first, use `$deleteWhenMissingModels = true` (or `#[DeleteWhenMissingModels]`).
- **Side effects:** list each one (mail, payment, external API, file). For each, answer: what happens if this runs twice?
- **Unit of work:** one job per order is easier to retry than one job for 10,000 orders. For big sets, dispatch many small jobs or a batch.

## 2. Make the side effects idempotent

| Side effect | Guard |
| --- | --- |
| Database write | A unique index plus `upsert` or `firstOrCreate`, or a status check inside a locked transaction |
| Payment or external create | Send an idempotency key the provider supports, stored with your record |
| Email or SMS | Record "sent" with a unique key before or atomically with sending; skip if present |
| Counter or balance | Change it in SQL (`increment`) inside a transaction with a unique event ID |

```php
public function handle(PaymentGateway $gateway): void
{
    $charged = DB::transaction(function () {
        $order = Order::whereKey($this->orderId)->lockForUpdate()->firstOrFail();

        if ($order->charge_status !== 'pending') {
            return false;
        }

        $order->update(['charge_status' => 'processing']);

        return true;
    });

    if (! $charged) {
        return;
    }

    $result = $gateway->charge($this->orderId, idempotencyKey: 'order-'.$this->orderId);

    Order::whereKey($this->orderId)->update(['charge_status' => $result->status]);
}
```

Keep remote calls outside the transaction. Holding a row lock while waiting on an API blocks every other request for that row.

## 3. Dispatch at the right moment

A job dispatched inside a transaction can start before the commit, find no row, and fail. Or the transaction rolls back and the job runs anyway.

```php
DB::transaction(function () use ($data) {
    $order = Order::create($data);
    SendOrderConfirmation::dispatch($order)->afterCommit();
});
```

Or set `'after_commit' => true` on the queue connection so every job waits. The same applies to queued listeners, mail and notifications (`ShouldQueueAfterCommit`, `->afterCommit()`).

## 4. Set the numbers so they agree

| Setting | Where | Rule |
| --- | --- | --- |
| `timeout` | Job, or `queue:work --timeout` (default 60) | Longer than the slowest normal run |
| `retry_after` | `config/queue.php` per connection (default 90) | Longer than the longest `timeout` on that queue, or a second worker starts the same job while the first is still running |
| `tries` | Job, or `--tries` (default 1) | Small for jobs with side effects; use `retryUntil()` for "keep trying for an hour" |
| `backoff` | Job | An array such as `[10, 60, 300]` for remote services |
| `maxExceptions` | Job | Lets a job be released many times by middleware but fail after a few real errors |

The worker can only kill a job on timeout when the `pcntl` extension is loaded. Without it (Windows, some shared hosts) a stuck job runs until something else stops it.

Laravel 13 adds attributes for these (`#[Tries]`, `#[Backoff]`, `#[Timeout]`, `#[RetryFor]`, `#[UniqueFor]`) and `Queue::route()` to pick a queue per job class. On Laravel 12 use the properties and methods (`$tries`, `backoff()`, `$timeout`, `retryUntil()`, `$uniqueFor`).

## 5. Uniqueness and overlap

- `ShouldBeUnique` blocks dispatching a second copy while one is queued or running. Always set `uniqueFor`. Without it the lock never expires, and if a worker is killed mid-job no copy can be dispatched again until the cache entry is removed.
- `ShouldBeUniqueUntilProcessing` frees the lock when the job starts, which suits "recalculate the latest state" jobs.
- `WithoutOverlapping($key)` middleware stops two copies running at once. Set `->expireAfter(...)` for the same reason as above, and `->releaseAfter(...)` so a blocked job waits instead of retrying at once and burning attempts.
- Unique locks and `WithoutOverlapping` need a cache store that supports locks and is shared by all workers (Redis, database, memcached). The `file` store on two servers does not work.
- Laravel 13 also has `#[DebounceFor]` for "only the last of many dispatches should run".

## 6. Remote APIs inside jobs

Use HTTP timeouts shorter than the job timeout, and middleware for limits:

```php
public function middleware(): array
{
    return [
        new RateLimited('crm-api'),
        (new ThrottlesExceptions(5, 10 * 60))->backoff(1),
    ];
}
```

Released jobs still count as attempts, so with these middleware use `retryUntil()` rather than a small `tries`.

## 7. Prove it

- A unit test that runs `handle()` twice and asserts one charge, one email, one row.
- A test with `Queue::fake()` asserting the job is pushed, and that it is not pushed when the transaction fails.
- A test that a deleted model makes the job disappear instead of fail, if you chose that.

`QUEUE_CONNECTION=sync` in tests runs jobs inline, which hides ordering and after-commit bugs. Assert dispatch with fakes, and test `handle()` directly.

## Report

For each job give: what it does, its side effects and how each is guarded, tries, backoff, timeout, the connection's `retry_after`, uniqueness, and the tests. Ask before dispatching jobs that touch real customers or payment providers.
