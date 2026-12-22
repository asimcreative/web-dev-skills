---
name: mysql-config-tuning
description: Sizes the MySQL buffer pool, redo log, connections and temporary table memory from measurements on the real server, and leaves everything else at its default. Use for error 1040 "Too many connections", a MySQL process killed by the out-of-memory killer, high disk reads, a new server still on default settings, or when somebody pasted a my.cnf from the internet. If a few queries cause the load, start with mysql-slow-log-triage.
license: MIT
---

# MySQL config tuning

Four or five settings matter for a web application. Long copied configuration files do harm, because they raise per-connection memory and set options that newer versions choose better on their own. Queries come first: no setting repairs a missing index.

## 1. Measure

Needed: MySQL version, total RAM, CPU count, disk type, what else runs on the machine (PHP workers, Redis, a control panel), and uptime. Counters mean little in the first day after a restart.

```sql
SELECT VERSION(), @@innodb_buffer_pool_size / 1024 / 1024 AS pool_mb, @@innodb_redo_log_capacity / 1024 / 1024 AS redo_mb,
       @@max_connections, @@tmp_table_size / 1024 / 1024 AS tmp_mb, @@table_open_cache;

SHOW GLOBAL STATUS WHERE Variable_name IN (
  'Uptime', 'Max_used_connections', 'Max_used_connections_time', 'Threads_connected', 'Threads_running', 'Aborted_connects',
  'Connection_errors_max_connections', 'Innodb_buffer_pool_read_requests', 'Innodb_buffer_pool_reads',
  'Innodb_buffer_pool_wait_free', 'Innodb_os_log_written', 'Created_tmp_tables', 'Created_tmp_disk_tables', 'Opened_tables');

SELECT ROUND(SUM(data_length + index_length) / 1024 / 1024) AS innodb_mb
FROM information_schema.tables WHERE engine = 'InnoDB';

SELECT variable_name, variable_value FROM performance_schema.persisted_variables;
```

Take the status values twice, ten minutes apart in a busy hour, and use the difference.

See which values were changed from the default, and by which file:

```sql
SELECT variable_name, variable_source, variable_path FROM performance_schema.variables_info
WHERE variable_source NOT IN ('COMPILED', 'DYNAMIC');
```

## 2. Buffer pool

The default is 128 MB, which is too small for nearly any production server.

| Server | Starting value for `innodb_buffer_pool_size` |
| --- | --- |
| Only MySQL, more than 4 GB RAM | 60 to 75 percent of RAM |
| MySQL with PHP and a web server | RAM minus (PHP workers × memory per worker) minus 1 to 2 GB for the system, and then not all of the rest |
| All data and indexes are small | Data size plus some room for growth. More is wasted |

Judge by disk reads per second (`Innodb_buffer_pool_reads` difference divided by seconds), not by the "hit ratio". A ratio of 99 percent can still mean thousands of disk reads a second.

If the server swaps or MySQL gets killed, the pool is too **large**. A smaller pool is far better than swapping. The pool can be resized while running, in steps of `innodb_buffer_pool_chunk_size` × `innodb_buffer_pool_instances`, so the value may be rounded up.

`innodb_dedicated_server=ON` sets the pool and redo log from the machine's memory and CPUs. Use it only when nothing else runs there.

## 3. Redo log

The default `innodb_redo_log_capacity` is 100 MB. On a server with steady writes this forces constant flushing. Measure how much is written in a busy hour (`Innodb_os_log_written` difference) and set the capacity to hold about one hour. A larger log means a longer recovery after a crash. The setting exists since 8.0.30; older versions use `innodb_log_file_size`, and it needs a restart.

## 4. Connections

Error 1040 rarely means that `max_connections` is too low. Look first at what the connections do:

```sql
SELECT user, command, state, COUNT(*) AS n, MAX(time) AS longest_s
FROM performance_schema.processlist GROUP BY user, command, state ORDER BY n DESC;
```

| What you see | Cause |
| --- | --- |
| Many `Query` rows with the same state | One slow query or a lock is holding everybody |
| Many `Sleep` rows | Persistent connections, or more workers than needed |
| `Aborted_connects` rising | Wrong password, a scanner, or a blocked host |

Set the limit from arithmetic: web workers on all servers, plus queue workers, plus scheduled jobs, plus about 10 for people and monitoring. Total PHP workers should be lower than `max_connections`, so that visitors wait in the web server and not in the database.

Raising the limit without checking memory moves the failure from "Too many connections" to the whole server being killed. MySQL keeps one extra connection for an administrator, which only helps if the application does not use an administrator account.

## 5. Per-connection memory

`sort_buffer_size`, `join_buffer_size` and `read_rnd_buffer_size` can be allocated for each connection, some more than once in one query. Leave them at the defaults. For one heavy report, raise them in that session only.

If `Created_tmp_disk_tables` is high compared with `Created_tmp_tables`, fix the queries first. `tmp_table_size` limits one in-memory temporary table, and `temptable_max_ram` limits all of them together.

## 6. Durability

`innodb_flush_log_at_trx_commit = 1` and `sync_binlog = 1` are the defaults and mean that a committed order survives a crash. Setting 2 and 0 makes writes faster, and a power loss can cost about a second of committed data. That is a business decision. Never change it silently for a shop or anything with payments. Fine on a development machine.

## 7. Clean out old options

- `query_cache_size` and `query_cache_type` were removed in 8.0. With them in the file the server does not start. `NO_AUTO_CREATE_USER` in `sql_mode` (8.0), and `expire_logs_days` and `default_authentication_plugin` (both removed in 8.4) fail in the same way. Use `binlog_expire_logs_seconds` and `authentication_policy` instead.
- 8.4 changed several defaults for modern disks, such as `innodb_io_capacity` (now 10000), `innodb_flush_method`, `innodb_change_buffering` and `innodb_adaptive_hash_index`. Remove old overrides instead of carrying them forward. On a slow or network disk, compare `innodb_io_capacity` with what the disk really does.

## 8. Apply and check

Change one thing at a time. Put it in the configuration file, and test the file **before** the restart:

```bash
mysqld --defaults-file=/etc/mysql/my.cnf --validate-config && echo "config ok"
```

`SET PERSIST` also survives a restart, but it writes to `mysqld-auto.cnf`, which **overrides** `my.cnf`. Later edits to the file then seem to do nothing. Use one way only.

After a restart the pool is cold, so compare after a busy period, not after five minutes. Keep the old file for a quick return.

## Report

Give a table with setting, old value, new value and the measurement behind it. State total possible memory use, what you left alone and why, which changes need a restart, and how to undo each. Restarting or changing a production server needs the user's approval and a quiet hour.
