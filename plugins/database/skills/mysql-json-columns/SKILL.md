---
name: mysql-json-columns
description: Decides when a MySQL JSON column is right, and makes it safe and fast with checks, generated columns and multi-valued indexes. Use when storing settings, product attributes, API payloads or form answers as JSON, when a query on a JSON path is slow or ignores its index, for error 3140 "Invalid JSON text" or 3903, or when numbers in JSON sort like text. Includes how to move a field out of JSON into a real column.
license: MIT
---

# MySQL JSON columns

JSON is good for data whose shape the application does not control. It becomes a problem when the fields inside turn into things that people filter, join and total.

## 1. Column or JSON?

| The value is | Store as |
| --- | --- |
| Filtered, sorted, joined or summed often | Real column |
| A reference to another table | Real column with a foreign key. JSON cannot have one |
| Money, status, dates used in reports | Real column |
| Attributes that differ per product type | JSON, with an index on the few that are filtered |
| User settings read as a whole | JSON |
| Raw webhook or API payload kept for debugging | JSON, or `LONGTEXT` if you need the exact bytes (for a signature) |
| A list that grows without end | Child table. Every change rewrites the document |

MySQL stores JSON in its own binary form. It sorts the keys, removes duplicate keys (the last one wins) and drops spaces, so what you read back is equal but not identical to what you sent.

## 2. Know the operators

| Expression | Result for `{"color": "Red", "note": null}` |
| --- | --- |
| `attrs->'$.color'` | `"Red"` with quotes, type JSON |
| `attrs->>'$.color'` | `Red`, text |
| `attrs->>'$.missing'` | SQL `NULL` |
| `attrs->>'$.note'` | The text `null`, which is **not** SQL `NULL` |

- `->>` returns text in the `utf8mb4_bin` collation, so comparisons are **case-sensitive**: `= 'red'` does not find `Red`.
- Numbers taken out with `->>` sort as text, so 99 comes after 100. Use `CAST(... AS UNSIGNED)` or `CAST(... AS DECIMAL(12,2))`, or sort on `->`, which compares numbers as numbers.
- To find documents without a real value: `JSON_TYPE(attrs->'$.note') = 'NULL' OR attrs->'$.note' IS NULL`.

## 3. Index a single value

A JSON column cannot be indexed directly. Use a generated column. It is visible, simple to query, and other people understand it:

```sql
ALTER TABLE products ADD COLUMN color VARCHAR(100) COLLATE utf8mb4_0900_ai_ci
  GENERATED ALWAYS AS (attrs->>'$.color') VIRTUAL, ALGORITHM=INSTANT;
ALTER TABLE products ADD INDEX products_color_index (color), ALGORITHM=INPLACE, LOCK=NONE;
EXPLAIN SELECT id FROM products WHERE color = 'red';
```

- Use two statements. Both together are refused with `LOCK=NONE`.
- Query the **generated column**, not the JSON path. MySQL may use the new index for `attrs->>'$.color' = 'RED'` as well, and then the column's collation decides: the same query found no rows before the index and finds `red` after it. Update such queries in the same release.
- `VIRTUAL` costs no space in the table, only in the index. `STORED` copies the table.
- Size the column for the longest real value. If one does not fit, adding the index fails, and later inserts fail with 1406. Check `MAX(CHAR_LENGTH(attrs->>'$.color'))` first.
- For a number, `DECIMAL(12,2) GENERATED ALWAYS AS (attrs->>'$.price')` reads text such as `"N/A"` as `0.00`, and adding the index then fails with 1366. Find such rows before.

A functional index without a column also works, but the query must repeat the expression exactly, including the cast and collation:

```sql
ALTER TABLE products ADD INDEX products_brand_index ((CAST(attrs->>'$.brand' AS CHAR(60)) COLLATE utf8mb4_bin));
EXPLAIN SELECT id FROM products WHERE attrs->>'$.brand' = 'Acme';
```

## 4. Index an array

A multi-valued index (8.0.17 and later) holds one entry for each element:

```sql
ALTER TABLE products ADD INDEX products_sizes_index ((CAST(attrs->'$.sizes' AS UNSIGNED ARRAY)));
EXPLAIN SELECT id FROM products WHERE 41 MEMBER OF (attrs->'$.sizes');
EXPLAIN SELECT id FROM products WHERE JSON_OVERLAPS(attrs->'$.sizes', CAST('[41, 42]' AS JSON));
```

- Only `MEMBER OF`, `JSON_CONTAINS` (all given values) and `JSON_OVERLAPS` (any of them) use it.
- All elements must fit the type. Later, an insert with `"sizes": ["XL"]` fails with error 3903. For text use `CHAR(20) ARRAY`.
- A `null` inside the array is an error. An empty array has no index entry.
- It cannot be a covering index and it does not serve ranges. If an array has hundreds of values, use a child table.
- Building it may block writes. Test on a copy.

## 5. Keep the content valid

The type checks only that it **is** JSON. Add a rule for the shape:

```sql
ALTER TABLE products ADD CONSTRAINT products_attrs_chk CHECK (
  JSON_SCHEMA_VALID('{"type":"object","properties":{"price":{"type":"number","minimum":0},"sizes":{"type":"array"}}}', attrs)
);
```

A row that breaks it fails with 3819. This also copies the table and checks all current rows, so clean them first. Keep the schema small, only what queries depend on, and do the full validation in the application.

## 6. Update without losing data

```sql
UPDATE products SET attrs = JSON_SET(attrs, '$.color', 'green') WHERE id = 1;
```

- Reading the document, changing it in PHP and writing it back loses the change of another request made in between. Use `JSON_SET`, or lock the row with `FOR UPDATE`.
- If the column is `NULL`, `JSON_SET` returns `NULL`. Use `COALESCE(attrs, JSON_OBJECT())`.
- `JSON_SET` does not create missing parents. Setting `$.a.b` when `a` does not exist changes nothing and gives no error.
- A string that looks like JSON is stored as a string: `JSON_SET(attrs, '$.tags', '["x"]')` saves text. Wrap it in `CAST('["x"]' AS JSON)`.
- `JSON_MERGE_PATCH` **removes** a key when the new value is `null`. `JSON_MERGE_PRESERVE` joins values into arrays. Rarely the one you want by accident.

Turn an array into rows for reports:

```sql
SELECT p.id, s.size
FROM products p,
     JSON_TABLE(p.attrs, '$.sizes[*]' COLUMNS (size INT PATH '$')) AS s
WHERE p.id <= 3;
```

This drops products without sizes. Use `LEFT JOIN JSON_TABLE(...) AS s ON TRUE` to keep them.

## 7. Move a field out of JSON

When a field became important: add a nullable real column, write to both, backfill in batches, compare the two, switch reads, then remove the key with `JSON_REMOVE`. A generated column can serve as the first step, because readers can start using the name at once.

On MariaDB, `JSON` is an alias for `LONGTEXT` with a validity check. The `->` operators and multi-valued indexes do not exist there. Use `JSON_VALUE` and generated columns.

## Report

State which fields stay in JSON and which became columns, the indexes with `EXPLAIN` before and after, rows with unexpected types, the checks added, and application code that still rewrites whole documents. Ask before changing a production table.
