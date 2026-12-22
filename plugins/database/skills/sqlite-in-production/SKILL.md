---
name: sqlite-in-production
description: Runs SQLite safely as the main database of a web app, with WAL mode, the right per-connection settings, short write transactions, real backups and a clear signal for when to move to MySQL or PostgreSQL. Use for "database is locked" or SQLITE_BUSY errors, a WAL file that keeps growing, backups made by copying the .db file, SQLite on Docker volumes or network storage, or a Laravel or Rails app that ships with SQLite by default.
license: MIT
---

# SQLite in production

SQLite handles far more traffic than people expect, as long as there is one server, writes are short, and every connection is set up the same way. Most failures come from settings that are per connection and were set only in a migration, and from backups that copy a live file.

## 1. Check the fit

| Fits | Does not fit |
| --- | --- |
| One application server, reads far more than writes | Several application servers writing to one database |
| Writes take milliseconds each | Long write jobs while users also write |
| Data on a local disk | Network filesystem (NFS, SMB, many cloud file shares) |
| Up to a few hundred GB | Need for replicas, failover or remote access by other tools |

WAL needs all processes on the same host, because they share memory. On a network filesystem locks can fail silently, which corrupts the file. A Docker volume on the local disk is fine; a volume backed by network storage is not.

Also check the library version the application really uses, not the command-line tool:

```php
$pdo = new PDO('sqlite:/var/www/app/database/app.db');
echo $pdo->query('select sqlite_version()')->fetchColumn(), PHP_EOL;
```

A rare corruption bug in WAL mode with two connections writing or checkpointing at the same moment (the "WAL-reset bug") exists in all versions from 3.7.0 through 3.51.2. It is fixed in 3.51.3 and in the backports 3.44.6 and 3.50.7. The PHP, Python or Node build may bundle its own older SQLite.

## 2. Configure every connection

`journal_mode = WAL` is stored in the file. Everything else is lost when the connection closes, so it must run on **each** new connection:

```php
function openDatabase(string $path): PDO
{
    $pdo = new PDO('sqlite:' . $path, null, null, [
        PDO::ATTR_ERRMODE => PDO::ERRMODE_EXCEPTION,
        PDO::ATTR_TIMEOUT => 5,
    ]);
    $pdo->exec('PRAGMA journal_mode = WAL');
    $pdo->exec('PRAGMA busy_timeout = 5000');
    $pdo->exec('PRAGMA synchronous = NORMAL');
    $pdo->exec('PRAGMA foreign_keys = ON');
    return $pdo;
}
```

- `busy_timeout` makes a connection wait for a lock instead of failing at once with "database is locked".
- `synchronous = NORMAL` in WAL mode cannot corrupt the file. A power loss may undo the last commits. Use `FULL` if every commit must survive a power cut, such as for payments.
- **`foreign_keys` is off by default.** Without it, every `REFERENCES` and `ON DELETE CASCADE` in the schema does nothing.
- Laravel sets these from `config/database.php` (`busy_timeout`, `journal_mode`, `synchronous`, `foreign_key_constraints`). Check the values there instead of adding raw statements.

New tables can be `STRICT`, which refuses a text value in an integer column instead of storing it.

## 3. Keep writes short and start them right

Only one write transaction can run at a time. That is fine when each one takes milliseconds.

**The trap:** a transaction that starts with `BEGIN` (deferred), reads, and then writes, fails at once with "database is locked" if another connection wrote in between. `busy_timeout` does not help here, because waiting cannot fix an old snapshot. Start transactions that will write with `BEGIN IMMEDIATE`, which waits for the lock at the start:

```php
$pdo->exec('BEGIN IMMEDIATE');
try {
    $stmt = $pdo->prepare('UPDATE stock SET qty = qty - :n WHERE product_id = :id AND qty >= :n');
    $stmt->execute(['n' => 1, 'id' => 42]);
    if ($stmt->rowCount() !== 1) {
        throw new RuntimeException('Out of stock');
    }
    $pdo->exec('COMMIT');
} catch (Throwable $e) {
    $pdo->exec('ROLLBACK');
    throw $e;
}
```

Laravel 11 and later can do this for every transaction with the `transaction_mode` setting (`IMMEDIATE`) of the SQLite connection. Check the version's documentation.

- No HTTP calls, mail or file uploads inside a write transaction.
- Bulk imports: batches of a few thousand rows per transaction, so users can write between them.
- Queue workers, the scheduler and the web all write to the same file. Count them when you judge the load.

## 4. Watch the WAL file

The WAL file is merged back into the database at checkpoints, which happen automatically. A checkpoint can only finish up to the oldest open read. A worker that keeps a read transaction open forever makes the WAL grow without end. That shows as `app.db-wal` growing to gigabytes and reads getting slower.

- Find and close long-lived reads (a cursor not fully read, a transaction left open in a long-running process).
- `PRAGMA wal_checkpoint(TRUNCATE);` in a quiet moment shrinks the file. It returns three numbers. If the first is 1, it could not finish because something is still reading.
- `PRAGMA journal_size_limit = 67108864;` keeps the file from staying large after a checkpoint.

Run `PRAGMA optimize;` when long-lived connections close, or every few hours, so the planner has statistics.

## 5. Back up correctly

Copying `app.db` with `cp` while the app runs can produce a broken copy, and a copy without the `-wal` file misses recent commits. Use one of these:

```bash
sqlite3 /var/www/app/database/app.db "VACUUM INTO '/var/backups/app-$(date +%F_%H%M).db'"
sqlite3 /var/www/app/database/app.db ".backup '/var/backups/app-latest.db'"
sqlite3 /var/backups/app-latest.db "PRAGMA integrity_check"
```

- `VACUUM INTO` writes a clean, compact, consistent copy. The target file must not exist.
- For backups every few seconds, a tool that streams the WAL to object storage, such as Litestream, gives point-in-time restore.
- Copy backups off the server, and test a restore by opening the copy with the application.
- Never delete `-wal` or `-shm` files to "fix" a problem. The WAL can hold committed data that is not yet in the main file.

## 6. Schema changes

`ALTER TABLE` in SQLite can add, rename and drop columns, with limits. Changing a type or a constraint needs the documented rebuild: create a new table, copy, drop, rename, inside one transaction with `foreign_keys` off, then `PRAGMA foreign_key_check;`. Frameworks do this for you, but the copy locks writes for its whole duration, so time it on a copy of the real file.

## 7. When to leave

Plan a move to MySQL or PostgreSQL when you need a second application server, when "database is locked" remains after the fixes above, when write transactions cannot be made short, or when other tools need network access to the data. Test the application on the new database before the move: SQLite accepts things the others refuse, such as text in integer columns of non-strict tables, and compares text with case sensitivity in `=` but not in `LIKE`.

## Report

Give the SQLite version in use, the settings per connection and where they are set, transactions changed to `IMMEDIATE`, the WAL size before and after, the backup method with a tested restore, and a clear statement of whether SQLite still fits. Restoring a backup over the live file or deleting WAL files needs the user's approval.
