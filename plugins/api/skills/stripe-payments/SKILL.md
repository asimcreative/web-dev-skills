---
name: stripe-payments
description: Adds or reviews one-time Stripe payments, with Checkout Sessions or Payment Intents, verified webhooks, single fulfilment, refunds and disputes. Use for "No signatures found matching the expected signature", orders paid but not marked paid, orders marked paid without payment, double charges, amounts 100 times too large, requires_action or 3D Secure problems, or before switching from test to live keys. For Laravel subscriptions see laravel-cashier-billing.
license: MIT
---

# Stripe payments

Taking the money is the easy half. Integrations fail afterwards: the order is marked paid on the thank-you page, which some customers never reach and anyone can open by hand.

## 1. Before coding

- Confirm that Stripe supports accounts in the country of the user's business (stripe.com/global). If not, stop and discuss other gateways.
- Read the installed SDK version and the account's API version. Each SDK release is tied to one API version. Follow the docs for that version; parameter names in old tutorials are often wrong.
- Choose the integration:

| Need | Use |
| --- | --- |
| Normal checkout, fastest and least code | Checkout Session, hosted page |
| Payment form inside your own page | Checkout Session with Elements |
| Full control over each step, or saving cards for later charges | Payment Intents, with Setup Intents for saving |

Stripe itself recommends Checkout Sessions over plain Payment Intents for most integrations. Card data must never touch your server in any of them.

## 2. Create the payment on the server

```php
use Stripe\StripeClient;

function startCheckout(StripeClient $stripe, array $order, int $attempt): string
{
    $session = $stripe->checkout->sessions->create([
        'mode' => 'payment',
        'client_reference_id' => (string) $order['id'],
        'metadata' => ['order_id' => $order['id']],
        'payment_intent_data' => ['metadata' => ['order_id' => $order['id']]],
        'line_items' => [[
            'quantity' => 1,
            'price_data' => [
                'currency' => $order['currency'],
                'unit_amount' => $order['total_minor'],
                'product_data' => ['name' => 'Order '.$order['number']],
            ],
        ]],
        'success_url' => 'https://shop.example.com/checkout/return?session_id={CHECKOUT_SESSION_ID}',
        'cancel_url' => 'https://shop.example.com/cart',
    ], ['idempotency_key' => "order-{$order['id']}-try-{$attempt}"]);

    return $session->url;
}
```

- **The amount comes from your database.** Never from the browser.
- **Amounts are in the smallest unit.** 10.99 USD is `1099`. Zero-decimal currencies are not multiplied: 500 JPY is `500`. ISK and UGX look like zero-decimal currencies but must be sent times 100. Check the currency page for others, and for the minimum charge.
- **Metadata does not copy itself.** Metadata on the session is not on the Payment Intent, so set both. Otherwise refund and dispute events cannot be matched to an order.
- **Idempotency key per attempt.** The same key returns the saved result, including a saved 500, for at least 24 hours. With the order ID alone, a customer who comes back later gets an expired session. Increase the attempt only when the old session is expired or cancelled.
- After a timeout or a 500, the result is **unknown**. Look the payment up before creating anything with a new key.
- Save the session ID and the Payment Intent ID on the order.

## 3. Webhooks decide, the return page only shows

```php
$payload = file_get_contents('php://input');
try {
    $event = \Stripe\Webhook::constructEvent($payload, $_SERVER['HTTP_STRIPE_SIGNATURE'] ?? '', $webhookSecret);
} catch (\UnexpectedValueException | \Stripe\Exception\SignatureVerificationException $e) {
    http_response_code(400);
    exit;
}
```

Then save the event ID (unique index), answer 200, and do the work in a queue. Exclude the route from CSRF protection.

This code is for **snapshot** events, which contain the object. An endpoint can also be set to **thin** events, which contain only a reference and need the SDK's event notification method instead. Check the endpoint's setting before debugging a parse error.

| Event | Action |
| --- | --- |
| `checkout.session.completed` | Call the fulfil function. The payment may still be `unpaid` for bank debits and similar methods |
| `checkout.session.async_payment_succeeded` | Call the same fulfil function |
| `checkout.session.async_payment_failed` | Tell the customer, release the stock |
| `checkout.session.expired` | Release the stock |
| `payment_intent.succeeded`, `payment_intent.payment_failed` | Only if you use Payment Intents directly |
| `refund.created`, `refund.updated`, `refund.failed` | Update the refund record. A refund can fail days later |
| `charge.dispute.created`, `charge.dispute.closed` | Alert a person: there is a deadline |

The fulfil function is called from the webhook and from the return page, so it must be safe to run twice at the same moment:

1. Retrieve the session from the API. Do not trust the event data alone; events can be late, repeated and out of order.
2. If `payment_status` is `unpaid`, stop.
3. Compare amount and currency with the order. On a difference, stop and alert.
4. In one transaction, lock the order row, return if it is already paid, mark it paid.
5. Send emails and start shipping after the commit.

**Signature errors** have few causes: the body was parsed and encoded again (you need the raw bytes), the secret of another endpoint (`stripe listen` prints its own, test and live differ), or a server clock more than 5 minutes off. Never "fix" it by setting the tolerance to 0 or skipping the check.

Stripe retries failed deliveries for up to three days in live mode. After an outage, resend the missed events, or list the paid sessions of that time and run them through the fulfil function.

## 4. Payment Intents, if used directly

- `requires_action` is normal: the customer must confirm with the bank. Let Stripe.js handle it.
- After a decline, the status returns to `requires_payment_method`. Reuse the same intent, so one order never has two open payments.
- `processing` is not paid. `requires_capture` is only a hold. Online card holds usually last about 7 days, less for some networks, and end without a charge if you do not capture.
- A Payment Intent holds one amount. If the cart changes, update the intent before the customer confirms.

## 5. Refunds

- Check the total already refunded inside a row lock, and send an idempotency key per refund record. A double click must not refund twice.
- Use the original payment. Stripe cannot send money to another card. The original fees are not returned.
- A refund is not finished when the call returns. Store `pending`, `succeeded`, `failed` or `canceled`, and follow the events. When it fails, somebody must pay the customer another way.
- An uncaptured payment is cancelled, not refunded.
- Do not refund a payment that is in dispute. The customer could be paid twice.

## 6. Test, then go live

Run `stripe listen --forward-to localhost:8000/stripe/webhook`. In a sandbox, test: `4242 4242 4242 4242` (success), `4000 0025 0000 3155` (needs authentication), `4000 0000 0000 9995` (insufficient funds), `4000 0000 0000 0259` (dispute), `4000 0000 0000 5126` (refund fails later). Also:

- close the browser right after paying: the order must still become paid
- open the return URL twice, and with a made-up session ID
- send the same event twice at the same time: one shipment, one email
- pay with a method that confirms later

Before going live: live keys in the server configuration, a **separate** live webhook endpoint with its own secret and the same event list, no `sk_live_` in the repository or in the browser, a restricted key where possible, and a daily comparison of Stripe payments with paid orders.

## Report

State the integration type, API version, event list, test results, how a missed webhook is found, and what remains for the user in the dashboard. Real charges, refunds, switching to live keys and answering disputes always need the user's approval. Test only with sandbox keys, and never ask for a live key in chat.
