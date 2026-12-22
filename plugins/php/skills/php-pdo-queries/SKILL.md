---
name: php-pdo-queries
description: Writes and reviews database code with PDO, covering connection options, prepared statements, IN and LIKE lists, dynamic sorting, transactions and errors. Use when the user builds SQL from variables in plain PHP, asks to stop SQL injection, or sees "SQLSTATE[HY093]", "There is no active transaction", "General error 2014 Cannot execute queries while other unbuffered queries are active", "MySQL server has gone away", or a LIMIT placeholder that gives a syntax error.
license: MIT
---

# PHP PDO queries

Prepared statements protect values and nothing else. Most remaining bugs come from table and column names, driver defaults nobody set, and transactions that ended without the code noticing.

## 1. Connect once, with explicit options

```php
$pdo = new PDO(
    'mysql:host=127.0.0.1;dbname=shop;charset=utf8mb4',
    $config['user'],
    $config['password'],
    [
        PDO::ATTR_ERRMODE => PDO::ERRMODE_EXCEPTION,
        PDO::ATTR_DEFAULT_FETCH_MODE => PDO::FETCH_ASSOC,
        PDO::ATTR_EMULATE_PREPARES => false,
        PDO::ATTR_TIMEOUT => 5,
    ],
);
```

- Put the charset in the DSN, not in a later `SET NAMES`, because the driver itself must know it to escape safely in emulated mode.
- With MySQL, `localhost` uses the socket and `127.0.0.1` uses TCP. "No such file or directory" on connect means the socket path is wrong.
- From PHP 8.5 driver constants such as `PDO::MYSQL_ATTR_FOUND_ROWS` are deprecated. Use `Pdo\Mysql::ATTR_FOUND_ROWS` (exists since 8.4).
- An uncaught connection error can print connection details in its trace. Keep `display_errors` off, and mark password parameters with `#[\SensitiveParameter]`.

## 2. Know what emulation changes

PDO MySQL emulates prepares unless told not to. The same code acts differently:

| | Emulated (default) | Native |
| --- | --- | --- |
| `LIMIT ?` through `execute([10])` | Syntax error, it becomes `'10'` | Works |
| Same `:name` used twice | Works | `HY093 Invalid parameter number` |
| SQL syntax errors appear | On `execute()` | On `prepare()` |
| Round trips per query | One | Two, or more if not reused |

Switching an old project to native prepares is worth it, but search for repeated names first. If emulation must stay, bind limits with `bindValue(':n', $n, PDO::PARAM_INT)`.

`execute([...])` sends every value as a string. `false` becomes `''`, which MySQL strict mode refuses for an integer column (error 1366). Use `(int) $flag` or bind with a type.

## 3. Parts a placeholder cannot replace

**IN lists.** Build one mark per value, and handle the empty list, because `IN ()` is a syntax error:

```php
if ($ids === []) {
    return [];
}
$marks = implode(',', array_fill(0, count($ids), '?'));
$stmt = $pdo->prepare("SELECT id, name FROM products WHERE id IN ($marks)");
$stmt->execute(array_values($ids));
```

**Column names and direction.** Map user input to fixed strings. Quoting or escaping is not enough:

```php
$columns = ['name' => 'p.name', 'price' => 'p.price', 'newest' => 'p.created_at'];
$column = $columns[$_GET['sort'] ?? ''] ?? 'p.created_at';
$direction = ($_GET['dir'] ?? '') === 'asc' ? 'ASC' : 'DESC';
$sql = "SELECT p.id, p.name, p.price FROM products p ORDER BY $column $direction, p.id LIMIT ?";
```

**LIKE.** The value is safe, but `%` and `_` inside it are still wildcards:

```php
$stmt = $pdo->prepare("SELECT id, name FROM products WHERE name LIKE ? ESCAPE '!'");
$stmt->execute(['%' . strtr($term, ['!' => '!!', '%' => '!%', '_' => '!_']) . '%']);
```

## 4. Transactions

```php
function transactional(PDO $pdo, callable $work): mixed
{
    $pdo->beginTransaction();
    try {
        $result = $work($pdo);
        $pdo->commit();

        return $result;
    } catch (Throwable $e) {
        if ($pdo->inTransaction()) {
            $pdo->rollBack();
        }
        throw $e;
    }
}
```

- Catch `Throwable`, not `PDOException`. A `TypeError` halfway must also roll back.
- MySQL commits by itself on `CREATE`, `ALTER`, `DROP` and `TRUNCATE`. Everything before that is saved, and the later `commit()` or `rollBack()` throws "There is no active transaction". Keep DDL out.
- PDO has no nested transactions; the second `beginTransaction()` throws. Let one outer function own it, or use `SAVEPOINT`.
- Do not send mail or call a payment API inside. A rollback cannot take them back.
- Retry the whole closure on MySQL errors 1213 (deadlock) and, if it is safe, 1205 (lock wait timeout). A deadlock already rolled back everything, so repeating one statement is wrong.
- Read then write needs `SELECT ... FOR UPDATE` inside the transaction, or one conditional update such as `UPDATE stock SET qty = qty - ? WHERE id = ? AND qty >= ?` followed by `rowCount()`.

## 5. Read results without surprises

- `fetch()` and `fetchColumn()` return `false` for no row. `fetchColumn()` also returns the value `0` or `null`, so compare with `=== false`.
- `rowCount()` after a MySQL `UPDATE` counts changed rows. Saving the same values gives 0, which is not "not found". Set the found-rows option or query for existence.
- `rowCount()` on a `SELECT` is not reliable across drivers. Use `COUNT(*)`.
- After a multi-row insert, MySQL's `lastInsertId()` is the first id, not the last.
- Decimals arrive as strings, which is right for money. Do not cast them to float.
- `exec()` with several statements reports only the first one's error. Run them one at a time.
- `fetchAll()` holds everything in memory. For exports, loop over the statement. The MySQL client still buffers the full result unless you turn buffering off on a **separate** connection, since no other query can run on it until the result is finished (error 2014).

## 6. Errors

Catch only what you can act on. `getCode()` gives the SQLSTATE, and `errorInfo[1]` gives the driver code:

```php
try {
    $insert->execute([$email]);
} catch (PDOException $e) {
    if (($e->errorInfo[1] ?? null) === 1062) {
        throw new EmailAlreadyUsed($email, previous: $e);
    }
    throw $e;
}
```

`getCode()` can be a string such as `'23000'`, so passing it as the code of another exception throws `TypeError`.

Long-running workers lose idle connections (2006, or 4031 from PHP 8.4 with a recent MySQL server). Reconnect between jobs, never in the middle of a transaction. Avoid `ATTR_PERSISTENT`: PDO does not clean up locks, temporary tables or open transactions left by the previous request.

## Review checklist

```bash
grep -rnE '(query|exec|prepare)\(.*\$' --include='*.php' src
```

Read each hit and trace the variable to its source. Then check `ORDER BY`, table names, and SQL assembled over several lines, which this search misses.

## Report

List each unsafe query with file, line and the fix, options changed on the connection and what they affect, transactions added, and how each was tested (including one forced failure that rolled back). Run writes on real data only with the user's approval.
