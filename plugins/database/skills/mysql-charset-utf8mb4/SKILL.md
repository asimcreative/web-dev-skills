---
name: mysql-charset-utf8mb4
description: Finds out why text is broken in MySQL and converts databases to utf8mb4 without damaging data. Use for mojibake such as "CafÃ©" or question marks instead of Urdu, Arabic or emoji, error 1366 "Incorrect string value", error 1267 "Illegal mix of collations", moving from latin1 or utf8mb3, or choosing a collation. Shows how to tell double-encoded data from wrong display before any ALTER.
license: MIT
---

# MySQL charset and utf8mb4

`utf8` in MySQL has meant a 3-byte subset (`utf8mb3`) that cannot store emoji. The danger is not the conversion itself. It is converting data whose label was wrong, which bakes the damage in. Look at the bytes first.

## 1. Look at the bytes

Never trust what a terminal or phpMyAdmin displays. Pick a row with a known word and read its hex:

```sql
SELECT id, title, HEX(title) AS bytes, CHAR_LENGTH(title) AS chars, LENGTH(title) AS byte_len
FROM posts WHERE id IN (1, 2);
```

For the word `Café`:

| Column charset | Hex of the last letter | What it means |
| --- | --- | --- |
| `utf8mb4` or `utf8mb3` | `C3A9` | Correct. If it looks wrong, the connection or the page is at fault |
| `latin1` | `E9` | Correct latin1. A normal conversion works |
| `latin1` | `C3A9` | UTF-8 bytes in a column labelled latin1. Needs the binary route |
| `utf8mb4` | `C383C2A9` | Encoded twice. Needs a repair |
| any | `3F` | A question mark. The original is **gone**, restore from a backup |

One table can contain a mix, because an application changed its connection charset at some point. Check old and new rows.

Then check every layer. One wrong link breaks the text:

```sql
SHOW VARIABLES LIKE 'character_set_%';
SELECT table_name, column_name, character_set_name, collation_name, column_type
FROM information_schema.columns
WHERE table_schema = DATABASE() AND character_set_name IS NOT NULL
  AND NOT (character_set_name = 'utf8mb4' AND collation_name = 'utf8mb4_0900_ai_ci')
ORDER BY table_name, ordinal_position;
```

The application must open its connection as `utf8mb4` (in PDO, `charset=utf8mb4` in the DSN; do not rely on running `SET NAMES` later). The page or API must be sent as UTF-8.

## 2. Choose one collation

| Collation | Use |
| --- | --- |
| `utf8mb4_0900_ai_ci` | Default in MySQL 8. Ignores case and accents |
| `utf8mb4_0900_as_cs` | Case and accents matter |
| `utf8mb4_bin` | Tokens and codes compared byte by byte |
| `utf8mb4_unicode_ci` | Needed when the same schema must also run on MariaDB or MySQL 5.7 |
| `utf8mb4_general_ci` | Avoid. It treats **all emoji as equal** |

What this changes in practice:

- With an `ai` collation, `cafe` and `café` are the same value. A `UNIQUE` key accepts only one.
- The `0900` collations count trailing spaces: `'a'` and `'a '` differ. The older ones ignore them. Trim input, or a login can stop matching after the change.

Use one collation for the whole database. Joining `utf8mb4_unicode_ci` with `utf8mb4_0900_ai_ci` fails with error 1267. Joining `utf8mb3` with `utf8mb4` works, but MySQL converts the `utf8mb3` side, so its index may not be used.

## 3. Convert correct data

Work on a restored copy first and time it. Then, table by table:

```sql
ALTER TABLE posts CONVERT TO CHARACTER SET utf8mb4 COLLATE utf8mb4_0900_ai_ci;
```

`ALTER TABLE ... DEFAULT CHARACTER SET` changes only the default for **new** columns. This is the usual reason why "it was converted" but emoji still fail with error 1366. Change the database default as well, for new tables.

Know what the conversion does:

- `CONVERT TO` makes `TEXT` into `MEDIUMTEXT`, so that the same number of characters still fits. Use `MODIFY` for each column if you want to keep the type, after checking the longest value.
- It converts **every** text column to one collation. Columns that were `_bin` or `ascii` on purpose (tokens, hashes) lose that. List them first and set them back.
- An index key can be at most 3072 bytes, which is 768 characters. Old tables with `ROW_FORMAT=COMPACT` allow 767 bytes, 191 characters. Move them to `ROW_FORMAT=DYNAMIC` instead of shortening columns.
- Text columns in a foreign key must have the same charset and collation on both sides, else error 3780. Drop the key, convert both tables, add it back.
- It copies the table and blocks writes. On large tables follow the mysql-online-ddl skill.
- Views, triggers and routines keep the charset of the session that created them. Recreate them after the change.

Look for new duplicates before the change, since the new collation may see two values as equal and stop with 1062:

```sql
SELECT CONVERT(email USING utf8mb4) COLLATE utf8mb4_0900_ai_ci AS k, COUNT(*) AS copies
FROM customers WHERE email IS NOT NULL GROUP BY k HAVING copies > 1;
```

## 4. Repair wrong data

Take a backup and work on a copy. Always compare before and after on real rows.

**UTF-8 bytes in a latin1 column.** Go through a binary type, so that MySQL changes the label and not the bytes:

```sql
ALTER TABLE legacy_posts MODIFY title VARBINARY(255);
ALTER TABLE legacy_posts MODIFY title VARCHAR(255) CHARACTER SET utf8mb4 COLLATE utf8mb4_0900_ai_ci;
```

Repeat the full column definition (`NOT NULL`, default, comment), or it is lost. For `TEXT` go through `BLOB`. If some rows hold true latin1, the second statement stops with 1366. That is good, it protects them. Fix those rows separately.

**Encoded twice in a utf8mb4 column.** Preview, and change only rows that are proven broken:

```sql
SELECT id, title,
       CONVERT(CAST(CONVERT(title USING latin1) AS BINARY) USING utf8mb4) AS fixed
FROM posts
WHERE CONVERT(CONVERT(title USING latin1) USING utf8mb4) COLLATE utf8mb4_bin = title
  AND LENGTH(title) > CHAR_LENGTH(title)
HAVING fixed IS NOT NULL;
```

The conditions keep only rows that pass through latin1 without loss, contain non-ASCII text, and are valid UTF-8 afterwards. Correct text run through the same expression becomes `NULL` or question marks, so never update without these conditions. Show the user a sample before the `UPDATE`, and run the repair once only.

## 5. Prove it

Write `اردو Café 😀` through the application form, read it back in the page, and check the hex in the database. Then test search, sorting, login and one export to CSV. Count rows before and after, and confirm that the query in step 1 returns only the columns you left different on purpose.

## Report

State which layer was wrong with a hex sample, tables and columns changed, columns left different on purpose, rows that could not be repaired, and the timing on a copy. Ask before any `ALTER` or `UPDATE` on production, and keep the backup until the user has checked real pages.
