---
name: laravel-mail-delivery
description: Gets Laravel email delivered, covering transport choice and config, SPF, DKIM and DMARC alignment, queued sending after commit, previews, failover, bounces and safe testing. Use when mail is not arriving, lands in spam, the app hangs on SMTP, "Connection could not be established", "Expected response code 250", staging emailed real customers, or setting up Mailgun, SES, Postmark, Resend or SMTP.
license: MIT
---

# Laravel mail delivery

When mail does not arrive, the code is rarely the cause. It is usually the From domain without DNS authentication, a blocked port, or mail sent inside the request so one slow server breaks checkout. Check delivery outside Laravel first, then fix how the app sends.

## 1. Learn the facts first

- Mailer in use: `php artisan about` shows it. Look at `MAIL_MAILER`, `MAIL_HOST`, `MAIL_PORT`, `MAIL_SCHEME`, `MAIL_FROM_ADDRESS`.
- Provider and the domain verified with it.
- Whether the server allows outbound port 587 or 465. Many hosts block 25, and some block all SMTP.
- Daily volume. Large senders face stricter mailbox provider rules.

## 2. Choose the transport

| Situation | Transport |
| --- | --- |
| Production with a provider that has an API (SES, Postmark, Mailgun, Resend) | Its API driver; it avoids SMTP timeouts and gives message IDs |
| Only SMTP available | `smtp` with port 587 (STARTTLS) or 465 with `MAIL_SCHEME=smtps` |
| Local development | Mailpit or similar on SMTP, or `log` |
| Tests | `array` (the default in `phpunit.xml`) |
| Need a backup provider | `failover` mailer listing two or more mailers |

API drivers need their package (for example `symfony/postmark-mailer` or the AWS SDK). Install what `config/mail.php` and the Laravel mail docs list for that driver.

## 3. Make the domain trusted

Mail from `orders@example.com` needs DNS records on `example.com`:

- **SPF**: one TXT record that includes the provider. Two SPF records on one name is an error.
- **DKIM**: the CNAME or TXT records the provider gives. Without it, the provider signs with its own domain and alignment fails.
- **DMARC**: a TXT record at `_dmarc.example.com`, starting with `p=none` and a report address, tightened later.
- The From domain must match the domain that passes SPF or DKIM. Sending as `gmail.com` from your server will fail.

Major mailbox providers require authentication, and for bulk senders also one-click unsubscribe and low complaint rates. Check their current sender guidelines before a marketing launch.

Check a real message's headers for `spf=pass`, `dkim=pass` and `dmarc=pass`.

## 4. Send from a queue, after commit

```php
Mail::to($order->customer)->queue((new OrderShipped($order))->afterCommit());
```

A mailable that implements `ShouldQueue` is queued even when called with `send()`. Inside a transaction, `afterCommit()` stops mail for an order that rolled back. Set `$tries` and `backoff` on the mailable; transient provider errors are common.

Laravel 11 and later read `MAIL_SCHEME`, not the older `MAIL_ENCRYPTION`. An upgraded app with the old variable may silently connect without TLS or fail the handshake.

## 5. Templates

- Preview by returning the mailable from a local-only route.
- Markdown mail escapes HTML but not Markdown. User content such as `[click](https://evil.example)` becomes a real link. Call `Illuminate\Mail\Markdown::withSecuredEncoding()` in a service provider if user text goes into Markdown mail.
- Images: use absolute URLs or `$message->embed()`. Relative paths break in mail clients.
- Send a plain text part for important mail; spam filters like it and some clients need it.
- Set `->locale($user->locale)` so each recipient gets their language.

## 6. Keep staging away from customers

```php
if (! app()->isProduction()) {
    Mail::alwaysTo(config('mail.staging_inbox'));
}
```

`alwaysTo` also strips CC and BCC. Combine it with a staging-only mailer such as Mailpit. Copying production data into staging without this has emailed real customers many times.

## 7. Failures and bounces

| Error | Likely cause |
| --- | --- |
| `Connection could not be established` | Port blocked, wrong host, or TLS mismatch (465 needs `smtps`) |
| `Expected response code 250 but got 535` | Wrong username or password, or the provider wants an API key as the password |
| `550` sender rejected | From address not verified with the provider |
| Delivered by provider, not in inbox | SPF, DKIM or DMARC failing, or content flagged |

Handle provider bounce and complaint webhooks: mark the address as undeliverable and stop sending to it. Repeated sends to bad addresses hurt the domain's reputation. Listen to `MessageSent` if you need a log of message IDs.

## 8. Test

```php
Mail::fake();
// act...
Mail::assertQueued(OrderShipped::class, fn ($mail) => $mail->hasTo($order->customer->email));
```

Use `assertQueued` for queued mailables; `assertSent` will not see them. Render the mailable in a test (`$mailable->render()`) and assert key content, so a broken Blade view fails CI rather than the queue.

## Report

Give the transport and settings (no secrets), DNS records found and missing, results of a test send with header checks, queue settings, staging protection, bounce handling, and tests. Ask before changing DNS records, sending test mail to real customer addresses, or switching the production mailer.
