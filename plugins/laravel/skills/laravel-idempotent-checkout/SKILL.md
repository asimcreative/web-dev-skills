---
name: laravel-idempotent-checkout
description: Stops duplicate orders and double charges in a Laravel checkout caused by double clicks, browser retries, back buttons, slow gateways and repeated webhooks, using a checkout key, a unique index, gateway idempotency and a single finalize step. Use when customers were charged twice, two orders appear seconds apart, a payment succeeded but the order stayed unpaid, or a gateway callback and webhook both marked an order. For general API retry design use api-idempotency-keys.
license: MIT
---

# Laravel idempotent checkout

Double orders come from normal behaviour: a slow page gets a second click, mobile browsers resend a POST, the customer presses back and pays again, and the gateway confirms by redirect and webhook. Make every step safe to repeat, from the form to the final status.

## 1. Map the flow and its repeats

Draw the steps: cart, order created, payment started, customer at gateway, return URL, webhook, order paid, stock and mail. For each step write what happens if it runs twice and if it never runs. Read the gateway docs for its idempotency feature, its retry schedule and which signal is final (usually the server-to-server webhook, not the redirect).

## 2. One key per checkout attempt

Render a key into the checkout form and store it with the order:

```blade
<input type="hidden" name="checkout_key" value="{{ $checkoutKey }}">
```

Create `$checkoutKey` with `Str::uuid()` when the checkout page is built, and keep it in the session for that cart. The table gets `unique(['user_id', 'checkout_key'])` and a `request_hash` column.

Disabling the button with JavaScript is good for users but proves nothing; the server must enforce it.

## 3. Create the order once

```php
public function handle(User $user, string $key, array $lines): Order
{
    $hash = hash('sha256', json_encode($lines, JSON_THROW_ON_ERROR));

    return DB::transaction(function () use ($user, $key, $hash) {
        // Keep this first: an earlier read in the transaction can hide the other request's row.
        $order = Order::createOrFirst(
            ['user_id' => $user->id, 'checkout_key' => $key],
            ['request_hash' => $hash, 'status' => 'pending'],
        );

        if (! $order->wasRecentlyCreated && ! hash_equals($order->request_hash, $hash)) {
            throw new CheckoutKeyReused;
        }

        return $order;
    }, attempts: 3);
}
```

- `createOrFirst` inserts and, on a unique violation, reads the existing row. Two parallel requests get the same order.
- On MySQL's REPEATABLE READ, a plain read earlier in the same transaction fixes a snapshot, and the follow-up read cannot see the row the other request just committed; the unique error is then thrown instead. Keep `createOrFirst` the first statement, or run it outside the transaction.
- A changed cart with the same key is a client bug or tampering: refuse it, do not silently charge the old amount.
- Reserve stock and add lines only when `wasRecentlyCreated` is true, with an atomic stock update (see laravel-transactions-locking).
- The second request returns the same result as the first: redirect to the same payment page or order page.

## 4. Charge once

- One payment attempt per order, stored with the order (`payment_intent_id`, gateway reference). If the customer returns to pay, reuse the open attempt instead of creating another.
- Send the gateway's idempotency key with every create call, derived from the order and attempt, such as `order-{$order->id}-attempt-{$attempt}`. With Stripe the key replays the first result, including errors, and keys are removed after at least 24 hours; reusing a key with different parameters returns an error.
- Create a new attempt (new key) only after the old one is known to have failed or expired.
- Never charge inside the database transaction. Commit the order, then call the gateway, then record the result.

## 5. Finalize in one place

Redirect, webhook and a reconciliation job all call the same action:

```php
$updated = Order::whereKey($order->id)
    ->where('status', 'pending')
    ->update(['status' => 'paid', 'paid_at' => now(), 'payment_ref' => $ref]);

if ($updated === 1) {
    OrderPaid::dispatch($order->id);
}
```

Only the call that changed the row sends mail and reduces stock, so a webhook arriving after the redirect does nothing. Before marking paid, check amount, currency and order id from the gateway against the order.

The redirect page must not mark the order paid from query parameters alone; verify with the gateway's API or wait for the webhook.

## 6. Catch what slipped through

Schedule a job that asks the gateway about orders still `pending` after, say, 30 minutes with a payment attempt, and finalizes or cancels them. Also report payments at the gateway with no matching paid order. This finds lost webhooks and real double charges.

## 7. Test

Feature tests: same key twice gives one order; same key with a different cart is refused; finalize called twice sends one mail. Then a real race on staging: fire the checkout POST 10 times in parallel with one key and count orders and gateway charges. Use the gateway's test mode to replay a webhook.

## Report

Give the flow with its repeat points, keys and indexes added, where payment is finalized, the reconciliation schedule, race test results, and any past duplicates found with amounts. Refunding or cancelling real customer payments needs the user's approval.
