---
name: laravel-upgrade
description: Moves a Laravel app between major versions in safe steps, mainly 11 to 12 and 12 to 13, with dependency checks, a search list for breaking changes and a deploy plan. Use when asked to upgrade Laravel, when Composer says "your requirements could not be resolved", when a version is near its end of support, or when something broke after an upgrade such as cached objects, CSRF or sessions.
license: MIT
---

# Laravel upgrade

The framework step is usually small. Upgrades fail because of an abandoned package, a missing test suite, or data created by the old version (cache, sessions, queued jobs) that the new version reads differently.

## 1. Decide the target

| Version | PHP | Bug fixes until | Security fixes until |
| --- | --- | --- | --- |
| 11 | 8.2 to 8.4 | 3 September 2025 | 12 March 2026 (ended) |
| 12 | 8.2 to 8.5 | 13 August 2026 (ended) | 24 February 2027 |
| 13 | 8.3 to 8.6 | Q3 2027 | 17 March 2028 |

Check the support policy on the Laravel releases page before quoting dates. Go one major version at a time, and deploy each one if you can. From 9 or 10, plan several releases.

## 2. Find the blockers first

```bash
php -v
composer outdated --direct
composer why-not laravel/framework 13.0
composer why-not php 8.3
composer audit
```

Run `php -v` on the server too, for the web version and the command line version. They are often different on shared hosting.

`why-not` lists each package that holds you back. For each one choose: update it, replace it, or remove it. Do this before touching the framework. Many packages support two Laravel versions, so most can be updated and deployed while still on the old one.

Do not solve a conflict with `--ignore-platform-reqs`. It moves the error from Composer to production.

## 3. Build a safety net

- Work on a branch and commit `composer.lock` before you start.
- Run the tests and record existing failures, so you do not blame the upgrade for them.
- If there are few tests, write smoke tests now: login, the main list page, creating the main record, the payment or order path, one queued job, one scheduled command.
- Save the output of `php artisan route:list --json` and compare it after the upgrade.

## 4. Upgrade

Change the version constraints in `composer.json`, then update the framework and its companions together:

```bash
composer require laravel/framework:^13.0 laravel/tinker:^3.0 --no-update
composer require --dev phpunit/phpunit:^12.0 --no-update
composer update -W
php artisan optimize:clear
```

For 12 use `laravel/framework:^12.0` and `phpunit/phpunit:^11.0`. Pest needs its own matching major: 3 for Laravel 12, 4 for Laravel 13. First-party packages such as Horizon, Sanctum, Cashier and Livewire have separate upgrade guides. A new major of one of those is a separate task.

## 5. Search the code for what changed

**To 12:**

| Search for | Reason |
| --- | --- |
| `HasUuids` | New IDs are UUIDv7. Use `HasVersion4Uuids` to keep the old format |
| `Storage::disk('local')` with no `local` disk in config | The default root moved to `storage/app/private`, so old files seem lost |
| `image` validation rule | SVG is no longer accepted |
| `diffInDays`, `diffInMinutes` | Carbon 3 is required and returns signed floats |

**To 13:**

| Search for | Reason |
| --- | --- |
| `Cache::put`, `remember`, `rememberForever` that store models, collections or objects | New config sets `serializable_classes` to `false`, so objects come back as `__PHP_Incomplete_Class` |
| `VerifyCsrfToken`, `ValidateCsrfToken` | Renamed to `PreventRequestForgery`; the old names are deprecated aliases |
| `->upsert(` | An empty `uniqueBy` now throws, on MySQL too |
| `new static`, `new self` inside `boot` or `booted` | Creating a model while it boots throws `LogicException` |
| `->delete()` after `join` with `limit` or `orderBy` on MySQL | Those clauses are no longer dropped, so the query can now fail |
| `exceptionOccurred`, `QueueBusy` | Event properties were renamed |
| `withoutGlobalScope` or `onlyTrashed` inside a `where` closure | It now removes the scope from the whole query, so more rows can appear |
| `Route::domain` | Routes with a domain now match first |

Open the official upgrade guide for the target version and read all of it. These tables cover the common cases only.

## 6. Treat config files with care

Your old `config/*.php` files keep working, and they override new framework defaults. Compare them with the skeleton for the new version and copy changes one by one. Three of them affect live users:

- **`cache.serializable_classes`**: list the classes you really cache, or cache arrays instead.
- **`session.serialization`**: changing `php` to `json` logs everybody out. Keep `php` during the upgrade.
- **Cache, Redis and session cookie names**: if these come from framework defaults, the 13 defaults use hyphens. Set `CACHE_PREFIX`, `REDIS_PREFIX` and `SESSION_COOKIE` in `.env` to the current values first, or every user is logged out and queued Redis jobs are left under the old prefix.

You do not need to move an app from the old `app/Http/Kernel.php` layout to the newer `bootstrap/app.php` layout. If the team wants it, do it later as a separate change.

## 7. Verify

```bash
php artisan test
php artisan about
php artisan route:list --except-vendor
php artisan config:cache && php artisan route:cache && php artisan view:cache && php artisan event:cache
```

The cache commands find closures and duplicate route names that only fail in production. Run `php artisan optimize:clear` afterwards on a development machine. Then test by hand what tests rarely cover: login with "remember me", password reset mail, file upload and download, a webhook, a queued job with an Eloquent model, PDF and Excel output.

Check the log for deprecations with `LOG_DEPRECATIONS_CHANNEL=single`.

## 8. Deploy

1. Upgrade PHP on the server first if the current Laravel version supports the new PHP version. Deploy that alone.
2. Stop new jobs or let the queue drain. Jobs serialized by the old version may fail in the new one.
3. Deploy, run migrations, rebuild caches, then `php artisan queue:restart`.
4. Watch the error log, failed jobs and login rate for a day.

Rollback means the old release directory, the old `composer.lock` and the old PHP version. Keep all three ready.

## Report

State the versions before and after, packages updated, replaced or removed, code changed for each breaking change, test results before and after, and config differences you left alone with the reason. List the manual checks the user should do. Ask before changing PHP on a server or deploying.
