---
name: mysql-recursive-cte
description: Writes safe recursive CTEs in MySQL for category trees, breadcrumbs, org charts, comment threads, parts lists and date series with no missing days. Use when a table has parent_id and the code runs one query per level, when a report skips days without sales, for error 3636 "Recursive query aborted after 1001 iterations" or error 1406 on a path column, or when a loop in the tree makes a query run forever.
license: MIT
---

# MySQL recursive CTE

One recursive query replaces a query for each level of a tree. The three things that go wrong are a loop in the data, a text column that is too short, and a filter that cuts off branches. It needs MySQL 8.0 or MariaDB 10.2.

## 1. Know the shape

The first `SELECT` runs once and gives the starting rows. The second runs again and again, and each time it sees only the rows from the **previous** round. It stops when a round returns nothing.

```sql
CREATE TABLE categories (
  id BIGINT UNSIGNED PRIMARY KEY,
  parent_id BIGINT UNSIGNED NULL,
  name VARCHAR(100) NOT NULL,
  KEY categories_parent_index (parent_id),
  CONSTRAINT categories_parent_fk FOREIGN KEY (parent_id) REFERENCES categories (id)
);
INSERT INTO categories VALUES
  (1, NULL, 'Clothing'), (2, 1, 'Men'), (3, 1, 'Women'), (4, 2, 'Shirts'), (5, 4, 'Formal'), (6, NULL, 'Shoes');
```

The index on `parent_id` is required. Without it every round scans the whole table.

## 2. Whole tree, in display order

```sql
WITH RECURSIVE tree AS (
  SELECT id, parent_id, name, 0 AS depth,
         CAST(LPAD(id, 10, '0') AS CHAR(500)) AS sort_path,
         CAST(name AS CHAR(1000)) AS label
  FROM categories WHERE parent_id IS NULL
  UNION ALL
  SELECT c.id, c.parent_id, c.name, t.depth + 1,
         CONCAT(t.sort_path, '/', LPAD(c.id, 10, '0')),
         CONCAT(t.label, ' > ', c.name)
  FROM tree t JOIN categories c ON c.parent_id = t.id
  WHERE t.depth < 20
)
SELECT id, depth, label FROM tree ORDER BY sort_path;
```

- **The first part fixes the column width.** Without the `CAST`, `name` stays as wide as the first row's type, and a longer path fails with error 1406, or is cut short when strict mode is off.
- **`depth < 20` protects** against bad data. Choose a limit above the real maximum, and report if it is reached.
- To sort by a `position` column instead of by id, pad the position and add the id after it.
- `LPAD` also cuts values longer than the given length, so leave enough digits.

## 3. Children, parents and totals

All categories below one, to use in a product filter:

```sql
WITH RECURSIVE sub AS (
  SELECT id, 0 AS depth FROM categories WHERE id = 1
  UNION ALL
  SELECT c.id, s.depth + 1 FROM sub s JOIN categories c ON c.parent_id = s.id WHERE s.depth < 20
)
SELECT p.id, p.name FROM products p JOIN sub ON sub.id = p.category_id ORDER BY p.id LIMIT 10;
```

Breadcrumb, from a category up to the root. Walking up touches one row per level, so it is very cheap:

```sql
WITH RECURSIVE up AS (
  SELECT id, parent_id, name, 0 AS steps FROM categories WHERE id = 5
  UNION ALL
  SELECT c.id, c.parent_id, c.name, u.steps + 1 FROM up u JOIN categories c ON c.id = u.parent_id WHERE u.steps < 20
)
SELECT id, name FROM up ORDER BY steps DESC;
```

Products in each category including everything below it. Carry the starting category through the recursion:

```sql
WITH RECURSIVE sub AS (
  SELECT id AS root_id, id FROM categories
  UNION ALL
  SELECT s.root_id, c.id FROM sub s JOIN categories c ON c.parent_id = s.id
)
SELECT c.id, c.name, COUNT(p.id) AS products
FROM categories c JOIN sub s ON s.root_id = c.id LEFT JOIN products p ON p.category_id = s.id
GROUP BY c.id, c.name ORDER BY c.id;
```

**Where to filter.** A condition inside the recursive part, such as `c.is_active = 1`, also removes everything below an inactive category. The same condition in the outer query hides only the one category. Ask which is meant.

## 4. Find and stop loops

A loop appears when somebody sets a category's parent to one of its own children. `UNION` instead of `UNION ALL` does not help when the row has a depth or path, because every round makes a new, different row. Track the ids already visited:

```sql
WITH RECURSIVE walk AS (
  SELECT id AS start_id, id, parent_id, CAST(id AS CHAR(1000)) AS seen, 0 AS is_loop FROM categories
  UNION ALL
  SELECT w.start_id, c.id, c.parent_id, CONCAT(w.seen, ',', c.id), FIND_IN_SET(c.id, w.seen) > 0
  FROM walk w JOIN categories c ON c.id = w.parent_id
  WHERE w.is_loop = 0
)
SELECT start_id, seen FROM walk WHERE is_loop = 1;
```

No rows means the tree is clean. Then prevent it: before saving a new parent, check that it is not in the list of descendants, inside the same transaction with the affected rows locked. A `CHECK` constraint cannot look at other rows.

The server's own brake is `cte_max_recursion_depth`, 1000 rounds by default (error 3636). It counts rounds, not rows. Raise it for the session only, and only for a series that is really longer. Add `SET SESSION max_execution_time` for queries where users choose the start.

## 5. Date series without holes

```sql
WITH RECURSIVE days AS (
  SELECT DATE('2026-01-01') AS day
  UNION ALL
  SELECT day + INTERVAL 1 DAY FROM days WHERE day < '2026-01-31'
)
SELECT d.day, COUNT(o.id) AS orders, COALESCE(SUM(o.total), 0) AS revenue
FROM days d
LEFT JOIN orders o ON o.created_at >= d.day AND o.created_at < d.day + INTERVAL 1 DAY AND o.status <> 'cancelled'
GROUP BY d.day ORDER BY d.day;
```

- Conditions on `orders` belong in the `ON` part. In `WHERE` they remove the empty days again.
- Joining on `DATE(o.created_at) = d.day` cannot use an index on `created_at`.
- For more than 1000 days, or if many reports need it, keep a real `calendar` table with holidays and fiscal periods.
- If dates are stored in UTC but the report is for local days, move the borders with `CONVERT_TZ`, not the column. It returns `NULL` if the time zone tables are not loaded, so test it.

## 6. When not to recurse

If the tree is read on every page and changes seldom, cache the finished tree, or store a materialized path (`/1/2/4/`) or a closure table. Those make reads simple and moves expensive. Moving a branch must then update all rows below it in one transaction.

## Check the result

Compare the number of rows with `SELECT COUNT(*) FROM categories`. If the tree query returns fewer, there are orphans, a loop, or the depth limit was reached. Test a root, a leaf and the deepest branch, and look at `EXPLAIN` for the index on `parent_id` in the recursive part.

## Report

Give the query, the depth limit and why, loops or orphans found, the filter rule for inactive parents, and the index. Changing `parent_id` values to repair a loop changes the shop's menu, so ask the user which parent is right.
