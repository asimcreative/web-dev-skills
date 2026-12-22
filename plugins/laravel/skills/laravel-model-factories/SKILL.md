---
name: laravel-model-factories
description: Designs Laravel Eloquent factories for tests, with minimal valid defaults, states named after business meaning, and control over which parent rows get created. Use when tests need long override arrays, one invoice creates five users, counts are off by one, make() writes to the database, random factory data makes tests flaky, or "OverflowException Maximum retries of 10000 reached" appears. For demo and staging seeders use laravel-demo-data-seeding.
license: MIT
---

# Laravel model factories

Factories decay quietly. Each test adds another override, definitions start building whole object graphs, and a test that needs one invoice inserts five users in three teams. Keep defaults small and valid, put meaning in states, and decide on purpose which parents get created.

## 1. Read before changing

- The schema of each model: NOT NULL columns, unique indexes, foreign keys, status columns and any tenant or team column. A definition must satisfy every constraint on its own.
- Observers and `creating` listeners that fill columns. Tests that fake events will not get those values.
- How the factory is linked. Laravel 13 can put `#[UseModel(Invoice::class)]` on the factory; Laravel 12 uses `protected $model = Invoice::class;`, which 13 still reads. Both versions accept `#[UseFactory(InvoiceFactory::class)]` on the model. Keep the `/** @use HasFactory<InvoiceFactory> */` docblock on the model so static analysis knows the return types.
- `insert()` exists only in later 12.x releases and in 13. Check that `Factory.php` in the installed framework has it before using it.

## 2. Write the definition

```php
class InvoiceFactory extends Factory
{
    public function definition(): array
    {
        return [
            'project_id' => Project::factory(),
            'number' => fake()->unique()->numerify('INV-######'),
            'amount_cents' => 10_000,
            'status' => InvoiceStatus::Draft,
            'due_on' => now()->addDays(30),
            'paid_at' => null,
        ];
    }

    public function sent(): static
    {
        return $this->state(['status' => InvoiceStatus::Sent]);
    }

    public function paid(): static
    {
        return $this->state(fn (array $attributes) => ['status' => InvoiceStatus::Paid, 'paid_at' => now()]);
    }

    public function overdue(int $days = 10): static
    {
        return $this->sent()->state(['due_on' => now()->subDays($days)]);
    }
}
```

- **Defaults describe the most common valid row.** Optional columns stay `null`. Everything else goes into states.
- **Fixed values for anything the code reads.** Amounts, statuses, flags and dates drive business rules. `fake()->randomElement(['paid', 'unpaid'])` fails half the runs of any test that forgot to set it. Keep `fake()` for names and labels nobody asserts.
- **Dates relative to `now()`**, so `$this->freezeSecond()` or `$this->travel()` in a test moves them too.
- **Parents as factories, never as created models.** `'project_id' => Project::factory()` is only built when the test does not pass `project_id`. `Project::factory()->create()->id` inside `definition()` inserts a row every time, even when the test overrides it.
- **Columns that must agree with a parent come from that parent.** If a project stores both `owner_id` and `team_id`, derive one from the other so the graph cannot split:

```php
'owner_id' => User::factory(),
'team_id' => fn (array $attributes) => User::find($attributes['owner_id'])?->team_id,
```

The `?->` matters: `withoutParents()` passes `null`.

- **Unique columns.** `fake()->unique()` on a small range throws `OverflowException: Maximum retries of 10000 reached without finding a unique value`. Use enough digits, or a sequence index when the values must be predictable.
- **Passwords.** Keep the default `UserFactory` pattern that hashes once into a static property, and `BCRYPT_ROUNDS=4` in `phpunit.xml`.

## 3. States carry meaning

Name states after the business, not the column: `paid()`, `overdue()`, `suspended()`, `trial()`. Build compound states from smaller ones, as `overdue()` does with `sent()`. Use the closure form when a value depends on another attribute or on the clock. Soft-deletable models get `trashed()` for free.

Use `afterCreating()` in `configure()` only for work that needs the saved row, such as attaching a default role. Never call outside services there.

## 4. Control the graph

| Need | Use |
| --- | --- |
| Many rows under one known parent | `Invoice::factory()->count(3)->for($project)` |
| One team or tenant everywhere in the graph | `->recycle($team)` |
| Children with a state | `->has(Invoice::factory()->count(2)->paid())` or `->hasInvoices(2, [...])` |
| Many-to-many with pivot data | `->hasAttached(Role::factory()->count(2), ['active' => true])` |
| A `morphTo` parent | `->for(Post::factory(), 'commentable')` |
| An unsaved model with no parents | `->withoutParents()->make()` |
| Predictable unique values | `->sequence(fn (Sequence $s) => ['number' => 'T-'.($s->index + 1)])` |

Traps that show up as wrong counts or rows in the wrong team:

- `make()` and `raw()` still insert every parent given as a factory. A test that only needed an unsaved model gains users and teams, and a test without a database fails. Use `withoutParents()` or pass the keys.
- `Project::factory()->count(5)->create()` creates five owners and five teams. Pass a parent with `for()` or `recycle()`.
- `for($team)` sets only `team_id`. The owner still comes from its own factory, in a new team. `recycle($team)` reaches into nested factories, so the owner, the project and the invoices all share it. The test in step 6 shows it.
- Magic methods such as `hasInvoices()` and `forProject()` need a relationship method with that exact name on the model.

## 5. Events and bulk rows

- `Event::fake()` with no list also silences model listeners, so factory rows lose observer-filled columns. Fake only named events, or create the rows before faking.
- `createQuietly()` skips model events for that call, for example to avoid an observer that sends mail.
- `insert()` writes rows in bulk with no model events. Use it for large data in performance tests, not when an observer must run.

## 6. Prove it

Add a short test per changed factory: the default saves; each state gives the expected values; parent counts are what you intended.

```php
it('keeps the whole graph in one team', function () {
    $team = Team::factory()->create();
    Invoice::factory()->count(3)->recycle($team)->create();

    expect(Team::count())->toBe(1)
        ->and(User::pluck('team_id')->unique()->all())->toBe([$team->id]);
});
```

Run the full suite after changing a definition. A new default can change the outcome of tests that relied on the old one.

## Report

List the factories changed, the states added, how parents are now created, the randomness removed, and the test results. Name the tests that had to change because a default moved, and why.

Factories are for test and local databases only. Ask the user before changing defaults that many existing tests depend on, and never run factories against production.
