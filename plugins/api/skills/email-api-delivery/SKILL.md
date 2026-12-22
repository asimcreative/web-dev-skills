---
name: email-api-delivery
description: Sends transactional email through a provider API (Amazon SES, Postmark, SendGrid, Mailgun, Resend) and handles bounces, complaints, suppression lists, unsubscribes and retries. Use when password resets or receipts do not arrive, when the API says accepted but nobody gets the mail, when a sending account is under review for bounce rate, when customers get the same email twice, or when adding bounce webhooks. For SPF, DKIM and DMARC records on a host see cpanel-email-dns; for Laravel mail setup see laravel-mail-delivery.
license: MIT
---

# Email API delivery

"Accepted" from the provider means only that the message is in their queue. Applications that stop there keep writing to dead addresses until the account is paused, and then no password reset arrives for anyone.

## 1. Find out where mails are lost

For one missing email, follow it step by step:

1. Did the application try to send it? Look at the job log.
2. Did the provider accept it? You need the message ID.
3. What happened next: delivered, bounced, deferred, dropped or suppressed? The provider's log for that ID answers this.
4. Delivered but not seen: spam folder, promotions tab, company filter, or a wrong address.

If step 2 has no stored message ID, add that first. Everything else depends on it.

"Works for most, not for one person" is usually the **suppression list**: the address bounced once long ago, and the provider has quietly refused it since.

## 2. Set up the sender

- Use a domain of the business, verified with DKIM at the provider, with SPF and a DMARC record. The domain in `From` must match the DKIM or SPF domain. Never send "from" the customer's address: put it in `Reply-To`.
- **Separate streams.** Receipts and password resets on one subdomain (`mail.example.com`), newsletters on another (`news.example.com`), with separate provider streams if offered. A bad newsletter must not stop password resets.
- Gmail, Yahoo and Outlook have rules for bulk senders. Above 5,000 messages a day, SPF, DKIM and DMARC are required, and mail that fails can be rejected. Keep spam complaints below 0.3%, and better below 0.1%. Marketing mail needs one-click unsubscribe; password resets and receipts do not.
- New SES accounts begin in a sandbox that sends only to verified addresses. Other providers have similar checks. Request production access early.

## 3. Send once

Write an outbox row in the same transaction as the business change, and send from a queue after the commit:

```sql
CREATE TABLE email_messages (
  id BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  dedupe_key VARCHAR(191) NOT NULL,
  recipient VARCHAR(320) NOT NULL,
  template VARCHAR(100) NOT NULL,
  status VARCHAR(20) NOT NULL DEFAULT 'queued',
  provider_id VARCHAR(255) NULL,
  last_event_at DATETIME NULL,
  created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  UNIQUE KEY dedupe_key (dedupe_key),
  KEY provider_id (provider_id)
);
```

- `dedupe_key` names the fact, such as `order-1042-receipt`. A job that runs twice then sends one mail.
- After a timeout you do not know whether it was sent. Some providers accept an idempotency key (Resend keeps them for 24 hours); send one where it exists. Where it does not, decide per type: a second receipt is acceptable, a second campaign is not.
- Check your own suppression table **before** each send.
- Retry on 429, 5xx and network errors, with growing delays. Do not retry an invalid address or an unverified sender.
- A password reset that arrives after 40 minutes is useless. Give it its own fast queue, and stop trying when the link has expired.
- Escape user text in HTML mails. Refuse line breaks in names, subjects and addresses, or a contact form can add recipients.
- Always send a plain text part.

## 4. Receive events

| Provider | How to check that the webhook is real |
| --- | --- |
| Amazon SES (through SNS) | Verify the SNS message signature with the AWS SDK and check `TopicArn`. Confirm the subscription once |
| Postmark | No signature. Use HTTPS with basic authentication, and its IP list |
| SendGrid | ECDSA signature in `X-Twilio-Email-Event-Webhook-Signature`, over timestamp plus raw body. Must be switched on |
| Mailgun | HMAC-SHA256 of timestamp plus token with the webhook signing key. It does not cover the event data, so store used tokens |
| Resend | `svix-id`, `svix-timestamp` and `svix-signature` headers over the raw body |

An open bounce endpoint is a real risk: anyone could block any customer's mail by sending fake bounces. Check first, save, answer 2xx, and process in a queue. Events come more than once and in any order.

Turn provider events into a few of your own:

| Event | Action |
| --- | --- |
| Delivered | Update the status |
| Hard bounce (address or domain does not exist) | Suppress for **all** mail. Show "this address does not work" in the user's account |
| Soft bounce, deferred (mailbox full, server busy) | The provider retries. Suppress only after several in a row over some days |
| Spam complaint | Stop marketing at once and for good. Avoid all mail that is not essential |
| Unsubscribe | Stop that list only. Receipts continue |
| Dropped, suppressed | It was never sent. Find out why, and do not count it as sent |

- Read the bounce type. A "blocked" bounce because of your IP or content says nothing about the address. Suppressing thousands of good customers after one blocked day is a common accident.
- Gmail does not send complaints to providers such as SES. Watch Google Postmaster Tools instead.
- Keep your own suppression table (address, reason, stream, time, event ID), so a change of provider does not start with all the dead addresses again. Export the old list before you move.
- Let support see and remove an entry, with a log. Remove a hard bounce only when the user has confirmed the address.

SES puts an account under review at a 5% bounce rate or 0.1% complaints, and may pause it at 10% or 0.5%. Other providers have their own figures. Set your alarm well below them.

## 5. Unsubscribe headers for marketing mail

```text
List-Unsubscribe: <https://example.com/unsubscribe/8f2c...>
List-Unsubscribe-Post: List-Unsubscribe=One-Click
```

- The mail provider sends a `POST` to that address, without cookies or login. The link must hold an unguessable token that names the person and the list. Do not answer with a redirect.
- A `GET` must only show a page with a button. Security scanners open every link, and would unsubscribe people.
- Both headers must be covered by the DKIM signature.
- Act on it at once. Gmail and Yahoo allow two days.

## 6. Traps in the mail itself

- **One-time links and scanners.** Company filters open links before the person does. If a `GET` uses up the login or reset token, the user sees "link expired". Show a page first, and use the token up on the button's `POST`.
- **Click tracking** rewrites links to another domain. Switch it off for password resets and login links.
- Open rates are unreliable, because mail apps load images in advance. Do not decide anything from them.
- Do not write tokens or full message bodies to the logs.
- Staging must not write to real customers. Send everything there to a test inbox, or allow only listed addresses, and enforce it in code.

## 7. Prove it

1. Use the provider's test addresses, for example `bounce@simulator.amazonses.com`, `complaint@simulator.amazonses.com` or `bounced@resend.dev`. Never test bounces with invented addresses at real domains; they count against you.
2. See the bounce arrive, the address suppressed, and the next mail not sent.
3. Run the same job twice: one mail.
4. Send a fake webhook: refused.
5. Send to Gmail and Outlook accounts, open "show original", and see `pass` for SPF, DKIM and DMARC.

## Report

State where mails were lost, with counts by status, the current bounce and complaint rates, streams, event handling, test results, and the DNS records or provider settings the user must change. Get approval before sending to real customers, sending missed mails again after an outage (old ones only confuse people), or emptying a suppression list.
