---
name: laravel-soft-delete-archive
description: Adds or fixes soft deletes in Laravel together with unique indexes that ignore deleted rows, restore rules, related records, pruning and archiving. Use when a deleted email or SKU cannot be used again (1062 Duplicate entry), restore fails or brings back a broken record, child rows vanish or survive unexpectedly, model:prune removed live rows, or the table keeps growing with deleted data. For deleting millions of rows in batches use mysql-large-delete-archive.
license: MIT
---

# Laravel soft delete and archive

Soft deletes look like one trait and one column. The real work is everything that still sees the row: unique indexes, foreign keys, counts, reports, search, and the pruning job that may delete more than you think.

## 1. Decide if soft delete is right

Ask why records are kept. "Undo for a few days" fits soft delete. "Legal history" fits an archive table or an audit log. "The user asked us to erase their data" means a real delete, and soft delete is wrong. Write down how long deleted rows stay and who can restore them.

## 2. Unique values that ignore deleted rows

A plain unique index on `email` blocks a new account with the email of a deleted one. Adding `deleted_at` to the index does not help on MySQL, because `NULL` values never collide, so two live rows would be allowed.

MySQL 8.0.13 and newer support a functional key part:

```sql
CREATE UNIQUE INDEX customers_email_live_unique
ON customers (email, (IF(deleted_at IS NULL, 1, NULL)));
```

Live rows share the value 1 and collide; deleted rows have `NULL` and never collide. On PostgreSQL use a partial index: `CREATE UNIQUE INDEX ... ON customers (email) WHERE deleted_at IS NULL`. On MariaDB or older MySQL use a stored generated column with the same `IF` expression and a normal unique index on `(email, that_column)`.

Then match validation: `Rule::unique('customers')->withoutTrashed()`.

## 3. Restore can fail

With the index above, restoring a deleted row whose email is now taken by a live row throws `UniqueConstraintViolationException`. Decide the rule with the user (block with a message, or rename), and catch it in the restore action. Also restore children deleted together with the parent, and only those: store a `deleted_by_cascade_at` value or a batch id so a restore does not revive rows deleted earlier on their own.

## 4. Related records

| Situation | What happens |
| --- | --- |
| Parent soft deleted, foreign key `ON DELETE CASCADE` | Nothing; the database sees an `UPDATE`, children stay |
| Parent force deleted or pruned | The cascade fires and children are really deleted |
| Children should hide with the parent | Delete them in the parent's `deleting` event, or query through `whereHas('parent')` |
| A `belongsTo` to a soft deleted parent | Returns `null`; add `->withTrashed()` on the relation where history must show the parent |

Look at every `belongsTo` used in invoices, reports and history views. A deleted customer must still appear on last year's invoice.

## 5. Pruning: read this before scheduling

```php
use Illuminate\Database\Eloquent\Prunable;

public function prunable(): Builder
{
    return static::onlyTrashed()->where('deleted_at', '<=', now()->subDays(90));
}
```

- **On a soft-deletable model, `model:prune` runs `prunable()` with trashed rows included and force deletes every match.** `static::where('created_at', '<', ...)` therefore removes **live** rows too, and their cascaded children. Always start with `onlyTrashed()`.
- Run `php artisan model:prune --pretend` and compare the count with a manual query before the first real run.
- `Prunable` loads and deletes each model, so events and `pruning()` run (delete files there). `MassPrunable` is one query per chunk, with no events and no `pruning()`.
- Schedule it daily, with `--model` listing only the intended classes.

## 6. Archive instead of keep

For large tables where old rows are rarely read, move them to an `orders_archive` table with the same columns in batches: insert the batch, verify the count, delete the batch, all in one transaction per batch. Keep a view or a read-only model for the archive. Reports must then decide if they include archived data.

## 7. Places that still count deleted rows

`DB::table()` queries, raw SQL, `withoutGlobalScopes()`, report queries, search indexes (Scout removes trashed models unless `soft_delete` is on), exports, and `exists` validation rules (use `->withoutTrashed()`). Search for them and decide each one.

## 8. Test

Create, delete, create again with the same email (passes), restore the first (fails with a clear message), prune with `--pretend` (only old trashed rows), and confirm an invoice still shows a deleted customer's name.

## Report

State the retention rule, indexes changed, restore behaviour, the prune query with its pretend count, places updated to include or exclude deleted rows, and tests. Pruning, archiving or rebuilding unique indexes on production data needs the user's approval and a backup.
