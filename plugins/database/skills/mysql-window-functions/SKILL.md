---
name: mysql-window-functions
description: Writes correct MySQL 8 window function queries for top N per group, latest row per customer, running totals, change against the previous period, shares, and gaps or streaks in dates. Use when a query needs "the last order of each customer", a cumulative total, a ranking or a comparison with the row before, when old @variable tricks give wrong numbers after an upgrade, or for error 3593. For joined totals that come out too high use mysql-report-queries.
license: MIT
---

# MySQL window functions

Window queries fail quietly. They run, return the right number of rows, and give a wrong total, because of ties, the default frame, or a filter in the wrong place. Decide those three things first. They need MySQL 8.0 or MariaDB 10.2.

## 1. Settle the questions

- **What is one group?** That is `PARTITION BY`.
- **What is the order, and what breaks a tie?** End every `ORDER BY` with a unique column such as `id`. Without it, two orders in the same second change places between runs.
- **Which rows count?** Filter cancelled orders before the window is calculated, not after.
- **What should ties do?** Two products share second place. Show both, or one?

| Function | Values 90, 80, 80, 70 give |
| --- | --- |
| `ROW_NUMBER()` | 1, 2, 3, 4 (exactly N rows) |
| `RANK()` | 1, 2, 2, 4 |
| `DENSE_RANK()` | 1, 2, 2, 3 |

## 2. Latest row or top N per group

A window function is not allowed in `WHERE` or `HAVING` (error 3593). Calculate inside, filter outside:

```sql
WITH ranked AS (
  SELECT id, customer_id, total, created_at,
         ROW_NUMBER() OVER (PARTITION BY customer_id ORDER BY created_at DESC, id DESC) AS rn
  FROM orders
  WHERE status <> 'cancelled'
)
SELECT id, customer_id, total, created_at FROM ranked WHERE rn = 1 AND customer_id <= 5;
```

This numbers **every** order before it keeps one per customer. For a short list of customers on a big table, a lateral join with an index on `(customer_id, created_at)` reads only the rows it needs:

```sql
SELECT c.id, c.name, o.id AS order_id, o.created_at
FROM customers c
JOIN LATERAL (
  SELECT id, created_at FROM orders
  WHERE customer_id = c.id ORDER BY created_at DESC, id DESC LIMIT 3
) AS o ON TRUE
WHERE c.id BETWEEN 1 AND 20;
```

`LATERAL` needs MySQL 8.0.14. MariaDB does not have it in most versions in use, so check first. To keep customers without orders, use `LEFT JOIN LATERAL ... ON TRUE`.

Filtering on the partition column outside is passed into the inner query on recent versions. Other outer filters, such as a date, are **not**, and they change the meaning: "latest order, if it was in May" is different from "latest order in May".

## 3. Running totals and the default frame

With `ORDER BY` and no frame, the window is `RANGE UNBOUNDED PRECEDING`. All rows with the **same** order value are added together at once:

| Date | Amount | `SUM(amt) OVER (ORDER BY d)` | `... (ORDER BY d, id ROWS UNBOUNDED PRECEDING)` |
| --- | --- | --- | --- |
| 1 Jan | 10 | 15 | 10 |
| 1 Jan | 5 | 15 | 15 |
| 3 Jan | 7 | 22 | 22 |

For a running balance, always write `ROWS` and a unique order:

```sql
SELECT id, customer_id, created_at, total,
       SUM(total) OVER (PARTITION BY customer_id ORDER BY created_at, id ROWS UNBOUNDED PRECEDING) AS running_total
FROM orders WHERE customer_id = 7 ORDER BY created_at, id LIMIT 10;
```

`LAST_VALUE` has the same trap. With the default frame it returns the current row. Give it `ROWS BETWEEN UNBOUNDED PRECEDING AND UNBOUNDED FOLLOWING`, or use `FIRST_VALUE` with the order reversed.

## 4. Totals per day, with a moving average

Group first, then apply the window to the grouped result:

```sql
WITH daily AS (
  SELECT DATE(created_at) AS day, SUM(total) AS revenue
  FROM orders
  WHERE status IN ('paid', 'shipped') AND created_at >= '2026-01-01' AND created_at < '2026-02-01'
  GROUP BY DATE(created_at)
)
SELECT day, revenue,
       SUM(revenue) OVER (ORDER BY day ROWS UNBOUNDED PRECEDING) AS month_to_date,
       AVG(revenue) OVER (ORDER BY day RANGE BETWEEN INTERVAL 6 DAY PRECEDING AND CURRENT ROW) AS avg_7d,
       ROUND(100 * revenue / SUM(revenue) OVER (), 2) AS share_pct,
       revenue - LAG(revenue) OVER (ORDER BY day) AS change_on_previous
FROM daily ORDER BY day;
```

- `ROWS 6 PRECEDING` means six **rows**, which is not seven days if a day has no orders. `RANGE ... INTERVAL` uses the calendar, but still averages only days that exist. To count empty days as zero, join a calendar first (see mysql-recursive-cte).
- `LAG` returns the previous **row**. If a day is missing, that is the day before the gap.
- The first `avg_7d` values have fewer than seven days. Hide them, or read data from six days earlier and cut it in the outer query.
- `COUNT(DISTINCT x) OVER ()` is not supported (error 1235). Mark the first occurrence with `ROW_NUMBER() = 1` in a subquery, then add up the marks.

## 5. Gaps and streaks

Consecutive days share the same value of "date minus row number":

```sql
WITH days AS (
  SELECT DISTINCT customer_id, DATE(created_at) AS day FROM orders WHERE customer_id <= 3
), marked AS (
  SELECT customer_id, day,
         day - INTERVAL ROW_NUMBER() OVER (PARTITION BY customer_id ORDER BY day) DAY AS grp
  FROM days
)
SELECT customer_id, MIN(day) AS from_day, MAX(day) AS to_day, COUNT(*) AS streak_days
FROM marked GROUP BY customer_id, grp HAVING COUNT(*) >= 2 ORDER BY streak_days DESC LIMIT 10;
```

`DISTINCT` is essential here: two orders on one day would break the streak.

For missing numbers, such as invoice numbers, compare each row with the next:

```sql
SELECT id + 1 AS gap_from, next_id - 1 AS gap_to
FROM (SELECT id, LEAD(id) OVER (ORDER BY id) AS next_id FROM orders) t
WHERE next_id > id + 1;
```

Gaps in an `AUTO_INCREMENT` column are normal (rollbacks, failed inserts) and are no proof of deleted rows.

## 6. Replace @variables

Queries such as `SELECT @rn := @rn + 1` depend on an evaluation order MySQL does not promise, and setting variables inside expressions is deprecated. Replace them, and compare old and new results on the same data before switching. Expect differences at ties. Ask which one the user considers right.

## 7. Speed

- An index on `(partition columns, order columns)` can save the sort. Add the selected columns if you want it covering.
- Several windows with the same definition are sorted once. Name them: `WINDOW w AS (PARTITION BY customer_id ORDER BY created_at, id)`.
- Reduce the rows first, in the innermost query, with a date range.
- For a figure on every page view, store the result in a summary table.

## Check the result

Take one group with ties and one with a missing day, and calculate them by hand. Then test the totals: the last running total must equal the plain `SUM`, and shares must add up to 100 within rounding.

## Report

Give the query, the rule for ties and for empty periods in one sentence, the hand-checked example, the index if one is needed, and the minimum server version.
