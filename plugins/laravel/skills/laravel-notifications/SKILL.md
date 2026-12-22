---
name: laravel-notifications
description: Builds Laravel notifications across mail, database, SMS, Slack and broadcast channels with user preferences, throttling, queueing after commit, and no duplicate sends. Use when adding in-app or email alerts, users get the same notification several times, notifications go out for rolled-back actions, users want to opt out of a channel, or the notifications table grows without limit. For mail transport and deliverability, see laravel-mail-delivery.
license: MIT
---

# Laravel notifications

A notification looks like one call, but a queued one becomes one job per user per channel. That is where the surprises come from: a user muted email but still gets it, a retry sends the SMS twice, or 5,000 recipients become 15,000 jobs at once.

## 1. Learn the facts first

- Which events notify whom, on which channels, and how urgent each is.
- Whether users can switch channels off, per type or globally, and what must always be sent (security, billing).
- SMS or chat provider, and its cost per message.
- Volume: the largest audience for one notification.

## 2. Write the notification

```php
class InvoiceOverdue extends Notification implements ShouldQueue
{
    use Queueable;

    public function __construct(public Invoice $invoice)
    {
        $this->afterCommit();
    }

    public function via(object $notifiable): array
    {
        return $notifiable->notificationChannelsFor('invoice_overdue', default: ['database', 'mail']);
    }

    public function shouldSend(object $notifiable, string $channel): bool
    {
        return $this->invoice->fresh()?->isOverdue() ?? false;
    }

    public function toMail(object $notifiable): MailMessage
    {
        return (new MailMessage)
            ->subject(__('Invoice :number is overdue', ['number' => $this->invoice->number]))
            ->line(__('The amount due is :amount.', ['amount' => $this->invoice->formattedTotal()]))
            ->action(__('View invoice'), route('invoices.show', $this->invoice));
    }

    public function toArray(object $notifiable): array
    {
        return ['invoice_id' => $this->invoice->id, 'number' => $this->invoice->number];
    }
}
```

- `afterCommit()` stops a notification for an invoice whose transaction later rolled back.
- `shouldSend()` runs when the queued job runs, so it sees the current state. Use it to skip a reminder for an invoice paid in the meantime.
- Keep `toArray()` small and free of personal data you would not show in the UI; it is stored as JSON for the database channel and sent over broadcast.
- Store IDs, not rendered text, if the UI must be translated later.

## 3. Preferences and mandatory messages

Keep preferences in a table or JSON column (type, channel, enabled) and read them in `via()`. Some types must ignore preferences: password reset, login alerts, legal notices. Mark those in code, not in the user's settings.

The `locale()` method or `HasLocalePreference` on the user sends each notification in the user's language.

## 4. Avoid duplicates and floods

- The notification `id` (a UUID) is the same for every channel of one send. Pass it to SMS or push providers that accept an idempotency key.
- Set `$tries` and a `backoff()` like any job. A retry after the mail was sent but before the job finished sends it twice, so keep `tries` low for expensive channels.
- Throttle repeats with a limiter in `shouldSend()`:

```php
public function shouldSend(object $notifiable, string $channel): bool
{
    return RateLimiter::attempt("notify:low-stock:{$notifiable->id}:{$channel}", 1, fn () => true, 3600);
}
```

- For large audiences, chunk the recipients and dispatch per chunk, and send on a dedicated queue (`viaQueues()`), so password resets are not stuck behind a newsletter.
- `Notification::send($users, ...)` loads every user you pass. Query in chunks instead of `User::all()`.

## 5. Database channel

```bash
php artisan make:notifications-table
php artisan migrate
```

- Index `(notifiable_type, notifiable_id, read_at)` if lists are slow; the default table has the morph index only.
- Mark as read in bulk with `$user->unreadNotifications()->update(['read_at' => now()])`, not in a loop.
- Prune old rows on a schedule. Nothing deletes them by default.
- On-demand notifications (`Notification::route('mail', ...)`) have no notifiable model, so the database channel cannot store them.

## 6. Other channels

Slack and Vonage SMS live in separate first-party packages (`laravel/slack-notification-channel`, `laravel/vonage-notification-channel`); many other providers are community packages. Check that a package supports the installed Laravel version before choosing it. Broadcast notifications need a broadcaster such as Reverb and a private channel per user.

## 7. Test

```php
public function test_overdue_notice_respects_the_users_mail_opt_out(): void
{
    Notification::fake();
    $user = User::factory()->create();
    $user->disableNotificationChannel('invoice_overdue', 'mail');
    $invoice = Invoice::factory()->overdue()->for($user)->create();

    app(SendOverdueNotices::class)->handle();

    Notification::assertSentTo($user, InvoiceOverdue::class, fn ($n, array $channels) => $channels === ['database']);
}
```

`Notification::fake()` records the channels from `via()` and drops channels where `shouldSend()` returns false, but it never renders the mail. Render `toMail()` in a separate test to catch broken templates.

## Report

List each notification with its trigger, channels, preference rule, queue, throttling and the tests. Ask before sending to real users, enabling a paid SMS channel, or bulk-sending to an existing user base.
