---
name: mysql-large-delete-archive
description: Deletes or archives millions of MySQL rows in small batches without locking tables, filling the disk or delaying replicas. Use when a log, session, notification or audit table has grown too large, when a big DELETE runs for hours or fails with error 1205 or 1206, when setting a retention policy, or when the disk is still full after deleting. Covers partition drops, table swaps and getting the space back.
license: MIT
---

# MySQL large delete and archive

`DELETE FROM logs WHERE created_at < ...` on 50 million rows is one transaction. It holds locks for hours, fills the undo space, arrives at the replica as one block, and if you cancel it, the rollback can take longer than the delete did.

## 1. Decide what goes

- The rule in exact words, with the time zone: "rows created before 1 January 2026 00:00 UTC".
- Is there a legal or tax reason to keep these rows? Invoices and audit logs often have a minimum period. Ask.
- Delete, archive to another table, or export to a file? Who will read the archive, and how?
- What points to these rows? Check foreign keys and `ON DELETE CASCADE`. A cascade can delete far more than you counted.

```sql
SELECT COUNT(*) AS to_delete, MIN(id), MAX(id), MIN(created_at), MAX(created_at)
FROM activity_logs WHERE created_at < '2026-01-01';

SELECT constraint_name, table_name, delete_rule
FROM information_schema.referential_constraints
WHERE constraint_schema = DATABASE() AND referenced_table_name = 'activity_logs';
```

## 2. Pick the method by share

| Situation | Method |
| --- | --- |
| Small share goes, table in use | Batched delete (step 3) |
| Most rows go, few stay | Copy the rows to keep into a new table and swap (step 4) |
| Every row goes | `TRUNCATE`. It commits at once and cannot be rolled back |
| Same cleanup every month | Partition by date and drop partitions (step 5) |

## 3. Batched delete

Walk the primary key. Do not repeat `DELETE ... WHERE created_at < x LIMIT 1000` without an index on that column, because each round scans again over everything that stays.

```sql
SET @last := 0;
SET @upper := NULL;

SELECT MAX(id) INTO @upper FROM (
  SELECT id FROM activity_logs WHERE id > @last ORDER BY id LIMIT 2000
) AS batch;

DELETE FROM activity_logs WHERE id > @last AND id <= @upper AND created_at < '2026-01-01';
SET @last := @upper;
```

Run the last three statements from a script until `@upper` is `NULL`. In the script:

- Commit after every batch. Begin with 1,000 to 5,000 rows, and aim for well under a second.
- Sleep between batches, at least as long as the batch took.
- Check replica lag every few batches, and wait while it is above the limit.
- Log the last id after each batch, so a stopped run can continue.
- Stop on an error. Retry only 1205 and 1213.

`pt-archiver` does all of this and can copy rows to an archive first:

```bash
pt-archiver --source h=127.0.0.1,D=shop,t=activity_logs \
  --dest h=127.0.0.1,D=shop,t=activity_logs_archive \
  --where "created_at < '2026-01-01'" --limit 1000 --commit-each --sleep 1 \
  --no-check-charset --dry-run
```

Read the SQL that the dry run prints, then test on a copy. By default the tool **deletes** the source rows after copying. By default it also leaves out the row with the highest auto-increment value.

**Archiving by hand:** in one transaction per batch, insert the id range into the archive, compare the row counts, then delete the same range. Use explicit column names, so that a new column does not shift the data.

```sql
START TRANSACTION;
INSERT INTO activity_logs_archive (id, user_id, action, created_at)
SELECT id, user_id, action, created_at FROM activity_logs
WHERE id > 0 AND id <= 2000 AND created_at < '2026-01-01' FOR UPDATE;
DELETE FROM activity_logs WHERE id > 0 AND id <= 2000 AND created_at < '2026-01-01';
COMMIT;
```

If the insert and the delete report different counts, roll back.

## 4. Keep little, drop a lot

```sql
CREATE TABLE activity_logs_new LIKE activity_logs;
INSERT INTO activity_logs_new SELECT * FROM activity_logs WHERE created_at >= '2026-01-01';
RENAME TABLE activity_logs TO activity_logs_old, activity_logs_new TO activity_logs;
```

- Rows written between the copy and the rename are lost from the new table. Stop the writers, or copy again everything above the last id right after the swap.
- `CREATE TABLE ... LIKE` does not copy foreign keys or triggers. Foreign keys in other tables follow the **renamed old** table. If any exist, do not use this method.
- Set the `AUTO_INCREMENT` value of the new table at least as high as the old one.
- Keep the old table for some days. Dropping a very large file can cause a short stall on some disks, so do it at a quiet hour.

## 5. Partition for next time

For a table that only grows and is always cleaned by date:

```sql
CREATE TABLE activity_logs_p (
  id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
  user_id BIGINT UNSIGNED NOT NULL,
  action VARCHAR(50) NOT NULL,
  created_at DATETIME NOT NULL,
  PRIMARY KEY (id, created_at),
  KEY activity_logs_p_user_index (user_id, created_at)
)
PARTITION BY RANGE COLUMNS (created_at) (
  PARTITION p2026_11 VALUES LESS THAN ('2026-12-01'),
  PARTITION p2026_12 VALUES LESS THAN ('2027-01-01'),
  PARTITION p_future VALUES LESS THAN (MAXVALUE)
);

ALTER TABLE activity_logs_p REORGANIZE PARTITION p_future INTO (
  PARTITION p2027_01 VALUES LESS THAN ('2027-02-01'),
  PARTITION p_future VALUES LESS THAN (MAXVALUE)
);
ALTER TABLE activity_logs_p DROP PARTITION p2026_11;
```

Dropping a partition takes moments whatever its size. The price: every unique key must contain the partition column, foreign keys are not allowed, and queries without the date look in every partition. Schedule the job that adds the next partition, while `p_future` is still empty, and alert if it fails.

## 6. Get the disk space back

A delete leaves free space **inside** the table file. New rows reuse it, but the disk does not get it back until the table is rebuilt. That needs free disk of about the size of the remaining data:

```sql
SELECT table_name, ROUND(data_free / 1024 / 1024) AS free_mb
FROM information_schema.tables WHERE table_schema = DATABASE() ORDER BY data_free DESC LIMIT 10;
OPTIMIZE TABLE activity_logs;
```

InnoDB answers "Table does not support optimize, doing recreate + analyze instead". That is normal. If the disk is already nearly full, do not start a mass delete: the binary logs it writes also need space. Free something else first.

## Report

Give the rule, rows counted before, deleted, archived and left, how long it took, the highest lag, where the archive is and how to read it, the space returned, and the job that keeps the table small. Deleting production rows needs the user's approval of the exact `WHERE` and count, and a tested backup.
