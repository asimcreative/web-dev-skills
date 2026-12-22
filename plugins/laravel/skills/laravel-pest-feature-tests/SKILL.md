---
name: laravel-pest-feature-tests
description: Writes Laravel feature tests in Pest or PHPUnit that drive real user flows through routes, middleware, validation and policies, and assert the saved state and side effects. Use when adding tests for a form, controller, API endpoint or checkout, when every test POST returns 419, tests wiped the local database, "Expected response status code [200] but received 302", or tests pass while production breaks. For plain PHP unit tests use php-phpunit-tests.
license: MIT
---

# Laravel feature tests

Feature tests fail in two quiet ways: they check only the status code, so a redirect caused by a validation error passes, or they touch something real, such as the developer's database or a payment API. Test the flow through its route and assert what changed.

## 1. Learn the setup before writing

- **Runner.** `tests/Pest.php` means Pest. Match the style the project already uses. Pest also runs PHPUnit classes, so never convert old tests unless asked. Pest 4 needs PHP 8.3 and PHPUnit 12; on older stacks Composer resolves Pest 3. Check with `composer show pestphp/pest`.
- **Database trait.** The `tests/Pest.php` that `pest --init` writes for Laravel has `->use(RefreshDatabase::class)` commented out. Without it rows leak from one test into the next. In PHPUnit, each class needs `use RefreshDatabase;`.
- **Which database.** `phpunit.xml` usually sets SQLite in memory. SQLite differs from MySQL and PostgreSQL in JSON queries, `LIKE` case rules, strict mode and locking. If the code uses raw SQL, JSON columns, full-text search or `lockForUpdate()`, run the suite on the production engine with a separate database whose name contains `_test`.
- **Cached config.** If `bootstrap/cache/config.php` exists, tests ignore the values in `phpunit.xml`, run in the `.env` environment against the `.env` database, and `RefreshDatabase` drops its tables. The tell is a 419 on every POST, because CSRF checks are skipped only in the `testing` environment. Run `php artisan config:clear` first.

Add a guard to `tests/TestCase.php` so that mistake stops the run instead of wiping data:

```php
<?php

namespace Tests;

use Illuminate\Foundation\Testing\TestCase as BaseTestCase;
use RuntimeException;

abstract class TestCase extends BaseTestCase
{
    public function createApplication()
    {
        $app = parent::createApplication();
        $config = $app['config'];
        $database = (string) $config->get('database.connections.'.$config->get('database.default').'.database');

        if (! $app->environment('testing') || ($database !== ':memory:' && ! str_contains($database, '_test'))) {
            throw new RuntimeException("Tests refuse to run against [{$database}]. Run php artisan config:clear.");
        }

        return $app;
    }
}
```

Put the check in `createApplication()`, not in `beforeRefreshingDatabase()`: the trait's own empty method overrides one defined in the base class. In the same class, call `Http::preventStrayRequests()` in `setUp()` after `parent::setUp()`, so no test reaches a real API.

## 2. Choose the cases for each flow

| Case | What it proves | Typical assertions |
| --- | --- | --- |
| Guest | The route is behind auth | `assertRedirect(route('login'))`, or `assertUnauthorized()` for JSON |
| Another user or team | The policy is applied | `assertForbidden()` or `assertNotFound()`, and the row is unchanged |
| Invalid input | Validation runs, nothing is written | `assertInvalid(['field'])`, count unchanged, no job queued |
| Happy path | The flow does its job | Redirect or status, the new row, each side effect |
| Business limit | The rule at its edge | Quota reached, date passed, stock zero |
| Double submit | No duplicates | Two identical requests, one row |

Start with the cases that would cost money or leak data if broken. One behaviour per test, named as a sentence about the user.

## 3. Write the test through the route

```php
use App\Jobs\SyncProjectToCrm;
use App\Models\Project;
use App\Models\User;
use Illuminate\Support\Facades\Queue;

use function Pest\Laravel\actingAs;

beforeEach(fn () => Queue::fake());

it('creates a project for the member team and queues the sync', function () {
    $user = User::factory()->create();

    actingAs($user)
        ->post(route('projects.store'), ['name' => 'Roadmap'])
        ->assertRedirect()
        ->assertSessionHasNoErrors();

    $project = Project::sole();
    expect($project->team_id)->toBe($user->team_id);
    Queue::assertPushed(SyncProjectToCrm::class, fn ($job) => $job->project->is($project));
});

it('rejects invalid names', function (mixed $name) {
    actingAs(User::factory()->create())
        ->from('/projects/new')
        ->post(route('projects.store'), ['name' => $name])
        ->assertRedirect('/projects/new')
        ->assertInvalid(['name']);

    expect(Project::count())->toBe(0);
    Queue::assertNothingPushed();
})->with(['missing' => [null], 'too long' => [str_repeat('a', 101)], 'array' => [['x']]]);

it('stops a member of another team', function () {
    $project = Project::factory()->create(['name' => 'Secret']);

    actingAs(User::factory()->create())
        ->patch(route('projects.update', $project), ['name' => 'Changed'])
        ->assertForbidden();

    expect($project->fresh()->name)->toBe('Secret');
});
```

Always go through the route, so middleware, binding and policies are part of the test. In PHPUnit the same calls hang off `$this`.

- A bare `assertRedirect()` also passes when validation failed. Pair it with `assertSessionHasNoErrors()` or `assertValid()`, which print the errors.
- `post()` turns a validation failure into a 302 back; `postJson()` returns 422. Test the one the real client sends. `assertInvalid()` works for both.
- `actingAs()` lasts for the rest of the test. Call it again before each request made as a different user.

## 4. Fake the edges, not the app

- `Event::fake()` with no list also replaces the model event dispatcher, so `creating` listeners and observers that fill slugs or tenant IDs stop running. Pass the events to fake: `Event::fake([OrderShipped::class])`.
- For outside APIs use `Http::fake()`; see laravel-http-client.
- `QUEUE_CONNECTION=sync` in `phpunit.xml` runs jobs inside the request. A broken job then shows up as a 500 in an unrelated flow test. Fake the queue in flow tests and test the job's `handle()` on its own.
- Freeze time with `$this->freezeSecond()` when comparing against stored timestamps. `freezeTime()` keeps microseconds that the database drops, so equality checks fail.

## 5. Read failures before changing code

| Symptom | Usual cause |
| --- | --- |
| 419 on every POST | Cached config, or `APP_ENV` is not `testing` |
| 302 to the login page | Not authenticated, or the route uses another guard: `actingAs($user, 'admin')` |
| 302 where 200 or 201 was expected | Validation failed; add `assertValid()` to see the errors |
| 500 | The failure message includes the exception from the request; read it first. `withoutExceptionHandling()` helps, but remove it after, because it turns 403, 404 and 422 into exceptions |
| 404 for a row that exists | A global scope, soft delete or scoped binding hides it |
| Passes alone, fails in the full run | State shared between tests; see test-flaky-fix |

## 6. Run and prove

```bash
php artisan config:clear
php artisan test --filter=ProjectFlow
php artisan test --parallel --profile
```

`--parallel` needs ParaTest (Pest 4 includes it). On MySQL or PostgreSQL it creates one database per process, so the test user needs permission to create databases. `--profile` lists the ten slowest tests.

Then break the code on purpose, for example remove the `Gate::authorize()` line, and confirm a test goes red. A test that stays green proves nothing.

## Report

List each flow with its cases and what they assert, the command run and its result, and anything left untested (browser JavaScript, the real provider). Report bugs the tests found separately from the tests themselves.

Never point the suite at a production or shared staging database. Ask the user before changing the test database server, installing Pest or converting existing tests.
