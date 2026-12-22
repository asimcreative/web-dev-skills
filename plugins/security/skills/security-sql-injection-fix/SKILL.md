---
name: security-sql-injection-fix
description: Finds queries built from user input in PHP, Laravel, WordPress and Node code, rewrites them safely and adds regression tests. Use when code joins variables into SQL, a scanner reports SQL injection, an apostrophe in a name causes "You have an error in your SQL syntax", or a sort, filter, search or report builder takes column names from the request. Covers the parts placeholders cannot protect.
license: MIT
---

# SQL injection fix

Most developers already bind values. What stays open is everything a placeholder cannot hold: column names, sort direction, operators, `IN` lists, and "raw" helpers inside an otherwise safe query builder.

## 1. Find candidates

```bash
# PHP and Laravel: a variable inside a raw helper, or a variable as the column name
git grep -nE '(query|exec|prepare|select|statement|unprepared|raw|Raw)\(.*\$' -- '*.php'
git grep -nE '(orderBy|groupBy|where|orWhere|pluck|value)\(\s*\$' -- '*.php'
# WordPress
git grep -nE '\$wpdb->(query|get_results|get_row|get_var|get_col|prepare)\(' -- '*.php'
# Node
git grep -nE 'RawUnsafe|Prisma\.raw|sequelize\.literal|\.raw\(|query\(\s*`' -- '*.js' '*.ts'
```

SQL assembled over several lines will not match, so also read every file that has `SELECT` or `UPDATE` next to a string join. Trace each variable to its source. Data already in the database is not trusted: a username saved safely today can break the nightly report that joins it into a string.

## 2. Pick the right fix for the position

| Position | Bind it? | Fix |
| --- | --- | --- |
| A value | Yes | Placeholder |
| `IN (...)` | Yes | One placeholder per item, and handle the empty list |
| `LIKE` | Yes | Bind, and also escape `%`, `_` and the escape character |
| Column, table, direction, operator | No | Map the request value to a constant you wrote |
| `LIMIT`, `OFFSET` | Depends on the driver | Cast to integer and clamp to a range |
| JSON path, interval unit, collation | No | Constant map |

The map returns your string, never the user's:

```php
function orderClause(?string $sort, ?string $dir): string
{
    $columns = ['date' => 'o.created_at', 'total' => 'o.total', 'name' => 'c.name'];
    $column = $columns[$sort ?? 'date'] ?? $columns['date'];

    return $column . (strtolower((string) $dir) === 'desc' ? ' DESC' : ' ASC');
}

function searchOrders(PDO $db, string $name, array $cityIds, ?string $sort, ?string $dir, int $page): array
{
    if ($cityIds === []) {
        return [];
    }
    $marks = implode(',', array_fill(0, count($cityIds), '?'));
    $like = '%' . strtr($name, ['!' => '!!', '%' => '!%', '_' => '!_']) . '%';
    $offset = (max(1, min($page, 1000)) - 1) * 50;

    $stmt = $db->prepare(
        "SELECT c.name, o.total FROM customers c JOIN orders o ON o.customer_id = c.id
         WHERE c.name LIKE ? ESCAPE '!' AND c.city_id IN ($marks)
         ORDER BY " . orderClause($sort, $dir) . " LIMIT 50 OFFSET $offset"
    );
    $stmt->execute([$like, ...array_values($cityIds)]);

    return $stmt->fetchAll(PDO::FETCH_ASSOC);
}
```

`ESCAPE '!'` avoids the backslash rules that differ between databases and SQL modes.

## 3. Framework traps

- **Laravel:** `whereRaw("name = '$x'")` is as open as plain SQL; use `whereRaw('name = ?', [$x])`. `orderBy($request->sort)` and `where($request->field, ...)` take a column name, and the Laravel docs say never to let user input choose one. Passing a whole request array to `where()` lets the client choose columns too.
- **WordPress:** `$wpdb->prepare("... '$name' ...")` is still injection, because the variable is joined before `prepare` sees it. Leave `%s` unquoted. Use `%i` for identifiers (WordPress 6.2+) together with an allowlist, and `$wpdb->esc_like()` before adding your own `%`. `esc_sql()` protects only inside quotes, so it does nothing for `ORDER BY` or numbers.
- **PDO with MySQL** emulates prepares by default. Set `PDO::ATTR_EMULATE_PREPARES => false` and `charset=utf8mb4` in the DSN. Test afterwards: with native prepares a named placeholder cannot be used twice, and numeric columns come back as numbers instead of strings.
- **mysql2 and mysql for Node:** with `query()`, an object passed as a value is expanded into SQL fragments. A JSON body can send an object where you expect a string. Use `execute()` in mysql2, and check types first.
- **Prisma:** the tagged template `$queryRaw` binds; `$queryRawUnsafe` with a joined string does not.
- **MongoDB:** the same mistake looks like `{ email: req.body.email }` where the body sends an object with an operator. Require a string.

Escaping functions, removing quotes, blocking words like `SELECT`, and a firewall rule are not fixes. They miss cases and break real input such as the name O'Brien.

## 4. Reduce the damage

- The app's database user needs `SELECT, INSERT, UPDATE, DELETE` on its own schema. It does not need `FILE`, `SUPER`, or access to other databases. Run migrations with a different user.
- Do not send database errors to the browser.
- Turn off multiple statements in the driver, for example `PDO::MYSQL_ATTR_MULTI_STATEMENTS => false`.

## 5. Test it

Tests should prove that odd input is treated as data, not try to attack:

1. Searching for `O'Brien` returns that customer and no error.
2. Searching for `100%` returns only names that contain "100%".
3. An unknown sort key gives the default order or a 422, never a database error.
4. An empty ID list returns no rows, and does not remove the filter.
5. Sending an array or object where a string is expected gives a 422.

Run them against the same database engine as production. SQLite accepts things MySQL refuses.

Then block new cases in CI: fail the build when a raw helper receives an interpolated string, using a static analysis rule or the searches above on changed files.

## Report

List each query with file and line, whether user input could reach it, the fix, and the test. Separate "was exploitable" from "tidied".

If an exploitable query was live on a public site, say so clearly. Recommend checking the access and slow query logs for that endpoint, and treat signs of use as an incident. Ask before changing database users or grants in production.
