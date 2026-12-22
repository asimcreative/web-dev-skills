---
name: whatsapp-cloud-api
description: Sends and receives WhatsApp messages with Meta's Cloud API, covering templates, the 24-hour window, verified webhooks, statuses, usernames, limits and cost. Use for error 131047, 131026, 131049, 130429, 131056, 132000, 132001 or 133010, when the API answers 200 but nothing arrives, when a webhook URL cannot be verified, when a template is rejected or paused, or when incoming messages have no phone number. For an order-taking process on WhatsApp see pakistan-whatsapp-orders.
license: MIT
---

# WhatsApp Cloud API

A 200 answer means "accepted", not "delivered". The truth comes later through the webhook, so an integration without status handling reports success for messages nobody received.

This platform changes several times a year. Facts here were checked in December 2026. Look at the changelog and pricing page before you give the user figures.

## 1. Set up what survives the first week

- The token in the dashboard is temporary. For a server, create a **system user** token with `whatsapp_business_messaging` and `whatsapp_business_management`, and give the system user access to the accounts.
- A number that is active in the normal WhatsApp app must be removed there first, or connected through the official coexistence process. Tell the user before touching their number: chats can be lost.
- Adding a number to the account is not enough. It must be **registered** for Cloud API with a PIN (otherwise error 133010). Store the PIN safely.
- Put the Graph API version in configuration (`v27.0` is current). A version lives about two years. Note the end date.
- Add a payment method. Without one, delivery can stop.
- Keep four IDs apart: app, business account, phone number ID (used for sending) and the visible phone number.

## 2. What may be sent, and when

| Situation | Allowed |
| --- | --- |
| The customer wrote or called within the last 24 hours | Any message type |
| Outside that window | Only an approved template |
| The customer never agreed to messages | Nothing. Consent is required, naming your business |

- Each customer message restarts the 24 hours. Store the time of the last incoming message, and choose text or template from it.
- **Template category decides price and limits.** Utility means a message about something the customer already did (order, delivery, appointment). One line of advertising makes it marketing, and Meta can change the category itself.
- **Cost:** since July 2025 Meta charges per delivered message, by category and country. Since October 2026, replies inside the window are charged as well, after a free monthly number of service messages per phone number (1,000 at the time of writing), and utility templates inside the window are no longer free. Articles that call replies free are out of date.
- Save the consent: when, where, and the exact text.

## 3. Send

```bash
curl -sS -X POST "https://graph.facebook.com/v27.0/$PHONE_NUMBER_ID/messages" \
  -H "Authorization: Bearer $WHATSAPP_TOKEN" -H 'Content-Type: application/json' \
  -d '{
    "messaging_product": "whatsapp",
    "to": "+923001234567",
    "type": "template",
    "biz_opaque_callback_data": "order-1042-shipped",
    "template": {
      "name": "order_shipped",
      "language": { "code": "en_US" },
      "components": [
        { "type": "body", "parameters": [{ "type": "text", "text": "1042" }] }
      ]
    }
  }'
```

- **Always send the plus sign and country code.** Without the plus, Meta puts your own country code in front, and the message can go to a stranger.
- The language code must match the approved template exactly. `en` and `en_US` are different templates.
- Save the returned `wamid`. It connects later statuses to your record.
- **There is no documented idempotency key.** After a timeout you do not know whether the message left. Put your own reference in `biz_opaque_callback_data`: it comes back in the status webhook, so you can wait for that before sending again.
- Meta does not guarantee that several messages arrive in order. If order matters, wait for `delivered` before sending the next one.
- Send from a queue, with a unique key per order and message type, so a retried job cannot send twice.

## 4. Receive

```php
if ($_SERVER['REQUEST_METHOD'] === 'GET') {
    $valid = ($_GET['hub_mode'] ?? '') === 'subscribe'
        && hash_equals($verifyToken, (string) ($_GET['hub_verify_token'] ?? ''));
    http_response_code($valid ? 200 : 403);
    header('Content-Type: text/plain');
    echo $valid ? $_GET['hub_challenge'] ?? '' : '';
    exit;
}

$raw = file_get_contents('php://input');
$expected = 'sha256='.hash_hmac('sha256', $raw, $appSecret);
if (!hash_equals($expected, $_SERVER['HTTP_X_HUB_SIGNATURE_256'] ?? '')) {
    http_response_code(403);
    exit;
}
```

Then store the raw event, answer 200, and process it in a queue. Meta expects answers in a fraction of a second, retries for up to 7 days, and offers no way to fetch old events later.

- PHP turns the dots in `hub.mode` into underscores. Looking for `$_GET['hub.mode']` is the usual reason why verification fails.
- The key is the **app secret**, not the access token and not the verify token.
- Answer the challenge as plain text, with no JSON and no debug bar.
- One request can hold several entries, changes, messages and statuses. Loop over all levels.
- Messages and statuses come through the same `messages` field. Ignore what you do not know instead of failing.
- Make it safe to repeat: unique index on the message ID, and on message ID plus status.
- Statuses can arrive in any order. Only move forward (`sent`, `delivered`, `read`), and never replace `failed` with a late `sent`.
- Media: exchange the media ID for a URL, which works for 5 minutes and needs the token. Media IDs from webhooks expire after 7 days, so download at once. Treat the file as an untrusted upload.

## 5. Do not use the phone number as the customer's identity

WhatsApp is introducing usernames. For people who use one, `from` and `wa_id` can be missing. Message webhooks now carry a business-scoped user ID as well (`user_id`, `from_user_id`, and `recipient_user_id` in statuses, though a `failed` status can lack it), for example `US.13491208655302741918`.

- Add a column for it (up to 135 characters or so), save it from every webhook that has it, and match on it first. Make the phone column nullable.
- To write to such a customer, send `recipient` with this ID instead of `to`. One-time-code templates still need a phone number.
- The ID is valid only inside your own business portfolio, and it changes when the user changes the phone number. Handle the `system` message that reports this.
- If the business needs the number, for example for a courier, ask for it. There is a button type for that.

## 6. Limits and errors

A new portfolio can start conversations with 250 different people in 24 hours, then 2,000, 10,000, 100,000 and unlimited, depending on verification and quality. The limit is shared by all numbers. Speed is 80 messages per second per number by default, and about one message every 6 seconds to the same person, with short bursts allowed.

| Code | Meaning | Action |
| --- | --- | --- |
| 131047 | Window closed | Send a template |
| 131026 | Cannot be delivered: not on WhatsApp, old app, terms not accepted | Do not retry. Use another channel |
| 131049 | Meta held it back to protect the user | Do not retry soon. Wait at least 24 hours |
| 131050 | User stopped marketing from you | Mark as opted out. Never retry |
| 131048 | Number restricted because of quality | Stop campaigns. Check quality |
| 130429, 80007 | Too fast, or too many API calls | Slow down, with growing delays |
| 131056 | Too many messages to one person | Wait. Other people are not affected |
| 132000, 132012 | Number or format of variables does not match the template | Fix the code |
| 132001 | Template missing in this language, or not approved | Check name, language, status |
| 132015, 132016 | Template paused, or disabled, for bad quality | Improve it, or write a new one |
| 131042 | Payment problem | The user must fix billing |
| 190 | Token expired | Create a system user token |

Subscribe also to template status, template category, quality and account updates, and send them to a person. A paused template otherwise shows up as "no customer got the message since Tuesday".

## 7. Prove it

With the test number: send to a verified recipient, see `sent`, `delivered` and `read` in the database, reply from the phone and see the window open, send text to someone outside the window and see 131047 handled, send the same webhook twice, send one with a wrong signature, send one without a phone number, and receive an image.

## Report

State the numbers and templates with their status, which messages use which category, expected monthly cost from Meta's current rate card, how consent and opt-out are stored, test results, and what the user must do in the dashboard. Get approval before sending to real customers, before any bulk send, and before registering or moving a number.
