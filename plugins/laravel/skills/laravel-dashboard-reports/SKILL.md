---
name: laravel-dashboard-reports
description: Builds dashboard totals, charts and reports in Laravel that stay fast as data grows and match the books, with correct date ranges in the user's time zone, no join fan-out, refunds, currencies, caching and summary tables. Use when a dashboard is slow, totals differ from the payment gateway, numbers double after a join, the last day of a range is missing, or daily charts shift by hours. For raw SQL report patterns use mysql-report-queries.
license: MIT
---

# Laravel dashboard reports

Dashboards go wrong quietly. A wrong number looks as confident as a right one, and owners make decisions on it. Agree on definitions first, prove the numbers against an outside source, then make it fast.

## 1. Define every number

For each tile and chart write: what is counted, which statuses are included, which date decides the day (created, paid, shipped), how refunds, cancellations and test orders are treated, which time zone a "day" uses, and the currency. "Revenue" alone has at least three meanings. Get the owner to confirm the list.

## 2. Ranges in the user's time zone

Store timestamps in UTC; build ranges in the business zone, then convert:

```php
$tz = 'Asia/Karachi';
$from = CarbonImmutable::parse($request->validated('from'), $tz)->startOfDay();
$to = CarbonImmutable::parse($request->validated('to'), $tz)->addDay()->startOfDay();

$query->where('paid_at', '>=', $from->utc())->where('paid_at', '<', $to->utc());
```

- Without `->utc()` the query builder writes the time as it is in Karachi and compares it with UTC data: five hours off.
- `whereBetween('paid_at', ['2026-12-01', '2026-12-31'])` stops at midnight at the start of the 31st and drops the last day. Use `>=` start and `<` next day.
- Group by local day with an offset, `DATE(CONVERT_TZ(paid_at, '+00:00', '+05:00'))`. Named zones like `'Asia/Karachi'` in MySQL return `NULL` unless the time zone tables are loaded, and a fixed offset is wrong for zones with daylight saving time; for those, load the tables or group in PHP.

## 3. Avoid fan-out

Joining orders to items and to payments multiplies rows: 3 items times 2 payments gives 6 rows, and every sum is wrong. Aggregate each child table in its own subquery, or use `withSum()` and `withCount()`, which run separate subqueries.

```php
$byDay = DB::table('orders')
    ->selectRaw("DATE(CONVERT_TZ(paid_at, '+00:00', '+05:00')) AS day, COUNT(*) AS orders, SUM(total) AS revenue")
    ->where('status', 'paid')
    ->where('paid_at', '>=', $from->utc())
    ->where('paid_at', '<', $to->utc())
    ->groupBy('day')
    ->orderBy('day')
    ->get();
```

- `SUM` on a `DECIMAL` column comes back as a string. Do money math in integer minor units or with a decimal library, not floats.
- Fill missing days with zero in PHP, or charts skip them and lines lie.
- Never add amounts in different currencies. Group by currency or convert with a stored rate from the order date.
- Refunds belong to the day they happened, as a separate negative line, unless the owner defines it differently.

## 4. Make it fast

1. **Index for the filter:** for the query above, `(status, paid_at)`. Check with `EXPLAIN` on production-sized data.
2. **Cache plain arrays.** `Cache::flexible('dash:revenue:'.$key, [300, 900], fn () => $rows->map(fn ($r) => (array) $r)->all())` serves a slightly old value while it refreshes in the background. Convert rows first: with the Laravel 13 default `serializable_classes => false`, even the `stdClass` rows from `DB::table()` come back as `__PHP_Incomplete_Class`.
3. **Summary table for history.** A scheduled command writes one row per day (and per currency, branch, product) for days that are closed. The dashboard reads the summary for old days and computes only today live. Recompute recent days nightly so late refunds and status changes are included.
4. **Read replica or off-peak runs** for heavy exports, so reports do not slow checkout. A big `GROUP BY` on the primary database can hold resources while customers wait.
5. **Queue large exports** and mail a link; do not build them in the request.

Cache keys must include every input: range, filters, tenant and user permissions. A key without the tenant shows one company's revenue to another.

## 5. Prove the numbers

- Pick one closed month and compare with an outside source: the payment gateway's report, bank statement or accounting export. Explain every difference (fees, refunds, timing, test orders) in writing.
- Compare the dashboard total with a plain `SELECT SUM(...)` written separately, by someone else if possible.
- Test the edges: an order at 23:59 and 00:01 local time, a range of one day, a month with no sales, a refund in a later month.
- Run the slow query log or `EXPLAIN ANALYZE` before and after, and report the timings.

## 6. Access

Reports often show more than the user's own data. Apply the same policies and tenant scopes as list pages, hide personal data in exports unless needed, and log who exported what.

## Report

Give the definitions as agreed, each query with its index and timing, the cache and summary strategy with refresh times, the reconciliation result against the outside source, and known differences. Building summary tables or indexes on a live database, and sending reports with customer data outside the app, need the user's approval.
