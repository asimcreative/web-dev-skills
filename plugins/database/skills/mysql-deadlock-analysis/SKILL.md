---
name: mysql-deadlock-analysis
description: Reads the InnoDB deadlock report, works out which transactions took locks in the wrong order, and removes the cause. Use for error 1213 "Deadlock found when trying to get lock", error 1205 "Lock wait timeout exceeded", SQLSTATE 40001, queue workers that fail at random, or stock, wallet and counter updates that clash under load. For general Laravel transaction code use laravel-transactions-locking.
license: MIT
---

# MySQL deadlock analysis

A deadlock is not a database fault. Two transactions each hold what the other needs, and InnoDB ends one of them. A few will always happen under load, so the code must retry. Frequent ones mean the code takes locks in a different order in two places.

## 1. Tell the two errors apart

| | 1213 deadlock | 1205 lock wait timeout |
| --- | --- | --- |
| Meaning | A circle of waits, found at once | One transaction held a lock too long (50 seconds by default) |
| Rolled back | The **whole transaction** of the victim | Only the **last statement**. The transaction stays open with its earlier changes |
| Correct reaction | Retry the whole transaction | Roll back explicitly, then find who held the lock |

The 1205 case is dangerous. Code that catches the error and carries on can commit half of its work.

## 2. Capture the evidence

`SHOW ENGINE INNODB STATUS` needs the `PROCESS` privilege and keeps only the latest deadlock. To record all of them in the error log:

```sql
SET GLOBAL innodb_print_all_deadlocks = ON;
```

The log then contains row data, so treat it as private. Keep one report for each different pair of queries, not only the last one.

For a lock wait that is happening now:

```sql
SELECT wait_age_secs, locked_table, locked_index, waiting_query, blocking_pid, blocking_query, sql_kill_blocking_connection
FROM sys.innodb_lock_waits;
```

If `blocking_query` is `NULL`, the blocker is idle inside an open transaction. Usually the application is calling an API or sending mail between two statements.

## 3. Read the report

This is a shortened real report. Look at these parts and ignore the rest:

```text
*** (1) TRANSACTION: ... ACTIVE 3 sec starting index read
update stock set qty=qty-1 where id=2
*** (1) HOLDS THE LOCK(S):
RECORD LOCKS ... index PRIMARY of table `shop`.`stock` ... lock_mode X locks rec but not gap
 0: len 8; hex 0000000000000001;
*** (1) WAITING FOR THIS LOCK TO BE GRANTED:
RECORD LOCKS ... index PRIMARY of table `shop`.`stock` ... lock_mode X locks rec but not gap waiting
 0: len 8; hex 0000000000000002;
*** (2) TRANSACTION: ... holds 2, waits for 1
*** WE ROLL BACK TRANSACTION (2)
```

- **The statement shown is the one that waits**, not the one that took the held lock. The other half of the circle is an earlier statement in the same transaction. Find it in the code.
- **Table and index** of each held and awaited lock.
- **Field 0 is the key value**, in hex. Signed integers have the top bit flipped, so `80000009` in an `INT` column is 9.
- **`ACTIVE n sec`.** A large number means a long transaction, which is a cause by itself.

| Words in the report | Meaning |
| --- | --- |
| `locks rec but not gap` | One row |
| `locks gap before rec` | The empty space before a row. Blocks inserts there |
| neither phrase | The row and the gap before it, typical of range conditions |
| `insert intention waiting` | An insert is blocked by another transaction's gap lock |
| `lock mode S` | Shared lock, from `FOR SHARE`, a foreign key check or a duplicate key check |

## 4. Match a known shape

| Shape | Fix |
| --- | --- |
| Two rows changed in opposite order (cart items, money transfer) | Sort the ids, then lock and update in that order everywhere |
| `SELECT ... FOR UPDATE` finds nothing, then `INSERT` | Two sessions can hold the same gap lock, so both inserts wait. Insert first with a unique key and handle 1062, or use `ON DUPLICATE KEY UPDATE` |
| `UPDATE` with no index for its `WHERE` | InnoDB locks every row it reads. Add the index |
| Insert a child, then update the parent (order line, then order total) | The foreign key check took a shared lock on the parent, and the update needs an exclusive one. Lock the parent with `FOR UPDATE` at the start |
| Several workers pick the "next" job | `FOR UPDATE SKIP LOCKED` |
| One bulk `UPDATE` or `DELETE` against normal traffic | Small batches in primary key order |
| Two statements reach the same rows through different indexes | Select the ids first, then change by primary key in order |

Lock in a fixed order:

```sql
START TRANSACTION;
SELECT id, qty FROM stock WHERE id IN (1, 2) ORDER BY id FOR UPDATE;
UPDATE stock SET qty = qty - 1 WHERE id = 1 AND qty >= 1;
UPDATE stock SET qty = qty - 1 WHERE id = 2 AND qty >= 1;
COMMIT;
```

The code must check the affected row count of each update and roll back if it is 0, because that means there was not enough stock.

`READ COMMITTED` removes most gap locks. It is a fair choice for code written for it, but it also changes what repeated reads see inside a transaction. Do not switch a whole old application only to silence a deadlock.

## 5. Shorten and retry

- No HTTP calls, mail or file work inside a transaction. Send them after the commit.
- Do reads that need no lock before the transaction starts.
- Retry the **whole** transaction on 1213, 3 to 5 times at most, with a short random delay. Everything inside must be safe to repeat.

```php
function transact(PDO $db, callable $work, int $attempts = 4): mixed
{
    for ($try = 1; ; $try++) {
        $db->beginTransaction();
        try {
            $result = $work($db);
            $db->commit();
            return $result;
        } catch (Throwable $e) {
            try {
                if ($db->inTransaction()) {
                    $db->rollBack();
                }
            } catch (PDOException) {
                // The server already ended the transaction.
            }
            $deadlock = $e instanceof PDOException && ($e->errorInfo[1] ?? null) === 1213;
            if (! $deadlock || $try >= $attempts) {
                throw $e;
            }
            usleep(random_int(20_000, 80_000) * $try);
        }
    }
}
```

This needs `PDO::ERRMODE_EXCEPTION`, the default since PHP 8.0. A framework helper may do the same job already: Laravel's `DB::transaction($callback, 3)` retries on deadlocks, but a nested call cannot retry on its own.

## 6. Prove it

Reproduce it first. Open two sessions, run each transaction one statement at a time in the order from the report, and get error 1213. Apply the fix and repeat the same steps. One session should now wait, and both should finish. After the release, compare deadlocks per day in the error log.

## Report

Explain the circle in two sentences, name both code paths with file and line, give the fix and the retry, and the test that shows it. Ask before killing a connection, changing the isolation level or changing global settings on production.
