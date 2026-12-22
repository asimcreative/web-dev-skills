---
name: laravel-search
description: Chooses and builds search for a Laravel app, from an indexed LIKE to database full-text search or Laravel Scout with Meilisearch, Typesense or Algolia. Use when search is slow, misses obvious matches such as short words or typos, returns other users' records, shows stale results, throws a syntax error on odd input, or when deciding if a search server is worth it. For filters and sorting on index pages use laravel-filter-sort-lists.
license: MIT
---

# Laravel search

Teams often add a search server when an index would do, or keep `LIKE '%term%'` on a table that has grown too big. Decide from the data and from real search terms.

## 1. Collect facts

- Row count now and in two years, and which columns people expect to match.
- About 20 real queries from logs or the user, each with the result it should return. This is the test set.
- Do people type codes (`INV-2041`), names or sentences? Do typos matter? Which languages?
- Can the server run one more service? Shared hosting usually cannot.
- Who may see which rows.

## 2. Choose

| Need | Choice |
| --- | --- |
| Exact code, email, phone | Normal index and `=` |
| Starts with | `LIKE 'term%'`, which can use a normal index |
| Contains, up to tens of thousands of rows | `LIKE '%term%'`, measured |
| Words in long text, relevance order | Full-text index with `whereFullText` |
| Same, behind one API so the engine can change later | Scout with the `database` engine |
| Typos, facets, instant results, many rows | Scout with Meilisearch, Typesense or Algolia |

Often the best answer has two steps: if the term looks like a code, try the exact match first, then search the text.

## 3. LIKE done right

```php
$like = '%'.addcslashes($term, '%_\\').'%';

$query->where(function ($q) use ($like) {
    $q->where('name', 'like', $like)->orWhere('sku', 'like', $like);
});
```

- Escape `%` and `_`, or a search for `50%` matches everything containing 50.
- Always wrap the `orWhere` group. Without the closure the SQL is `tenant_id = 1 and name like ? or sku like ?`, which returns other tenants' rows.
- `whereAny(['name', 'sku'], 'like', $like)` builds the same group.

## 4. Full-text in the database

```php
Schema::table('articles', fn (Blueprint $table) => $table->fullText(['title', 'body']));

$articles = Article::whereFullText(['title', 'body'], $term)->paginate(20);
```

- On MySQL the column list in the query must match an index exactly.
- InnoDB ignores words shorter than `innodb_ft_min_token_size` (3 by default), so `tv` finds nothing. Changing it needs a server restart and an index rebuild. Fall back to `LIKE` for short terms.
- Natural mode matches whole words: `stan` does not find `stand`. Prefix search needs boolean mode with `+stan*`.
- In boolean mode clean the term first. `+ - * ( ) @ < > ~ "` are operators, and input such as `+-*(@` raises a syntax error that becomes a 500.
- MySQL orders by relevance on its own. PostgreSQL does not; add an order with `ts_rank`, or use the Scout database engine.
- Test against the production database type. SQLite has no `whereFullText`.

## 5. Scout with a search server

- List fields in `toSearchableArray()`. The default sends every column, private ones included, to the engine. Cast numbers and dates, because filters compare types.
- Set `'queue' => true` and `'after_commit' => true` in `config/scout.php`. The second is off by default, and then a job can index a row that is later rolled back.
- Declare filterable and sortable fields in the engine (index settings in Meilisearch, the schema in Typesense), then run `php artisan scout:sync-index-settings`.
- `shouldBeSearchable()` keeps drafts out. `makeAllSearchableUsing()` adds eager loads to imports.
- Scout syncs through model events. `DB::table()` writes, `upsert` and mass `update()` skip the index; call `->searchable()` on the query afterwards.
- A change in a related model does not reindex the parent. Add `$touches` or an explicit call.
- First load: `php artisan scout:import "App\Models\Product"`, or `scout:queue-import` for big tables.

**Access control:** filter by owner or tenant inside the engine with `->where('tenant_id', $id)`. Filtering after results return breaks page counts and can leak totals. Never ship an admin key to the browser.

## 6. Controller rules

- Validate: string, trimmed, 2 to 100 characters. `?q[]=x` must give 422, not 500.
- Throttle public search. It is the cheapest page to abuse.
- Paginate and keep the term with `withQueryString()`.
- Debounce instant search by about 300 ms and cancel the older request, or old results overwrite new ones.
- Log terms with zero results. They show what to fix next.

## Report

Give the choice and why, the 20 test queries with results before and after, timings on production-sized data with the query plan, how the index stays in sync and how to rebuild it, and any new service with its cost and memory. Ask before adding a paid engine or sending customer data to an outside service.
