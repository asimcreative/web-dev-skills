---
name: mysql-backup-restore
description: Sets up consistent mysqldump backups with a low-privilege user, checks them, stores them off the server, and proves them with a timed restore drill. Use when asked to back up a MySQL or MariaDB database, when a restore fails or is incomplete, when a dump file is cut short, when nobody has tested the backups, or before a risky change. To recover to the minute before a mistake use mysql-point-in-time-recovery.
license: MIT
---

# MySQL backup and restore

A backup that was never restored is a guess. Common failures are a dump cut short by a full disk, missing routines and events, the only copy on the server that died, and a restore that takes nine hours when everybody assumed one.

## 1. Agree on two numbers

- **How much data may be lost?** A nightly dump means up to 24 hours. If that is too much, keep binary logs off the server as well.
- **How long may recovery take?** This is measured in the drill, not estimated. Restoring a dump rebuilds every index and is usually several times slower than making it.

Then list everything needed to bring the system back: all databases, accounts and grants, server configuration, uploaded files, the application's environment file and encryption key. Encrypted columns are useless without the key.

## 2. Pick a method

| Size and need | Method |
| --- | --- |
| Up to some tens of GB | `mysqldump` |
| Larger, or the restore is too slow | MySQL Shell `util.dumpInstance()` and `util.loadDump()`, which work in parallel |
| Very large, restore in minutes | Physical backup (Percona XtraBackup, MariaDB Backup) or storage snapshots |
| Managed database | The provider's snapshots **and** a logical dump kept in another account |

A replica is not a backup. A wrong `DELETE` reaches it within a second.

## 3. Create a backup user

```sql
CREATE USER 'backup'@'localhost' IDENTIFIED BY 'change-this-long-password';
GRANT SELECT, SHOW VIEW, TRIGGER, EVENT, LOCK TABLES ON shop.* TO 'backup'@'localhost';
GRANT SHOW_ROUTINE ON *.* TO 'backup'@'localhost';
```

- `SHOW_ROUTINE` (8.0.20 and later) lets the user read stored procedures without a global `SELECT`. Without either, `--routines` **leaves the procedures out with no error** and exit code 0. Check the dump for `PROCEDURE` once.
- Without `--no-tablespaces` the dump also asks for `PROCESS`.
- Add `RELOAD` and `REPLICATION CLIENT` only if you use `--source-data`, or if the server runs with GTIDs.

Put the password in an option file with mode 600, never on the command line, where other users can see it in the process list.

## 4. Dump

```bash
#!/usr/bin/env bash
set -euo pipefail
umask 077
db=shop
dir=/var/backups/mysql
file="$dir/${db}_$(date +%F_%H%M%S).sql.gz"

mysqldump --defaults-extra-file=/etc/mysql/backup.cnf \
  --single-transaction --quick --routines --events --triggers \
  --hex-blob --no-tablespaces --set-gtid-purged=OFF "$db" | gzip > "$file.part"

gzip -t "$file.part"
[[ "$(gzip -dc "$file.part" | tail -n 1)" == "-- Dump completed"* ]]
mv "$file.part" "$file"
sha256sum "$file" > "$file.sha256"
```

- **`pipefail` matters.** Without it a failed `mysqldump` still leaves a valid gzip file and exit code 0.
- **The last line** `-- Dump completed on ...` is the proof that the dump finished.
- `--routines` and `--events` are **off** by default. Triggers are on.
- `--single-transaction` gives one consistent moment for InnoDB only. MyISAM tables can change during the dump. Do not run `ALTER`, `RENAME`, `TRUNCATE` or `DROP` while it runs, or the dump can fail or be wrong.
- `--set-gtid-purged=OFF` lets you load the dump into another server without changing its GTID history. Leave it out when you are building a replica. MariaDB's client does not have this option.
- Use the MySQL client for a MySQL server and the MariaDB client for MariaDB. Mixing them causes odd errors.

Dump accounts separately. A normal database dump does not contain users or grants, so save `SHOW CREATE USER` and `SHOW GRANTS` for each application account.

## 5. Store it safely

- At least one copy in another account or provider, sent by a user that can add files but not delete them. An attacker with root on the server must not be able to erase the backups.
- Encrypt before upload. A dump holds every customer record. Keep the key apart from the backups.
- Keep daily, weekly and monthly copies. Some damage is found only after weeks.
- Alert when the newest file is older than expected or much smaller than the last one. A job that silently stopped sends no error mail.

## 6. Restore drill

Restore into a **new** database on a test server. Never test on the live one.

```bash
sha256sum -c shop_2026-12-20_020001.sql.gz.sha256
mysql --defaults-extra-file=restore.cnf -e "CREATE DATABASE shop_drill CHARACTER SET utf8mb4"
time gzip -dc shop_2026-12-20_020001.sql.gz | mysql --defaults-extra-file=restore.cnf shop_drill
```

Before restoring, check that the file has no `CREATE DATABASE` or `USE` line. A dump made with `--databases` contains both and writes to the **original** name, whatever database you name on the command line:

```bash
gzip -dc shop_2026-12-20_020001.sql.gz | grep -m 5 -nE '^(CREATE DATABASE|USE )' || echo "no database switch"
```

Then compare with the source:

```sql
SELECT table_type, COUNT(*) FROM information_schema.tables WHERE table_schema = DATABASE() GROUP BY table_type;
SELECT routine_type, COUNT(*) FROM information_schema.routines WHERE routine_schema = DATABASE() GROUP BY routine_type;
SELECT COUNT(*) AS triggers_found FROM information_schema.triggers WHERE trigger_schema = DATABASE();
SELECT COUNT(*) AS events_found FROM information_schema.events WHERE event_schema = DATABASE();
SELECT COUNT(*) AS order_count, MAX(id) AS last_id, SUM(total) AS total_sum FROM orders;
```

`table_rows` in `information_schema` is an estimate, so use `COUNT(*)`. Finally point a copy of the application at the restored database and open an order. Block outgoing mail and jobs first, or the copy may contact real customers.

## Problems on restore

| Error | Cause and fix |
| --- | --- |
| 1227, needs `SUPER` or `SET_ANY_DEFINER` | Views, triggers or routines have a `DEFINER` that is another account. Restore as an administrator, or replace the definer in a copy of the dump |
| 1449, definer does not exist | The account was not restored. Create it or change the definer |
| 1273, unknown collation `utf8mb4_0900_ai_ci` | Restoring a MySQL 8 dump into MariaDB or MySQL 5.7. Replace the collation in a copy, and test sorting |
| 2006, server has gone away | One row is larger than `max_allowed_packet` |
| 3546, `GTID_PURGED` cannot be changed | Dump made without `--set-gtid-purged=OFF` |

A restore that stops halfway leaves half a database. Drop the target and start again.

## Report

State what is backed up and what is not, where the copies are, the retention, the drill date, the measured restore time against the agreed number, and the compared counts. Restoring over a live database destroys current data, so it always needs the user's clear approval and a fresh dump of the current state first.
