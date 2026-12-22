---
name: api-pagination-filtering
description: Adds pagination, filters and sorting to list endpoints that stay stable while data changes. Use when an API returns whole tables, when page 2 repeats or skips rows, when deep pages time out, when designing a cursor or next_page token, when clients send arbitrary sort or filter fields, or when a sync job misses records. Covers the API contract; mysql-pagination covers the SQL and index side.
license: MIT
---

# API pagination and filtering

Every list endpoint without a limit works in development and fails in the second year. The other classic bug is a sort that is not unique, so rows appear on two pages or on none.

## 1. Choose the style by use

| Need | Use |
| --- | --- |
| Endless scroll, exports, sync, large or busy tables | Cursor |
| Admin table with page numbers over a few thousand rows | Offset, with a maximum page |
| The list can never exceed a few dozen rows | No paging, but still a hard limit and an object wrapper |

Offset pages shift when a row is inserted or deleted between two requests. That is acceptable for a person looking at a table, and wrong for a program that must see every row once.

If the API already has a paging style, keep it for new endpoints.

## 2. The contract

```json
{
  "data": [],
  "page": { "next_cursor": "eyJjIjoi4oCmIn0.9f2c", "has_more": true, "limit": 50 }
}
```

- `limit` has a default and a maximum. Above the maximum, either cut it down or reject it, and document which. Say in the docs that a page can hold fewer rows than the limit, and that only `next_cursor: null` means the end.
- The cursor is opaque. Tell clients not to build, edit or store it for long.
- **No total by default.** Counting a large filtered table on every page can cost more than the page itself. Offer it on request (`include=total`) or give an estimate, clearly named.

## 3. Build the cursor correctly

1. **Unique order.** Always end the sort with the primary key: `created_at DESC, id DESC`.
2. **Take the position from the last row returned**, with the exact stored value. If the column has microseconds and the cursor holds seconds, rows are skipped or repeated.
3. **Bind the cursor to the query.** Include a hash of the sort and filters, and reject a cursor used with different ones. Otherwise the client gets wrong rows and no error.
4. **Fetch `limit + 1`** rows. The extra row tells you whether there are more, without a count.
5. **Sign it.** The contents come back as user input. A signature keeps clients from depending on the inside. Still bind the values as parameters, and still apply the tenant and permission filter on every page.

```php
function encodeCursor(array $data, string $secret): string
{
    $json = rtrim(strtr(base64_encode(json_encode($data, JSON_THROW_ON_ERROR)), '+/', '-_'), '=');
    return $json.'.'.substr(hash_hmac('sha256', $json, $secret), 0, 32);
}

function decodeCursor(string $cursor, string $secret, string $queryHash): array
{
    [$json, $mac] = explode('.', $cursor, 2) + [1 => ''];
    if (!hash_equals(substr(hash_hmac('sha256', $json, $secret), 0, 32), $mac)) {
        throw new InvalidArgumentException('Invalid cursor.');
    }
    $data = json_decode(base64_decode(strtr($json, '-_', '+/')), true, 8, JSON_THROW_ON_ERROR);
    if (($data['q'] ?? null) !== $queryHash) {
        throw new InvalidArgumentException('The cursor belongs to a different query.');
    }
    return $data;
}

function listOrders(PDO $db, int $accountId, ?array $after, int $limit): array
{
    $limit = max(1, min($limit, 100));
    $where = 'account_id = :account';
    $params = [':account' => $accountId];
    if ($after !== null) {
        $where .= ' AND (created_at < :c1 OR (created_at = :c2 AND id < :id))';
        $params += [':c1' => $after['c'], ':c2' => $after['c'], ':id' => $after['id']];
    }
    $stmt = $db->prepare("SELECT id, created_at, status FROM orders WHERE $where ORDER BY created_at DESC, id DESC LIMIT ".($limit + 1));
    $stmt->execute($params);
    $rows = $stmt->fetchAll(PDO::FETCH_ASSOC);
    $hasMore = count($rows) > $limit;
    return [array_slice($rows, 0, $limit), $hasMore];
}
```

An invalid cursor is a 400 with its own error type, so the client knows to start again.

Watch for these as well:

- **Nullable sort columns.** `NULL` never compares true, so those rows vanish after page one. Sort by a non-null column, or handle nulls as a separate step in the cursor.
- **Mixed directions** (`price ASC, id DESC`) need the long `OR` form above. `(price, id) > (?, ?)` only works when all columns go the same way.
- **Sorting by something that changes** (`updated_at`, stock, score) moves rows between pages while the client reads. Fine for browsing, not for "see every row once".
- **Backwards paging:** reverse the comparison and the order, then reverse the rows in the response.

## 4. Filters and sorting

- **Allowlist both.** Map public names to columns in code. A column name cannot be a bound parameter, so passing the client's `sort` into `ORDER BY` is SQL injection.
- **Reject unknown filters with 400.** Ignoring a typo such as `statuss=paid` returns all rows, and the client believes they are the paid ones. For a bulk operation built on that list, this is dangerous.
- Pick one syntax and keep it: `status=paid,shipped`, `created_after=`, `created_before=`, `sort=-created_at`. State whether date limits are inclusive, and require an offset or `Z` on times.
- Every filter and sort combination you offer needs an index that serves it. Offer few sorts. Do not expose "sort by any column".
- Do not allow filters on fields the caller may not read. They can guess hidden values by watching the result count.

## 5. Incremental sync is a different problem

A client that asks for "everything since my last run" by `updated_at` will miss rows. A transaction can take its timestamp first and commit after the client has already read past that moment. Deleted rows never show up either.

Offer `updated_since`, and tell clients to overlap each run by a few minutes and upsert by ID. Return deleted records as tombstones (`{"id": "81", "deleted_at": "..."}`). For strict needs, use a change log table with its own feed.

## 6. Prove it

Seed 250 rows of which at least 60 share the same `created_at`. Then test:

1. Walk all pages with limit 7. The collected IDs must equal the full list, with no repeats.
2. Repeat while another connection inserts new rows and deletes some old ones. Rows that existed the whole time must appear exactly once.
3. Send an edited cursor, a cursor with a different filter, `limit=0`, `limit=100000`, an unknown filter and an unknown sort.
4. Run `EXPLAIN` on the first page and on a deep page. The rows examined should be about the same.

## Report

Give the contract, the allowed filters and sorts, the index for each, the results of the page-walk test, and anything that changes for existing clients. Adding a limit to an endpoint that used to return everything is a breaking change; agree the rollout with the user first.
