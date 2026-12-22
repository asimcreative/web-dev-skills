# Changes by version

Behavior that breaks real applications, taken from the official migration guides at `https://www.php.net/manual/en/migration86.php` (change the number for other versions). Read the guide for every version you cross; this list is not complete.

## 8.0

- Comparing a number with a non-numeric string compares as strings: `0 == "abc"` is false.
- Many built-in functions throw `TypeError` or `ValueError` where they used to warn and return `null` or `false`. Code that checks `=== false` never gets there.
- Removed: `create_function()`, `each()`, `money_format()`, `(unset)`, `__autoload()`, `$php_errormsg`, `get_magic_quotes_gpc()`, curly-brace offsets such as `$s{0}`.
- `@` no longer hides fatal errors.
- Undefined variables and array keys are warnings, not notices.
- Nested ternaries without parentheses are a compile error.
- `match` is a reserved word.
- PDO's default error mode is `ERRMODE_EXCEPTION`.
- cURL and GD handles are objects. Replace `is_resource($ch)` with `$ch !== false`.

## 8.1

- Deprecated: passing `null` to a non-nullable built-in parameter; implicit float to int that loses precision, including array keys such as `$a[1.5]`; `strftime()`; `FILTER_SANITIZE_STRING`; `auto_detect_line_endings`; appending to `false`.
- `htmlspecialchars()` escapes single quotes by default. Double-escaped apostrophes in old data show up here.
- mysqli reports errors as exceptions by default.
- PDO MySQL returns ints and floats as native types with emulated prepares, and PDO SQLite does too. `PDO::ATTR_STRINGIFY_FETCHES` restores strings.
- Classes extending built-in interfaces need compatible return types, or `#[\ReturnTypeWillChange]`.
- `Serializable` alone is deprecated: add `__serialize()` and `__unserialize()`.
- `readonly` and `never` are reserved for class names.

## 8.2

- Deprecated: dynamic properties, `"${var}"` interpolation, `utf8_encode()`, `utf8_decode()`, and callables such as `'self::method'`.
- `strtolower()`, `ucfirst()` and similar only change ASCII letters, whatever the locale. Use `mb_*`.
- `DateTimeImmutable::getLastErrors()` returns `false` when there are no problems, not an array of zeros.
- `str_split('')` returns an empty array.

## 8.3

- Date parsing failures throw `DateMalformedStringException` and related classes.
- `get_class()` and `get_parent_class()` without arguments are deprecated.
- After `$a = []; $a[-5] = 'x';` the next key is -4, not 0.
- `range()` throws or warns on input it used to accept.
- `mb_strlen()` counts invalid UTF-8 differently.

## 8.4

- Deprecated: implicitly nullable parameters; the default `$escape` in `fgetcsv()`, `fputcsv()` and `str_getcsv()`; `E_USER_ERROR` in `trigger_error()`; `mysqli_ping()`; `lcg_value()`; changing `session.sid_length`, `session.use_only_cookies` or `session.use_trans_sid`.
- `exit()` with a wrong type throws `TypeError`.
- `round()` stopped pre-rounding: `round(213.49999999999997)` is 213, formerly 214.
- JIT is switched by `opcache.jit`, which now defaults to `disable`. A config that only set `opcache.jit_buffer_size` no longer turns JIT on.
- MySQL wait timeouts are reported as error 4031 instead of 2006 on server 8.0.24 and later. Reconnect logic that only checks 2006 stops working.
- IMAP, OCI8, PDO_OCI and PSpell moved to PECL.
- The bundled PCRE treats `{,3}` as a quantifier.

## 8.5

- Deprecated: `(integer)`, `(boolean)`, `(double)` and `(binary)` casts; the backtick operator; `null` as an array offset; `case x;` with a semicolon; `curl_close()`, `imagedestroy()`, `finfo_close()`, `xml_parser_free()`; driver constants such as `PDO::MYSQL_ATTR_INIT_COMMAND` (now `Pdo\Mysql::ATTR_INIT_COMMAND`); `ReflectionProperty::setAccessible()`; `$http_response_header`.
- `disable_classes` is gone.
- OPcache is always built in. `zend_extension=opcache` in an ini file now gives a warning.
- Casting a float that does not fit in an int, or `NAN`, gives a warning.
- Destructuring a non-array other than `null` gives a warning.

## 8.6

- Session defaults: `session.use_strict_mode=1`, `session.cookie_httponly=1`, `session.cookie_samesite=Lax`. Custom save handlers need `create_sid()` and `validateId()`.
- Deprecated: `return` inside `finally`; returning a value from a constructor; `is_integer()`, `is_long()`, `is_double()`, `doubleval()`; `mb_ereg*()` and `mb_split()`; `strcoll()` and `SORT_LOCALE_STRING`; `metaphone()`; `spl_object_hash()`; the CSV methods of `SplFileObject`; passing objects to `array_walk()` or `http_build_query()`; `mysqli_stmt_init()`; `let` and `is` as class, function or constant names.
- `trim()`, `ltrim()` and `rtrim()` also remove form feeds by default.
- `file_exists()`, `is_file()` and similar throw `ValueError` when the path contains a NUL byte.
- `preg_grep()` returns `false` on a PCRE error instead of a partial array.
- A hard out-of-memory failure ends the process with exit code 134. Update supervisors that only watch for 1 or 255.
