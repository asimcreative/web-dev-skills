---
name: shopify-webhooks
description: Builds Shopify webhook handling that verifies the HMAC, answers within the time limit, ignores repeats, repairs missed events and covers the mandatory privacy topics. Use when webhooks return 401, are delivered twice, arrive out of order or stop arriving, when a subscription disappears, when adding customers/data_request, customers/redact or shop/redact, or when "invalid HMAC" appears although the secret looks right.
license: MIT
---

# Shopify webhooks

A webhook is a hint that something changed. It can come twice, late, in the wrong order, or not at all. Handlers that treat it as an exact record of events create double emails and wrong stock.

## 1. Choose how to subscribe

| Way | Use for | Behaviour |
| --- | --- | --- |
| `shopify.app.toml` | Everything that is the same for all shops | Released with `shopify app deploy`, survives failures |
| Admin API, per shop | Topics that differ by shop | Removed after 8 failed deliveries in a row |
| Shopify admin, Settings > Notifications | One merchant's own endpoint | Signed with a different key from your app's secret |

```toml
[webhooks]
api_version = "2026-10"

[[webhooks.subscriptions]]
topics = ["app/uninstalled", "orders/create"]
uri = "/webhooks"

[[webhooks.subscriptions]]
compliance_topics = ["customers/data_request", "customers/redact", "shop/redact"]
uri = "/webhooks/privacy"
```

When moving a topic into the TOML, delete the per-shop subscriptions it replaces. Otherwise each event arrives through both.

Shopify also offers Events, a newer system set in an `[events]` block that can fire on chosen fields. It covers fewer topics and uses other header names. Check that your topic exists there before choosing it.

## 2. Verify, store, then answer

The time budget is 1 second to connect and 5 seconds in total. Do three things inside the request: check the signature, store the event, return 200.

```js
import { createHmac, timingSafeEqual } from 'node:crypto';

export function isFromShopify(rawBody, header, secrets) {
  if (!Buffer.isBuffer(rawBody) || typeof header !== 'string') return false;
  const given = Buffer.from(header, 'base64');
  return secrets.filter(Boolean).some((secret) => {
    const expected = createHmac('sha256', secret).update(rawBody).digest();
    return given.length === expected.length && timingSafeEqual(given, expected);
  });
}
```

- Sign the **raw bytes**. A body parser that runs first is the usual reason for a failing HMAC, because re-encoded JSON is not the same text.
- The header is `X-Shopify-Hmac-Sha256`, in base64 and not hex.
- Accept a list of secrets, so a secret rotation does not drop events.
- Return 401 for a bad signature. Return 500 when the secret is missing from the configuration. An empty secret must never count as valid.
- In the official app template `authenticate.webhook(request)` does this work. Do not read the body before calling it.
- Any answer that is not 2xx is a failure, and that includes a redirect from `http` to `https` or to a path with a slash.

## 3. Make repeats harmless

Failed deliveries are tried again 8 times within about 4 hours, and a slow success counts as a failure. So the same event will arrive after you have already handled it.

```sql
CREATE TABLE shopify_webhooks (
  webhook_id  VARCHAR(64)  NOT NULL PRIMARY KEY,
  shop        VARCHAR(255) NOT NULL,
  topic       VARCHAR(100) NOT NULL,
  payload     JSON         NOT NULL,
  received_at TIMESTAMP    NOT NULL DEFAULT CURRENT_TIMESTAMP,
  handled_at  TIMESTAMP    NULL
);
```

Insert with `X-Shopify-Webhook-Id` as the key. A duplicate key error means "seen before": answer 200 and stop. The insert must be saved before the 200 is sent, and a worker processes rows where `handled_at` is null. Payloads hold personal data, so delete handled rows after a few weeks.

`X-Shopify-Event-Id` is something else. It is shared by all webhooks from one merchant action, so use it to connect topics and not to remove duplicates.

The worker needs its own guard for outside effects. Give an email or a charge a unique key such as `order:123:receipt`, because a worker can crash after sending and before it marks the row.

## 4. Order and gaps

- There is no order guarantee. `orders/updated` can arrive before `orders/create`. Compare the payload's `updated_at` with what you stored and skip older data, or use the webhook as a signal and fetch the current record.
- Create-or-update in every handler. Never assume that the record exists.
- Run a reconciliation job, hourly or daily, that asks the Admin API for records updated since the last run (with a small overlap) and repairs the difference. This is the only answer to missed events.
- Use `filter` and `include_fields` to cut volume. Identical payloads close together may be merged, so include `updated_at` when each change matters.

## 5. Privacy topics

Every App Store app needs all three, even one that stores no customer data. They can only be set in the TOML.

| Topic | Arrives | Do |
| --- | --- | --- |
| `customers/data_request` | A customer asks for their data | Collect it and send it to the store owner, not in the webhook response |
| `customers/redact` | Days after a deletion request | Delete or anonymize that customer, including the orders listed in `orders_to_redact` |
| `shop/redact` | 48 hours after uninstall | Delete all data of that shop, unless the law requires you to keep some |

Acknowledge with 200 at once and finish the work within 30 days. Include logs, backups with a retention plan, analytics tables, the webhook table above and data sent to third parties. Keep a record of what was deleted and when, without the personal data itself. If the shop has reinstalled before `shop/redact` is handled, stop and check the current rule before deleting live data.

## 6. When webhooks stop

1. Open the app's webhook logs in the Dev Dashboard (7 days are kept) and read the response codes.
2. No attempts listed: the subscription is missing. The TOML was not deployed, a scope is absent, or the per-shop subscription was removed after repeated failures.
3. Attempts with 401: a raw body problem, or a webhook created in the store admin, which uses another key.
4. Attempts with a timeout: work is being done before the answer.
5. Everything is 200 but nothing happens: the queue worker is down.
6. After the fix, run the reconciliation job from the time of the first failure. Events that used up their retries are not sent again.

## 7. Test

```bash
shopify app webhook trigger --topic=orders/create --api-version=2026-10 --address=https://example-tunnel.test/webhooks
```

Test events have no real shop behind them, so code that calls the Admin API with their data fails. Also send, by hand: a changed body (expect 401), a missing header (401), the same ID twice (one result), an older `updated_at` after a newer one (no change), and a response delayed past 5 seconds to watch the retry.

## Report

List the topics with where each is subscribed, the measured response time, the results of the five tests, how privacy requests are fulfilled and by when, and the schedule of the reconciliation job. Ask before deleting live subscriptions, replaying events that send email or move money, or running a redaction by hand.
