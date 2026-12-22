---
name: mysql-index-design
description: Designs composite and covering MySQL indexes from the real queries of an application, orders the columns correctly, and removes duplicate or unused indexes safely. Use when a query does a full table scan or filesort, when asked "which index should I add", when a table has many single-column indexes, or when writes became slow because of too many indexes. To understand a query plan first use mysql-explain-reader.
license: MIT
---

# MySQL index design

Most index problems come from adding one index per column. MySQL normally uses one index per table in a query, so the column order inside a composite index matters more than the number of indexes.

## 1. Start from queries, not columns

Collect the queries that hit the table and how often each runs. Use the slow log, the ORM query log, or the server itself:

```sql
SELECT digest_text, count_star, ROUND(sum_timer_wait / 1e12, 1) AS total_s, sum_rows_examined, sum_rows_sent
FROM performance_schema.events_statements_summary_by_digest
WHERE schema_name = DATABASE() AND digest_text LIKE '%`orders`%'
ORDER BY sum_timer_wait DESC
LIMIT 10;
```

Then read what exists with `SHOW CREATE TABLE orders;`. Often a current index can be extended instead of adding another.

## 2. Order the columns

1. Columns compared with `=`.
2. The `ORDER BY` or `GROUP BY` columns, in the order of the query.
3. One range column (`>`, `<`, `BETWEEN`, `LIKE 'abc%'`). Columns after the first range cannot narrow the scan further.
4. Extra columns only to make the index covering.

When a query has a sort and a range on **different** columns, you must choose. Put the sort column first if there is a small `LIMIT` and most rows pass the range. Put the range column first if it removes most rows. Test both with `EXPLAIN ANALYZE`.

```sql
-- WHERE status = ? AND created_at >= ? ORDER BY created_at DESC LIMIT 20
ALTER TABLE orders ADD INDEX orders_status_created_index (status, created_at), ALGORITHM=INPLACE, LOCK=NONE;
```

Here the range and the sort are the same column, so one index serves both and the read stops after 20 rows.

Among the equality columns, "most selective first" is a myth: all of them narrow the search equally. Put first the column that other queries also filter on, so one index serves several of them.

## 3. Know what breaks an index

| In the query | Effect | Fix |
| --- | --- | --- |
| `DATE(created_at) = '2026-06-01'` | The function hides the column | `created_at >= '2026-06-01' AND created_at < '2026-06-02'` |
| `phone = 3001234567` on a `VARCHAR` | Comparing text with a number converts every row | Bind the value as a string |
| `LIKE '%shirt%'` | No fixed start | Full-text index |
| `status IN ('a','b') ORDER BY created_at` | Rows come back per value, so a filesort follows | Accept it if few rows match, or `UNION ALL` one ordered, limited query per value |
| `a = 1 OR b = 2` | Two different indexes needed | `UNION`, or an index merge if the plan shows it is cheap |
| Join between two collations | One side cannot use its index | Give both columns the same charset and collation |
| `ORDER BY a ASC, b DESC` | An all-ascending index does not fit | `INDEX (a, b DESC)`, stored in that order since 8.0 |

If the expression cannot be rewritten, index the expression. The query must then repeat it exactly:

```sql
ALTER TABLE customers ADD INDEX customers_email_lower_index ((LOWER(email)));
EXPLAIN SELECT id FROM customers WHERE LOWER(email) = 'c77@example.com';
```

Check the need first: `utf8mb4_0900_ai_ci` and the other `_ci` collations already compare without case, so `LOWER()` can simply go.

## 4. Covering indexes

`Using index` in `EXPLAIN` means the table row was never read. It helps when a query reads many index entries but few columns.

- InnoDB adds the primary key to every secondary index, so `id` is already there.
- Every added column costs disk, memory and write time. Do not try to cover `SELECT *`.
- A covering index stops covering when somebody adds a column to the query. Name the query it serves in the migration.

## 5. Remove what does not earn its place

`(a)` is redundant when `(a, b)` exists. A foreign key needs an index that starts with its columns, and MySQL refuses to drop the last such index with error 1553.

```sql
SELECT table_name, redundant_index_name, redundant_index_columns, dominant_index_name, dominant_index_columns
FROM sys.schema_redundant_indexes WHERE table_schema = DATABASE();

SELECT object_name, index_name FROM sys.schema_unused_indexes WHERE object_schema = DATABASE();
```

`schema_unused_indexes` counts only since the last restart, and only on this server. An index used by the month-end report, or only on a replica, looks unused. So do indexes that exist to support a foreign key. Check the uptime and ask first. Never treat a unique index as unused, because it enforces a rule.

Hide an index before dropping it. MySQL keeps it up to date, so turning it back on is instant:

```sql
ALTER TABLE orders ALTER INDEX orders_status_created_index INVISIBLE;
ALTER TABLE orders ALTER INDEX orders_status_created_index VISIBLE;
```

A query with `FORCE INDEX` on a hidden index fails with error 1176, so search the code for the name first.

## 6. Prove it

1. Record `EXPLAIN ANALYZE` before the change on production-like data. On a table of 500 rows the optimizer prefers a scan and proves nothing.
2. Add the index, run `ANALYZE TABLE orders;`, and record it again. Compare rows read, not only time, because the second run reads from memory.
3. Run the other queries on the table too. A new index can pull a query away from a better plan.
4. Check the size:

```sql
SELECT index_name, ROUND(stat_value * @@innodb_page_size / 1024 / 1024, 1) AS mb
FROM mysql.innodb_index_stats
WHERE database_name = DATABASE() AND table_name = 'orders' AND stat_name = 'size';
```

## Report

For each index: the statement, the queries it serves, rows read before and after, its size, and which index it replaces. List indexes to hide now and the date to drop them. Get the user's approval before any `ALTER` on production. On a large table follow the mysql-online-ddl skill.
