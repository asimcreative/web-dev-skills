---
name: paypal-integration
description: Adds or reviews PayPal checkout with the Orders v2 API, server-side capture, verified webhooks, refunds and disputes. Use when an order is approved but the money never arrives, for INSTRUMENT_DECLINED, ORDER_NOT_APPROVED, ORDER_ALREADY_CAPTURED or DUPLICATE_INVOICE_ID, when webhook verification returns FAILURE, when captures stay PENDING, or when replacing old PayPal buttons, IPN or a checkout that captures in the browser.
license: MIT
---

# PayPal integration

Approval is not payment. The buyer approves, and then **your server** must capture. Shops lose money by marking the order paid at approval, or by letting the browser do the capture and trusting what it reports.

## 1. Before coding

- Confirm that the user's PayPal account can receive payments in their country, and in which currencies. PayPal's API supports about 25 currencies, and many are missing, including PKR and INR. If the shop's currency is not on the list, agree how prices are converted and shown.
- Create a REST app in the developer dashboard, with separate client ID and secret for sandbox and live. The hosts are `https://api-m.sandbox.paypal.com` and `https://api-m.paypal.com`.
- Look at what exists. The JavaScript SDK v6 is current, and v5 is still widely installed. Do not mix code samples of the two. IPN and the NVP/SOAP API are legacy; do not build new work on them.
- Get the access token on the server, and cache it for the time given in `expires_in`. Requesting one per payment leads to rate limits.

## 2. The flow

1. Browser asks your server to create the payment. The server reads the amount from **its own** database.
2. Server calls `POST /v2/checkout/orders` with `intent: CAPTURE`, and stores the PayPal order ID on the local order.
3. Buyer approves in the PayPal window.
4. Browser tells your server "approved". The server calls `POST /v2/checkout/orders/{id}/capture`.
5. Server checks the answer, marks the order paid, and only then tells the browser.
6. The webhook confirms the same fact, and covers buyers who closed the window.

```php
function paypal(string $method, string $path, string $token, string $requestId, ?array $body = null): array
{
    $curl = curl_init('https://api-m.sandbox.paypal.com'.$path);
    curl_setopt_array($curl, [
        CURLOPT_CUSTOMREQUEST => $method,
        CURLOPT_RETURNTRANSFER => true,
        CURLOPT_CONNECTTIMEOUT => 5,
        CURLOPT_TIMEOUT => 30,
        CURLOPT_HTTPHEADER => [
            'Authorization: Bearer '.$token,
            'Content-Type: application/json',
            'Prefer: return=representation',
            'PayPal-Request-Id: '.$requestId,
        ],
    ]);
    if ($method === 'POST') {
        curl_setopt($curl, CURLOPT_POSTFIELDS, $body === null ? '{}' : json_encode($body, JSON_THROW_ON_ERROR));
    }
    $response = curl_exec($curl);
    if ($response === false) {
        throw new RuntimeException('PayPal result unknown: '.curl_error($curl));
    }

    return [curl_getinfo($curl, CURLINFO_RESPONSE_CODE), json_decode($response, true) ?? []];
}

function capturedPayment(array $paypalOrder, string $amount, string $currency): ?array
{
    $capture = $paypalOrder['purchase_units'][0]['payments']['captures'][0] ?? null;
    if ($capture === null || $capture['status'] !== 'COMPLETED') {
        return null;
    }
    if ($capture['amount']['value'] !== $amount || $capture['amount']['currency_code'] !== $currency) {
        throw new UnexpectedValueException('Captured amount differs from the order.');
    }

    return $capture;
}
```

- Send `Prefer: return=representation`, or the answer may contain little more than an ID.
- Amounts are strings with exactly two decimals (`"10.00"`), except HUF, JPY and TWD, which must have none.
- Put your order number in `custom_id` (comes back in webhooks) and in `invoice_id` (visible to the buyer, and unique if the account is set so).
- **`PayPal-Request-Id` makes a retry safe.** Use one UUID per action, stored on the order: one for create, another for capture. PayPal keeps it for only 6 hours for orders. After that, or after a timeout you cannot explain, `GET` the order first and look at its captures.
- Keep the **capture ID**. Refunds and disputes use it, not the order ID.

## 3. What the answers mean

| Answer | Do |
| --- | --- |
| Capture `COMPLETED` | Paid |
| Capture `PENDING` | Not paid yet. Read `status_details.reason`. A frequent one: the account receives a currency it does not hold, and the owner must accept each payment by hand or change the setting. Do not ship |
| Capture `DECLINED` or `FAILED` | Not paid. Let the buyer try again |
| `INSTRUMENT_DECLINED` (422) | Send the buyer back to PayPal to pick another card or balance, with the **same** order. Use the restart function of your SDK version |
| `ORDER_NOT_APPROVED` | The capture came too early or the buyer closed the window |
| `ORDER_ALREADY_CAPTURED` | Often your own retry. `GET` the order, check the capture, and treat it as success if it matches |
| `DUPLICATE_INVOICE_ID` | This invoice number was already paid. Look for a double payment before changing the number |
| `PAYER_ACTION_REQUIRED` | Redirect the buyer again to the link in the answer |

By default the buyer has 6 hours to approve an order and you to capture it. Older articles say 3 hours. Create the order when the buyer clicks, not when the cart page loads.

With `intent: AUTHORIZE`, the hold is valid for 29 days, but the money is only assured for the first 3. Capture within that time, or reauthorize first.

## 4. Webhooks

Subscribe at least to `PAYMENT.CAPTURE.COMPLETED`, `PAYMENT.CAPTURE.PENDING`, `PAYMENT.CAPTURE.DENIED`, `PAYMENT.CAPTURE.REFUNDED`, `PAYMENT.CAPTURE.REVERSED`, `CHECKOUT.ORDER.APPROVED`, `CHECKOUT.PAYMENT-APPROVAL.REVERSED` and `CUSTOMER.DISPUTE.CREATED`.

`CHECKOUT.ORDER.APPROVED` lets the server capture when the buyer paid and closed the browser. Run the same capture function as in step 4, with the same request ID.

Check every message before using it. PayPal prefers a local check:

```php
function paypalWebhookIsValid(string $rawBody, array $headers, string $webhookId, callable $fetchCertificate): bool
{
    $h = array_change_key_case($headers, CASE_LOWER);
    foreach (['paypal-transmission-id', 'paypal-transmission-time', 'paypal-transmission-sig', 'paypal-cert-url', 'paypal-auth-algo'] as $name) {
        if (empty($h[$name])) {
            return false;
        }
    }

    $url = parse_url($h['paypal-cert-url']);
    $hosts = ['api.paypal.com', 'api.sandbox.paypal.com', 'api-m.paypal.com', 'api-m.sandbox.paypal.com'];
    if (($url['scheme'] ?? '') !== 'https' || !in_array($url['host'] ?? '', $hosts, true) || isset($url['port']) || isset($url['user'])) {
        return false;
    }
    if (strcasecmp($h['paypal-auth-algo'], 'SHA256withRSA') !== 0) {
        return false;
    }

    $message = implode('|', [
        $h['paypal-transmission-id'],
        $h['paypal-transmission-time'],
        $webhookId,
        sprintf('%u', crc32($rawBody)),
    ]);
    $key = openssl_pkey_get_public($fetchCertificate($h['paypal-cert-url']));

    return $key !== false
        && openssl_verify($message, (string) base64_decode($h['paypal-transmission-sig'], true), $key, OPENSSL_ALGO_SHA256) === 1;
}
```

- **The host check is essential.** The certificate address comes from the request itself. Without the check, an attacker sends their own certificate and signs anything. Many samples leave it out.
- `$fetchCertificate` downloads with a timeout and normal TLS checks, no redirects, and caches the file by URL.
- Use the raw body. Parsing and encoding again changes the checksum.
- `$webhookId` is the ID of your subscription in the dashboard. It is not in the message, and it differs between sandbox and live. This is the most common reason for a failed check.
- Messages from the webhook simulator use the text `WEBHOOK_ID` as the ID, and cannot be checked through PayPal's verification endpoint. Test with real sandbox payments.
- Webhooks arrive only for payments made by the same REST app.
- PayPal retries up to 25 times over 3 days. Save the event ID with a unique index, answer 200 quickly, and work in a queue. Return an error status for an invalid signature.

A refund made in the PayPal website also reaches you only through these events.

## 5. Refunds and disputes

- `POST /v2/payments/captures/{capture_id}/refund`, with no amount for a full refund, or an amount and currency for part of it. Send a request ID stored on your refund record.
- A refund can be `PENDING` or `FAILED`. Show the customer the real state.
- On a dispute, stop delivery if possible, and alert a person. There is a deadline, and evidence such as tracking numbers decides the case.

## 6. Prove it

With sandbox business and buyer accounts, test: a normal payment, cancel in the PayPal window, closing the browser right after approval, a double click on the button, a capture timeout (block the network after sending), a declined payment through PayPal's negative testing, the same webhook sent twice at once, a webhook with one changed byte, a refund in part and in full, and a refund started on the PayPal website.

Then compare: every local paid order has exactly one completed capture with the same amount, and the other way round. Run this comparison every day in production.

## Report

State the flow, SDK version, currencies, webhook events, test results, and the dashboard settings the user must check: live app, live webhook, payment receiving preferences. Live captures, refunds and answers to disputes need the user's approval. Never ask for the live secret in chat.
