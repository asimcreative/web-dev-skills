---
name: laravel-caching
description: Adds application caching to Laravel correctly, covering key design, invalidation after commit, stampede protection with flexible and locks, what not to cache, and the Laravel 13 rule that cached objects must be allow-listed. Use when a page needs caching, users see stale or someone else's data, a cache miss spikes the database, cached values come back as __PHP_Incomplete_Class, or cache:clear broke something. For slow queries themselves, see laravel-slow-query-fix.
license: MIT
---

# Laravel caching

A cache added to hide a slow query also hides the bug, and it adds two new ones: stale data and data shown to the wrong user. Fix the query first. Cache what is still expensive and safe to share.

## 1. Decide if it should be cached

Cache when the value is expensive, read far more often than written, and a few seconds or minutes of staleness is acceptable. Do not cache:

- Values that must be exact at the moment of use: stock at checkout, balances, permissions just changed.
- Per-request data that is cheap to load.
- Anything with secrets unless the store is private to the app.

Check the store: `file` and `database` work on one server only for sharing; use Redis or memcached when several servers serve the app.

## 2. Design the key

Everything the value depends on must be in the key:

```php
$key = sprintf('team:%d:dashboard:v3:%s:%s', $team->id, app()->getLocale(), $range);
```

- Tenant or user ID, locale, filters, currency, permission level.
- A version segment (`v3`) that you bump when the value's shape changes, so old entries are ignored during deploy.
- Several apps on one Redis need different `CACHE_PREFIX` values.

A missing user or tenant segment is how one customer's dashboard appears for another.

## 3. Store arrays, not objects

Laravel 13 ships `'serializable_classes' => false` in `config/cache.php`. With that setting, the `file`, `database` and `redis` stores return any cached object, including Eloquent models, collections and even Carbon dates, as `__PHP_Incomplete_Class`. The `array` store used in tests does not serialize, so tests still pass.

Cache plain arrays and scalars:

```php
$stats = Cache::remember($key, now()->addMinutes(10), fn () => [
    'orders' => $team->orders()->count(),
    'revenue_cents' => (int) $team->orders()->sum('total_cents'),
    'generated_at' => now()->toIso8601String(),
]);
```

If you must cache objects, list their classes in `serializable_classes`. On Laravel 12 objects are unserialized freely, which is also why a leaked `APP_KEY` plus a writable cache is dangerous there.

## 4. Invalidate after commit

```php
DB::afterCommit(fn () => Cache::forget("team:{$team->id}:dashboard:v3:en:30d"));
```

If you forget the key inside a transaction, another request can rebuild it from the old rows before the commit, and the stale value lives for the full TTL. Use an observer that implements `ShouldHandleEventsAfterCommit`, or `DB::afterCommit()`.

Keys you cannot list (every filter combination) are hard to forget one by one. Options: a short TTL, a per-team version number in the key that you increment on write, or tags on Redis and memcached only (tags do not work on `file`, `database` or `dynamodb`).

## 5. Avoid stampedes

When a popular key expires, every request rebuilds it at once.

```php
$value = Cache::flexible($key, [300, 900], fn () => $this->buildReport($team));
```

For the first 300 seconds the value is fresh. Between 300 and 900 it is served stale while one deferred call rebuilds it. After 900 the next caller rebuilds it in the request. For a rebuild that takes many seconds, use an explicit lock so only one process works:

```php
Cache::lock("rebuild:{$key}", 120)->get(function () use ($key, $team) {
    Cache::put($key, $this->buildReport($team), now()->addHour());
});
```

## 6. Traps

- `Cache::remember` does not store `null`. A closure that returns `null` runs on every call. Return a sentinel such as `false` or an empty array.
- `rememberForever` on data that can change becomes a support ticket. Give every key a TTL.
- `php artisan cache:clear` flushes the whole store. If sessions, queues or locks share that Redis database, they go too. Keep them on separate databases or connections.
- `config:cache`, `route:cache` and `view:cache` are a different thing; they never hold app data.
- Within one request, `Cache::memo()` avoids repeat round trips to Redis for the same key.

## 7. Prove it

- A test that changing the source data changes the cached value (invalidation works).
- A test for two tenants: tenant A's value never appears for tenant B.
- Run the cache tests once against the real store (Redis or database) instead of `array`, so serialization problems show up.

## Report

List each cached value with key format, TTL, invalidation trigger, store, and expected hit rate, plus the measured time saved. Ask before running `cache:clear` or flushing Redis in production.
