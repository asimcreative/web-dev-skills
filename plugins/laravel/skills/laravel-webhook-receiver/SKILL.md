---
name: laravel-webhook-receiver
description: Builds or repairs an endpoint in a Laravel app that receives webhooks from payment, courier, form or chat services, with signature checks, duplicate protection and queued processing. Use when a provider reports timeouts or disabled hooks, when webhooks return 419 or 401, when signatures never match, or when one event was handled twice. For Stripe subscriptions through Cashier use laravel-cashier-billing.
license: MIT
---

# Laravel webhook receiver

Providers send the same event more than once, out of order, and give up on slow endpoints. A receiver has one job: check the sender, save the event, answer 2xx. The real work happens in a queued job that can run twice without harm.

## 1. Read the provider's docs for these facts

- Header name, algorithm, and what exactly is signed (body only, or timestamp plus body).
- Encoding of the signature: hex or base64.
- The unique event id, and whether a retry keeps the same id.
- Response timeout, retry schedule, and whether repeated failures disable the hook.
- Whether order is guaranteed. Assume it is not until the docs say so.

If the provider signs nothing, treat the call as a hint only: fetch the object from the provider's API and act on that answer.

## 2. Route it without CSRF or session

Put the route in `routes/api.php` if the app has one. In `routes/web.php` it returns 419 until it is excluded in `bootstrap/app.php`:

- Laravel 12: `$middleware->validateCsrfTokens(except: ['webhooks/*']);`
- Laravel 13: `$middleware->preventRequestForgery(except: ['webhooks/*']);`

Exclude the exact path, never a whole group. Also check for redirects: `http` to `https` or a trailing slash turns the POST into a failed delivery.

## 3. Verify the raw body

```php
public function handle(Request $request, Closure $next): Response
{
    $secret = (string) config('services.acme.webhook_secret');
    abort_if($secret === '', 500, 'Webhook secret is not configured.');

    $timestamp = (string) $request->header('X-Acme-Timestamp');
    $given = (string) $request->header('X-Acme-Signature');
    $expected = hash_hmac('sha256', $timestamp.'.'.$request->getContent(), $secret);

    abort_unless(ctype_digit($timestamp) && abs(time() - (int) $timestamp) <= 300, 401);
    abort_unless(hash_equals($expected, $given), 401);

    return $next($request);
}
```

- Hash `$request->getContent()`. `json_encode($request->all())` changes spacing, key order and escaping, so it never matches. The `TrimStrings` middleware also changes `all()`.
- An empty secret must fail closed. `hash_hmac` accepts an empty key, so a missing config value would let anyone sign.
- Read the secret with `config()`, not `env()`, or it becomes `null` after `config:cache`.
- Use the provider's SDK for the check if it has one.

## 4. Store, then queue

Give the table a unique index on `(provider, event_id)`, plus `type`, the raw `payload`, `processed_at` and `error`.

```php
$event = json_decode($request->getContent(), true);
abort_unless(is_string($event['id'] ?? null) && is_string($event['type'] ?? null), 400);

$call = WebhookCall::createOrFirst(
    ['provider' => 'acme', 'event_id' => $event['id']],
    ['type' => $event['type'], 'payload' => $request->getContent()],
);

if ($call->processed_at === null) {
    ProcessWebhookCall::dispatch($call->id);
}

return response()->noContent();
```

Do not use `insertOrIgnore` here. On MySQL `INSERT IGNORE` also hides other errors; for example it stores an empty string where a required column received `NULL`.

Return 2xx for event types you do not handle. A 4xx or 5xx makes the provider retry them for days and may disable the hook.

## 5. Process once

```php
public function handle(): void
{
    DB::transaction(function () {
        $call = WebhookCall::lockForUpdate()->findOrFail($this->callId);

        if ($call->processed_at !== null) {
            return;
        }

        $event = json_decode($call->payload, true);

        match ($call->type) {
            'payment.succeeded' => $this->markPaid($event['data']),
            default => null,
        };

        $call->update(['processed_at' => now(), 'error' => null]);
    });
}
```

The row lock makes a second copy of the job wait and then stop. Set `$tries` and `$backoff`, and save the message in `failed()`.

- **Old events must not undo new state.** Compare the event's own timestamp or version with what is stored, or fetch the current object from the API.
- **Never trust amounts blindly.** Check order id, amount and currency against your own order before marking it paid.
- **Keep outside calls out of the transaction.** Dispatch mail and API calls as jobs with `->afterCommit()`.

## 6. Prove it

Post the same signed body twice in a feature test and assert one row and one effect. Also test a wrong signature (401), an old timestamp (401) and broken JSON (400). To send a raw body use `$this->call('POST', $url, server: [...], content: $body)`, because `postJson` encodes the body itself.

Then send a test event from the provider's dashboard to the real URL and read its delivery log for status and response time.

## Report

State the URL, how the signature is checked, the duplicate key, which events are handled and which are ignored, the test results, and how to replay a failed call. Suggest a pruning rule for old payloads, since they often hold personal data. Get approval before changing the live webhook URL or replaying events that move money or send messages.
