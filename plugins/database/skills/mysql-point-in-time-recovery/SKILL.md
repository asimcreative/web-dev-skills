---
name: mysql-point-in-time-recovery
description: Recovers MySQL data to the moment before a mistake by restoring a dump and replaying the binary logs up to an exact position. Use after a DELETE or UPDATE without WHERE, a dropped or truncated table, a bad deploy or import that damaged rows, or when checking whether binary logs would allow such a recovery. Includes a rehearsal and settings to prepare in advance. For the dump itself use mysql-backup-restore.
license: MIT
---

# MySQL point-in-time recovery

The first ten minutes decide the result. Restoring over the live database, or letting old binary logs expire while everybody discusses, turns a small loss into a large one. Recover beside the live data, then copy back only what is needed.

## 1. Stop making it worse

1. Put the application in maintenance mode, or at least stop the job or user causing the damage.
2. Write down the time of the mistake, the statement, and the time zone of that clock.
3. Check what exists, and protect it:

```sql
SELECT @@log_bin, @@binlog_format, @@binlog_row_image, @@binlog_expire_logs_seconds, @@gtid_mode, @@system_time_zone, NOW();
SHOW BINARY LOGS;
FLUSH BINARY LOGS;
```

`FLUSH BINARY LOGS` closes the current file so it can be copied. Copy all logs since the last backup to another disk now. If they are close to expiry, raise `binlog_expire_logs_seconds` first. If the disk is filling, do not solve it by purging logs.

If `log_bin` is 0, there is nothing to replay. The choices are the last dump, a delayed replica, or a storage snapshot.

**Is there an easier way?** If only a few rows changed and the log is in row format, the old values are in the log itself (step 3). Rebuilding ten rows by hand from it is safer than a full recovery.

## 2. Restore the last dump beside the live database

Use a separate server if you can. The dump must state the log position it belongs to, which needs `--source-data=2` when the dump is made:

```bash
gzip -dc shop_2026-12-20.sql.gz | grep -m 1 'CHANGE REPLICATION SOURCE\|CHANGE MASTER'
# -- CHANGE REPLICATION SOURCE TO SOURCE_LOG_FILE='binlog.000412', SOURCE_LOG_POS=157;
mysql -e "CREATE DATABASE shop_restore"
gzip -dc shop_2026-12-20.sql.gz | mysql shop_restore
```

Make sure the dump has no `USE` line (dumps made with `--databases` do), or it will overwrite the live database. Without a recorded position you can only start from the dump's start time, which risks applying some changes twice or missing some. Say so to the user.

## 3. Find the exact position

Use times only to narrow the search. They are read in the time zone of the machine that runs `mysqlbinlog`.

```bash
mysqlbinlog --base64-output=DECODE-ROWS --verbose \
  --start-datetime="2026-12-21 14:00:00" --stop-datetime="2026-12-21 14:20:00" \
  binlog.000415 > look.txt
grep -nE '^(### DELETE|DROP TABLE|TRUNCATE)' look.txt | head
```

A real transaction looks like this:

```text
# at 442
#261221 18:40:39 server id 1  end_log_pos 521 ... Anonymous_GTID ...
# at 521
BEGIN
# at 651
#261221 18:40:39 ... Delete_rows: table id 202
### DELETE FROM `shop`.`orders`
### WHERE
###   @1=1
###   @2=99
# at 740
COMMIT
# at 771
```

- **Stop position: 442.** That is the start of the transaction, at its GTID event, which comes before `BEGIN`. The rows themselves are later, at 651.
- **Continue position: 771.** The first event after `COMMIT`.
- With row format, `@1`, `@2` are the columns in table order. These are the old values of the deleted rows.

`DECODE-ROWS` output is for reading only. It leaves out the data needed for replay, so never pipe it into `mysql`.

## 4. Replay up to the mistake

Give **all** log files to one command. `--start-position` applies to the first file and `--stop-position` to the last. Separate runs can break temporary tables and transactions that cross files.

```bash
mysqlbinlog --disable-log-bin \
  --rewrite-db='shop->shop_restore' --database=shop_restore \
  --start-position=157 --stop-position=442 \
  binlog.000412 binlog.000413 binlog.000414 binlog.000415 > replay.sql
mysql < replay.sql
```

- `--rewrite-db` is applied **before** `--database`, so `--database` must name the new database. With the old name nothing is replayed, and no error appears.
- `--rewrite-db` changes row events and `USE`. A statement that names the database itself, such as `DROP TABLE shop.orders`, is **not** rewritten and would hit the live database on the same server. This is the main reason to use a separate server. On the same server, search the file first: ``grep -nE '`?shop`?\.' replay.sql``.
- On a server with GTIDs, replaying to the **same** server skips transactions it has already seen. Replay to a separate server, or read the documentation on `--skip-gtids` before using it.

To also get the good changes made **after** the mistake, run it again with `--start-position=771`. Later changes may depend on rows that the mistake removed, so watch for errors and check the result with the user.

## 5. Check, then copy back

Compare the restored copy with the live data before touching anything:

```sql
SELECT r.id FROM shop_restore.orders r LEFT JOIN shop.orders l ON l.id = r.id WHERE l.id IS NULL;
```

Usually the right end is to copy only the lost rows into the live database, in parent-first order, inside a transaction:

```sql
START TRANSACTION;
INSERT INTO shop.orders
SELECT r.* FROM shop_restore.orders r LEFT JOIN shop.orders l ON l.id = r.id WHERE l.id IS NULL;
SELECT ROW_COUNT() AS rows_returned;
COMMIT;
```

- Rows that somebody deleted on purpose after the backup also come back. Limit the insert to the ids from the bad transaction.
- Triggers on the live table fire again: stock changes, mails, totals.
- If the application has already created new rows, check that no id was reused.

Swap the whole database only if nearly everything was damaged, and only after the user accepts losing what was written since.

## 6. Prepare before it happens

- Row format and full row image (the defaults since MySQL 8.0), and logs kept longer than the gap between two **tested** backups. The default is 30 days.
- Copy logs off the server continuously. This needs the `REPLICATION SLAVE` privilege:

```bash
mysqlbinlog --read-from-remote-server --host=db1 --user=binlog_copy --raw --stop-never binlog.000412
```

- A replica that stays one hour behind (`SOURCE_DELAY=3600`) gives a quick way back for mistakes noticed early.
- Turn on `--safe-updates` in the `mysql` client that people use by hand. It refuses an `UPDATE` or `DELETE` without a key or a limit.
- Rehearse these steps once on test data. The first try should not be during an incident.

## Report

Give the timeline, the positions used, rows lost and rows returned, anything that could not be recovered and why, and what to change so it is easier next time. Every write to the live database needs the user's approval. Keep the restored copy and the logs until the user confirms the result.
