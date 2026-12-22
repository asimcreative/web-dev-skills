---
name: laravel-legacy-refactor
description: Improves an old, untested Laravel module in small safe steps by pinning current behaviour with tests, finding seams, moving logic out of fat controllers and models, and shipping each step separately. Use when a client says "nobody dares touch this part", a controller has hundreds of lines, a change keeps breaking unrelated pages, or before adding a feature to messy code. For framework version upgrades use laravel-upgrade; for general refactoring method outside Laravel use code-refactor-safely.
license: MIT
---

# Laravel legacy refactor

Rewrites of legacy modules fail because the old code holds rules nobody wrote down: a rounding quirk, a status that skips an email, a report that depends on a typo. Pin what it does today, then change it in steps small enough that each one can be reverted alone.

## 1. Agree on the goal

Ask what the refactor must make possible: a new feature, fewer bugs in one flow, faster pages, or handover. Pick one module and one goal. "Clean up the codebase" has no finish line and no budget. Write down what must not change: URLs, API responses, database schema in this phase, report numbers.

## 2. Map the module

- Routes and entry points: `php artisan route:list --path=orders`, plus commands, jobs, listeners and scheduled tasks that touch it.
- Where it writes: grep for the table names and models in `app/`, `routes/`, `resources/views` (Blade often holds queries) and `database/`.
- Hidden behaviour: model events, observers, global scopes, mutators, `boot()` methods.
- Traffic and usage from logs: which actions are used daily, which never. Unused code is deleted, not refactored.

## 3. Pin behaviour first

Write characterization tests at the HTTP level, where the behaviour is visible:

```php
public function test_checkout_with_coupon_keeps_current_totals(): void
{
    $user = User::factory()->create();
    $product = Product::factory()->create(['price' => 1999]);

    $this->actingAs($user)
        ->post('/checkout', ['product_id' => $product->id, 'qty' => 3, 'coupon' => 'TEN'])
        ->assertRedirect();

    $this->assertDatabaseHas('orders', ['user_id' => $user->id, 'total' => 5397]);
}
```

- Assert what the code does now, even if it looks wrong. Mark suspected bugs in a list for the owner; fixing them is a separate, visible change.
- Cover each branch you will move: guest and user, each status, each payment type, the error paths.
- For reports and exports, save today's output for a fixed data set and compare against it (a golden file).
- If tests need a lot of setup, that setup becomes a factory or seeder you keep.

## 4. Add safety nets

- Static analysis with a baseline (see laravel-static-analysis) so new errors are blocked.
- `Model::preventLazyLoading()` and `preventSilentlyDiscardingAttributes()` outside production to surface hidden problems.
- Error tracking on the module, so a regression after release is seen within hours.

## 5. Refactor in this order

1. **Delete dead code** proven unused by logs and grep.
2. **Move validation** from the controller into a Form Request. Same rules, same messages.
3. **Move authorization** into a policy; add it where it was missing (common in old code: any logged-in user can open any record by id).
4. **Extract an action class** for each business operation (`PlaceOrder`, `ApplyCoupon`). The controller calls it; behaviour unchanged.
5. **Replace raw SQL built with strings** with bindings or the query builder. Search for `DB::raw("... $`, `whereRaw("... {$`, and `DB::select("... ".`.
6. **Remove mass-assignment risk:** `$request->all()` passed to `create`, `update` or `fill` becomes `$request->validated()`.
7. **Then** improve structure inside the actions: enums for statuses, value objects for money, events for side effects.

One step per pull request, with the tests green before and after. Each one should be reviewable in minutes.

## 6. Tools that help

- `rector/rector` with `driftingly/rector-laravel` does mechanical changes (old helper calls, syntax updates) in bulk. Run one rule set at a time and review the diff.
- Laravel Pint formats only touched files with `--dirty` if the team does not want a big formatting commit.
- Feature flags (`laravel/pennant`) let a rewritten path run for staff first.

## 7. Traps in old Laravel code

- Logic in Blade views and in accessors that run queries. Moving a loop can change query counts a lot.
- Model events doing important work silently. Moving a write to a query `update()` skips them.
- `config()` values read from `env()` inside classes, which break when config is cached.
- Helpers in `composer.json` `files` autoload that define global functions with common names.
- Behaviour that depends on the server time zone or MySQL strict mode being off.

## Report

Give the goal, the map of the module, the test list with coverage of branches, each step shipped with its pull request, bugs found but not fixed (for the owner to decide), and what remains. Behaviour changes, even fixes, need the owner's approval because someone may depend on the old behaviour.
