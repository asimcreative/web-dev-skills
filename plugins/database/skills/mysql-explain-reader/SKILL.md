---
name: mysql-explain-reader
description: Reads MySQL EXPLAIN and EXPLAIN ANALYZE output, finds the step that costs the most, and says what to change. Use when given a query plan or a slow SELECT, when seeing "Using filesort", "Using temporary", type ALL, wrong row estimates or an index that is ignored, or when a query is fast on a laptop and slow in production. To pick which queries deserve attention first use mysql-slow-log-triage.
license: MIT
---

# MySQL EXPLAIN reader

People stop at the first scary word in a plan. "Using filesort" on 20 rows is harmless. A tidy index lookup repeated 400,000 times is not. Find where the rows are, then act.

## 1. Get the right output

```sql
EXPLAIN SELECT o.id, o.total, c.name
FROM orders o JOIN customers c ON c.id = o.customer_id
WHERE o.status = 'paid' AND o.created_at >= '2026-01-01'
ORDER BY o.created_at DESC LIMIT 20;

EXPLAIN ANALYZE SELECT o.id, o.total, c.name
FROM orders o JOIN customers c ON c.id = o.customer_id
WHERE o.status = 'paid' AND o.created_at >= '2026-01-01'
ORDER BY o.created_at DESC LIMIT 20;
```

- `EXPLAIN` only plans. `EXPLAIN ANALYZE` (8.0.18 and later) **runs the query** and reports real rows and times. A query that takes 10 minutes will take 10 minutes again. Run it on a replica, or cap it with `SET SESSION max_execution_time = 10000;` (milliseconds, `SELECT` only).
- For a slow `UPDATE` or `DELETE`, analyze the matching `SELECT` so nothing is changed.
- Use the real parameter values. `status = 'paid'` (half the table) and `status = 'refunded'` (12 rows) can have different plans.
- Run `SHOW WARNINGS;` straight after a plain `EXPLAIN`. It shows the rewritten query, and messages such as code 1739, "Cannot use ref access on index ... due to type or collation conversion".
- Get table sizes and `SELECT VERSION();` too. A plan means little without row counts.
- MariaDB has no `EXPLAIN ANALYZE`. Use `ANALYZE FORMAT=JSON SELECT ...` there, which also runs the query.

## 2. Read EXPLAIN ANALYZE

Read from the most indented line outwards. Each line has an estimate, then a real result:

```text
-> Nested loop inner join  (cost=2200 rows=4900) (actual time=0.3..95 rows=4887 loops=1)
    -> Index range scan on o ...  (cost=1100 rows=4900) (actual time=0.2..40 rows=4887 loops=1)
    -> Single-row index lookup on c using PRIMARY ...  (cost=0.25 rows=1) (actual time=0.01..0.01 rows=1 loops=4887)
```

- `actual time=first..last` is in milliseconds, is an average **per loop**, and includes the lines below it. The real cost of a line is `last × loops`. The lookup above costs about 49 ms, not 0.01.
- `rows` is also per loop. The line where `rows × loops` jumps is where the work is.
- Compare estimated with actual rows. A gap of 10 times or more means the optimizer is guessing, and later choices are built on that guess.
- `(never executed)` means that branch was skipped.

## 3. Read the table format

| Column | Meaning | Worry when |
| --- | --- | --- |
| `type` | From best to worst: `const`, `eq_ref`, `ref`, `range`, `index`, `ALL` | `ALL` or `index` on a large table |
| `key` | Index actually chosen | It is `NULL` while `possible_keys` lists one |
| `key_len` | Bytes of the index used | It is shorter than expected, so only the first columns are in use |
| `rows` | Estimated rows read, for each row of the tables before it | The product over all joined tables is huge |
| `filtered` | Estimated percent left after `WHERE` | It is low while `rows` is high: reading and throwing away |

`type: index` is not good news. It is a full scan of an index, acceptable only with a small `LIMIT` in index order.

Check `key_len` by hand. `VARCHAR(20)` in `utf8mb4` is 20 × 4 + 2 = 82 bytes, plus 1 if nullable. `DATETIME` is 5. On an index `(status, created_at)`, 82 means only `status` is used and 87 means both.

## 4. Turn what you see into an action

| In the plan | Likely cause | Next step |
| --- | --- | --- |
| `ALL`, key `NULL`, few rows returned | No usable index | Composite index, equality columns first |
| Index possible but not used | Function, type or collation conversion, or too many matching rows | Read `SHOW WARNINGS`. If the query needs a large part of the table, the scan is right |
| `Using filesort` with many rows | Order not available from the index | Put the sort column after the equality columns |
| `Using temporary; Using filesort` | `GROUP BY` and `ORDER BY` differ, or use different tables | Aggregate in a derived table first, then join |
| `Using index condition` | Part of the filter is checked inside the index | Usually fine |
| `Using join buffer (hash join)` | No index on the join column | Index it, unless both sides are read in full anyway |
| `Using index for skip scan` | The query skips the first index column | Works for few distinct values. A proper index is better |
| `DEPENDENT SUBQUERY` | The subquery runs again for outer rows | Rewrite as a join or a window function |
| Estimates far from reality | Old statistics or skewed data | `ANALYZE TABLE`, then a histogram on the skewed column |
| Few rows, long time | Not a plan problem | Look at locks, wide `TEXT` columns, cold cache or result size |

A histogram improves the estimate for a column without a useful index. It does not find rows faster by itself:

```sql
ANALYZE TABLE orders UPDATE HISTOGRAM ON status WITH 16 BUCKETS;
```

## 5. Change one thing and compare

Make one change, then run the same `EXPLAIN ANALYZE` three times and keep the last. The first run may read from disk. Compare rows read as well as time: rows stay the same between machines, time does not.

Do not leave `FORCE INDEX` as the fix unless rewriting, indexing and fresh statistics all failed. The data grows and the hint stays. If one is needed, add a comment with the reason and the date.

## Report

Tell the user in plain words which step dominates and why, the evidence (rows and time for that step), the one change you recommend, and the plans before and after. Say which data size you tested on. Ask before running `EXPLAIN ANALYZE` on a loaded production server or adding an index there.
