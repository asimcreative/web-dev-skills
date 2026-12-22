---
name: mysql-report-queries
description: Writes and repairs MySQL reports whose totals must be right, by fixing join fan-out, date borders, NULL handling and rounding. Use when a sales total is too high after adding a join, when a dashboard and an export disagree, when customers with no orders are missing, for error 1055 "not in GROUP BY clause", or before showing any revenue figure to a client. For rankings and running totals use mysql-window-functions.
license: MIT
---

# MySQL report queries

A wrong report looks exactly like a right one. The most common mistake is joining two "many" tables to one order and summing: each payment is counted once for every item.

## 1. Define the number in words

Before any SQL, get one sentence from the user for each figure. "Revenue" can mean:

- order totals or money received,
- with or without tax, shipping, discounts and refunds,
- by the date of order, payment or shipping,
- which statuses count, and are test orders in it?

Also agree the time zone of a "day", the currency (never add different currencies), and one known month to check against, for example from the accounting system.

## 2. Find the fan-out

For each join, ask: can one row on the left match several on the right? Two such joins multiply. An order with 3 items and 2 payments becomes 6 rows.

```sql
-- WRONG: every payment is counted once per item
SELECT SUM(p.amount) AS paid
FROM orders o
JOIN order_items i ON i.order_id = o.id
JOIN payments p ON p.order_id = o.id
WHERE o.created_at >= '2026-01-01' AND o.created_at < '2026-02-01';
```

Bring every "many" table down to one row per order **before** the join:

```sql
SELECT DATE(o.created_at) AS day,
       COUNT(*) AS orders,
       SUM(i.items_total) AS items_total,
       SUM(COALESCE(p.paid, 0)) AS paid
FROM orders o
JOIN (SELECT order_id, SUM(qty * unit_price) AS items_total FROM order_items GROUP BY order_id) i ON i.order_id = o.id
LEFT JOIN (SELECT order_id, SUM(amount) AS paid FROM payments GROUP BY order_id) p ON p.order_id = o.id
WHERE o.created_at >= '2026-01-01' AND o.created_at < '2026-01-04' AND o.status <> 'cancelled'
GROUP BY DATE(o.created_at)
ORDER BY day;
```

- **`SUM(DISTINCT amount)` is not a fix.** Two different payments of 500 become one.
- `COUNT(DISTINCT o.id)` is right for counting, but a `SUM` beside it is still wrong.
- To filter by something in a "many" table ("orders with a shirt"), use `EXISTS`, not a join.
- On large tables, repeat the date limit inside each derived table, or it adds up the whole history first. A `LATERAL` subquery does this by itself.

## 3. Get dates right

- Use a half-open range: `>= '2026-01-01' AND < '2026-02-01'`. `BETWEEN '2026-01-01' AND '2026-01-31'` loses nearly all of the last day.
- If times are stored in UTC and the report is for Karachi, convert the borders, not the column: `created_at >= '2025-12-31 19:00:00' AND created_at < '2026-01-31 19:00:00'`. Grouping by local day still needs the shift in `GROUP BY`: `DATE(CONVERT_TZ(created_at, '+00:00', '+05:00'))`. With summer time a fixed offset is wrong. Use named zones, and check that `CONVERT_TZ` does not return `NULL`.
- Mark the current period as incomplete. Comparing half of December with all of November is a false alarm.
- For days with no sales see mysql-recursive-cte.

## 4. NULL and missing rows

- `COUNT(*)` counts rows, `COUNT(column)` counts values that are not `NULL`. After a `LEFT JOIN`, `COUNT(*)` gives 1 for a customer without orders. Use `COUNT(o.id)`.
- A condition on the right table in `WHERE` turns a `LEFT JOIN` into an inner join. Put it in `ON`.
- `SUM` of no rows is `NULL`, not 0. Use `COALESCE` at the outer level.
- `AVG` ignores `NULL`. Decide whether "no rating" should count.
- `NOT IN (SELECT customer_id ...)` returns nothing if one value is `NULL`. Use `NOT EXISTS`.

```sql
SELECT c.id, c.name, COUNT(o.id) AS orders, COALESCE(SUM(o.total), 0) AS total
FROM customers c
LEFT JOIN orders o ON o.customer_id = c.id AND o.status <> 'cancelled' AND o.created_at >= '2026-01-01'
GROUP BY c.id, c.name
ORDER BY total DESC, c.id
LIMIT 10;
```

## 5. GROUP BY and arithmetic

- Error 1055 means MySQL would have to pick any value of a column. Add the column to `GROUP BY`, or say which one you want with `MIN` or `MAX`. Turning off `ONLY_FULL_GROUP_BY` hides the bug and returns random values. `ANY_VALUE()` is right only if all values are the same.
- An average of averages is wrong. `SUM(total) / SUM(count)` is right.
- Percent change with a previous value of 0 is not a number. Use `NULLIF(previous, 0)` and show "new".
- Use `DECIMAL` from start to end. Round once, at the end. A total of rounded lines may differ from the rounded total by some cents. Decide which one is official, usually the sum of the invoiced lines.
- `GROUP_CONCAT` cuts its text at 1024 bytes with only a warning.

Several statuses in one pass:

```sql
SELECT DATE_FORMAT(created_at, '%Y-%m') AS month,
       COUNT(*) AS orders,
       SUM(status = 'cancelled') AS cancelled,
       SUM(CASE WHEN status IN ('paid', 'shipped') THEN total ELSE 0 END) AS revenue,
       ROUND(100 * SUM(status = 'cancelled') / COUNT(*), 1) AS cancel_pct
FROM orders
WHERE created_at >= '2025-01-01' AND created_at < '2026-01-01'
GROUP BY month ORDER BY month;
```

## 6. Reconcile

Do not deliver a figure before it agrees with a second, simpler way of counting:

```sql
SELECT (SELECT SUM(amount) FROM payments p JOIN orders o ON o.id = p.order_id
        WHERE o.created_at >= '2026-01-01' AND o.created_at < '2026-02-01' AND o.status <> 'cancelled') AS direct_sum,
       (SELECT SUM(x.paid) FROM (
          SELECT o.id, SUM(p.amount) AS paid FROM orders o JOIN payments p ON p.order_id = o.id
          WHERE o.created_at >= '2026-01-01' AND o.created_at < '2026-02-01' AND o.status <> 'cancelled'
          GROUP BY o.id) x) AS per_order_sum;
```

Then:

1. Take one order with several items **and** several payments, and calculate it by hand.
2. Compare the row count before and after each join. If it grows, explain why.
3. The sum of the days must equal the month, and the sum of the statuses must equal all orders.
4. Compare the known month from step 1. Explain every difference, even a small one.

## 7. Keep it fast

Limit by date first, on an indexed column without a function. If a dashboard asks the same question all day, write daily totals into a summary table, and calculate the last few days again each night, because refunds and late payments change old days. Show the time of the last update beside the number. Run heavy exports on a replica.

## Report

Give the definition of each figure in words, the query, the reconciliation result, differences found with the old report and their cause, and anything the data cannot answer. If an old wrong figure was already sent to a client or used for tax, tell the user clearly.
