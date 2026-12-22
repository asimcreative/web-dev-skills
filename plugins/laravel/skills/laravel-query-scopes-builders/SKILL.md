---
name: laravel-query-scopes-builders
description: Moves repeated query conditions in Laravel into local scopes, global scopes or a custom Eloquent builder class, with correct grouping, qualified columns and Larastan types. Use when the same where clauses repeat across controllers, when a scope returns rows it should not after an orWhere, when "column is ambiguous" appears after a join, when a global scope hides rows from admins or jobs, or when static analysis loses model types on a custom builder.
license: MIT
---

# Laravel query scopes and builders

A scope gives a business rule a name, such as "visible to this user" or "open". Scopes go wrong in three ways: they leak through `orWhere`, they break on joins, and global scopes silently hide rows in places nobody checked.

## 1. Pick the tool

| Need | Use |
| --- | --- |
| A few named conditions on one model | Local scopes with the `#[Scope]` attribute (Laravel 12 and 13) or `scopeName()` methods |
| Many conditions, or typed methods your IDE and Larastan understand | A custom builder class |
| A rule that must apply to every query, such as tenant | Global scope, after reading section 4 |
| Logic used by several models | A trait with scope methods, or a builder base class |

Do not use a scope for a query that only one controller runs. Name scopes after the business meaning (`overdue`), not the SQL (`whereDueDateLessThanNow`).

## 2. Write scopes that compose

```php
use Illuminate\Database\Eloquent\Attributes\Scope;
use Illuminate\Database\Eloquent\Builder;

#[Scope]
protected function visibleTo(Builder $query, User $user): void
{
    $query->where(function (Builder $q) use ($user) {
        $q->where($q->qualifyColumn('user_id'), $user->id)
            ->orWhere($q->qualifyColumn('is_public'), true);
    });
}
```

- **Wrap every `orWhere` inside the scope.** Without the closure, `Post::published()->visibleTo($u)` becomes `published = 1 and user_id = ? or is_public = 1`, and unpublished public posts appear.
- **Qualify columns.** After a join with another table that has `status` or `user_id`, an unqualified scope throws "column is ambiguous" or, worse, filters the wrong table.
- **Use `now()` inside the scope, not in a constant or property,** so tests with `travelTo()` and long-running workers see the right time.
- Attributed scope methods are `protected`. Inside the model call them through a builder: `static::query()->visibleTo($user)`.
- Scope parameters are typed. Accept an enum or model, not a raw string from the request.

## 3. Custom builder class

```php
/**
 * @template TModel of \App\Models\Order
 *
 * @extends \Illuminate\Database\Eloquent\Builder<TModel>
 */
class OrderBuilder extends Builder
{
    public function open(): static
    {
        return $this->whereIn($this->qualifyColumn('status'), [OrderStatus::Pending, OrderStatus::Paid]);
    }

    public function visibleTo(User $user): static
    {
        return $this->where($this->qualifyColumn('user_id'), $user->getKey());
    }
}
```

On the model, connect it with the `HasBuilder` trait so Larastan keeps the model type:

```php
/** @use \Illuminate\Database\Eloquent\HasBuilder<OrderBuilder<static>> */
use HasBuilder;

protected static string $builder = OrderBuilder::class;
```

The `#[UseEloquentBuilder(OrderBuilder::class)]` attribute also works at runtime, but without the generic annotation static analysis types results as plain `Model` and reports false errors such as undefined properties.

Relations return the related model's builder, so `$user->orders()->open()` works too.

## 4. Global scopes: use with care

A global scope applies everywhere: queue jobs, commands, admin pages, `exists` validation rules, route model binding and relation loading. Before adding one, list where the full table is needed and how each place will call `withoutGlobalScope(TenantScope::class)`.

- Never base a global scope on `auth()->user()` alone. In jobs and commands there is no user, so the scope either throws or silently returns nothing. Read the tenant from an explicit context that jobs restore.
- Route model binding goes through global scopes, which is usually what you want for tenancy. Admin routes need their own binding.
- `withoutGlobalScopes()` with no argument also removes `SoftDeletingScope`. Name the scope you mean.
- `addSelect`, not `select`, inside a global scope, or it replaces the caller's columns.

## 5. Things scopes cannot do

- Scopes do not apply to `DB::table()` queries or raw SQL. A rule that must hold for every query belongs in the database too: a foreign key, a check constraint, or row-level security on PostgreSQL.
- A scope does not secure a model you already loaded. Authorization still belongs in policies.

## 6. Test the scope, not the controller

```php
it('never returns private posts of other users', function () {
    $me = User::factory()->create();
    Post::factory()->for(User::factory())->create(['is_public' => false, 'published' => true]);

    expect(Post::query()->published()->visibleTo($me)->count())->toBe(0);
});
```

Add one test that chains the scope after another condition and one that runs it after a join. Print `->toRawSql()` once and read the parentheses.

## Report

List the scopes or builder methods added, the queries they replaced, any global scope with every place that bypasses it, and the tests. Introducing a global scope on an existing model changes results app-wide: get the user's agreement first.
