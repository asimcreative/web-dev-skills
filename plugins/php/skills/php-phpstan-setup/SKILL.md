---
name: php-phpstan-setup
description: Adds PHPStan to a plain PHP project, sets a sensible level and baseline, and raises it over time without blocking the team. Use when the user asks for static analysis, wants PHPStan in CI, gets hundreds of errors on the first run, sees "Class not found" or "no value type specified in iterable type array", asks what level to use, or wants to upgrade from PHPStan 1. For Laravel use laravel-static-analysis with Larastan. For adding the types themselves use php-strict-types-adoption.
license: MIT
---

# PHP PHPStan setup

The usual failure is social: someone turns on a high level, creates a baseline with thousands of entries, and nobody looks at it again. Start low enough that a red result always means "fix this now".

## 1. First run

```bash
composer require --dev phpstan/phpstan phpstan/extension-installer
vendor/bin/phpstan analyse src --level 0 --memory-limit=1G
```

Allow the installer plugin when Composer asks. It loads extensions such as `phpstan-phpunit` or `phpstan-strict-rules` without extra config.

Before reading a single error, fix the setup. Hundreds of "unknown class" or "undefined function" messages mean PHPStan cannot see part of the code:

| Symptom | Fix |
| --- | --- |
| Project classes not found | Autoload them in `composer.json`, or add the folder to `scanDirectories` |
| Functions or constants from old includes missing | `scanFiles`, or `bootstrapFiles` when a file defines them at runtime |
| Extension classes missing (Redis, Imagick) | Install the extension in CI, or add a stub package |
| Magic framework methods unknown | Install the PHPStan extension for that framework |
| Runs out of memory | Raise `--memory-limit`, and check that uploads or caches are not analysed |

`scanFiles` only reads a file; `bootstrapFiles` executes it. Never point the second at a script that connects or prints.

## 2. Configuration

```yaml
parameters:
    level: 5
    paths:
        - src
        - tests
    excludePaths:
        - src/Legacy/generated/*
    phpVersion:
        min: 80300
        max: 80500
    treatPhpDocTypesAsCertain: false
```

- Name the file `phpstan.dist.neon` and commit it. A personal `phpstan.neon` can include it and stays out of Git.
- `phpVersion` as a range also checks the versions you do not run locally.
- `treatPhpDocTypesAsCertain: false` stops "always true" errors that rely only on comments, which old code often gets wrong.

## 3. Choose the level

| Level | Adds | Meaning for old code |
| --- | --- | --- |
| 0 to 2 | Unknown classes, methods, variables | Mostly real bugs. Get to zero, no baseline |
| 3 to 4 | Return types, dead code | Good first target |
| 5 | Argument types | Best value for effort; also needed before `strict_types` |
| 6 | Missing type declarations | Much writing, few bugs. Prepares the higher levels |
| 7 to 8 | Union types and null | Finds real "call on null" crashes |
| 9 to 10 | `mixed` | For new code and libraries |

Fix up to level 2 completely. Then set the level where the remaining list is a few hundred at most, and put that in a baseline:

```bash
vendor/bin/phpstan analyse --generate-baseline
```

```yaml
includes:
    - phpstan-baseline.neon
```

If the baseline would hold thousands, the level is too high. Before generating, read a sample of each error type: a real bug hidden in the baseline is lost.

## 4. Rules for the baseline

- It only shrinks. A pull request that adds entries needs a reason.
- PHPStan reports baseline entries that no longer match, so fixed errors must be removed from it. Keep that on.
- Shrink by identifier, not by file. One kind of error usually has one fix:

```bash
grep -oE "identifier: .*" phpstan-baseline.neon | sort | uniq -c | sort -rn
```

- Raise the level only when the baseline is small. Then regenerate in a commit that changes nothing else.

## 5. Fix, do not silence

In order of preference:

1. Correct the code. Null reports are usually right: `find()` can return nothing.
2. Add or correct the native type.
3. Describe what PHP cannot: `list<int>`, `array{id: int, name: string}`, `class-string<T>`, `@template`.
4. Check at runtime where data enters, with `is_int()` or a mapper. PHPStan follows the check.
5. Ignore one line with its identifier and a reason:

```php
// @phpstan-ignore argument.type (the vendor docblock is wrong, issue reported)
$client->send($payload);
```

Things that make the report green and the code worse: inline `@var` that contradicts the inferred type, casts such as `(int) $x` that turn garbage into 0, `assert()` on outside data, and ignoring by message pattern for the whole project. `@var` is not checked at runtime, so a wrong one hides the next real bug too.

For array rows from a database, give the query method a shape once, and every caller benefits:

```php
/** @return list<array{id: int, email: string, phone: string|null}> */
public function all(): array
{
    return $this->pdo->query('SELECT id, email, phone FROM users')->fetchAll(PDO::FETCH_ASSOC);
}
```

Look up an unknown identifier at `https://phpstan.org/error-identifiers/argument.type` (replace the last part). Each page has an example and the fix.

## 6. In CI

```bash
vendor/bin/phpstan analyse --no-progress --error-format=github
```

- Commit `composer.lock`, so a new PHPStan release arrives as its own pull request and not as a red build on Monday.
- Set `tmpDir` in the config and cache that folder; it makes repeat runs much faster.
- Do not analyse only changed files. A changed signature breaks files that did not change. The cache already keeps full runs short.
- Add `phpstan/phpstan-strict-rules` and `phpstan/phpstan-deprecation-rules` later, one at a time.

## 7. From PHPStan 1 to 2

Update to the last 1.12 release, turn on bleeding edge, get to green, then update all `phpstan/*` packages together with `composer update "phpstan/*" -W`. `checkMissingIterableValueType` and `checkGenericClassInNonGenericObjectType` are gone; ignore the identifiers `missingType.iterableValue` and `missingType.generics` instead.

## Report

Give the level and why, real bugs found with file and line (separate from type noise), the baseline size by identifier, configuration added, and the number of errors at the next level.
