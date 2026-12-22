---
name: woocommerce-webhooks
description: Sets up, receives and repairs WooCommerce store webhooks, including signature checks, the delivery queue, disabled webhooks and missed or out-of-order events. Use when a webhook shows "Disabled" after failures, a receiver rejects the signature, order.created or order.updated events arrive late, twice or not at all, or when choosing webhooks or polling for an integration. For webhooks sent by your own app, use a generic webhook sender skill.
license: MIT
---

# WooCommerce webhooks

Teams assume WooCommerce webhooks retry like a payment provider's. Check the store's version, but in current releases a failed delivery is **not** sent again: it only counts towards disabling the webhook. Build the receiver and a catch-up job around that fact.

## 1. How delivery works

- An event (order created, product updated) queues a job in Action Scheduler, hook `woocommerce_deliver_webhook_async`, group `woocommerce-webhooks`.
- The payload is built **when the job runs**, as the webhook's user. It shows the record as it is then, not as it was at the event. If that user is deleted or loses rights, payloads break.
- Success is a 2xx answer. Redirects are not followed, so a receiver that redirects (HTTP to HTTPS, trailing slash) loses data while WooCommerce counts it as a success.
- The request waits up to 60 seconds in current code, holding a queue worker the whole time. Private or local addresses are refused by the safe HTTP request functions.
- Each failure adds one to a counter, and a success resets it. After a few failures in a row (seven in the current code, filter `woocommerce_max_webhook_delivery_failures`), the status becomes **Disabled** and nothing more is sent.
- Order of arrival is not guaranteed. `order.updated` can arrive before `order.created`, and one change can produce several updates.

## 2. Read the current state

```bash
wp wc webhook list --user=1 --fields=id,name,status,topic,delivery_url
wp action-scheduler action list --hook=woocommerce_deliver_webhook_async --status=failed --per-page=20
wp action-scheduler action list --hook=woocommerce_deliver_webhook_async --status=pending --format=count
```

Delivery logs are in WooCommerce > Status > Logs, source `webhooks-delivery`. A long pending list means Action Scheduler is not running; fix WP-Cron or run a real cron before looking at the receiver.

## 3. Receive correctly

Headers sent: `X-WC-Webhook-Source`, `-Topic`, `-Resource`, `-Event`, `-Signature`, `-ID` and `-Delivery-ID`. The signature is base64 of HMAC-SHA256 over the **raw** body with the webhook's secret.

```php
$raw       = file_get_contents( 'php://input' );
$signature = $_SERVER['HTTP_X_WC_WEBHOOK_SIGNATURE'] ?? '';
$expected  = base64_encode( hash_hmac( 'sha256', $raw, getenv( 'WC_WEBHOOK_SECRET' ), true ) );

if ( '' === $signature ) {
	// The test ping sent when a webhook is saved has no signature. Accept it and do nothing.
	http_response_code( 200 );
	exit;
}
if ( ! hash_equals( $expected, $signature ) ) {
	http_response_code( 401 );
	exit;
}

$event = json_decode( $raw, true );
queue_for_processing( $_SERVER['HTTP_X_WC_WEBHOOK_TOPIC'] ?? '', (int) ( $event['id'] ?? 0 ), $raw );
http_response_code( 200 );
```

- Sign the raw bytes. Decoding and encoding the JSON again changes spaces and escaping, and the check fails.
- Treat an unsigned request as a ping only if it does nothing. The receiver must never act on it.
- Answer within a second or two and do the work in a queue. A slow receiver blocks the store's webhook queue, and a timeout counts as a failure.
- Deduplicate by resource ID and modified date, not by delivery ID: each delivery gets a new delivery ID, even for the same change.
- Process an order by fetching its current state, or compare `date_modified` and drop older payloads. That makes out-of-order arrival harmless.
- `order.deleted` and the other delete topics send only the ID.

## 4. A disabled webhook

1. Find why it failed: the delivery log, then the receiver's own logs. Common causes are an expired TLS certificate, a firewall blocking the store's IP, a 301 to a new URL, and a receiver that answered 500 on the ping.
2. Fix the receiver and test it with a signed request of a real payload.
3. Set the webhook back to Active.
4. **Recover the gap.** Nothing that happened while it was disabled will be sent. Fetch changes from the REST API with `modified_after` set to the time of the last good delivery.

## 5. Catch-up job

Run a reconciliation through the REST API every 15 to 60 minutes: read records modified since the last run (with a small overlap) and process any that the webhooks missed. With this in place, a lost delivery is a small delay instead of a lost order. Without it, every network failure is permanent.

## 6. Webhooks or polling

| Need | Choice |
| --- | --- |
| React within seconds, some loss acceptable | Webhooks plus a catch-up job |
| Accounting, ERP, anything that must be complete | Polling by modified date; webhooks only as a "check now" signal |
| Very high order volume | Polling in batches; thousands of single deliveries load the store's queue |

## Traps

- Saving a webhook in the admin creates a new secret only if you change it. Rotating secrets needs both ends updated at the same time.
- Checkout drafts no longer trigger order topics, but plugins that save an order several times still create bursts of updates.
- A staging copy of the database brings active webhooks with it and sends staging orders to the live receiver. Disable webhooks right after copying.
- Custom topics need registering through `woocommerce_webhook_topic_hooks`, or use an action topic such as `action.woocommerce_order_status_completed`.

## Report

Give each webhook with status, topic and URL, the failure cause, what was changed, how many events were missed and how they were recovered, and whether a catch-up job now runs. Re-activating a webhook, replaying events into another system, and changing secrets need the user's approval.
