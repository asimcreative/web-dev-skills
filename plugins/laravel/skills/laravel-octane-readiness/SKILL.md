---
name: laravel-octane-readiness
description: Audits a Laravel app for state that leaks between requests before running it on Laravel Octane with FrankenPHP, Swoole or RoadRunner, and fixes singletons, static properties, stale request or config injection and memory growth. Use before moving an app to Octane, when users see another user's data or locale under Octane, memory rises until workers restart, code changes do not appear, or a package misbehaves only under Octane.
license: MIT
---

# Laravel Octane readiness

Octane boots the app once and keeps it in memory for many requests. Anything stored in a static property, a singleton or a long-lived object survives into the next request, which may belong to another user. Find these before switching, because the symptom in production is one customer seeing another's data.

## 1. Is Octane worth it

Measure first. Octane removes boot time per request, often a few to tens of milliseconds. If pages take 800 ms because of queries, Octane will not help; fix queries first. Confirm the host can run a long-lived process with a process manager, and that every package in `composer.json` supports Octane.

## 2. Search for shared state

```bash
grep -rnE 'static[[:space:]]+(\??[A-Za-z_\\|]+[[:space:]]+)?\$' app/ --include='*.php'
grep -rnE -e '->(singleton|instance)\(|#\[Singleton\]' app/ bootstrap/ --include='*.php'
grep -rnE '__construct\([^)]*(Request|Application|Repository)' app/ --include='*.php'
```

The first pattern also finds typed properties such as `private static array $cache` and `static` variables inside functions. The `-e` in the second line is needed because the pattern starts with `-`.

Larastan can also check this: set `checkOctaneCompatibility: true` under `parameters` in `phpstan.neon`.

## 3. Classify each hit

| Pattern | Risk under Octane | Fix |
| --- | --- | --- |
| Singleton holding the request, user, tenant or locale | Next request sees the old value | Pass values to methods, or use `scoped()` |
| Singleton receiving `$app` or `config` in its constructor | Stale container or config | Resolve inside methods with `app()` or `config()`, or inject a closure |
| Static array cache (`static $cache = []`) | Memory grows, data crosses users | Use `once()`, a scoped binding, or the cache store |
| Static "current tenant" or "current user" | Data leak | Scoped binding or `Context` |
| Service built at boot from `auth()->user()` | Always the first user | Read the user per call |
| `exit()`, `die()`, `header()`, `setcookie()` | Kill the worker or send nothing | Return responses, use Laravel's cookie methods |
| Service that copied a config value at boot | Keeps the old value; Octane gives each request a fresh config copy, but not your object | Read `config()` when needed |

`scoped()` bindings are cleared after each request and job by Octane and the queue worker. Octane resets the framework's own services (auth, session, translator, URL generator, cookies), but not your code or every package.

Example fix:

```php
// Before: the first request's tenant stays forever.
$this->app->singleton(TenantManager::class, fn ($app) => new TenantManager($app['request']->getHost()));

// After: built once per request.
$this->app->scoped(TenantManager::class, fn ($app) => new TenantManager($app['request']->getHost()));
```

## 4. Reproduce leaks in tests

Inside one test method the application instance is reused across requests, which is a cheap way to see singleton leaks:

```php
public function test_second_user_never_sees_first_users_data(): void
{
    [$a, $b] = User::factory()->count(2)->create();

    $this->actingAs($a)->get('/dashboard')->assertSee($a->name);
    $this->actingAs($b)->get('/dashboard')->assertSee($b->name)->assertDontSee($a->name);
}
```

Then run the app under Octane locally with one worker so every request hits the same process: `php artisan octane:start --workers=1 --max-requests=0`. Click through as two users in two browsers, and switch locale and tenant. Watch memory with `octane:status` and the process list while a load tool sends requests.

## 5. Settings for production

- Run under Supervisor or systemd; reload after deploy with `php artisan octane:reload` (or `php artisan reload`).
- Keep `--max-requests` (500 by default) as a safety net against slow leaks; it is not a fix.
- `max_execution_time` in `config/octane.php` is 30 seconds by default; long exports belong in queues anyway.
- Set `OCTANE_HTTPS=true` behind HTTPS, or generated links use `http`.
- Serve static files with Nginx or Caddy in front, as in the Octane docs.
- Database connections stay open per worker. Check the database's connection limit against workers times servers.
- Code changes need a reload. In development use `--watch`.

Swoole and FrankenPHP do not run natively on Windows (the Octane docs point to FrankenPHP's Docker images there). Develop and test in WSL or Docker so the local server matches the Linux production one.

## 6. Packages

Search each package's issues for Octane problems. Packages that keep the current user, tenant or locale in a static property are the usual cause. Octane's `listeners` and `flush` arrays in `config/octane.php` can reset a service between requests when you cannot change its code.

## Report

List every shared-state finding with file, risk and fix, packages checked, the two-user test results, memory over a load run, and the production settings. Switching the live server to Octane needs the user's approval and a rollback plan back to PHP-FPM.
