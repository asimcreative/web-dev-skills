---
name: laravel-policy-authorization
description: Adds and audits Laravel gates and policies so every read, write, list and export checks who owns the record, closing insecure direct object references (IDOR). Use when a user can open or edit another user's record by changing an ID, when writing a policy, when authorize() or the Authorize attribute seems ignored, or when 403 and 404 responses are inconsistent. For designing roles and permission tables, see laravel-roles-permissions.
license: MIT
---

# Laravel policy authorization

A policy only protects the code that calls it. Most leaks are not a wrong policy, they are an endpoint that never asks: an index page, a CSV export, a nested route, a Livewire action or an ID inside the request body.

## 1. Map every entry point

```bash
php artisan route:list --except-vendor -v
grep -rnE 'authorize|Gate::|can\(|#\[Authorize' app routes
```

List each route, Livewire action, job and command that reads or changes a model. Mark which ones check access and how. The unmarked rows are the work.

## 2. Write the policy

```bash
php artisan make:policy InvoicePolicy --model=Invoice
```

```php
class InvoicePolicy
{
    public function view(User $user, Invoice $invoice): bool
    {
        return $user->team_id === $invoice->team_id;
    }

    public function update(User $user, Invoice $invoice): Response
    {
        if ($user->team_id !== $invoice->team_id) {
            return Response::denyAsNotFound();
        }

        return $invoice->isPaid()
            ? Response::deny('Paid invoices cannot be changed.')
            : Response::allow();
    }
}
```

Facts that cause bugs:

- Policies are found by name (`App\Models\Invoice` maps to `App\Policies\InvoicePolicy`). Elsewhere, register with `Gate::policy()` or `#[UsePolicy]` on the model.
- A missing method means deny. The policy's own `before()` is not called for it, so a super admin check placed there also gets 403. A global `Gate::before()` still runs.
- Guests are denied without calling the method unless the user parameter is nullable (`?User $user`).
- `before()` must return `null` to fall through. Returning `false` denies everything.
- Compare IDs with `===` only when both sides have the same type. Use the `integer` cast or compare `$model->is($other)` for relations.

## 3. Call it at every entry point

```php
// Controller method
Gate::authorize('update', $invoice);

// Route
Route::put('/invoices/{invoice}', UpdateInvoice::class)->can('update', 'invoice');
```

```php
// Form Request
public function authorize(): bool
{
    return $this->user()->can('update', $this->route('invoice'));
}
```

On Laravel 13 you may also use `#[Authorize('update', 'invoice')]` on a controller method. Since Laravel 11 the base `Controller` is empty, so `$this->authorize()` only works if you add the `AuthorizesRequests` trait. `Gate::authorize()` works everywhere.

## 4. Close the gaps policies do not cover

**Lists, search, exports and counts.** A policy checks one record. Scope the query instead:

```php
$invoices = $request->user()->team->invoices()->latest()->paginate(25);
```

**Nested routes.** Laravel does not check that `{task}` belongs to `{project}` unless bindings are scoped:

```php
Route::scopeBindings()->group(function () {
    Route::get('/projects/{project}/tasks/{task}', [TaskController::class, 'show']);
});
```

Scoping is automatic only when the child uses a custom key such as `{task:slug}`.

**IDs in the body.** `exists:customers,id` only proves the row exists. Scope it:

```php
'customer_id' => ['required', Rule::exists('customers', 'id')->where('team_id', $this->user()->team_id)],
```

**Livewire.** Action arguments and public properties come from the browser. Authorize inside each action, and use `#[Locked]` or a model property for IDs.

**Jobs and commands.** They have no user. Pass the acting user or check before dispatching.

**Downloads.** Files under `storage/app/public` are public to anyone with the URL. Serve private files through a route that authorizes.

## 5. 403 or 404

Use 404 (`Response::denyAsNotFound()`) when the user should not learn that the record exists, usually across tenants. Use 403 with a message when the user can see the record but not do this action. Be consistent, and match the tests to it.

## 6. Prove it with tests

For each policy ability, one allowed and one denied case, through HTTP:

```php
public function test_user_cannot_update_another_teams_invoice(): void
{
    $invoice = Invoice::factory()->create();

    $this->actingAs(User::factory()->create())
        ->put(route('invoices.update', $invoice), ['notes' => 'x'])
        ->assertNotFound();

    $this->assertDatabaseMissing('invoices', ['id' => $invoice->id, 'notes' => 'x']);
}
```

Also test the index and export do not include other teams' rows, and that a nested route with a foreign child returns 404.

## Report

Give the entry point table (route or action, ability, how it is checked, test), each gap found with how it could be exploited, the fix, and the denied-case tests added. Flag any endpoint whose rule you could not determine and ask the user for the rule instead of guessing.
