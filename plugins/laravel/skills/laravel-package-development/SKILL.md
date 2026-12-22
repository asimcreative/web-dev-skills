---
name: laravel-package-development
description: Builds, tests and releases a reusable Laravel package with a service provider, publishable config and migrations, auto-discovery and Orchestra Testbench across Laravel 12 and 13. Use when extracting shared code from several apps, when a package works in one app but not another, when tests fail with "Target class [config] does not exist", or when composer cannot install it on a new Laravel version. For plain PHP libraries use php-composer-library-release.
license: MIT
---

# Laravel package development

A package lives in many apps you cannot see. It breaks there for reasons it never meets in the app it came from: cached config, other Laravel versions, missing tables, and names that collide. Test it outside any app from the first commit.

## 1. Decide the scope

Extract only code that is already used, unchanged, in at least two apps. Write down what the package owns (config keys, tables, routes, commands, views) and what it must never touch. Pick a vendor and name once: the Composer name, PHP namespace, config key and publish tags are hard to rename later.

## 2. composer.json

```json
{
    "name": "acme/laravel-courier",
    "type": "library",
    "license": "MIT",
    "require": {
        "php": "^8.2",
        "illuminate/contracts": "^12.0|^13.0",
        "illuminate/support": "^12.0|^13.0"
    },
    "require-dev": {
        "orchestra/testbench": "^10.0|^11.0"
    },
    "autoload": { "psr-4": { "Acme\\Courier\\": "src/" } },
    "autoload-dev": { "psr-4": { "Acme\\Courier\\Tests\\": "tests/" } },
    "extra": { "laravel": { "providers": ["Acme\\Courier\\CourierServiceProvider"] } }
}
```

- Require the `illuminate/*` parts you use, not `laravel/framework`.
- Testbench majors follow Laravel: 10 for Laravel 12, 11 for Laravel 13. Laravel 13 itself needs PHP 8.3, so Composer picks the right pair per PHP version.
- Do not commit `composer.lock` for a package; apps resolve their own versions.
- Run `composer validate --strict` before each release.

## 3. Service provider

```php
public function register(): void
{
    $this->mergeConfigFrom(__DIR__.'/../config/courier.php', 'courier');

    $this->app->singleton(Courier::class, fn (Application $app) => new Courier(
        (string) $app['config']->get('courier.api_key'),
        (int) $app['config']->get('courier.timeout'),
    ));
}

public function boot(): void
{
    if (! $this->app->runningInConsole()) {
        return;
    }

    $this->publishes([__DIR__.'/../config/courier.php' => config_path('courier.php')], 'courier-config');
    $this->publishesMigrations([__DIR__.'/../database/migrations' => database_path('migrations')], 'courier-migrations');
}
```

- `register()` only binds. Do not resolve services, read the request or query the database there; other providers may not be registered yet.
- Read config lazily inside the binding closure, so an app can change it in its own provider.
- `env()` is allowed only inside the package's config file. Anywhere else it returns `null` once the app runs `config:cache`.
- No closures in config files; `config:cache` cannot store them.
- `mergeConfigFrom` merges only the top level. A nested array the app publishes replaces yours whole, so document every nested key.
- Prefix everything public: route names, view namespace (`courier::`), table names, cache keys, event names.
- Publish migrations instead of loading them directly, so apps control when tables are created. If you must load them, make that optional.
- Register commands with `$this->commands([...])` inside the `runningInConsole()` block.

## 4. Testbench setup

```php
abstract class TestCase extends \Orchestra\Testbench\TestCase
{
    protected function getPackageProviders($app): array
    {
        return [CourierServiceProvider::class];
    }

    protected function defineEnvironment($app): void
    {
        $app['config']->set('database.default', 'testing');
        $app['config']->set('courier.api_key', 'test-key');
    }

    protected function defineDatabaseMigrations(): void
    {
        $this->loadMigrationsFrom(__DIR__.'/../database/migrations');
    }
}
```

The `testing` connection is an in-memory SQLite database. If the package uses MySQL-only SQL, also run the suite against MySQL in CI. "Target class [config] does not exist" means the test extends PHPUnit's `TestCase` instead of Testbench's.

Test what an app sees: the provider registers the binding, config merges, publish tags copy the right files (`$this->artisan('vendor:publish', ['--tag' => 'courier-config'])`), routes respond, and the outside API is faked with `Http::fake()`.

## 5. CI matrix

Run every combination you claim to support, with both highest and lowest dependencies:

```bash
composer update --with "laravel/framework:^12.0" --prefer-lowest --prefer-stable --no-interaction
vendor/bin/phpunit
composer update --with "laravel/framework:^13.0" --prefer-stable --no-interaction
vendor/bin/phpunit
```

`--prefer-lowest` finds code that uses a method newer than your lowest allowed version. Add a PHP version axis matching your `php` constraint.

## 6. Develop inside a real app

Use a Composer path repository in a test app, with `"options": {"symlink": true}`, and require the package at `*@dev`. Remove it before committing the app. Run `php artisan package:discover` after changing `extra.laravel`.

## 7. Release

Follow semantic versioning. Renaming a config key, table column, publish tag or public method is a major release. Keep a CHANGELOG with an upgrade note for every breaking change. Tag from the main branch after CI passes.

## Report

List what the package contains and owns, the supported Laravel and PHP versions with CI proof (the matrix results), publish tags, and install steps for an app. Publishing to Packagist or tagging a release needs the user's approval.
