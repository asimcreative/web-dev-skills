---
name: security-two-factor
description: Adds or reviews two-factor login with authenticator app codes (TOTP), recovery codes and passkeys, including enrolment, replay protection and safe recovery. Use when adding 2FA or passkeys to Laravel, WordPress or Node, when codes are "always invalid" because of clock drift, when a user lost their phone, or when the second factor can be skipped through an API, reset or remember-me path. For SMS codes and their cost see pakistan-sms-otp.
license: MIT
---

# Two-factor login and passkeys

The code check is the easy part. Second factors are bypassed through the side paths: the session already counts as logged in before the code, the API login has no second step, password reset switches it off, or support removes it after one convincing email.

## 1. Choose the factors

| Factor | Phishing resistant | Notes |
| --- | --- | --- |
| Passkey (WebAuthn) | Yes | Best choice. Tied to the domain, so a fake site gets nothing |
| Authenticator app (TOTP) | No, a fake site can relay the code within 30 seconds | Good default, no cost per login |
| Email code | No | Only as recovery or for low-value accounts |
| SMS | No, and SIM swap risk | Cost per message, delivery problems. NIST restricts it |
| Recovery codes | n/a | Required with any of the above |

Offer passkeys and TOTP. Require a second factor for every staff and admin account first, then offer it to customers.

## 2. Build the flow correctly

1. After the password is correct, store only "half logged in: user 42, expires in 5 minutes" in the session. Do not log the user in yet. Every protected route must see a guest.
2. On a correct second factor: regenerate the session ID, then log in.
3. Every other login door needs the same step: API tokens, mobile app, magic links, social login, "log in as user" for support.
4. Remember-me must not skip the second factor on a new device. A "trust this device for 30 days" cookie is fine if it is random, stored hashed, tied to the user, and cleared when the password changes.
5. Password reset must not remove the second factor. After a reset the user still needs it.
6. Turning 2FA off, adding a new factor, or changing the email needs a fresh password and code, and sends a notice to the user.

## 3. TOTP details

- Secret: 20 random bytes, shown as Base32 and QR code once, stored **encrypted**, not hashed, because the server must compute the codes. A database dump without the key must not reveal secrets.
- Enrolment is complete only after the user types one valid code. Until then, keep the old state.
- Accept the current 30-second step and the one before it, for network delay. Do not widen the window to fix drift for everyone.
- Refuse a code for a step at or below the last accepted step. Otherwise a code seen over someone's shoulder works again within the window.
- Limit tries per user, just like passwords. A 6-digit code has only a million values.

Verification that returns the accepted step, for storing:

```php
function totpStep(string $secret, string $code, int $lastStep, ?int $now = null): ?int
{
    if (preg_match('/^\d{6}$/', $code) !== 1) {
        return null;
    }
    $current = intdiv($now ?? time(), 30);
    foreach ([$current, $current - 1] as $step) {
        $hash = hash_hmac('sha1', pack('J', $step), $secret, true);
        $offset = ord($hash[19]) & 0x0f;
        $number = (unpack('N', substr($hash, $offset, 4))[1] & 0x7fffffff) % 1_000_000;
        if ($step > $lastStep && hash_equals(str_pad((string) $number, 6, '0', STR_PAD_LEFT), $code)) {
            return $step;
        }
    }

    return null;
}
```

`$secret` is the raw bytes, not Base32. Save the step with a conditional update, so two parallel requests cannot both accept the same code:

```sql
UPDATE users SET totp_last_step = ? WHERE id = ? AND totp_last_step < ?;
```

Accept the login only when that update changed one row.

Laravel Fortify already does this, storing the last step in the cache. Use a persistent cache store; with the `array` store the replay check is lost after each request. Its `confirm` option makes users enter one code before 2FA is turned on.

## 4. Recovery codes

- Generate eight to ten codes, each with at least 64 bits of randomness, shown once with a prompt to save them.
- Store them hashed. Each works once, and the user sees how many are left.
- Throttle recovery codes like passwords, notify the user when one is used, and offer new codes after use.

## 5. Passkeys

Use a maintained library, because the checks are many: challenge, origin, relying party ID hash, flags, signature, counter. In Laravel 13, Fortify has a `passkeys` feature (it wraps `laravel/passkeys`); in Node, SimpleWebAuthn; in plain PHP, `web-auth/webauthn-lib`.

- Store the challenge on the server, single use, with a short life.
- **Relying party ID** is the domain, such as `example.com`. Choosing `app.example.com` limits passkeys to that host. Changing it later makes every saved passkey useless, so decide with the user.
- When a passkey is the second factor, require user verification (PIN or biometric) and check the UV flag on the server.
- Store each credential in its own row with a name the user chose, created and last-used dates. Let users have several and delete them.
- Synced passkeys usually report a counter of 0. Do not reject them for it; treat a decreasing counter as a warning only.

## 6. Recovery and support

Most real takeovers of 2FA accounts go through recovery. Write down the process:

- Self-service: recovery code, or a second registered factor.
- Lost everything: a wait period (for example 72 hours) with notices to every known address, so the real owner can stop it. Or an identity check by a person with a written checklist. Never "answered from the account's email address" alone, since that mailbox may be the compromised part.
- Support staff cannot see secrets, and every reset by staff is logged.

## 7. Tests

- After the password, protected pages answer as for a guest.
- The same TOTP code fails the second time. The code from one step earlier passes once, from two steps earlier fails.
- API login without the code gets no token.
- Password reset leaves 2FA on.
- Disabling 2FA without a fresh code fails.
- A used recovery code fails again.

Check the TOTP function against RFC 6238: the ASCII secret `12345678901234567890` at Unix time 59 gives `287082`.

## Report

Factors offered, who must use them, every login door and how it enforces the second step, storage of secrets, recovery process, test results. Ask before making 2FA mandatory for existing users, and plan a date, a notice and a support path so people are not locked out on launch day.
