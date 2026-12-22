---
name: mysql-online-ddl
description: Changes large live MySQL tables without locking the site, by choosing between INSTANT, INPLACE, COPY, gh-ost and pt-online-schema-change. Use when an ALTER TABLE hangs, shows "Waiting for table metadata lock", would run for an hour, fails with error 1846 or 4092, or when a column, index or type must change on a table with millions of rows. For Laravel migration files and deploy order use laravel-safe-migrations.
license: MIT
---

# MySQL online DDL

Two things take a site down during an `ALTER`: the copy algorithm, which blocks writes for the whole run, and the metadata lock, which can block everything even when the change itself takes a millisecond.

## 1. Collect the facts

```sql
SELECT VERSION(), @@innodb_online_alter_log_max_size, @@lock_wait_timeout;

SELECT table_name, table_rows, ROUND((data_length + index_length) / 1024 / 1024) AS mb, row_format
FROM information_schema.tables
WHERE table_schema = DATABASE() AND table_name = 'orders';

SELECT constraint_name, table_name, referenced_table_name
FROM information_schema.referential_constraints
WHERE constraint_schema = DATABASE() AND 'orders' IN (table_name, referenced_table_name);
```

Also find out: triggers on the table, replicas and how much lag is acceptable, free disk (a rebuild needs about the table's size again), and the quietest hour.

## 2. Look up the algorithm

This is for MySQL 8.4. In 8.0, instant drop arrived in 8.0.29. MariaDB has its own rules.

| Change | Best algorithm | Writes allowed? |
| --- | --- | --- |
| Add or drop a column | `INSTANT` | Yes |
| Rename a column, same definition | `INSTANT` | Yes |
| Set or drop a default | `INSTANT` | Yes |
| Add `ENUM` values at the end of the list | `INSTANT` | Yes |
| Add or drop a virtual generated column | `INSTANT` | Yes |
| Add, drop or rename an index | `INPLACE` | Yes |
| Make a column `NULL` or `NOT NULL` | `INPLACE` with rebuild | Yes |
| Add a foreign key | `INPLACE` only with `foreign_key_checks = OFF`, else `COPY` | See step 5 |
| Add the first `FULLTEXT` index | `INPLACE` with rebuild | No |
| Change a type, such as `INT` to `BIGINT` | `COPY` | No |
| Shorten a `VARCHAR` | `COPY` | No |
| Add a stored generated column | `COPY` | No |
| Convert the character set of indexed text columns | `COPY` | No |

**The `VARCHAR` trap.** Making a `VARCHAR` longer is in place only while its maximum length in **bytes** stays on the same side of 256. In `utf8mb4`, 63 characters is 252 bytes and 64 is 256. So `VARCHAR(50)` to `VARCHAR(100)` copies the table, while `VARCHAR(100)` to `VARCHAR(200)` does not.

## 3. State the algorithm, always

If you name the algorithm, the server refuses instead of quietly picking a slower one:

```sql
SET SESSION lock_wait_timeout = 5;

ALTER TABLE orders ADD COLUMN source VARCHAR(30) NULL, ALGORITHM=INSTANT;
ALTER TABLE orders ADD INDEX orders_source_index (source), ALGORITHM=INPLACE, LOCK=NONE;
```

- `ALGORITHM=INSTANT` cannot be combined with `LOCK=NONE` (error 1221). Leave the lock clause out.
- Do not mix an instant change and an index in one statement. The whole statement takes the slower path.
- Each instant add or drop uses one row version. The limit is 64 (255 from 9.1), then error 4092. Check `total_row_versions` in `information_schema.innodb_tables`. A rebuild sets it back to 0.
- `INSTANT` add and drop do not work on a table with a `FULLTEXT` index or `ROW_FORMAT=COMPRESSED`.

Try the exact statement on an empty copy made with `CREATE TABLE orders_ddl_test LIKE orders;`. If the algorithm is refused there, it will be refused on production. The copy has no foreign keys, so test those changes separately.

## 4. Deal with the metadata lock

Even an instant change needs a short exclusive lock. If one transaction that touched the table is still open, the `ALTER` waits, and **every new query on the table waits behind the `ALTER`**. The default `lock_wait_timeout` is one year, which is why step 3 sets 5 seconds.

Look for old transactions before starting:

```sql
SELECT trx_mysql_thread_id, trx_started, TIMESTAMPDIFF(SECOND, trx_started, NOW()) AS age_s, trx_query
FROM information_schema.innodb_trx
ORDER BY trx_started
LIMIT 10;
```

If it is already stuck, cancel the `ALTER` first to release the queue. Then find the blocker:

```sql
SELECT object_name, waiting_pid, waiting_query, blocking_pid, sql_kill_blocking_connection
FROM sys.schema_table_lock_waits;
```

This view also lists the waiting `ALTER` as a blocker of the other queries. The real cause is the connection that waits for nothing itself.

## 5. Changes with no online path

Choose in this order:

1. **Expand and contract.** Add a new column instantly, write to both, backfill in batches, switch reads, drop the old column later. It needs code changes but no tool, and can stop at any point.
2. **gh-ost** follows changes through the binary log, so it can pause and throttle. It needs row-based binary logs and does not support foreign keys. Trigger support is recent, so check the release you install.
3. **pt-online-schema-change** follows changes with triggers, which adds work to every write. It handles foreign keys through `--alter-foreign-keys-method`. Read what each method does before choosing one.

```bash
pt-online-schema-change --alter "MODIFY total DECIMAL(14,2) NOT NULL" \
  --max-load Threads_running=25 --critical-load Threads_running=80 \
  --max-lag 5 --dry-run D=shop,t=orders
```

Both tools build a second table and swap it in. Run the dry run, then a full run on a copy, before asking to run with `--execute`.

**A foreign key on a large table.** With `foreign_key_checks = OFF` the key is added in place, but MySQL **does not check the existing rows**. Prove there are no orphans just before and just after:

```sql
SELECT COUNT(*) AS orphans
FROM orders o LEFT JOIN customers c ON c.id = o.customer_id
WHERE o.customer_id IS NOT NULL AND c.id IS NULL;
```

## 6. During and after

- An in-place change cannot be paused or throttled. Cancelling a long one also takes time, because its work must be undone.
- A replica starts the `ALTER` only after it finishes on the source. A one-hour index build gives about one hour of lag, unless you use a tool that throttles.
- Writes that arrive during an in-place change go to a change log. If it grows past `innodb_online_alter_log_max_size` (128 MB by default), the change fails near the end. Raise the limit on busy tables.
- Afterwards compare `SHOW CREATE TABLE`, the application error log and replica lag.

## Report

State the chosen method and why, the measured time on a copy, disk needed, lag expected, the exact statements, how to abort and how to undo. Never run DDL on production without the user's approval and a recent tested backup.
