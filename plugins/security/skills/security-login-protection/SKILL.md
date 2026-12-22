---
name: security-login-protection
description: Protects login, registration and password reset against guessing, credential stuffing and account enumeration without locking real users out. Use when logs show many failed logins, "Too many login attempts" blocks the wrong people, a form says "user not found" or "wrong password", throttling can be bypassed by changing IP, or an admin panel, API or WordPress login needs rate limits. For password hashing see security-password-storage.
license: MIT
---

# Login protection

Most login throttling counts per IP only. Credential stuffing uses thousands of addresses with one try each, so it never trips. The opposite mistake is a hard lockout per account, which lets anyone lock out the owner of a shop by typing a wrong password ten times.

## 1. List every door

A limit on the main form means nothing if a second door is open:

- Web login, admin login, API token endpoint, mobile app login.
- Password reset request, reset submit, email verification resend, one-time code entry, magic links.
- Registration, which also answers "is this email taken?".
- WordPress: `wp-login.php`, `xmlrpc.php` (`system.multicall` sends many guesses in one request), REST with application passwords, WooCommerce My Account.
- Social login that links accounts by email. Link only if the provider says the email is verified, or a stranger who registers that address with the provider gets in.

## 2. Use two counters, not one

| Counter | Key | Example limit | Stops |
| --- | --- | --- | --- |
| Per account | Normalized username or email | 5 per minute, then a growing delay; a hard ceiling such as 100 failures in a row | Guessing one account from many addresses |
| Per source | IP address, IPv6 by /64 | 20 per minute across all accounts | One machine trying many accounts |
| Global (optional) | Endpoint | Alert, not block | Large spread-out attacks |

Normalize the account key the same way the login does: trim, lowercase, and Unicode-normalize. Otherwise `Admin@Site.com` and `admin@site.com ` have separate counters.

Prefer growing delays and a CAPTCHA after a few failures to a hard lock. NIST SP 800-63B-4 sets the ceiling at 100 consecutive failures per account. Reset the account counter on a successful login, never on a new code being sent.

Laravel, where several limits share a key, needs a prefix on each key:

```php
use Illuminate\Cache\RateLimiting\Limit;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\RateLimiter;
use Illuminate\Support\Str;

RateLimiter::for('login', function (Request $request) {
    $account = Str::transliterate(Str::lower(trim((string) $request->input('email'))));

    return [
        Limit::perMinute(5)->by('account:' . $account),
        Limit::perMinute(20)->by('ip:' . $request->ip()),
    ];
});
```

Fortify uses the limiter named `login`; check that the routes still point at it after customizing. Throttle counts live in the cache, so a file or array cache on several servers gives each server its own count, and `cache:clear` during a deploy resets every limit. Use Redis or the database store.

## 3. Get the real client IP

- Behind Cloudflare or a load balancer, every request comes from the proxy. All users then share one counter and block each other.
- Trusting forwarded headers from everyone is worse: a client can send its own `X-Forwarded-For` and look like a new visitor on every try. In Laravel, `trustProxies(at: '*')` is only safe when the app cannot be reached except through the proxy. Otherwise list the proxy ranges.
- Confirm by logging `$request->ip()` on staging behind the real proxy, once with a forged header.

## 4. Remove enumeration

The same message, status and timing whether or not the account exists:

- Login: "Email or password is incorrect." Also for locked and unverified accounts until the password is correct.
- Reset request: "If an account exists for this address, we have sent a link." Send the mail from a queue so the reply time does not differ.
- Registration: allow the form, then email the existing owner ("someone tried to register with your address"). Fully hiding this is hard; at least throttle it like login.
- Timing: if the user is not found, still run a password check against a fixed dummy hash.

```php
function checkLogin(?array $user, #[\SensitiveParameter] string $password): bool
{
    static $dummy = null;
    $dummy ??= password_hash(random_bytes(16), PASSWORD_DEFAULT);
    $valid = password_verify($password, $user['password'] ?? $dummy);

    return $user !== null && $valid;
}
```

Laravel's session guard already pads login and the reset broker to about 200 ms. Custom login code, API token endpoints and WordPress plugins usually do not.

## 5. Raise the cost of stolen passwords

- Refuse breached passwords at registration and change (see `security-password-storage`).
- Notify the user of a login from a new device, with time, browser and approximate place. Keep a list of known devices with a long-lived signed cookie, and exempt known devices from the stricter limits so the real owner is not caught by an attack on their account.
- Require a second factor for staff and admin accounts at least.
- Watch for one password tried on many accounts, and many accounts failing from one network.

## 6. Tests

- Six wrong passwords for one account from six different IPs: the sixth is delayed or refused.
- Twenty-one tries on different accounts from one IP: refused.
- A correct password after the delay ends: accepted, counter reset.
- A forged `X-Forwarded-For` does not change the counted IP.
- Unknown email and wrong password give byte-identical responses, apart from the CSRF token.
- The API login, reset and code entry endpoints are limited too.

## Report

The doors found, limits per door, how the client IP is determined, enumeration fixes, test results, and what is logged. Ask before enabling a CAPTCHA or new limits on a live login, and give the user a way to turn them off quickly if real customers get blocked.
