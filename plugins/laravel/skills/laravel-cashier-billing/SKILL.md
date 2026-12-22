---
name: laravel-cashier-billing
description: Adds or fixes subscriptions with Laravel Cashier for Stripe, covering plans, trials, plan changes, proration, failed payments, cancellation and webhooks. Use when a user paid but still has no access, a subscription stays incomplete or past_due, IncompletePayment is thrown, a swap charged the wrong amount, or Stripe webhooks return 403 or 419. For one-off Stripe payments without subscriptions use stripe-payments.
license: MIT
---

# Laravel Cashier billing

Stripe owns the truth about a subscription. The local `subscriptions` table is a copy that webhooks keep fresh. Most billing bugs come from missing webhooks or from checking the plan in the wrong place.

## 1. Facts to collect

- Versions of `laravel/cashier` and `stripe/stripe-php` in `composer.lock`. Cashier uses the Stripe API version pinned by the SDK, so read the Cashier upgrade guide before raising either major version.
- Which model is billable: the user, or a team or company. Changing this later is a data migration.
- Test or live keys, and which Stripe account they belong to.
- The product rules: trial with or without a card, what happens on a failed renewal, upgrade now or at period end, refund policy. Ask the owner; do not guess.

## 2. Install the parts people forget

- Publish and run the migrations: `php artisan vendor:publish --tag="cashier-migrations"`.
- On MySQL give `stripe_id` columns a case-sensitive collation (`utf8mb4_bin`), because Stripe ids are case-sensitive.
- Cast `trial_ends_at` to `datetime` on the billable model.
- **Set `STRIPE_WEBHOOK_SECRET`.** When it is empty, Cashier does not add its signature middleware and the endpoint accepts forged events without any warning.
- Exclude `stripe/*` from CSRF: `validateCsrfTokens` in Laravel 12, `preventRequestForgery` in Laravel 13.
- Create the endpoint with `php artisan cashier:webhook`, or enable every event the Cashier docs list. Subscriptions started in Checkout are only saved locally by `customer.subscription.created`.

Keep price ids in a config file (`config('billing.plans.pro.monthly')`), one set per Stripe mode, never in Blade or controllers.

## 3. Start the subscription

Prefer Stripe Checkout unless the design needs a card form inside the app:

```php
return $request->user()
    ->newSubscription('default', config('billing.plans.pro.monthly'))
    ->trialDays(14)
    ->checkout([
        'success_url' => route('billing.pending'),
        'cancel_url' => route('billing.show'),
    ]);
```

- Accept a plan name, validate it against config, and look up the price id on the server. Never accept a price id from the browser.
- The success page often loads before the webhook. Show "activating your plan" and poll; do not grant access because the user reached that URL.
- Checkout trials must be at least 48 hours long.
- Guard against a second subscription: check `subscribed('default')` before starting one.

With `create($paymentMethod)`, catch `Laravel\Cashier\Exceptions\IncompletePayment` and redirect to the `cashier.payment` route, or the 3D Secure step is lost.

## 4. Check access in one place

| State | `subscribed('default')` | Meaning |
| --- | --- | --- |
| On trial | true | May have no card yet |
| Cancelled, before the end date | true | `onGracePeriod()` |
| `past_due` | false by default | Renewal failed, Stripe is retrying |
| `incomplete` | false by default | First payment not confirmed |
| Ended | false | Offer to subscribe again |

A trial without a card sets `users.trial_ends_at` and creates no subscription, so `subscribed()` is false. Allow it separately with `onGenericTrial()`.

To keep access while Stripe retries a card, call `Cashier::keepPastDueSubscriptionsActive()` in a provider's `register()` method. This is a business decision: confirm it.

Put the rule in one method or gate, such as `$team->canUse('exports')`, and use it in middleware, jobs and views alike.

## 5. Plan changes

| Wanted | Call |
| --- | --- |
| Change now, settle on the next invoice | `swap($price)` |
| Change now and charge the difference now | `swapAndInvoice($price)` |
| Change with no proration | `noProrate()->swap($price)` |

- `noProrate()` has no effect before `swapAndInvoice()`; an invoice is always issued.
- `swap()` also reactivates a cancelled subscription. Say so in the confirmation text.
- `swap()` and `updateQuantity()` throw while the subscription is `incomplete`.
- Show the amount first with `$subscription->previewInvoice($price)`. Customers dispute charges they did not expect.
- A downgrade needs a rule for data above the new limit. Ask what should happen to it.

## 6. Extra webhook work

Listen to `Laravel\Cashier\Events\WebhookHandled` when Cashier's own update must be finished first; `WebhookReceived` fires before it. Queue the listener and make it safe to run twice, because Stripe retries for days and does not promise order.

If local rows have drifted, repair them from Stripe with `$subscription->syncStripeStatus()`. Do not edit `stripe_status` by hand.

## 7. Test the unhappy paths

Run `stripe listen --forward-to localhost:8000/stripe/webhook` and put the secret it prints in `.env`. Use a Stripe test clock to move time forward. Cover: trial end with and without a card, a card that needs 3D Secure, a declined renewal, cancel and resume, upgrade, downgrade, and a webhook with a bad signature, which must get 403.

## Report

List plans and price ids per mode, the access rule, the webhook events enabled, each scenario tested with its result, and the open business decisions. Never create live prices, charge, refund or cancel a real subscription without the user's approval.
