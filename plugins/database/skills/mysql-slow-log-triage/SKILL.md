---
name: mysql-slow-log-triage
description: Turns on the MySQL slow query log safely, groups the queries by total cost, and produces a short ordered fix list. Use when the database server has high CPU, a site is slow at busy hours, somebody shares a slow log file, or the question is "which queries should we fix first". Covers performance_schema digests for servers where no log file is available. To read the plan of one query use mysql-explain-reader.
license: MIT
---

# MySQL slow log triage

The slowest query is seldom the biggest problem. A report that takes 12 seconds once a night costs less than a 40 ms query that runs 300,000 times an hour. Rank by total time.

## 1. Choose a source

| Situation | Source |
| --- | --- |
| Need an answer now | `performance_schema` digests, already collected since the last restart |
| Need examples with real values, or an exact time window | Slow log |
| Managed database without file access | The provider's log export, or `performance_schema` |

Start with the digests, because they need no change on the server:

```sql
SELECT LEFT(digest_text, 120) AS query_text, schema_name, count_star AS calls,
       ROUND(sum_timer_wait / 1e12, 1) AS total_s,
       ROUND(avg_timer_wait / 1e9, 1) AS avg_ms,
       ROUND(quantile_95 / 1e9, 1) AS p95_ms,
       ROUND(sum_rows_examined / NULLIF(sum_rows_sent, 0)) AS examined_per_sent,
       sum_created_tmp_disk_tables AS disk_tmp,
       last_seen
FROM performance_schema.events_statements_summary_by_digest
WHERE schema_name NOT IN ('mysql', 'sys', 'performance_schema', 'information_schema') OR schema_name IS NULL
ORDER BY sum_timer_wait DESC
LIMIT 20;
```

Timers are in picoseconds. The row where both `digest_text` and `schema_name` are `NULL` collects everything that did not fit in the digest table. If it is near the top, the list is incomplete.

To see only a busy hour, save the result, wait, and compare the difference. Do not truncate the table on a shared server, since monitoring tools may read it.

## 2. Turn on the slow log for a limited time

Record the current values first, so you can put them back:

```sql
SELECT @@slow_query_log, @@slow_query_log_file, @@long_query_time, @@log_output,
       @@log_queries_not_using_indexes, @@log_slow_extra, @@min_examined_row_limit;

SET GLOBAL log_output = 'FILE';
SET GLOBAL log_slow_extra = ON;
SET GLOBAL long_query_time = 0.5;
SET GLOBAL slow_query_log = ON;
```

- A new global `long_query_time` applies to **new** connections only. Persistent connections and queue workers keep the old value (10 seconds by default) until they reconnect. This is the usual reason for an empty log.
- `long_query_time = 0` logs everything. It gives the best ranking, but on a busy server the file can fill the disk. Use it for minutes, and watch free space.
- Waiting for a lock is not counted. A query that waited 30 seconds for a lock and then ran for 10 ms may not appear.
- Leave `log_queries_not_using_indexes` off. It fills the log with scans of tiny lookup tables. If you need it, set `log_throttle_queries_not_using_indexes` too.
- `log_slow_extra` exists from 8.0.14 and adds row, sort and temporary table counts to the file.
- `SET GLOBAL` is lost at restart. That is what you want here, so do not use `SET PERSIST`.

Cover a real busy period: at least one peak hour, plus the time of the main scheduled jobs.

## 3. Rank

`pt-query-digest` from Percona Toolkit gives the best report. `mysqldumpslow` comes with the server:

```bash
pt-query-digest --limit 15 slow.log > digest.txt
mysqldumpslow -s t -t 15 slow.log
```

With `mysqldumpslow`, use `-s t` (total time). The default sort is average time, which hides the frequent queries.

The log contains real values: emails, tokens, addresses. Work on a private copy, do not paste raw entries into tickets or chats, and delete the copy at the end.

## 4. Read the pattern before the query

| Pattern | Meaning | Usual fix |
| --- | --- | --- |
| Very many calls, little time each | N+1 queries or a missing cache | Eager loading, or cache the value |
| Few calls, many rows examined per row sent | Missing or wrong index | Index from the real filter and sort |
| Rows examined close to rows sent, both large | The query fetches too much | Pagination, fewer columns, or an export job |
| High `Lock_time` | Waiting on other transactions | Look for long transactions, not indexes |
| Many disk temporary tables | Large `GROUP BY` or sorted `TEXT` | Aggregate before the join, select fewer columns |
| Fast on average, bad at 95 percent | Some parameter values match far more rows | Test with the largest tenant or customer |
| All queries slow in the same minute | Backup, bulk job or a full disk | Fix the event, not the queries |

A `COUNT(*)` sends one row, so a high examined-per-sent ratio there is normal.

Find the code for each query before suggesting an index. Search the repository for the table and an unusual column, or have the application add a comment with the route name to its SQL.

## 5. Produce the list

Take the top queries until they cover about 80 percent of total time. That is usually five to ten. For each one write its share of total time, calls, average, where it comes from, the cause, the fix and the effort. Put a small change with a large share first.

Fix one, deploy it, and measure that digest again before the next. An index for the first query often changes the plan of the third.

## 6. Put things back

Restore every value recorded in step 2. With the server defaults that is:

```sql
SET GLOBAL slow_query_log = OFF;
SET GLOBAL long_query_time = 10;
SET GLOBAL log_slow_extra = OFF;
SELECT @@global.slow_query_log, @@global.long_query_time, @@global.log_slow_extra;
```

Many teams keep the log on at 1 second with rotation. If the user wants that, set it in the configuration file, add the file to logrotate, and run `FLUSH SLOW LOGS` after each rotation.

## Report

Give the ranked list, the time window it covers, the settings changed and restored, and where the log copy is. Ask for approval before changing global settings on production and before adding indexes.
