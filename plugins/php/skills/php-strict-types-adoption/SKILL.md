---
name: php-strict-types-adoption
description: Adds parameter, property and return types and strict_types to existing PHP without breaking callers. Use when the user wants to add types to old code, turn on declare(strict_types=1), replace PHPDoc with real types, or fix errors such as "must be of type int, string given", "Return value must be of type", "must not be accessed before initialization" or "must be compatible with". For choosing PHPStan levels and baselines use php-phpstan-setup.
license: MIT
---

# PHP strict types adoption

Adding a type to old code is a runtime check that did not exist before. If the real data does not match, a page that worked now throws. Learn what really arrives, then add types from the inside out.

## 1. Know what strict_types does

Many failed rollouts come from getting this wrong:

- It is per file, and it affects calls made **from** that file, not calls to functions defined in it. Adding it to a library file does not protect the library.
- It also makes `return` statements in that file strict.
- Calls that PHP itself makes to your callbacks, such as in `array_map()` or a user error handler, are never strict.
- Int to float is still allowed. Everything else must match.
- Without it, `"12"` passed to an `int` parameter becomes 12, while `"12abc"` and `"abc"` throw `TypeError` in both modes.
- It must be the first statement in the file. A blank line or byte order mark before `<?php` is a fatal error.
- It does nothing for operators: `"5" + 1` and `==` behave as before.

So types and `strict_types` are two separate steps. Add types first.

## 2. Choose the order

1. New files: full types and `strict_types=1`, enforced by a formatter rule.
2. `private` methods and `final` classes. Nobody outside can break.
3. Pure functions and value objects.
4. Services called from many places.
5. Public methods of classes that others extend, last.

| Change | Who can break |
| --- | --- |
| Add a return type to a public method | Child classes that override it without a type get a fatal error |
| Add a parameter type | Child classes are fine, callers with other types break |
| Add a property type | Child classes redeclaring it get a fatal error; reading before setting throws |
| Interface method gets a return type | Every implementation must be changed in the same commit |

Before typing a non-final class, search for `extends ClassName` across the project and its packages.

## 3. Find the real type

PHPDoc in old code is a claim, not evidence. Check in this order: callers, database column and its nullability, then runtime. Where still unsure, log for a few days before you enforce:

```php
function total($price, $qty)
{
    if (!is_int($price) || !is_int($qty)) {
        error_log(sprintf('total() got %s, %s at %s', get_debug_type($price), get_debug_type($qty), $_SERVER['REQUEST_URI'] ?? 'cli'));
    }

    return $price * $qty;
}
```

Common surprises:

- Request data is always strings or arrays. `$_GET['id']` can be an array if someone sends `id[]=1`, so convert at the edge with `filter_input()`.
- Database ints may be strings on PHP 8.0 and older, and decimals are strings on every version. Do not type a `DECIMAL` column as `float`; keep the string or convert it to minor units.
- `strpos()`, `json_decode()`, `file_get_contents()`, `fetch()` and `preg_replace()` return `false` or `null` on failure.
- `array_filter()` keeps the keys, so its result may not be a list and becomes an object in JSON.

## 4. Write the types

- Prefer the narrow truth to a wide union. `int|string|null` often means two functions in one.
- Write `?Type $x = null`, never `Type $x = null`. The implicit form is deprecated since PHP 8.4.
- An optional parameter before a required one is treated as required. Reorder, or make both explicit.
- Use `mixed` only when you mean it, and `iterable` or `Traversable` only when callers do not count or index it.
- `void` forbids returning a value. A `void` method in a parent cannot be overridden with one that returns something.
- `static` for fluent methods in a class that is extended, `self` in final classes.
- Real types cannot express array contents. Keep `@param list<int> $ids` or `@return array{id: int, name: string}` for static analysis.

Typed properties start uninitialized, not null. Reading one early throws "must not be accessed before initialization", which hits classes filled by hydrators or `unserialize()` from old cache entries. Give a default, or set it in the constructor.

## 5. Let tools do the safe part

```php
<?php

use Rector\Config\RectorConfig;

return RectorConfig::configure()
    ->withPaths([__DIR__ . '/src'])
    ->withTypeCoverageLevel(0);
```

Raise the level by one, run `vendor/bin/rector process --dry-run`, read the diff, run the tests, commit, repeat. These rules add types that the code proves, so do them before guessing by hand. Rector does not know callers outside `withPaths()`.

Then turn on `strict_types` folder by folder. Before each folder, run PHPStan at level 5 or higher: it reports the argument mismatches that would throw at runtime. Level 5 misses values typed `mixed`, so array rows and request data still need reading.

Do not silence a mismatch with a cast such as `(int) $value` without thinking. `(int) "abc"` is 0, which turns a loud error into wrong data. Validate, then cast.

## 6. Roll out

- Keep type changes out of feature commits, so a revert is clean.
- Deploy a folder, watch the log for `TypeError` for a day, then do the next one.
- For risky entry points, check one full cycle of cron jobs and queue workers, which use old serialized data.
- Track progress with one number, for example the count of files without the declaration:

```bash
grep -rL "strict_types=1" --include='*.php' src | wc -l
```

## Report

List the files typed, public signatures that changed and who extends them, wrong data found on the way, the analysis and test results, and what remains untyped and why.
