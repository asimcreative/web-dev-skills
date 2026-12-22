---
name: mysql-duplicate-cleanup
description: Finds, merges and prevents duplicate rows in MySQL or MariaDB without breaking related records. Use when customers, products, orders or emails appear twice, when a unique index fails with error 1062 "Duplicate entry", when an import ran two times, or when a double-submitted form created copies.
license: MIT
---

# MySQL duplicate cleanup

Deleting copies is the easy part. The damage comes from deleting a row that other tables point to, or from cleaning up without closing the cause.

## 1. Agree what a duplicate is

Ask which columns make two rows "the same", and which copy is right. Check values that only look different:

```sql
SELECT LOWER(TRIM(email)) AS k, COUNT(*) AS copies, GROUP_CONCAT(id ORDER BY id) AS ids
FROM customers
WHERE email IS NOT NULL AND TRIM(email) <> ''
GROUP BY k
HAVING copies > 1
ORDER BY copies DESC
LIMIT 50;
```

`GROUP_CONCAT` cuts its output at `group_concat_max_len` (1024 bytes by default), so never feed that list into a delete.

Show the user a few groups. Two people can share a phone number, so a match on one column may not be a duplicate.

## 2. Find what points to these rows

```sql
SELECT table_name, column_name, constraint_name
FROM information_schema.key_column_usage
WHERE referenced_table_schema = DATABASE() AND referenced_table_name = 'customers';
```

This lists declared foreign keys only. Also search for undeclared ones: columns named `customer_id`, polymorphic pairs such as `subject_type` and `subject_id`, and IDs stored in JSON.

With `ON DELETE CASCADE`, deleting a duplicate customer also deletes that customer's orders. Move the children first.

## 3. Build a merge map

```sql
CREATE TABLE customer_merge_map (
  old_id BIGINT UNSIGNED PRIMARY KEY,
  keep_id BIGINT UNSIGNED NOT NULL,
  KEY (keep_id)
);

INSERT INTO customer_merge_map (old_id, keep_id)
SELECT c.id, k.keep_id
FROM customers c
JOIN (
  SELECT LOWER(TRIM(email)) AS k, MIN(id) AS keep_id
  FROM customers
  WHERE email IS NOT NULL AND TRIM(email) <> ''
  GROUP BY k
  HAVING COUNT(*) > 1
) k ON k.k = LOWER(TRIM(c.email))
WHERE c.id <> k.keep_id;
```

`MIN(id)` keeps the oldest row. If the newest or most complete row is right, change that rule here, in one place. The map is also the record you need to undo a mistake.

## 4. Merge in a transaction

Take a backup first, including a copy of the rows that will go:

```sql
CREATE TABLE customers_removed AS
SELECT c.* FROM customers c JOIN customer_merge_map m ON m.old_id = c.id;
```

Then:

```sql
START TRANSACTION;

UPDATE orders o JOIN customer_merge_map m ON m.old_id = o.customer_id SET o.customer_id = m.keep_id;
UPDATE addresses a JOIN customer_merge_map m ON m.old_id = a.customer_id SET a.customer_id = m.keep_id;

SELECT COUNT(*) AS must_be_zero FROM orders o JOIN customer_merge_map m ON m.old_id = o.customer_id;

DELETE c FROM customers c JOIN customer_merge_map m ON m.old_id = c.id;

COMMIT;
```

- Commit only if every `must_be_zero` check returns 0.
- If a child table has its own unique key, such as `(customer_id, product_id)` in a wishlist, the update can fail with 1062. Delete the clashing child rows first.
- Copy useful values (phone, notes) from the removed rows into empty fields of the kept row before the delete.
- For more than a few thousand rows, work in batches of `keep_id` so locks stay short.

## 5. Stop it from coming back

```sql
ALTER TABLE customers
  ADD COLUMN email_key VARCHAR(255) GENERATED ALWAYS AS (NULLIF(LOWER(TRIM(email)), '')) VIRTUAL,
  ALGORITHM=INSTANT;

ALTER TABLE customers
  ADD UNIQUE KEY customers_email_key_unique (email_key), ALGORITHM=INPLACE, LOCK=NONE;
```

Use `VIRTUAL`, not `STORED`. A stored generated column can only be added with `ALGORITHM=COPY`, which rebuilds the table and blocks writes for the whole run. The virtual column is a metadata change, and the index on it is built while writes continue. Keep the two statements apart: MySQL will not combine adding a virtual column with other changes instantly. Naming the algorithm makes MySQL refuse (error 1845 or 1846) instead of quietly copying. If rows changed since the merge, the index build fails with 1062: merge again and retry.

A unique index allows many `NULL` values, so rows with no or a blank email still work. Test it: `A@X.com ` must now fail with 1062 when `a@x.com` exists.

Then fix the source: use `INSERT ... ON DUPLICATE KEY UPDATE` or catch error 1062 in the code. "Select first, insert if missing" does not prevent duplicates, because two requests can both see nothing and both insert.

## Report

State the rule used, the number of groups and rows removed, the tables updated, the zero-check results, where the backup tables are, and what now blocks new duplicates.

Run read-only queries freely. Get the user's approval before any `UPDATE`, `DELETE` or `ALTER` on real data.
