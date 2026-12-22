---
name: laravel-eloquent-relationships
description: Picks and defines the right Eloquent relationship for a data model, including pivots with extra columns, polymorphic relations, has-one-of-many and through relations, with matching foreign keys and indexes. Use when designing tables for a new feature, when sync deleted pivot rows, attach created duplicates, latestOfMany returns null, totals double after a join, or a morph type column breaks after a class rename. For slow relationship queries use laravel-slow-query-fix.
license: MIT
---

# Laravel Eloquent relationships

A relationship is a promise about the data: how many rows, who owns whom, and what happens on delete. Pick it from the business rules first, then write the migration, then the method. Most bugs come from methods that say more or less than the schema enforces.

## 1. Ask the rules in plain words

For each pair of models ask: can A have none, one or many B? Can B exist without A? When A is deleted, do B rows go, stay, or block the delete? Does the link itself carry data (quantity, role, price at the time)? Does the history matter, or only the current value?

## 2. Map rules to relations

| Rule | Relation | Schema |
| --- | --- | --- |
| Order has many lines | `hasMany` / `belongsTo` | `order_lines.order_id` with a foreign key and index |
| User has exactly one profile | `hasOne` | `profiles.user_id` **unique**, or nothing stops a second row |
| Product has many tags, tags have many products | `belongsToMany` | Pivot with a composite primary or unique key `(product_id, tag_id)` |
| The link has its own data or events | `belongsToMany(...)->using(Pivot::class)->withPivot(...)` | Or promote the pivot to a real model with `hasMany` both ways |
| Latest or largest child only | `hasOne(...)->latestOfMany()` or `ofMany()` | Index on `(parent_id, id)` or the sort column |
| Comments on posts and videos | `morphMany` / `morphTo` | `commentable_type`, `commentable_id`, index on both |
| Country to posts through users | `hasManyThrough` | Index each hop |

Prefer a real model over a pivot once the link has a status, a history or its own permissions. Pivots grow into entities, and moving later is painful.

## 3. Polymorphic relations need a morph map

By default the type column stores the full class name. A later namespace move breaks every row. Enforce a map in `AppServiceProvider::boot()`:

```php
Relation::enforceMorphMap([
    'post' => \App\Models\Post::class,
    'video' => \App\Models\Video::class,
]);
```

With `enforceMorphMap`, a model missing from the map throws `ClassMorphViolationException`, which is what you want. Adding a map to a live app needs a data migration that rewrites the existing type values first.

Polymorphic columns cannot have a foreign key, so deletes leave orphans. Delete children in the parent's `deleting` event or a job, and decide this before shipping.

## 4. Pivot traps

- `attach($id)` twice inserts two rows unless the pivot has a unique key. Use `syncWithoutDetaching([$id])` for "add if missing".
- `sync($ids)` **removes** every id not in the list. `sync([])` removes all. Use it only when the request holds the complete set, and validate that the field was present.
- Pivot writes fire model events only when the relation uses a custom `Pivot` class through `using()`. Do not hang auditing on them without a test that covers `attach`, `sync` and `detach`.
- Add `->withTimestamps()` only if the pivot has the columns.

## 5. One-of-many traps

```php
public function latestPayment(): HasOne
{
    return $this->hasOne(Payment::class)->latestOfMany();
}

public function latestPaidPayment(): HasOne
{
    return $this->hasOne(Payment::class)->ofMany(['id' => 'max'], fn ($q) => $q->where('status', 'paid'));
}
```

Do not write `latestOfMany()->where('status', 'paid')`. It first picks the latest payment of any status and then filters it, so it returns `null` whenever the newest payment failed. Put the condition in the `ofMany` closure.

## 6. Counting without fan-out

Joining two child tables multiplies rows: an order with 3 lines and 2 payments yields 6 rows, and `SUM(payments.amount)` doubles. Use `withSum('payments', 'amount')` and `withCount('lines')`, which run separate subqueries, or aggregate each child in its own subquery before joining.

## 7. Scoping through relations

`$user->orders()->where('a', 1)->orWhere('b', 2)` produces `user_id = ? and a = 1 or b = 2`, which returns other users' orders. Wrap the pair in a closure. This also applies to `whereHas` callbacks.

## 8. Loading

- Eager load what the view uses: `with(['lines.product:id,name'])`. Include the keys when selecting columns.
- Limits inside eager loads (`with(['comments' => fn ($q) => $q->latest()->limit(3)])`) apply per parent since Laravel 11.
- Turn on `Model::preventLazyLoading(! app()->isProduction())` so a missing eager load fails in tests.
- `->chaperone()` on a `hasMany` sets the parent on each child, avoiding a query when the child reads `$child->parent` in a loop.
- `->withDefault()` on a `belongsTo` returns an empty model instead of `null`. Use it for display only; it hides missing data in business logic.

## 9. Prove it

Write one test per rule: the unique key rejects a second profile, deleting a parent does what was agreed, `sync` with a partial list behaves as intended, the one-of-many returns the right row when the newest child does not match, and the totals equal a hand count.

## Report

Give the rules as agreed, the relation for each with the migration and indexes, the delete behaviour, any morph map change and its data migration, and the tests. Changing foreign keys or type values on existing data needs the user's approval and a backup.
