---
name: laravel-code-review
description: Reviews a Laravel diff, pull request or module and reports real defects ranked by impact, with file, line, failure case and fix. Use when asked to review Laravel or PHP code, check a PR before merge, audit a controller or service, or find bugs, security holes and data loss risks. For one topic in depth, such as slow queries or policies, use the skill for that topic.
license: MIT
---

# Laravel code review

Most weak reviews list style opinions and miss the bug that leaks another customer's invoice. Report what breaks, for whom, and how to trigger it. Leave formatting to Pint.

## 1. Set the scope

```bash
git merge-base HEAD origin/main
git diff --stat origin/main...HEAD
git diff origin/main...HEAD
php artisan about
php artisan route:list -v --except-vendor
```

Use the real base branch. Read `composer.json` for the Laravel and PHP versions, then check `bootstrap/app.php` (middleware, exception rendering) and `AppServiceProvider` (model strictness, `Gate::before`, morph map). Many "missing" checks live there, and many wrong findings come from not looking.

Ask what the change is meant to do. A correct implementation of the wrong rule is the most expensive bug.

## 2. Follow each entry point to the database

For every changed route, job, command, listener and Livewire action, trace one full path: middleware, authorization, validation, writes, side effects, response. Reviewing file by file hides defects that live between files.

At each step ask:

- Who can call this, and with whose IDs?
- What if it runs twice, or two copies run at once?
- What if step 3 fails after step 2 has been saved?
- What if the list has 0 rows, or 500,000?

## 3. Look for these defects, in this order

| Impact | Defect | What it looks like |
| --- | --- | --- |
| Critical | Reads or edits another user's record | `Order::find($request->order_id)` with no policy or owner scope |
| Critical | An ID in the body is trusted | `exists:accounts,id` proves the row exists, not that the user may use it |
| Critical | Mass assignment | `$request->all()` into `create()` or `update()` with `$guarded = []`, or `role`, `user_id`, `is_admin` in the fillable list |
| Critical | Injection | Request input inside `DB::raw`, `whereRaw`, `orderByRaw`, or as a column name in `orderBy` |
| Critical | Stored XSS | `{!! !!}` on content a user can edit |
| High | Grouping bug leaks rows | `->where('user_id', $id)->where(...)->orWhere(...)` without a closure around the `or` pair |
| High | Partial write | Several writes with no `DB::transaction` |
| High | Lost update | Read, compute in PHP, then `save()` on stock, balance or counters |
| High | Side effect before commit | Job, mail or HTTP call inside a transaction that can still roll back |
| High | Repeat creates duplicates | `firstOrCreate` or `updateOrCreate` with no unique index behind it |
| Medium | Works only on small data | Lazy loading in a loop, `->get()` with no limit, `chunk()` while changing the filtered column |
| Medium | Breaks once config is cached | `env()` outside `config/` |
| Medium | Money as float | `float` columns, or float maths on prices |

## 4. Search the whole module, not only the diff

```bash
grep -rnE 'request\(\)->all\(\)|\$request->all\(\)|forceFill|guarded = \[\]|#\[Unguarded\]' app
grep -rnE '(whereRaw|orderByRaw|selectRaw|havingRaw|DB::raw)\(' app
grep -rn '{!!' resources/views
grep -rnE '\benv\(' app routes database resources
grep -rnE 'withoutGlobalScope|withoutMiddleware|withTrashed' app routes
grep -rnE 'Http::' app | grep -v timeout
```

A hit is a lead, not a finding. `whereRaw('total > ?', [$x])` is fine. A `timeout()` may be set in a macro.

## 5. Try to prove yourself wrong

Before you report anything, look for the reason it is safe: route middleware, a parent route binding with `scopeBindings()`, a global scope, a database constraint, a caller that already checked. If you can run the app, write the shortest failing test:

```php
public function test_customer_cannot_view_another_customers_order(): void
{
    $order = Order::factory()->create();

    $this->actingAs(User::factory()->create())
        ->get(route('orders.show', $order))
        ->assertNotFound();
}
```

Change the assertion to `assertForbidden()` if the app answers 403. If you could not confirm a finding, say so and name what would confirm it. Three proven defects are worth more than twenty maybes.

## 6. Places reviewers forget

- **Policies cover one record, not lists.** Check that `index`, exports, search and dashboards are scoped too.
- **Nested routes.** `/projects/{project}/tasks/{task}` does not check that the task belongs to the project unless bindings are scoped.
- **Livewire and Inertia.** Public Livewire properties and action arguments come from the browser. Every Inertia prop is readable in the page source.
- **Deleted columns and renamed jobs.** Old workers and queued payloads still use the old names during a deploy.
- **Tests that cannot fail.** Look for `Queue::fake()` with no assertion, or a test that only checks for status 200.
- **What is missing.** No test for the denied case, no index for a new `where`, no limit on a new list.

## Report

Order by impact. For each finding give:

```text
[High] app/Http/Controllers/RefundController.php:42
Problem: the refund is sent to the gateway before the transaction commits.
Failure: if the ledger insert fails, money is returned but no refund is recorded.
Fix: save a pending refund first, then dispatch the gateway call with afterCommit().
Confidence: confirmed with a test
```

Then list open questions, and state what you did not review. If the code is sound, say that plainly and do not add minor points to look busy. Do not change the code unless the user asked for fixes.
