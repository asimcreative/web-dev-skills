---
name: laravel-slow-query-fix
description: Finds and fixes N+1 queries, missing eager loads, missing indexes and heavy Eloquent queries, and proves the gain with numbers before and after. Use when a Laravel page or API is slow, Telescope or Debugbar shows hundreds of queries, LazyLoadingViolationException appears, memory runs out on a list or export, or a query takes seconds. For stale or repeated results, see laravel-caching.
license: MIT
---

# Laravel slow query fix

The usual mistake is to add `with()` everywhere, or a cache on top, without measuring. Then the page is still slow, or it now loads far more than it shows. Measure, fix the largest cost, measure again.

## 1. Get a baseline

Reproduce with realistic data. Ten seeded rows hide every problem. Then record query count, total query time and memory for one request:

```php
// AppServiceProvider::boot(), local only
if ($this->app->isLocal()) {
    DB::listen(function (QueryExecuted $query) {
        if ($query->time > 50) {
            Log::debug('slow query', [
                'ms' => $query->time,
                'sql' => $query->toRawSql(),
                'url' => request()->path(),
            ]);
        }
    });
}
```

`toRawSql()` includes the real values, so do not log it in production where it would store personal data.

## 2. Decide which problem it is

| Symptom | Cause | Go to |
| --- | --- | --- |
| Many short queries with the same shape | N+1 | Step 3 |
| A few queries, each slow | Missing index or a filter that cannot use one | Step 4 |
| Queries are fast, the request is slow or memory is high | Too many models hydrated | Step 5 |
| The last pages of a list are slow | Large `OFFSET`, or `COUNT(*)` for the page links | Step 5 |
| Everything is fast alone, slow under load | Locks or too many connections | Check the database process list |

## 3. Fix N+1

Make lazy loading throw outside production:

```php
Model::preventLazyLoading(! $this->app->isProduction());
```

This only fires for models that came from a result with more than one row. A test that creates one record will pass while the N+1 is still there, so create at least two.

It also misses N+1 that is not lazy loading:

| Code in the loop | Replace with |
| --- | --- |
| `$post->comments->count()` | `withCount('comments')`, then `$post->comments_count` |
| `$post->comments()->count()` or `->exists()` | `withCount` or `withExists` |
| `$order->items->sum('total')` | `withSum('items', 'total')` |
| `$user->logins()->latest()->first()` | A `latestOfMany()` relation, eager loaded |
| An accessor in `$appends` that queries | Remove it from `$appends`, load it where needed |
| `Setting::where(...)->first()` | Load once before the loop, `keyBy('key')` |

Eager load only what the page prints, and keep the foreign key in the column list:

```php
$orders = Order::query()
    ->select(['id', 'customer_id', 'status', 'total', 'created_at'])
    ->with(['customer:id,name', 'items' => fn ($q) => $q->select(['id', 'order_id', 'sku'])])
    ->withCount('items')
    ->latest('id')
    ->paginate(25);
```

If `customer_id` or `order_id` is left out, the relation is silently `null` or empty.

`Model::automaticallyEagerLoadRelationships()` removes many plain N+1 cases at once in an old app. It does not help with the table above, and it hides which relations a page needs, so treat it as a first aid step.

## 4. Fix a single slow query

```php
Order::query()->where('status', 'paid')->latest()->limit(25)->explain()->dd();
```

Or run `EXPLAIN ANALYZE` in the database (MySQL 8.0.18+ and PostgreSQL). It executes the query, so use it on a `SELECT` only. Look for full scans, a large gap between rows read and rows returned, and sorting without an index.

Common reasons an index is ignored:

- `whereDate('created_at', $day)` and `whereYear()` wrap the column in a function. Use a range instead: `where('created_at', '>=', $start)->where('created_at', '<', $end)`.
- `LIKE '%term%'` starts with a wildcard. Use full-text search.
- The types or collations of the joined columns differ, for example a number stored in a `VARCHAR`.
- `orWhere` across two tables. Try two queries or a `UNION`.
- The composite index is in the wrong order. Put equality columns first, then the range or sort column: `(status, created_at)` serves `where status = ? order by created_at`.

`whereHas` on a large child table can be slow. Compare it with `whereIn('id', Child::select('parent_id')->where(...))` and keep the faster one on your data.

Add the index in its own migration. On a big live table follow laravel-safe-migrations.

## 5. Load less

- Lists always need a limit. `->get()` on a growing table is a future outage.
- `paginate()` also runs a count. `simplePaginate()` skips it, and `cursorPaginate()` also avoids the large offset. Cursor pages need a unique sort order, so add `id` as the last column.
- For exports use `lazyById()` or `chunkById()`. `cursor()` runs one query and cannot eager load relations.
- For read-only reports skip models: `->toBase()->get()` returns plain objects and much less memory.
- `->get()->where(...)`, `->all()->count()` and `->get()->sum()` do database work in PHP. Move them before `get()`.

## 6. Lock the gain in a test

```php
public function test_order_index_does_not_run_a_query_per_row(): void
{
    $user = User::factory()->create();
    $this->actingAs($user);
    Order::factory()->count(2)->for($user)->create();

    DB::enableQueryLog();
    $this->get('/orders')->assertOk();
    $withTwo = count(DB::getQueryLog());

    Order::factory()->count(10)->for($user)->create();

    DB::flushQueryLog();
    $this->get('/orders')->assertOk();

    $this->assertSame($withTwo, count(DB::getQueryLog()));
}
```

Comparing two sizes is steadier than a fixed number, which breaks each time someone adds a harmless query. Keep the larger size within one page.

## Report

Give a before and after table: query count, total query time, response time, peak memory, and the number of rows in the test data. List each change with the reason, any new index and its cost for writes, and what you left alone. Ask before creating an index on a production table or running heavy `EXPLAIN ANALYZE` queries there.
