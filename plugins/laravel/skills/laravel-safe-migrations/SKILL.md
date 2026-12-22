---
name: laravel-safe-migrations
description: Plans and writes Laravel migrations that change live MySQL or PostgreSQL tables without downtime or lost data. Use when adding, renaming, dropping or retyping a column, adding an index, foreign key or NOT NULL rule, backfilling rows, or when a migration locked a table, timed out or failed halfway in production. Also use to review a pull request that contains a migration.
license: MIT
---

# Laravel safe migrations

A migration that takes 20 ms on a laptop can lock a production table for minutes. During a deploy, old and new code also run against the same schema for a while. Plan for both.

## 1. Learn the facts first

Ask for or read these before writing anything:

- Database and version (`SELECT VERSION();`), because locking rules differ by version.
- Row count and size of the table. Under about 100,000 rows most changes are quick; above that, treat every change as risky.
- Whether code is deployed before or after `php artisan migrate`, and whether queue workers restart.
- Whether a tested backup exists. A `down()` method cannot bring back dropped data.

## 2. Classify the change

| Change | Safe in one deploy? | Approach |
| --- | --- | --- |
| New table | Yes | One migration |
| New nullable column | Yes | One migration |
| New required column with a constant default | Yes, if instant | MySQL 8.0.12+ adds it with `ALGORITHM=INSTANT`, PostgreSQL 11+ without a rewrite (step 6) |
| New required column whose value must be computed | No | Add nullable, backfill, then make it required |
| Rename a column or table | No | Expand and contract (step 3) |
| Drop a column | No | Remove all code use first, drop in a later deploy |
| Change a type | No | New column, copy, switch reads, drop the old one |
| New index on a large table | Depends | Online DDL on MySQL; `CONCURRENTLY` on PostgreSQL |
| New foreign key | Depends | Fix orphan rows first, then add it |
| New unique index | Depends | Remove duplicates first, or the migration fails |

## 3. Expand and contract

Renaming `users.phone` to `users.mobile` takes three deploys:

1. **Expand:** add nullable `mobile`. The new code writes both columns and still reads `phone`.
2. **Backfill and switch:** copy old rows, check the counts, then read `mobile`.
3. **Contract:** when no running code uses `phone`, drop it.

Never put all three in one deploy. If the deploy is rolled back after step 1 or 2, the old code still works.

## 4. Backfill outside the schema migration

A long `UPDATE` inside a migration holds locks and cannot resume. Use a command that works in small batches and can be run again:

```php
User::query()
    ->whereNull('mobile')
    ->whereNotNull('phone')
    ->chunkById(1000, function ($users) {
        foreach ($users as $user) {
            $user->newQuery()->whereKey($user->getKey())->update(['mobile' => $user->phone]);
        }
        usleep(100_000);
    });
```

Use `chunkById`, not `chunk`. The loop changes the column in its own `WHERE`, and `chunk` would skip rows as the offset moves.

## 5. Details that cause real failures

- **`->change()` drops what you leave out.** Since Laravel 11, repeat every modifier (`nullable`, `default`, `unsigned`, `comment`) or it is lost.
- **MySQL does not roll back DDL.** If the second statement fails, the first stays applied. Keep one risky change per migration.
- **PostgreSQL concurrent indexes cannot run in a transaction.** Set `public $withinTransaction = false;` and use a raw `CREATE INDEX CONCURRENTLY` statement. A failed one leaves an invalid index that must be dropped.
- **Do not use app models in migrations.** The model will change later and break an old migration. Use `DB::table()`.
- **Never edit a migration that has run anywhere else.** Add a new one.
- **A waiting `ALTER` blocks everyone behind it.** Even an instant change needs a brief exclusive metadata lock, and one open transaction on the table makes it wait while every later query queues. For instant changes on MySQL run `SET SESSION lock_wait_timeout = 5` first, so it fails fast, and retry.
- **A short timeout can throw away a long online build.** An `INPLACE` index build also takes that exclusive lock at its very end. If it times out there (error 1205), hours of work are discarded. Keep the default timeout for long builds. Before starting and near the end, check `information_schema.innodb_trx` and `performance_schema.metadata_locks` for long or idle transactions on the table, and if the build shows `Waiting for table metadata lock`, end the blocking session (with approval), not the build.

## 6. Check before running

```bash
php artisan migrate:status
php artisan migrate --pretend
```

Read the SQL that `--pretend` prints. Then run the migration on a copy with production-like row counts, and time it.

On MySQL, state the algorithm so the server refuses instead of silently copying the table:

```sql
ALTER TABLE orders ADD COLUMN channel VARCHAR(20) NOT NULL DEFAULT 'web', ALGORITHM=INSTANT;
ALTER TABLE orders ADD INDEX orders_status_created_at_index (status, created_at), ALGORITHM=INPLACE, LOCK=NONE;
```

In Laravel 12.40.1 and newer, `$table->string('channel', 20)->default('web')->instant();` appends `algorithm=instant`; on older versions use `DB::statement()`. If MySQL answers error 1845 or 1846, the change is not instant: use the nullable, backfill path or plan a copy. On MySQL 8.0.12 to 8.0.28, `INSTANT` adds only a last column (so no `->after()`). It never works on `ROW_FORMAT=COMPRESSED` tables or tables with a `FULLTEXT` index, and MySQL 8.4 allows 64 instant column adds or drops per table before a rebuild. On PostgreSQL the default must be a constant: a volatile default such as `clock_timestamp()` rewrites the table.

## Report

Give the user:

1. The risk of each change and why.
2. The migration files, split by deploy.
3. The backfill command and the query that proves it finished, such as `SELECT COUNT(*) FROM users WHERE mobile IS NULL AND phone IS NOT NULL`.
4. The rollback for each deploy, and the point after which rollback needs the backup.

Do not run a migration on a production database without the user's clear approval.
