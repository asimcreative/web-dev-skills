---
name: security-access-control-check
description: Checks that every route and record enforces who may use it, and writes tests that prove one user cannot reach another user's data. Use when changing an ID in a URL shows someone else's order, for IDOR or BOLA findings, "broken access control" in a penetration test report, missing admin checks, mass assignment of role or price, or before launching an API or multi-user app.
license: MIT
---

# Access control check

Being logged in is not permission. The common hole is code that loads a record by ID and never asks whose it is. Scanners miss it, because the response is a normal 200.

## 1. Learn the rules from people

Ask the user, then write a small table. The code cannot tell you what is intended.

| Resource | Owner | Same company | Support staff | Admin | Public |
| --- | --- | --- | --- | --- | --- |
| Order: view | yes | manager only | yes | yes | no |
| Order: refund | no | no | no | yes | no |
| Invoice PDF | yes | ? | yes | yes | no |

A question mark is the useful result: nobody had decided.

## 2. List routes without a guard

For Laravel, export the routes and let the script point at those with no authentication middleware:

```bash
php artisan route:list --json > routes.json
node scripts/routes-without-auth.mjs routes.json
```

Script: [scripts/routes-without-auth.mjs](scripts/routes-without-auth.mjs). Names of your own guard middleware can follow the file name. It prints state-changing routes first. A listed route is not automatically wrong (login, webhooks), but each needs a reason. A route that is not listed only has a login check, so it still needs step 3.

For WordPress look for REST routes whose `permission_callback` is `__return_true`, `wp_ajax_nopriv_` hooks, and handlers with a nonce check but no `current_user_can()`. For Next.js, check inside each server action and route handler; a check in the layout or in the proxy (formerly middleware) does not protect the action itself.

## 3. Check the record, not only the route

For every handler that takes an identifier, find the line that ties it to the current user. The safest place is the query:

```php
$order = $request->user()->orders()->findOrFail($id);
```

This gives 404 for other people's records, which also hides that they exist. Use a policy when the rule is more than ownership.

Look beyond the main page. These paths get forgotten:

- The PDF, export, print and email-again versions of a record.
- Nested IDs: `/projects/5/files/9` checks project 5, then loads file 9 from any project. In Laravel add `scopeBindings()` to the route.
- IDs in the body: `address_id`, `card_id` or `customer_id` sent with an order. `exists:addresses,id` proves it exists, not that it belongs to the user.
- Bulk actions: a list of 20 IDs where only the first is checked.
- Search, autocomplete, counts and reports that skip the tenant filter.
- Broadcast channels, queued exports, signed links that never expire, and files on a public disk.
- The old API version and the mobile endpoint.

Random IDs (UUID) make guessing harder. They leak through emails, logs and referrers, so they do not replace the check.

## 4. Check the fields

- **Writes:** can the client send `role`, `is_admin`, `price`, `user_id`, `status` or `tenant_id`? Pass only validated fields to the model. Search for `$request->all()`, `$guarded = []` and `Object.assign(record, req.body)`.
- **Reads:** does the JSON include more than the page shows? Hiding a column in the interface does not remove it from the response. Look for password hashes, tokens, internal notes and other people's emails inside nested objects.

## 5. Check failures

Deny by default. An exception inside a permission check, an unknown role, or a missing tenant must end in refusal. Read every `catch` around authorization code, and every `switch` on a role without a `default`.

## 6. Write tests that can fail

A 403 test alone can pass for the wrong reason, such as a typo in the URL or a missing field. Always pair it with the allowed case on the same request:

```php
#[\PHPUnit\Framework\Attributes\DataProvider('orderRequests')]
public function test_only_the_owner_reaches_an_order(string $method, string $path): void
{
    $order = Order::factory()->create();
    $url = str_replace('{id}', (string) $order->id, $path);

    $this->json($method, $url)->assertUnauthorized();
    $this->actingAs(User::factory()->create())->json($method, $url)->assertNotFound();
    $this->actingAs($order->user)->json($method, $url)->assertSuccessful();
}

public static function orderRequests(): array
{
    return [
        'view' => ['GET', '/api/orders/{id}'],
        'invoice' => ['GET', '/api/orders/{id}/invoice'],
        'cancel' => ['POST', '/api/orders/{id}/cancel'],
    ];
}
```

- Use a second user of the same role, not only a guest. That is the case that fails in real life.
- For writes, also assert that the database row did not change. Some code saves first and refuses later.
- For staff functions, test one role below the required one.
- For mass assignment, send `role: admin` in a normal profile update and assert that the stored role is unchanged.
- Add a test that fails when a new route has no authentication and is not on a short written list of public routes.

## 7. Fix in one place

If ten controllers miss the same check, do not paste it ten times. Use a policy applied to the resource, middleware on the group, or a global scope for tenants. Then confirm that console commands and queue jobs, which have no logged-in user, still behave correctly.

## Report

Give the rule table, routes checked, each gap with its request and result for user A and user B, the fix, and the new tests. State which checks could not be made without a staging account.

If a gap was live, ask for the access logs of those URLs and see whether one account walked through many IDs. That may be a data breach with a legal deadline, so tell the user at once. Use only the user's own test accounts, never real customers' records, to prove a finding.
