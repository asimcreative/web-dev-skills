---
name: security-logging-monitoring
description: Decides which security events a web app should log, writes them as structured lines without passwords or tokens, and sets alerts someone will actually act on. Use when nobody would notice a break-in, after an incident where the logs had nothing useful, when logs contain passwords or card numbers, or when setting up alerts for failed logins, admin changes, 403 spikes or new admin users. For general Laravel log channels see laravel-logging.
license: MIT
---

# Security logging and monitoring

Two failures are typical. Logs record everything except who did what, so an investigation finds only stack traces. Or they record too much, including passwords and session tokens, and the log file becomes the breach. Alerts that fire daily get muted within a week.

## 1. Decide the events

Log these as named events, in the app, at the moment they happen:

| Event | Fields beyond the common ones |
| --- | --- |
| `auth.login.success`, `auth.login.failed` | Account ID if found, reason (`bad_password`, `unknown_user`, `locked`, `2fa_failed`) |
| `auth.lockout`, `auth.throttled` | Which counter, until when |
| `auth.password.changed`, `auth.password.reset_requested`, `auth.password.reset_done` | Method |
| `auth.mfa.enabled`, `auth.mfa.disabled`, `auth.mfa.recovery_used` | Factor type |
| `user.role.changed`, `user.created_by_admin`, `user.impersonation.started` | Old and new role, target user |
| `access.denied` | Route, resource type and ID |
| `data.export`, `data.bulk_delete` | Kind, row count |
| `settings.changed` | Setting name, not secret values |
| `apikey.created`, `apikey.revoked`, `webhook.signature_failed` | Key name, not the key |
| `input.rejected` for impossible values | Field name only |

Common fields on every line: time in UTC with milliseconds, event name, user ID, IP, user agent, request ID, and result.

## 2. Never write these

Passwords (including in "failed login" events: users type passwords into the username field), session IDs, API keys, reset and verification tokens, card numbers, full government ID numbers, OTP codes, complete request bodies and `Authorization` headers.

Traps that leak them anyway:

- Laravel's `Illuminate\Auth\Events\Failed` carries the credentials array with the plain password. A listener that logs the whole event, or `json_encode($event)`, writes it. Log only the fields you choose.
- Exceptions from a database or HTTP client may include the query, URL or headers. Check what the error tracker sends; most have a "scrub fields" setting.
- URLs with tokens in the query string end up in access logs, analytics and the `Referer` header.

Use an account ID rather than an email where possible. For failed logins with an unknown username, store a keyed hash of the normalized name, so repeated tries can be grouped without storing what was typed.

## 3. Write structured lines

One JSON object per line, written with a logger that escapes values. Text lines built with string joins allow a username containing a line break to forge a second log entry.

```php
function securityEvent(string $event, array $fields = [], ?int $userId = null): void
{
    static $forbidden = '/pass|secret|token|authorization|cookie|session|otp|card|cvv/i';

    foreach ($fields as $key => $value) {
        if (preg_match($forbidden, (string) $key) === 1) {
            $fields[$key] = '[removed]';
        }
    }

    $line = json_encode([
        'ts' => (new DateTimeImmutable('now', new DateTimeZone('UTC')))->format('Y-m-d\TH:i:s.v\Z'),
        'event' => $event,
        'user_id' => $userId,
        'ip' => $_SERVER['REMOTE_ADDR'] ?? null,
        'request_id' => $_SERVER['HTTP_X_REQUEST_ID'] ?? null,
        'fields' => $fields,
    ], JSON_UNESCAPED_SLASHES | JSON_INVALID_UTF8_SUBSTITUTE | JSON_THROW_ON_ERROR);

    error_log($line . PHP_EOL, 3, '/var/log/app/security.log');
}
```

`REMOTE_ADDR` is the proxy's address behind a load balancer; use the framework's trusted proxy handling to get the client. In Laravel, write a dedicated `security` channel with the JSON formatter, and add the request ID through `Log::withContext()` in a middleware.

## 4. Store logs where an intruder cannot edit them

- Ship security logs off the server as they are written: syslog to another host, or the hosting provider's log service. Someone with root on the web server can edit local files.
- The app's write access must not include delete. Restrict who can read the logs; they contain personal data.
- Keep them long enough to investigate. Intrusions are often found weeks later. Decide the period with the user, considering privacy rules, and write it down.
- Synchronize server clocks (NTP), or the timeline across systems will not line up.

## 5. Alerts that get acted on

Start with a few alerts tied to clear actions. Build thresholds from two weeks of normal data, not guesses.

| Alert | Why |
| --- | --- |
| New admin user, or a role raised to admin | Rare and high impact, alert every time |
| 2FA disabled on an admin account | Same |
| Failed logins over N per 10 minutes, across all accounts | Credential stuffing |
| One IP or account getting many `access.denied` | Someone walking through IDs |
| Login to an admin account from a new country or device | Possible stolen password |
| Webhook signature failures | Forged requests or a rotated secret |
| Log volume drops to zero | Logging itself is broken |

Send each alert to a named person through a channel they read, with the runbook step in the message: "check the user list, disable the account if unknown". Review alerts monthly: remove the ones nobody acted on, and tune the noisy ones.

## 6. Prove it

- Trigger each event on staging and confirm that one line appears, with the expected fields.
- Log in with a password containing a marker such as `LogCheck-91` and search all logs and the error tracker for it. Zero hits is the only pass.
- Send a username containing a line break and confirm it stays inside one JSON line.
- Fire a test alert end to end and confirm the person received it.

## Report

The event list, where logs go and for how long, what is scrubbed, the alerts and their recipients, and test results. List any place where secrets were found in existing logs. Ask before deleting or purging existing logs: they may be needed as evidence, and the owner must decide.
