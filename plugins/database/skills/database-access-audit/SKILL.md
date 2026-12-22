---
name: database-access-audit
description: Maps every account, role, view, routine, replica, backup and tool that can read sensitive MySQL tables such as customers, payments or health data, and produces a ranked list of fixes. Use before a security review, after a staff member or agency leaves, when a client asks "who can see our customer data", after a leaked credential, or when preparing for a data protection request. To fix accounts after the audit use mysql-users-privileges.
license: MIT
---

# Database access audit

`SHOW GRANTS` for the application account is the start, not the audit. Data also leaves through roles, global rights, views that run with their creator's rights, replicas, backups, BI tools, admin panels and old dumps. Map all paths, then rank them.

## 1. Name the sensitive data

With the user, list the tables and columns that matter: personal data (names, emails, phones, addresses, national ids), credentials and tokens, payment and bank data, health or other special categories, and business secrets. Search the schema for likely columns you were not told about:

```sql
SELECT table_name, column_name
FROM information_schema.columns
WHERE table_schema = DATABASE()
  AND column_name REGEXP 'email|phone|mobile|cnic|ssn|passport|address|birth|iban|card|token|secret|password|salary|ip_?addr'
ORDER BY table_name, column_name;
```

Free-text and JSON columns can hold any of this. Check a sample of their values.

## 2. List who can read it on the server

Rights can come from four levels. Collect all of them for the sensitive schema:

```sql
SELECT grantee, 'global' AS level, privilege_type, NULL AS object_name
FROM information_schema.user_privileges WHERE privilege_type IN ('SELECT', 'SUPER', 'FILE', 'PROCESS')
UNION ALL
SELECT grantee, 'schema', privilege_type, table_schema
FROM information_schema.schema_privileges WHERE 'shop' LIKE table_schema AND privilege_type = 'SELECT'
UNION ALL
SELECT grantee, 'table', privilege_type, CONCAT(table_schema, '.', table_name)
FROM information_schema.table_privileges WHERE table_schema = 'shop' AND privilege_type = 'SELECT'
UNION ALL
SELECT grantee, 'column', privilege_type, CONCAT(table_schema, '.', table_name, '.', column_name)
FROM information_schema.column_privileges WHERE table_schema = 'shop' AND privilege_type = 'SELECT'
ORDER BY grantee, level;
```

`'shop' LIKE table_schema` also finds grants with wildcards that match the database. Then add rights that come through roles, because the views above show only direct grants:

```sql
SELECT CONCAT(from_user, '@', from_host) AS role_name, CONCAT(to_user, '@', to_host) AS granted_to, with_admin_option
FROM mysql.role_edges ORDER BY granted_to;
```

For each account, `SHOW GRANTS FOR 'name'@'host' USING 'role'@'%';` shows the full set including a role. Also mark:

- **Global `SELECT`** reads every database, including future ones.
- **Database grants with `_` or `%`** in the name match more than one database (`shop_` matches `shopx` too).
- **`FILE`** can write query results to the server's disk, and **`PROCESS`** shows other sessions' running queries, which may contain personal data in their text.
- **Accounts on `%`** or a wide host pattern, and accounts without `REQUIRE SSL` used across a network.
- **Accounts nobody can name.** Check `performance_schema.accounts` for recent use, and `password_last_changed` in `mysql.user`.

## 3. Find indirect read paths

A view or routine with `SQL SECURITY DEFINER` runs with its creator's rights. Anybody allowed to select from the view or call the routine reads what the creator could read:

```sql
SELECT table_schema, table_name, definer, security_type
FROM information_schema.views WHERE table_schema = 'shop' AND security_type = 'DEFINER';

SELECT routine_schema, routine_name, routine_type, definer, security_type
FROM information_schema.routines WHERE routine_schema = 'shop' AND security_type = 'DEFINER';

SELECT event_schema, event_name, definer, status FROM information_schema.events WHERE event_schema = 'shop';
```

Then look outside the server. For each item record who can reach it:

| Path | Question |
| --- | --- |
| Replicas | Same accounts? Who has access to the replica host or its BI users? |
| Backups and dumps | Where are they, encrypted, who can read the bucket or folder, how long are they kept? |
| Binary logs and slow logs | They contain row values and query text. Who can read the files? |
| Staging and developer copies | Real data, or anonymized (see mysql-data-anonymize)? |
| BI, reporting, spreadsheet connectors | Which account, which tables, who has a login to the tool? |
| Admin panels (phpMyAdmin, Adminer, Filament, WordPress admin) | Reachable from the internet? Which roles see exports? |
| Application features | CSV exports, impersonation, support tools, logs that print request bodies |
| Hosting and cloud consoles | Who can take a snapshot or reset the root password? |

## 4. Rank the findings

| Rank | Examples |
| --- | --- |
| Critical | Root or global `SELECT` reachable from the internet, unencrypted dumps in a public or shared place, a former staff account still active |
| High | Application account with global rights, BI tool on the primary with all tables, `DEFINER` views exposing personal columns to a wide role |
| Medium | Wildcard database names, accounts on `%`, logs with personal data kept for months |
| Low | Unused accounts already locked, missing documentation |

For each finding write: what, evidence (query output or path), who is affected, the fix, and the effort.

## 5. Fix in a safe order

1. Lock (`ACCOUNT LOCK`), do not drop, accounts that look unused, and wait for complaints for an agreed time. Dropping breaks objects that name the account as `DEFINER`.
2. Replace shared accounts with one per person or tool.
3. Move BI and reports to a replica with views that leave out personal columns, created with `SQL SECURITY INVOKER` where possible.
4. Rotate any credential that was in a former member's hands or in a repository.
5. Shorten log and dump retention, and encrypt backups.

Re-run the queries from steps 2 and 3 after the fixes, and keep the output with the date. The next audit compares against it.

## Report

Give the list of sensitive tables, a table of every read path with owner and justification, the ranked findings with evidence, what was fixed and what still needs a decision. Do not print passwords or full personal records in the report. Locking, revoking or rotating production credentials needs the user's approval, and so does reading samples of sensitive data.
