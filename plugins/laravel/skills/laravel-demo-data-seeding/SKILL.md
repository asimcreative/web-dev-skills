---
name: laravel-demo-data-seeding
description: Writes realistic, repeatable seeders and factories for Laravel demos, staging and local work, with guards against production and data that cannot reach real people. Use when a demo looks empty or fake, seeding is slow or creates thousands of users, db:seed ran on the live server, demo data sent real emails or SMS, or a demo site needs a nightly reset. For anonymizing a production copy use mysql-data-anonymize; for test factories use laravel-model-factories.
license: MIT
---

# Laravel demo data seeding

Demo data has two jobs: look believable for the people watching, and be harmless. It fails by running on production, by containing real-looking phone numbers that belong to someone, or by firing the app's mail and SMS events while seeding.

## 1. Guard production first

`DB::prohibitDestructiveCommands()` blocks `migrate:fresh`, `refresh`, `reset`, `rollback` and `db:wipe`, but **not** `db:seed`. Guard both in `AppServiceProvider::boot()`:

```php
use Illuminate\Database\Console\Seeds\SeedCommand;
use Illuminate\Support\Facades\DB;

DB::prohibitDestructiveCommands($this->app->isProduction());
SeedCommand::prohibit($this->app->isProduction());
```

Inside demo seeders add a second check that does not depend on `APP_ENV` alone:

```php
public function run(): void
{
    $database = (string) config('database.connections.'.config('database.default').'.database');

    if (! app()->environment(['local', 'staging', 'demo']) || ! str_ends_with($database, '_demo')) {
        throw new RuntimeException('Demo seeding is only allowed on demo databases.');
    }

    // ...
}
```

Adjust the name check to the project's convention. A demo server should use `APP_ENV=demo` or `staging`, not `production`, so the guards above allow its nightly reset.

## 2. Separate the seeders

| Seeder | Runs where | Content |
| --- | --- | --- |
| Reference data (countries, roles, plans, settings) | Everywhere, including production | Fixed rows, safe to run twice with `upsert` or `updateOrCreate` |
| Demo data | Local, staging, demo | Customers, orders, history |
| Test data | Tests only | Factories inside tests |

`DatabaseSeeder` calls the reference seeder always and the demo seeder only outside production. Production deploys run only the reference seeder by name.

## 3. Make it look real

- Set `APP_FAKER_LOCALE` to a locale Faker ships (see the folders under `vendor/fakerphp/faker/src/Faker/Provider`). Many countries, Pakistan among them, have none; keep short local lists of names, cities and areas in the seeder instead.
- Use the product's real catalogue shape: realistic prices, categories with uneven sizes, a few big customers and many small ones.
- Spread dates over months with `fake()->dateTimeBetween('-6 months')`, with more activity on weekdays, so charts have shape.
- Include awkward cases on purpose: long names, Urdu or Arabic names, a cancelled order, a refund, an empty category. Demos often show bugs that tests missed.
- Seed the fixed demo login once, with a known password, and print it at the end.
- Call `fake()->seed(2026)` at the start so every reset produces the same data, and screenshots in docs stay valid.

## 4. Make it harmless

- Emails only at reserved domains: `fake()->unique()->safeEmail()` uses `example.org`-style domains. Never use realistic free-mail domains.
- Phone numbers that cannot be dialled. Faker can produce valid-looking real numbers; use a reserved test range or a fixed fake prefix the SMS layer refuses.
- Set `MAIL_MAILER=log` (or a catcher like Mailpit) and the SMS driver to a fake on demo servers, even if seeding is silent.
- Keep `use WithoutModelEvents;` in seeders (the default `DatabaseSeeder` has it) so observers do not send welcome mails or call outside APIs. Remember that this also skips events that fill computed columns; fill them in the seeder.
- No copied production data in seeders, not even "just the products".

## 5. Make it fast

- Factories create a parent per row by default. `Order::factory()->count(5000)->create()` can create 5,000 users. Use `->recycle($customers)` or `->for($customer)`.
- Hash the demo password once; the default `UserFactory` already caches it in a static property.
- For tens of thousands of rows, build arrays and insert with `DB::table()->insert()` in chunks of about 1,000, inside a transaction.
- Wrap the whole demo seeder in `DB::transaction()` on small data sets so a failure leaves nothing half-seeded.

## 6. Nightly reset for a public demo

```php
Schedule::command('migrate:fresh', ['--seed' => true, '--force' => true])
    ->dailyAt('03:00')
    ->environments(['demo']);
```

Also clear uploaded files and caches, and show a banner that data resets daily. Disable features that send anything outside: real payments, real SMS, outgoing webhooks.

## 7. Check

Run the full seed twice on a fresh database and time it. Log in as the demo user and walk through the main screens: no empty tables, charts with shape, no errors. Grep the seeded tables for real domains and real phone prefixes. Run `php artisan db:seed` with `APP_ENV=production` locally and confirm it is refused.

## Report

List the seeders and where each may run, the guards and how they were tested, the demo login, row counts and seed time, and anything that could still reach the outside world. Running any seeder against a shared or production database needs the user's explicit approval.
