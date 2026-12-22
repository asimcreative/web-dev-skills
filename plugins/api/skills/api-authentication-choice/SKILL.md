---
name: api-authentication-choice
description: Chooses how callers prove who they are to an API, and sets it up safely. Compares session cookies, API keys, OAuth client credentials, authorization code with PKCE, signed requests and mutual TLS by caller type. Use when starting an API, when asked "JWT or sessions" or "do we need OAuth", when a single-page app keeps tokens in localStorage, when partners or devices need access, or when API keys are shared, stored in plain text or never expire.
license: MIT
---

# Choosing API authentication

The common mistake is choosing one method for every caller. A browser, a partner's server and a mobile app can keep different kinds of secret. Start from the caller, not from the technology.

## 1. List the callers

For each one, write down: who runs the code, whether it can keep a secret, whether it acts for itself or for a user, how fast access must be revocable, and who supports it when it breaks.

## 2. Choose per caller

| Caller | Use | Not |
| --- | --- | --- |
| Your own web app on the same site | Session cookie: `HttpOnly`, `Secure`, `SameSite=Lax`, plus CSRF protection | Tokens in `localStorage` |
| Single-page app that needs an outside OAuth API | A small backend that holds the tokens and gives the browser a cookie (backend for frontend) | Refresh tokens in the browser |
| Your own mobile or desktop app | Authorization code with PKCE in the system browser, tokens in the OS keystore | A client secret inside the app; an embedded web view |
| Another company's server, for its own data | API key, or OAuth client credentials if they already use OAuth | A user's password |
| Another company's app, for your users' data | OAuth authorization code with PKCE, scopes and a consent screen | Asking users for an API key |
| Your own services | Workload identity from the platform, mutual TLS, or short-lived tokens | One shared secret for everything |
| Webhooks you send or receive | Signature over the raw body and a timestamp | A secret in the URL |
| CLI tools and scripts | Personal access tokens with scopes and expiry, or the device flow | Copying a browser cookie |

Two flows are finished: do not build the implicit grant or the password grant. Current OAuth security guidance (RFC 9700) says to avoid the first and forbids the second. Browser-based apps have their own guidance in RFC 10017.

If you only need "log in with Google", that is login, not API authorization. See api-oauth-login.

## 3. "JWT or sessions" is usually the wrong question

Ask instead: must access end the moment it is revoked?

- **Opaque token looked up in the database:** revoked at once, simple, one indexed read per request. The right default for one application.
- **Signed token (JWT):** checked without a database, useful when many services verify tokens from one issuer. It stays valid until it expires, so keep it to minutes and refresh it. A blocklist checked on every request brings the lookup back.

Do not run your own OAuth server unless you must. If you must, use a maintained product or library.

## 4. API keys done properly

```php
function issueApiKey(PDO $db, int $accountId, string $name, array $scopes, int $days = 365): string
{
    $id = bin2hex(random_bytes(6));
    $secret = bin2hex(random_bytes(32));
    $db->prepare('INSERT INTO api_keys (public_id, account_id, name, secret_hash, scopes, expires_at) VALUES (?, ?, ?, ?, ?, ?)')
        ->execute([$id, $accountId, $name, hash('sha256', $secret), json_encode($scopes), gmdate('Y-m-d H:i:s', time() + $days * 86400)]);

    return "shop_live_{$id}_{$secret}";
}

function findApiKey(PDO $db, string $header): ?array
{
    if (!preg_match('/^Bearer shop_live_([0-9a-f]{12})_([0-9a-f]{64})$/D', $header, $m)) {
        return null;
    }
    $stmt = $db->prepare('SELECT * FROM api_keys WHERE public_id = ? AND revoked_at IS NULL AND expires_at > ?');
    $stmt->execute([$m[1], gmdate('Y-m-d H:i:s')]);
    $key = $stmt->fetch(PDO::FETCH_ASSOC) ?: null;

    return $key && hash_equals($key['secret_hash'], hash('sha256', $m[2])) ? $key : null;
}
```

- **SHA-256 is right here, bcrypt is not needed.** The secret is 256 random bits, so guessing is impossible and a slow hash only slows every request. This is not true for passwords.
- **A fixed prefix** (`shop_live_`, `shop_test_`) lets secret scanners find leaked keys, and shows at a glance when a test key is used in production.
- Show the full key once. Afterwards show only the name, public ID, last use and expiry.
- Allow at least two active keys per account. Without that, nobody can rotate without downtime.
- Give each key scopes, and default to read-only. Record `last_used_at`, but write it at most once a minute or so.
- Accept keys in the `Authorization` header only. A key in a query string ends up in access logs, browser history and `Referer` headers.
- On Apache with PHP-FPM or CGI, the `Authorization` header may not reach PHP. Check `CGIPassAuth On`, or a rewrite rule that passes it on, before blaming the client.

## 5. What authentication does not solve

- **Which records?** A valid key for account 4 must not read account 5. Every query is still scoped by the account from the key, never by an `account_id` sent by the client.
- **What may it do?** Check the scope on every route. A new route with no scope rule should be refused, not open.
- **How often?** Limit by key, and limit failed attempts by IP address.
- **Answers:** 401 with `WWW-Authenticate: Bearer` for a missing or bad credential, 403 for a good one without permission.
- **Logs:** store the public ID, never the header.

## 6. Changing the method on a live API

1. Accept old and new side by side, and log which one each client uses.
2. Move clients one by one, with a date. Watch the count of old logins fall.
3. Switch the old one off for test accounts first, then for everyone.
4. If old secrets were stored in plain text, hash them in place now. Do not wait for the move.

## 7. Prove it

Call one protected endpoint with: no credential, a wrong one, an expired one, a revoked one, one with too few scopes, and a valid one from another account. Expect 401, 401, 401, 401, 403, and 403 or 404. Then search the logs and the database for the full key. It must not be there.

## Report

Give the table of callers with the chosen method and one reason each, what is stored where, how a credential is rotated and revoked, and the test results. Revoking keys or changing login for live clients needs the user's approval and a date.
