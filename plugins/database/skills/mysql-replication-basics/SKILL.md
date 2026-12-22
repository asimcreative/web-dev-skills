---
name: mysql-replication-basics
description: Sets up a MySQL read replica with GTIDs, monitors lag correctly, and changes application code so users always see their own writes. Use when adding a replica, when Seconds_Behind_Source grows or shows NULL, for replication errors 1062 or 1032, when a saved record "disappears" after a redirect, or when SHOW SLAVE STATUS fails on MySQL 8.4. Also covers what replicas do not solve.
license: MIT
---

# MySQL replication basics

A replica gives you more read capacity and a warm spare. It does not give more write capacity and it is not a backup. Most trouble comes from the application, which writes to one server and then reads the old value from the other.

## 1. Check that a replica is the answer

| Problem | Better first step |
| --- | --- |
| Slow queries | Fix the queries. A replica runs the same slow query |
| Too many writes | Batching, fewer indexes, a faster disk. Every replica repeats all writes |
| Reports disturb the shop | A replica is a good fit |
| Backups load the server | A replica is a good fit |
| Survive a server failure | A replica plus a **rehearsed** failover |

Managed databases create replicas for you. Then only steps 4 to 6 apply.

## 2. Prepare the source

```ini
[mysqld]
server_id = 1
gtid_mode = ON
enforce_gtid_consistency = ON
binlog_expire_logs_seconds = 604800
```

`server_id` must differ on every server. GTIDs give every transaction an identity, so a replica finds its own position after a failover. On a running server with GTIDs off, switch in the documented steps (`OFF_PERMISSIVE`, `ON_PERMISSIVE`, `ON`), and first set `enforce_gtid_consistency = WARN` and read the error log.

```sql
CREATE USER 'repl'@'10.0.1.%' IDENTIFIED BY 'replace-with-a-long-secret' REQUIRE SSL;
GRANT REPLICATION SLAVE ON *.* TO 'repl'@'10.0.1.%';
```

## 3. Build the replica

Use the same MySQL version as the source, or one newer LTS. An older replica of a newer source is not supported. Copy the data (for a dump, include the GTID set):

```bash
mysqldump --all-databases --single-transaction --quick --routines --events --triggers \
  --set-gtid-purged=ON --source-data=2 > source.sql
```

Load it into an empty server. Set the read-only options in the configuration, so they survive a restart, then connect:

```text
# my.cnf on the replica
server_id = 2
gtid_mode = ON
enforce_gtid_consistency = ON
super_read_only = ON
```

```text
CHANGE REPLICATION SOURCE TO
  SOURCE_HOST = '10.0.1.10', SOURCE_USER = 'repl', SOURCE_PASSWORD = '...',
  SOURCE_SSL = 1, SOURCE_AUTO_POSITION = 1;
START REPLICA;
SHOW REPLICA STATUS\G
```

- From 8.4 the old words are gone: `SHOW SLAVE STATUS`, `CHANGE MASTER TO` and `SHOW MASTER STATUS` are syntax errors. Use `SHOW REPLICA STATUS`, `CHANGE REPLICATION SOURCE TO` and `SHOW BINARY LOG STATUS`. Update monitoring scripts before upgrading. MariaDB is different: it still uses `CHANGE MASTER TO` (it also accepts `SHOW REPLICA STATUS`) and has its own GTID format, so follow its documentation instead of these commands.
- `read_only` does not stop administrators. `super_read_only` does. One accidental write on the replica breaks replication later, often weeks later.
- "Authentication requires secure connection" means TLS is off for the replication user. Turn on `SOURCE_SSL`.

## 4. Watch it properly

| Field in `SHOW REPLICA STATUS` | Healthy |
| --- | --- |
| `Replica_IO_Running`, `Replica_SQL_Running` | Both `Yes`. `Connecting` is a failure |
| `Last_IO_Error`, `Last_SQL_Error` | Empty |
| `Seconds_Behind_Source` | Low and stable. `NULL` means it is not replicating |
| `Retrieved_Gtid_Set` against `Executed_Gtid_Set` | The gap is what is received but not applied |

`Seconds_Behind_Source` compares the applier with what was **received**. If the network is slow, it can show 0 while the replica is far behind. For an honest number, write a timestamp on the source every second and read its age on the replica (`pt-heartbeat` does this).

Alert on: a thread that stopped, lag above the agreed limit for several minutes, and disk use of relay logs.

## 5. Handle reads in the application

After a write, a read from the replica may return the old state. Choose per use case:

| Need | Approach |
| --- | --- |
| User sees own change after saving | Read from the source for the rest of the request, and for a few seconds after a write (keep the time in the session) |
| Checkout, payments, login, stock | Always the source |
| Lists, search, dashboards | Replica |
| Must be exact but on a replica | Wait for the transaction, with a time limit |

```sql
SELECT @@global.gtid_executed;
SELECT WAIT_FOR_EXECUTED_GTID_SET('3e11fa47-71ca-11e1-9e33-c80aa9429562:1-23', 1) AS timed_out;
```

`0` means the replica has it. `1` means the time ran out, so read from the source.

- In Laravel, set `read` and `write` hosts with `'sticky' => true`. Sticky covers the **same request only**. The page after a redirect is a new request, so it still needs one of the approaches above.
- A queue job that loads a record straight after the web request created it can miss it. Dispatch after commit and read from the source.
- Never decide something on a replica read and then write on the source, such as "stock is 3, so sell". Check again inside the source transaction.
- If the replica is down or too far behind, fall back to the source, but limit how much traffic may move or the source fails too.

## 6. Fix common breaks

| Symptom | Cause | Action |
| --- | --- | --- |
| 1062 duplicate, 1032 row not found | The data differs, usually from a write on the replica | Find how much differs with `pt-table-checksum`. If in doubt, rebuild |
| 1236, cannot find log or purged GTIDs | The replica was away longer than the logs are kept | Rebuild it. Keep logs longer |
| Lag grows during one job | One huge transaction | Split the job into batches |
| Lag after an `ALTER` | The change runs again on the replica | Use a throttled schema change tool |
| Constant lag | A table without a primary key, a slower disk, too few appliers | Add the key. Compare `replica_parallel_workers` (4 by default) with the load |

Do not skip errors with `sql_replica_skip_counter` or an empty transaction until you know which row differs. Skipping hides the difference and more errors follow.

Find tables without a primary key:

```sql
SELECT t.table_name FROM information_schema.tables t
LEFT JOIN information_schema.table_constraints c
  ON c.table_schema = t.table_schema AND c.table_name = t.table_name AND c.constraint_type = 'PRIMARY KEY'
WHERE t.table_schema = DATABASE() AND t.table_type = 'BASE TABLE' AND c.constraint_name IS NULL;
```

## Report

Give the topology, versions, how lag is measured and the alert limit, which application paths read from which server, the test that proves a user sees their own write, and the failover steps with who may run them. Ask before changing GTID mode, restarting a server, rebuilding a replica or promoting one.
