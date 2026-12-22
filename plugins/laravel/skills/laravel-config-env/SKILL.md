---
name: laravel-config-env
description: Finds and fixes wrong use of .env, env() and config in Laravel, including bugs that appear only after config:cache, values cut at a hash sign, tests that wipe the real database and workers running old settings. Use when a setting is null in production but fine locally, a password containing a hash sign stops working, a .env change has no effect, or php artisan test touched a real database. For a full pre-launch check use laravel-production-readiness.
license: MIT
---

# Laravel config and env

`.env` is read only while config is built. After `php artisan config:cache` (also part of `optimize`), Laravel does not load `.env` at all, so every `env()` call outside `config/` returns `null`, or a server-level value. Most config bugs come from this, from `.env` parsing rules, or from processes that keep old config in memory.

## 1. Find the misuse

```bash
grep -rn "env(" app/ routes/ resources/ database/ bootstrap/ --include=*.php
grep -rn "config:cache\|optimize" deploy* .github/ composer.json 2>/dev/null
```

Every `env()` hit outside `config/` is a bug waiting for the first cached deploy. Larastan reports them by default through its `noEnvCallsOutsideOfConfig` rule.

## 2. The fix pattern

Read the variable in a config file, use `config()` everywhere else:

```php
// config/services.php
'courier' => [
    'key' => env('COURIER_API_KEY'),
    'timeout' => (int) env('COURIER_TIMEOUT', 10),
],
```

```php
$key = Config::string('services.courier.key');
```

- The typed getters (`Config::string()`, `integer()`, `boolean()`, `array()`) throw when the value has the wrong type, instead of passing `null` deep into the code.
- No closures or objects in config files; they cannot be cached.
- For a required secret, fail at the point of use with a clear message rather than sending an empty key to an outside API.

## 3. .env parsing traps

| Line in `.env` | Value | Fix |
| --- | --- | --- |
| `DB_PASSWORD=ab#cd` | `ab` (the rest is a comment) | `DB_PASSWORD="ab#cd"` |
| `MAIL_FROM_NAME=My Shop` | Error or cut value | Quote values with spaces |
| `CACHE_PREFIX=` | Empty string, **not** the default | Remove the line to get the default |
| `FEATURE_X=false` | Boolean `false` through `env()` | Fine; `(bool) 'false'` elsewhere would be `true` |
| `KEY="p${X}q"` | Double quotes expand `${X}` from another variable | Single-quote secrets that contain `${` |

Also: when a key appears twice, the last line wins, so search for duplicates; and real server environment variables beat `.env`, because Laravel's loader never overwrites a variable that already exists. Run `php artisan config:show database` to see what the app actually uses.

## 4. Processes that keep old config

Queue workers, Horizon, Octane, Reverb and the scheduler's long tasks load config once. After changing `.env` or deploying:

```bash
php artisan config:cache
php artisan reload
```

`reload` asks queue workers to restart and interrupts the scheduler; a process manager must then start them again. If config is cached, editing `.env` alone changes nothing until `config:cache` runs again. Know whether the server caches config before telling someone to "just edit .env".

## 5. Tests and cached config

With a config cache present, `php artisan test` and PHPUnit use the cached values and ignore the `<env>` lines in `phpunit.xml`. A test with `RefreshDatabase` then migrates fresh **the database from the cache**, which may be the real one. Never run `config:cache` on a machine where tests run, run `php artisan config:clear` first in CI, and consider a guard in `tests/TestCase.php` that stops when the default connection is not the test database.

## 6. Where values belong

| Value | Place |
| --- | --- |
| Secrets, hosts, per-server switches | `.env` or the platform's secret store |
| Defaults and app behaviour | Config files in Git |
| Things admins change at runtime | Database settings table, cached |
| Per-environment overrides for tests | `phpunit.xml` or `.env.testing` |

Keep `.env.example` complete with safe placeholders, so a new server or developer knows every key. To keep an encrypted copy in Git, `php artisan env:encrypt` (with `--readable` on recent versions) produces `.env.encrypted`; store the key outside Git.

## 7. Laravel 13 changes to know

- Default cache, Redis and session cookie name prefixes now use hyphens when not set. Set `CACHE_PREFIX`, `REDIS_PREFIX` and `SESSION_COOKIE` explicitly when upgrading, or users are logged out and caches go cold.
- New skeletons set `serializable_classes` to `false` in `config/cache.php`, and session `serialization` to `json`. Cached objects then come back unusable; cache arrays or list the classes.

## 8. Prove it

On a copy of production settings run `php artisan config:cache` and then the test suite with `config:clear` first, plus a smoke test of pages that use each changed key. Check `php artisan about` shows `Config: CACHED` in production.

## Report

List each `env()` call moved, keys added to config and `.env.example`, parsing problems found, the restart steps for workers, and any test setup that could reach a real database. Changing production `.env` or secrets needs the user's approval; never print secret values in the report.
