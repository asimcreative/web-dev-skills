---
name: mysql-users-privileges
description: Creates least-privilege MySQL accounts for the web app, migrations, reports, backups and support staff, and sets up remote access without opening port 3306. Use when an app connects as root, for error 1045 "Access denied" or 1044, "Plugin mysql_native_password is not loaded", GRANT ALL cleanup, password rotation without downtime, or read-only access for a person or tool. To map who can read personal data use database-access-audit.
license: MIT
---

# MySQL users and privileges

One account with all rights turns a single SQL injection into a dropped database. The work is small: a few accounts with narrow grants, and no direct door from the internet.

## 1. See what exists

```sql
SELECT user, host, plugin, account_locked, password_last_changed, ssl_type FROM mysql.user ORDER BY user, host;
SELECT grantee, privilege_type, table_schema FROM information_schema.schema_privileges ORDER BY grantee, table_schema;
SELECT grantee, GROUP_CONCAT(privilege_type) AS global_rights
FROM information_schema.user_privileges WHERE privilege_type <> 'USAGE' GROUP BY grantee;
SELECT user, host, total_connections FROM performance_schema.accounts WHERE user IS NOT NULL;
```

`performance_schema.accounts` shows who has connected since the last restart. That is how you learn which "unused" account the nightly job uses. Look for: an application on `root`, a host of `%`, one account shared by several applications, and `FILE`, `SUPER`, `PROCESS` or `GRANT OPTION` on an application account.

## 2. One account per job

| Account | Rights |
| --- | --- |
| Web application | `SELECT, INSERT, UPDATE, DELETE` on its own database |
| Migrations and deploys | The above plus `CREATE, ALTER, DROP, INDEX, REFERENCES`, and `CREATE VIEW`, `TRIGGER`, `CREATE ROUTINE` only if used |
| Reports or BI tool | `SELECT` on a replica, best on views without personal columns |
| Backup | See the mysql-backup-restore skill |
| Support person | Own named account, chosen tables or columns, never shared |
| Monitoring | `PROCESS`, `REPLICATION CLIENT`, `SELECT` on `performance_schema` |

```sql
CREATE USER 'shop_app'@'10.0.1.15' IDENTIFIED BY 'replace-with-32-random-characters' REQUIRE SSL;
GRANT SELECT, INSERT, UPDATE, DELETE ON `shop`.* TO 'shop_app'@'10.0.1.15';

CREATE USER 'shop_deploy'@'10.0.1.15' IDENTIFIED BY 'replace-with-another-secret' REQUIRE SSL;
GRANT SELECT, INSERT, UPDATE, DELETE, CREATE, ALTER, DROP, INDEX, REFERENCES ON `shop`.* TO 'shop_deploy'@'10.0.1.15';
```

- Two accounts mean the framework needs a second connection for migrations. Set it in the deploy step only, not in the running application's environment.
- WordPress runs updates and plugin installs from the web request, so its account needs `CREATE`, `ALTER`, `DROP` and `INDEX`. It still does not need global rights.
- `TRUNCATE` needs `DROP`. Look for it in the code before you remove `DROP`.

## 3. Traps in GRANT

- **`_` is a wildcard in the database name.** ``GRANT ... ON `shop_app`.*`` also matches a database called `shopxapp`. On shared hosting with names such as `client_shop`, escape it: ``ON `shop\_app`.*``.
- **`'app'@'%'` and `'app'@'localhost'` are two accounts** with separate passwords and grants. MySQL picks the most specific host. `SELECT USER(), CURRENT_USER();` shows what was asked for and which account was matched.
- **`localhost` means the socket**, and `127.0.0.1` means TCP. An account for one may not work through the other.
- **`GRANT ALL ON db.*` includes `DROP`.** `WITH GRANT OPTION` lets the account hand its rights on.
- **A role does nothing until it is active.** After `GRANT 'reader' TO ...`, also set it as default, or the user gets error 1142:

```sql
CREATE ROLE 'reader';
GRANT SELECT ON `shop`.* TO 'reader';
CREATE USER 'sana'@'10.0.1.%' IDENTIFIED BY RANDOM PASSWORD REQUIRE SSL;
GRANT 'reader' TO 'sana'@'10.0.1.%';
SET DEFAULT ROLE ALL TO 'sana'@'10.0.1.%';
```

- **Column grants** such as `GRANT SELECT (id, email) ON shop.customers` make `SELECT *` fail with 1142. That is expected. A view is often easier for people to use.
- `FLUSH PRIVILEGES` is not needed after `CREATE USER` or `GRANT`. It is needed only after editing the grant tables by hand, which you should not do.
- A `GRANT` does not affect a global right that an open connection already holds. Reconnect to test.

## 4. Passwords and authentication

- The default plugin is `caching_sha2_password`. `mysql_native_password` is off by default in 8.4 and removed in 9.0. An old client that says "caching_sha2_password cannot be loaded" needs a newer driver, not a weaker account. List accounts still on the old plugin before an upgrade.
- "Public Key Retrieval is not allowed" and similar errors mean the first login was sent without TLS. Turn on TLS instead of allowing key retrieval.
- Change a password with no downtime by keeping both valid for a while:

```sql
ALTER USER 'shop_app'@'10.0.1.15' IDENTIFIED BY 'the-new-secret' RETAIN CURRENT PASSWORD;
-- update the application, restart workers, confirm new connections, then:
ALTER USER 'shop_app'@'10.0.1.15' DISCARD OLD PASSWORD;
```

- Statements with passwords can end up in shell and client history. Type them in a session, or generate the password on the server with `IDENTIFIED BY RANDOM PASSWORD`, which shows it once.
- `FAILED_LOGIN_ATTEMPTS 5 PASSWORD_LOCK_TIME 1` slows down guessing on accounts used by people. Do not put it on the application account, or anybody who can reach the port can lock the site out.

## 5. Remote access

Port 3306 should not be reachable from the internet, whatever the password is.

1. Bind to the private address: `bind-address = 127.0.0.1` or the private network IP.
2. Allow only the application servers in the firewall. Docker can publish a port past the host firewall, so test from outside instead of reading the rules.
3. People connect through SSH or a VPN. This opens a local port 3307 that leads to the server's own MySQL:

```bash
ssh -N -L 3307:127.0.0.1:3306 deploy@db.example.com
mysql --host=127.0.0.1 --port=3307 --user=sana --password
```

4. If another provider must connect directly, allow its fixed IP address only, with `REQUIRE SSL`, a read-only account, and an end date.

## 6. Move an application off root

1. Create the new account and grant what the table above says.
2. Point staging at it. Run the test suite, a deploy, the scheduler and the queue.
3. Collect errors 1142, 1044 and 1227, and add only the missing right.
4. Switch production. Watch `performance_schema.accounts` until the old account has no new connections.
5. Lock before you drop. Locking can be undone at once:

```sql
ALTER USER 'shop_app'@'10.0.1.15' ACCOUNT LOCK;
ALTER USER 'shop_app'@'10.0.1.15' ACCOUNT UNLOCK;
```

Dropping an account breaks views, triggers and routines that have it as `DEFINER` (error 1449). Search `information_schema.views`, `triggers`, `routines` and `events` for it first.

## Report

Give a table of accounts with host, rights, purpose and owner, what was removed, how passwords were handed over (never in the report), the result of a connection test from outside the network, and the accounts that are locked with the date to drop them. Ask before changing, locking or dropping any production account.
