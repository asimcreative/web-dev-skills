---
name: laravel-filter-sort-lists
description: Builds safe, fast index pages in Laravel with filters, sorting and pagination from the query string. Use when adding filters to an admin table or API list, when "Order direction must be asc or desc" or "Unknown column in order clause" appears, when rows repeat or go missing between pages, when filters are lost on page 2, or when a user can list records of others. For keyword search use laravel-search.
license: MIT
---

# Laravel filter and sort lists

Column names cannot be bound as parameters, so a list that trusts the query string fails with a 500 at best and exposes hidden data at worst. Use allow lists, one validated filter array, and an order that is always unique.

## 1. Write down the contract

Agree on each filter (name, type, allowed values), each sort key, the default order, page size limits, and who sees which rows. Do not expose every column "for flexibility". Each filter needs an index and a test.

## 2. Validate the query string

```php
public function rules(): array
{
    return [
        'q' => ['nullable', 'string', 'max:100'],
        'status' => ['nullable', 'array'],
        'status.*' => [Rule::enum(OrderStatus::class)],
        'from' => ['nullable', 'date_format:Y-m-d'],
        'to' => ['nullable', 'date_format:Y-m-d', 'after_or_equal:from'],
        'sort' => ['nullable', Rule::in(['created_at', '-created_at', 'total', '-total'])],
        'per_page' => ['nullable', 'integer', 'between:10,100'],
    ];
}
```

This one step stops four common failures: `?q[]=x` (array to string), `?sort=password` (reveals the order of a hidden column), `?per_page=0` (SQL syntax error) and `?per_page=1000000` (memory).

On an HTML page a failed GET validation redirects back, which loops when the bad URL is also the previous one. For HTML lists set `$redirectRoute` on the Form Request to the clean list.

## 3. Build the query

```php
$filters = $request->validated();
$sort = $filters['sort'] ?? '-created_at';

$orders = Order::query()
    ->whereBelongsTo($request->user()->currentTeam)
    ->with('customer:id,name')
    ->when($filters['status'] ?? null, fn ($q, $status) => $q->whereIn('status', $status))
    ->when($filters['q'] ?? null, function ($q, $term) {
        $like = '%'.addcslashes($term, '%_\\').'%';
        $q->where(fn ($q) => $q->where('number', 'like', $like)
            ->orWhereRelation('customer', 'name', 'like', $like));
    })
    ->orderBy(ltrim($sort, '-'), str_starts_with($sort, '-') ? 'desc' : 'asc')
    ->orderByDesc('id')
    ->paginate($filters['per_page'] ?? 25)
    ->withQueryString();
```

- **Access rule first**, outside every `when`. A filter such as `?user_id=5` may only narrow it.
- **Group every `orWhere`** in a closure, or it cancels the access rule. This happens on relations too: `$user->orders()->where(...)->orWhere(...)` returns orders of other users.
- **`when()` skips falsy values.** `?paid=0` never reaches the closure. Use `$request->has('paid')` with `$request->boolean('paid')`.
- **End with the primary key.** Many rows share one `created_at` or status, and the database may order ties differently on each page, so rows repeat or vanish.
- **Dates are in the user's time zone, columns in UTC.** Turn `to` into the start of the next day, compare with `<`, and call `->utc()` on both ends. The query builder writes a Carbon value in its own zone without converting it.

## 4. Sort by related or computed values

| Sort by | Do |
| --- | --- |
| Count or sum of children | `withCount('items')`, then `orderBy('items_count')` |
| Column of a `belongsTo` | `orderBy(Customer::select('name')->whereColumn('customers.id', 'orders.customer_id'))` |
| Same, on a large table | Join with `select('orders.*')`, or copy the value onto the listed table |

A join without `select('orders.*')` lets the joined table's `id` overwrite the order's `id`, and links then open the wrong record.

Map public names to columns (`'customer' => 'customers.name'`) instead of passing names straight through.

## 5. Choose the paginator

| Paginator | Use when | Cost |
| --- | --- | --- |
| `paginate()` | People need totals and page numbers | A `count(*)` with the same filters on each request |
| `simplePaginate()` | Next and previous are enough | No count, but deep pages are slow |
| `cursorPaginate()` | Feeds, APIs, large tables | No page numbers; needs a unique, non-null order |

Index for the common view: equality columns first, then the sort column, for example `(team_id, status, created_at, id)`. Check with `EXPLAIN` on real row counts. Ten free filters cannot share one index, so cover the two or three most used combinations.

## 6. Package or not

`spatie/laravel-query-builder` gives allow lists, includes and a JSON:API style syntax. It pays off for a public API with many resources; for a few admin tables the code above is less to learn. Check its PHP requirement first, since current releases need a recent PHP. Either way pass explicit lists to `allowedFilters` and `allowedSorts`.

## 7. Tests

Cover each filter alone, two together, a sort with equal values across two pages (no repeats), a bad sort (422), `q` as an array (422), page 2 keeping the filters, and another team's record never appearing, with and without a search term.

## Report

List the accepted parameters, indexes added or proposed, query time and count before and after, and the tests. Adding an index to a large live table needs the user's approval.
