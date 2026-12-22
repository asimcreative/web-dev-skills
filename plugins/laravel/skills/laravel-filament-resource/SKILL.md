---
name: laravel-filament-resource
description: Builds Filament 5 admin resources for Laravel with forms, tables, filters, actions and relation managers that are authorized, scoped per tenant and fast with large tables. Use when generating a Filament resource or panel, admins see records they should not, a custom action or inline-edit column skips authorization, the panel returns 403 in production, a resource table is slow, or upgrading Filament.
license: MIT
---

# Laravel Filament resource

Filament checks model policies for the standard pages, which makes it easy to assume everything is protected. It is not: a missing policy method allows the action, custom actions and inline-edit columns check nothing unless you say so, and `viewAny` does not filter which rows a table shows.

## 1. Learn the setup first

```bash
composer show filament/filament
php artisan about
```

Filament 5 is current and needs Livewire 4 and Laravel 11.28 or newer. Filament 4 and 5 put form and table definitions in separate `Schemas` and `Tables` classes next to the resource. Follow the version installed; v3 examples use different classes (`Form`, not `Schema`).

## 2. Lock down the panel

- Implement `FilamentUser` on the user model with `canAccessPanel(Panel $panel)`. Outside `local`, a user model without it cannot log in at all, and a `canAccessPanel` that returns `true` lets every registered user in.
- Turn on `->strictAuthorization()` in the panel provider. Missing policies or policy methods then throw instead of allowing access.
- If customers can register in the same app, keep the admin panel's `canAccessPanel` tied to a role or permission, not to email domain checks alone.

## 3. Generate and shape the resource

```bash
php artisan make:filament-resource Order --generate --view
php artisan make:policy OrderPolicy --model=Order
```

Write every policy method the resource uses: `viewAny`, `view`, `create`, `update`, `delete`, `deleteAny`, `restore`, `forceDelete` and so on. Then scope the rows:

```php
class OrderResource extends Resource
{
    // ...

    public static function getEloquentQuery(): Builder
    {
        return parent::getEloquentQuery()
            ->whereBelongsTo(auth()->user()->team)
            ->with(['customer:id,name'])
            ->withCount('items');
    }
}
```

This query feeds the table, the record pages and global search. Eager load here what the table columns print.

## 4. Authorize what Filament does not

| Feature | Default | Do this |
| --- | --- | --- |
| Custom `Action` | No check | `->authorize('refund')` or `->visible(fn ($record) => auth()->user()->can('refund', $record))` and check again inside `->action()` |
| Bulk delete, restore | Checks `deleteAny` only | `->authorizeIndividualRecords('delete')` when rules are per record |
| `ToggleColumn`, `TextInputColumn`, `SelectColumn`, `CheckboxColumn` | No policy check | `->authorize()` (uses `update`) or a custom ability |
| `createOptionForm()` on a Select | No check on the related model | Authorize the option action; scope its options query |
| Relation managers | `canViewForRecord()` | Check the owner record belongs to the user; the parent's query is not reapplied |
| Custom pages, widgets | `canAccess()`, `canView()` | Implement them; they do not authorize models you load yourself |

Public Livewire methods on custom pages can be called from the browser. Make helpers `protected`, or mark them with `#[Unexposed]` (`Filament\Support\Components\Attributes\Unexposed`).

## 5. Escape and validate what users can control

- `url()` on columns and actions escapes HTML but does not block `javascript:` links. Pass untrusted URLs through `Str::sanitizeUrl()` (provided by Filament).
- `html()` and `markdown()` output is sanitized; `extraAttributes()` and similar are printed raw. Do not pass user data into them.
- Form validation in Filament is server-side, but still add the database rules you rely on: `->unique(ignoreRecord: true)` with a tenant condition, `->exists()` scoped the same way.

## 6. Keep big tables fast

- Searchable columns run `LIKE '%term%'` on each column. Mark only a few columns `searchable()`, add `->searchable(isIndividual: true)` where useful, or use a full-text or Scout search.
- Sorting by a relation column joins or subqueries; index the columns behind it.
- Prefer `->deferLoading()` for heavy tables and set a sensible default `paginated([25, 50, 100])` without "all".
- Summaries and counts on the table footer run extra aggregate queries; keep them few.

## 7. Deploy

Run `php artisan filament:optimize` in the deploy script (component and icon caches), and keep `php artisan filament:upgrade` in `composer.json` `post-autoload-dump` so assets match the package version.

## 8. Test

```php
it('hides other teams orders and blocks their edit page', function () {
    $user = User::factory()->admin()->create();
    $mine = Order::factory()->for($user->team)->create();
    $theirs = Order::factory()->create();

    actingAs($user);

    livewire(ListOrders::class)
        ->assertCanSeeTableRecords([$mine])
        ->assertCanNotSeeTableRecords([$theirs]);

    get(OrderResource::getUrl('edit', ['record' => $theirs]))->assertNotFound();
});
```

`livewire()` comes from `pestphp/pest-plugin-livewire`, or use `Livewire::test()`. Also test each custom action with a user who lacks the ability, and an inline-edit column with a read-only user.

## Report

List resources and pages, the policy methods present, the scoping query, every custom action and editable column with its authorization, performance settings, and the tests. Ask before enabling a panel in production or granting panel access to existing users.
