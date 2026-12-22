---
name: mysql-pagination
description: Replaces slow OFFSET pagination in MySQL with keyset (cursor) pagination, including ties, two-column sorts, previous page, filters and safe cursor tokens. Use when page 5000 of a list takes seconds, when infinite scroll shows duplicates or skips rows, when an export with LIMIT and OFFSET gets slower as it runs, or when COUNT(*) for the page numbers is the slow part.
license: MIT
---

# MySQL pagination

`LIMIT 20 OFFSET 100000` reads 100,020 rows and throws away 100,000. It also skips or repeats rows when data changes between two pages. Keyset pagination remembers the last row shown and continues after it.

## 1. Choose the method

| Situation | Method |
| --- | --- |
| Small table, or an admin list where people open pages 1 to 5 | `OFFSET` is fine. Add a maximum page |
| Infinite scroll, "load more", API lists, feeds | Keyset |
| Export, sync or batch job over a whole table | Keyset on the primary key |
| Page numbers required on a big table | Deferred join (step 5) and a cap |
| User may sort by many columns | Keyset for the main sorts, capped `OFFSET` for the rest |

Keyset cannot jump to page 37 and does not know the number of pages. Agree this with the user before you change the interface. "Next" and "Previous" with good filters are usually enough.

## 2. Give the sort a unique end

`ORDER BY created_at` alone is not a fixed order. Rows with the same time can appear on both pages. Always add the primary key, in the same direction:

```sql
ALTER TABLE orders ADD INDEX orders_status_created_id_index (status, created_at, id), ALGORITHM=INPLACE, LOCK=NONE;

SELECT id, created_at, total FROM orders
WHERE status = 'paid'
ORDER BY created_at DESC, id DESC
LIMIT 21;
```

Ask for one row more than the page size. If 21 come back, there is a next page. Show 20.

InnoDB already adds `id` to each secondary index, so `(status, created_at)` serves this query as well.

## 3. Fetch the next page

Pass the `created_at` and `id` of the last row **shown**:

```sql
SELECT id, created_at, total FROM orders
WHERE status = 'paid'
  AND created_at <= '2026-01-05 10:23:00'
  AND (created_at < '2026-01-05 10:23:00' OR id < 53007)
ORDER BY created_at DESC, id DESC
LIMIT 21;
```

The short form `(created_at, id) < (?, ?)` means the same, but MySQL does not use it as a range on the index. It starts at the newest row again and filters, so it gets slower page by page, just like `OFFSET`. The form above gives a real range on `created_at`. Check it: in `EXPLAIN ANALYZE` the number of rows read must stay near 20 on a deep page.

Mixed directions, such as `price ASC, id DESC`, need the comparison written out for each column, and an index with the same directions.

**Nullable sort columns** break this, because no comparison with `NULL` is true. Sort on a column that is `NOT NULL`, or on a generated column with `COALESCE`.

## 4. Previous page

Turn the comparison and the order around, then reverse the rows in the application:

```sql
SELECT * FROM (
  SELECT id, created_at, total FROM orders
  WHERE status = 'paid'
    AND created_at >= '2026-01-05 10:23:00'
    AND (created_at > '2026-01-05 10:23:00' OR id > 53007)
  ORDER BY created_at ASC, id ASC
  LIMIT 21
) AS page ORDER BY created_at DESC, id DESC;
```

Here the values come from the **first** row of the current page. With 21 rows, the extra one is now the newest. Leave out the right one.

## 5. When OFFSET must stay

Find the ids in the index first, then read only the 20 full rows:

```sql
SELECT o.id, o.created_at, o.total
FROM orders o
JOIN (
  SELECT id FROM orders WHERE status = 'paid' ORDER BY created_at DESC, id DESC LIMIT 20 OFFSET 20000
) AS page ON page.id = o.id
ORDER BY o.created_at DESC, o.id DESC;
```

The skipped rows are still read, but only from the small index. This helps by a constant factor and does not remove the problem, so also set a maximum page. Crawlers do open page 9,000.

## 6. The count

`SELECT COUNT(*)` with a filter reads every matching index entry, and often costs more than the page itself. `SQL_CALC_FOUND_ROWS` is deprecated and not faster.

- Leave the total out: "Next" needs only the extra row.
- Stop counting early and show "1000+":

```sql
SELECT COUNT(*) AS found FROM (SELECT 1 FROM orders WHERE status = 'paid' LIMIT 1001) AS capped;
```

- Or cache the number for each filter for some minutes.

## 7. The cursor in an API

- Put the sort values, the id and the sort name into one token (JSON in URL-safe Base64). Clients should treat it as opaque, so you can change it later.
- It comes from the user, so treat it as input. Check the types, bind the values, take the sort name from a fixed list, and answer 400 for a bad token. Sign it with HMAC if a changed token could reveal something.
- **The cursor is not a permission.** Apply the tenant and access conditions on every page.
- If the client changes a filter or the sort, start again without a cursor.
- Send times with the full precision stored. A `DATETIME(6)` cut to seconds in JSON makes rows repeat or vanish at the page border.
- Keep the maximum page size on the server.

Rows that change their sort value while somebody reads (such as `updated_at`) can still move across pages. For a sync, page by `(updated_at, id)` ascending, stop a few seconds before now so open transactions can finish, and make the receiver handle a row that comes twice.

In Laravel, `cursorPaginate()` implements this and needs a unique last sort column. For batch jobs use `lazyById()` or `chunkById()`.

## 8. Prove it

1. Create several rows with the **same** `created_at` across a page border. Walk all pages and collect the ids: no duplicates, none missing.
2. Insert and delete rows between two page requests, and repeat.
3. Compare `EXPLAIN ANALYZE` for page 1 and a very deep page. Rows read should be almost equal.
4. Send a damaged token, an empty one and one from another user.

## Report

Give the queries, the index, rows read on a deep page before and after, what changed for users (no page numbers, no total), and any API change that clients must adopt. Removing `page` and `total` from a public API breaks clients, so ask the user, and support both for a while.
