---
name: mysql-data-anonymize
description: Turns a copy of a production MySQL database into one that is safe for development, staging or a contractor, by replacing personal data, secrets and tokens while keeping relations, unique keys and realistic shapes. Use when somebody wants "a copy of the live database" for local work or debugging, before sharing a dump with a third party, or when a staging site sent mail to real customers. For seed data made from nothing use laravel-demo-data-seeding.
license: MIT
---

# MySQL data anonymize

The leaks rarely come from the `email` column that everybody remembers. They come from free-text notes, JSON payloads, logs, sessions, failed job tables, binary logs of the copy server, and the raw dump left in a downloads folder.

## 1. Decide if a copy is needed

Ask what the copy is for. A bug that needs one customer's data may need a few rows with the user's consent, not a database. Performance work needs row counts and shapes, which can be generated. Get written approval from the data owner for any copy of production data, and agree who receives it and when it is deleted.

## 2. Make an inventory

List every text, JSON and binary column, not only the ones with suspicious names:

```sql
SELECT table_name, column_name, data_type, character_maximum_length
FROM information_schema.columns
WHERE table_schema = DATABASE()
  AND data_type IN ('char', 'varchar', 'tinytext', 'text', 'mediumtext', 'longtext', 'json', 'blob', 'mediumblob', 'longblob', 'varbinary')
ORDER BY table_name, ordinal_position;
```

Then look at the **values**. Search free text for things that look like emails or phone numbers:

```sql
SELECT 'orders.notes' AS col, COUNT(*) AS hits FROM orders
WHERE notes REGEXP '[[:alnum:]._%+-]+@[[:alnum:].-]+[.][[:alpha:]]{2,}' OR notes REGEXP '[0-9]{10,}';
```

Run this pattern on each text column from the inventory. Write the result as a table: column, contains what, strategy. The user approves that table.

| Data | Strategy |
| --- | --- |
| Name | Fake name, or `Customer 1234` from the id |
| Email | `user1234@example.invalid`, unique and never deliverable |
| Phone | Fixed fake number with the right length and prefix |
| National ID, tax number, card data | Fake value of the same format, or `NULL` |
| Street address | Fake street; keep the city if reports need it |
| Password hash | One known hash for every user, so testers can log in |
| API keys, OAuth tokens, 2FA secrets, webhook secrets | `NULL` or a dummy. Never keep |
| Free text (notes, messages, reviews) | Replace with fixed text of a similar length, or `NULL` |
| IP address, user agent | `NULL` |
| Sessions, password resets, cache, failed jobs, mail logs | Empty the table |
| Money, dates, statuses, ids | Keep. These make the copy useful |

Birth date plus postcode plus gender can still point to one person. Move dates by a random number of days per person if the copy goes outside the company.

## 3. Work on an isolated server

Restore the dump on a server that only you can reach, never on production and never on a shared staging server. Turn off binary logging there, because the restore and the updates would write the original values into the logs:

```bash
mysqld --skip-log-bin --datadir=/srv/anon-data --port=3407 --bind-address=127.0.0.1
```

An `UPDATE` changes the row, but the old values stay for a while in free pages and undo logs. So never hand over the data files or a disk snapshot of this server. Hand over a **new logical dump** made after the work.

## 4. Replace the data

Use stable ids so that the same person gets the same fake value everywhere, and unique keys stay unique:

```sql
SET SESSION sql_safe_updates = 0;

UPDATE customers SET
  name = CONCAT('Customer ', id),
  email = CONCAT('user', id, '@example.invalid'),
  phone = CONCAT('0300', LPAD(id % 10000000, 7, '0'))
WHERE id > 0;

UPDATE orders SET notes = 'Note removed' WHERE notes IS NOT NULL;

UPDATE users SET
  password = '$2y$12$replace.with.a.real.bcrypt.hash.of.a.known.test.password',
  remember_token = NULL, two_factor_secret = NULL;

TRUNCATE TABLE sessions;
TRUNCATE TABLE password_reset_tokens;
TRUNCATE TABLE failed_jobs;
```

- A column copied into another table, such as `orders.customer_email`, must get the same fake value. Update it with a join from the source table.
- Emails inside JSON need `JSON_SET` for each known path, or `NULL` for the whole column if nobody needs it.
- Unique keys on fake values: build them from the id, not from a random value, or the update fails with 1062 halfway through a table.
- `TRUNCATE` fails on a table that a foreign key points to. Use `DELETE` there.
- Large tables: batch the updates by id range, as in mysql-large-delete-archive.
- WordPress keeps users in `wp_users` and `wp_usermeta`, orders in `wp_wc_orders` or `wp_postmeta`, and comments with email and IP. Laravel apps often keep payloads in `jobs`, `failed_jobs` and `activity_log`.

For repeated copies, a tool that rewrites the dump while streaming it avoids storing personal data even on the isolated server. The open-source `mysql-dump-anonymizer` reads mysqldump files and replaces configured columns with consistent fakes. Unconfigured columns pass through unchanged, so the inventory is still needed.

## 5. Prove nothing is left

Pick a few real values from production (one email, one phone number, one surname) and search the finished **dump file** for them, not the database:

```bash
gzip -dc shop-anon.sql.gz | grep -c -F -e 'known.customer@gmail.com' -e '03001234567' || true
```

Then check by query on the copy:

```sql
SELECT COUNT(*) AS real_emails FROM customers WHERE email NOT LIKE '%@example.invalid';
SELECT COUNT(*) AS tokens_left FROM users WHERE remember_token IS NOT NULL OR two_factor_secret IS NOT NULL;
```

Both must be 0. Also run the application on the copy: log in with the test password, open an order, run the test suite.

## 6. Protect the target environment

- Set mail to a catch-all (Mailpit or a log driver), and turn off SMS, push and webhooks. Real phone numbers may have survived somewhere.
- Use test keys for payment providers, never live ones.
- Stop scheduled jobs until the configuration is checked.
- Delete the original dump and the isolated server after the work. Record the date.

## Report

Give the column table with strategies, the tables emptied, the leak checks with results, the test login, and where the safe dump is. State what was left on purpose (cities, dates) and why. Taking any copy of production personal data needs the data owner's approval first. If a leak is found later, tell the user at once.
