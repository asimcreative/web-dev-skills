---
name: laravel-transactions-locking
description: Fixes race conditions in Laravel with database transactions, row locks, atomic updates, cache locks and deadlock retries on MySQL and PostgreSQL. Use when stock goes negative, a balance is spent twice, two requests create the same record, "Deadlock found when trying to get lock" or "Lock wait timeout exceeded" appears, or a job runs before its data is committed. For checkout double submits use laravel-idempotent-checkout; for deadlock reports use mysql-deadlock-analysis.
license: MIT
---

# Laravel transactions and locking

A transaction makes several writes succeed or fail together. It does not stop two requests from reading the same value and both acting on it. That needs a lock, an atomic update, or a unique index. Choose by what must never happen.

## 1. Name the invariant

Write the rule in one line: "stock never below zero", "one active subscription per user", "a voucher is used once". Then find every code path that changes that data, including jobs, commands, webhooks and admin panels.

## 2. Pick the tool

| Situation | Tool |
| --- | --- |
| Change a number with a condition | Atomic update: `where('stock', '>=', $qty)->decrement('stock', $qty)` and check the result is 1 |
| Must not exist twice | Unique index, then `createOrFirst` or catch `UniqueConstraintViolationException` |
| Read, decide in PHP, then write | `lockForUpdate()` inside a transaction |
| Several rows that must change together | Transaction, locking rows in a fixed order |
| Work across systems, or no row to lock yet | `Cache::lock()` on a shared store |
| Queue of work rows for several workers | `lock('for update skip locked')` |

Atomic updates and unique indexes are the cheapest and most reliable. Use row locks only when the decision really needs PHP.

## 3. Atomic update

```php
$reserved = Product::whereKey($id)
    ->where('stock', '>=', $qty)
    ->decrement('stock', $qty);

if ($reserved === 0) {
    throw new OutOfStock($id);
}
```

One statement, no lock held across PHP code, and the database decides.

## 4. Lock, then read, then write

```php
DB::transaction(function () use ($walletId, $amount) {
    $wallet = Wallet::lockForUpdate()->findOrFail($walletId);

    if ($wallet->balance < $amount) {
        throw new InsufficientBalance;
    }

    $wallet->decrement('balance', $amount);
    $wallet->entries()->create(['amount' => -$amount]);
}, attempts: 3);
```

- **`lockForUpdate()` outside a transaction does nothing useful.** In autocommit mode the lock is released when the select ends.
- **Lock before reading.** On MySQL's default REPEATABLE READ, a plain read inside the transaction fixes a snapshot; later plain reads return that old value even after another request commits. A locking read returns the latest committed row. Do not read the row without the lock first and trust that value.
- **Use the locked instance.** The `$wallet` passed into a controller may be minutes old.
- **Lock in a fixed order** (for example by id ascending) when several rows are involved, or two requests lock A then B and B then A and deadlock.
- **Keep it short.** No HTTP calls, mail or file uploads inside; other requests wait on the lock meanwhile.
- `attempts: 3` retries the whole closure on deadlock or lock wait timeout, but only for the outermost transaction. The closure must be safe to run again: no side effects before the commit.

## 5. Nested transactions

A nested `DB::transaction()` becomes a savepoint. If the inner one throws and you catch the exception, only the inner work is rolled back; the outer one still commits. If you do not catch it, everything rolls back. On PostgreSQL any failed statement inside a transaction aborts the whole transaction ("current transaction is aborted") unless it ran inside a savepoint; `createOrFirst` uses one for you.

A deadlock inside a nested transaction is thrown as `DeadlockException` out to the outermost level, because the database has already rolled back everything.

## 6. Work that depends on the commit

Jobs dispatched inside a transaction can start before it commits and find nothing, or act on a rollback. The default queue connections have `after_commit` set to `false`. Use `->afterCommit()` on the dispatch, `ShouldDispatchAfterCommit` on events, `$afterCommit = true` on listeners, or `DB::afterCommit(fn () => ...)`. Mail and broadcasts the same way.

## 7. Cache locks

```php
$lock = Cache::lock("import:{$supplierId}", 600);

if (! $lock->get()) {
    return; // another worker has it
}

try {
    // ...
} finally {
    $lock->release();
}
```

The store must be shared (Redis, Memcached, database). Set an expiry longer than the work, or a second worker enters while the first still runs. A cache lock does not protect database rows from writers that ignore it.

## 8. Prove it

Races do not show in a single test run. Reproduce with real concurrency: two database connections in a test (lock in one, try in the other with a short `innodb_lock_wait_timeout`), or a load tool firing 20 identical requests at once against staging, then check the invariant with SQL (`SELECT ... WHERE stock < 0`).

## Report

State the invariant, every path that writes the data, the tool chosen per path and why, how concurrency was tested with numbers, and any data already broken with a repair query. Repairing broken production rows needs the user's approval and a backup.
