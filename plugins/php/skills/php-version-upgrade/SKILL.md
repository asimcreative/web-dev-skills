---
name: php-version-upgrade
description: Moves a PHP codebase from 7.x or an older 8.x to a newer version, in an order that keeps production working. Use when a host drops an old PHP version, when Composer says "your php version does not satisfy that requirement", when logs fill with "Deprecated" lines, or when code dies after a switch with TypeError, "Undefined array key", "Creation of dynamic property is deprecated" or "Implicitly marking parameter as nullable". For framework upgrades use the framework's own skill first.
license: MIT
---

# PHP version upgrade

Most upgrades do not fail on removed functions, which tools find in seconds. They fail on code that still runs and now gives a different answer, on one abandoned package, or on a cron job that uses another PHP binary than the website.

## 1. Pick the target

Check the dates at `https://www.php.net/supported-versions.php` before promising anything. As of December 2026:

| Branch | Active support until | Security fixes until |
| --- | --- | --- |
| 8.2 | ended | 31 Dec 2026 |
| 8.3 | ended | 31 Dec 2027 |
| 8.4 | 31 Dec 2026 | 31 Dec 2028 |
| 8.5 | 31 Dec 2027 | 31 Dec 2029 |
| 8.6 | 31 Dec 2028 | 31 Dec 2030 |

A brand new branch is usually one step too far: packages and extensions lag behind it. Take the newest version that every dependency already supports.

## 2. Inventory every PHP that runs this code

```bash
php -v; php --ini; php -m
composer check-platform-reqs --lock
composer why-not php 8.5
composer outdated --direct
```

- Website, CLI, cron, queue workers and CI can each use a different binary. List them all; on shared hosting the cron path is often an old one.
- Compare `php -m` on the old and new builds. PHP 8.4 moved IMAP, OCI8, PDO_OCI and PSpell out to PECL, so code using `imap_open()` needs an installed extension or a library.
- `composer why-not` names the packages that block the move. Solve those first, because an abandoned package decides the timetable.
- Look for `config.platform.php` in `composer.json`. It makes Composer resolve for a version that may not be the real one.

## 3. Make the old version quiet first

On the current version, log everything and clean it up before switching:

```ini
error_reporting = E_ALL
display_errors = Off
log_errors = On
```

Each deprecation is next year's fatal error. Fix them while the site still works, then group the rest of the log by message, not by line.

## 4. Scan and rewrite

Use tools for what is mechanical, on a branch, one kind of change per commit:

```bash
find src -name '*.php' -print0 | xargs -0 -n1 -P4 php -l | grep -v '^No syntax errors'
vendor/bin/phpstan analyse src --level 2
vendor/bin/rector process src --dry-run
```

Run `php -l` with the **new** binary. In `phpstan.neon`, set `phpVersion` to the target. In `rector.php`, `->withPhpSets()` reads the PHP version from `composer.json`, so raise that constraint first or name the set. Check that your Rector release knows the target version.

Rector's upgrade sets also adopt new syntax. If the code must run on both versions for a while, that syntax breaks the old one, so apply only the rules you need.

## 5. Hunt for silent changes by hand

Tools rarely flag these. Search for each one that your jump crosses. The full list by version is in [references/changes-by-version.md](references/changes-by-version.md).

| Crossing | What changes without an error |
| --- | --- |
| 7 to 8.0 | `0 == "abc"` is now false; `in_array()` and `switch` on mixed types change with it |
| 7 to 8.0 | PDO throws by default, so `if (!$stmt)` branches never run |
| 8.0 to 8.1 | mysqli throws by default; PDO MySQL returns real ints and floats, so `=== "1"` fails |
| 8.0 to 8.1 | A static variable in an inherited method is shared with the parent |
| 8.1 to 8.2 | `strtolower()` and `ucfirst()` ignore the locale; `str_split('')` returns `[]` |
| 8.3 to 8.4 | `round()` no longer pre-rounds, so some borderline totals differ |
| 8.4 to 8.5 | String keys in PDO `FETCH_CLASS` constructor arguments act as named arguments |
| 8.5 to 8.6 | Session cookies become `HttpOnly` and `SameSite=Lax`, strict mode turns on; `trim()` also strips form feeds |

The 8.6 session defaults break payment pages that return the shopper with a cross-site POST, and scripts that read the session cookie from JavaScript. Set the values yourself and test that return path.

## 6. Fix the common ones properly

```php
// 8.4 deprecation: a null default no longer implies a nullable type
function find(?int $id = null): ?User {}

// 8.1 deprecation: null passed to a built-in string function
$name = trim($row['name'] ?? '');

// 8.2 deprecation: declare the property instead of creating it on the fly
class Report
{
    public ?string $title = null;
}
```

- Do not add `(string)` everywhere to hide null deprecations. Each one says a value can be missing; decide what missing means.
- Use `#[\AllowDynamicProperties]` only on classes that must stay open, never as a blanket fix.
- `utf8_encode($s)` becomes `mb_convert_encoding($s, 'UTF-8', 'ISO-8859-1')`, after checking the source really is Latin-1.

## 7. Switch with a way back

1. Run CI on both versions until the switch is done.
2. Test on staging with the new FPM build, not just the CLI. Exercise login, checkout, uploads, mail, PDF and exports.
3. Switch workers and cron together with the web pool. Serialized jobs and cache entries may cross versions, so drain queues and clear the cache.
4. Compare the error log for a day before and after. Keep the old FPM pool installed so rollback is one config change.
5. Only then raise `require.php` and use new syntax.

## Report

Give the current and target versions with their support dates, the blocking packages and what replaces each, the changes grouped as removed, deprecated and silent, the tests run on the new version, and the rollback step. Switching the PHP version in production needs the user's approval.
