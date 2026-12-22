---
name: security-csrf-protection
description: Adds or reviews CSRF protection for forms, AJAX and cookie-based APIs using tokens, SameSite cookies and Sec-Fetch-Site or Origin checks. Use when a form has no token, after "419 Page Expired", "CSRF token mismatch" or "The link you followed has expired", when someone wants to exclude a route from CSRF checks, or when deciding whether a JSON API or webhook needs protection.
license: MIT
---

# CSRF protection

Holes rarely come from a missing framework feature. They come from the exception list, a GET route that changes data, or an API that everyone believed was "token only" but also accepts the session cookie.

## 1. Decide if the endpoint needs it

CSRF exists only when the browser attaches the login by itself.

| How the request is authenticated | CSRF check needed? |
| --- | --- |
| Session or JWT in a cookie | Yes |
| HTTP Basic or client certificate | Yes, browsers send these automatically |
| `Authorization: Bearer` header set by script | No |
| Both cookie and bearer accepted | Yes, for the cookie path |
| Webhook from a server | No, verify its signature instead |
| Login, registration and logout forms | Yes. A forged login puts the victim into someone else's account, where they may type private data |

## 2. Find the gaps

```bash
git grep -nE 'validateCsrfTokens|preventRequestForgery|VerifyCsrfToken|withoutMiddleware|csrf_exempt|\$except'
git grep -nE 'Route::(get|any|match)\(.*(delete|destroy|remove|approve|cancel|toggle|logout|update)' -- 'routes/*.php'
git grep -nEi 'Access-Control-Allow-Credentials|supports_credentials|credentials: *true|same_?site'
```

- Every exception needs a reason and another control. A wildcard such as `api/*` or `payment/*` usually covers more than intended.
- A GET that deletes or approves cannot be fixed with a token. Change it to POST, PUT or DELETE. `SameSite=Lax` still sends the cookie on a link click.
- CORS does not stop CSRF. The browser blocks reading the answer, not sending a simple request. A JSON endpoint that also parses `text/plain` or form bodies can be reached from a plain HTML form.

## 3. Use the framework

- **Laravel 13:** the middleware is `PreventRequestForgery`. It accepts a request marked `Sec-Fetch-Site: same-origin`, and otherwise falls back to the token. `preventRequestForgery(originOnly: true)` drops the token and answers 403 instead of 419. `allowSameSite: true` trusts every subdomain, so do not use it if anyone else controls one. Laravel 11 and 12 use `validateCsrfTokens(except: [...])`; older apps have a `VerifyCsrfToken` class.
- **WordPress:** print `wp_nonce_field('delete_item_' . $id)`, verify with `check_admin_referer()` or `check_ajax_referer()`, and always add `current_user_can()`. A nonce proves intent, not permission. REST calls with cookies need the `X-WP-Nonce` header, or WordPress treats the user as logged out.
- **Next.js:** server actions compare `Origin` with the host. Custom `route` handlers have no such check, so add one.
- **Express:** the old `csurf` package is deprecated. Use the check below or a maintained token library.

A header check for cookie-authenticated Node apps, placed before the routes:

```js
export function blockCrossSite({ origin, exempt = [] }) {
  const safe = new Set(['GET', 'HEAD', 'OPTIONS']);
  return (req, res, next) => {
    if (safe.has(req.method) || exempt.includes(req.path)) return next();
    const site = req.headers['sec-fetch-site'];
    const allowed = site ? site === 'same-origin' : req.headers.origin === origin;
    if (allowed) return next();
    res.statusCode = 403;
    res.end('Cross-site request blocked');
  };
}
```

All major browsers have sent `Sec-Fetch-Site` since March 2023, but only over HTTPS and to localhost. The `Origin` fallback covers the rest, and a request with neither header is refused. Compare the whole origin with a configured value, never with `startsWith` or the incoming `Host` header.

For plain PHP, keep a token per session and compare it in constant time:

```php
function csrfToken(): string
{
    return $_SESSION['csrf'] ??= bin2hex(random_bytes(32));
}

function requireCsrf(): void
{
    $sent = $_POST['csrf'] ?? $_SERVER['HTTP_X_CSRF_TOKEN'] ?? '';
    if (!is_string($sent) || !hash_equals(csrfToken(), $sent)) {
        http_response_code(403);
        exit('This form has expired. Reload the page and try again.');
    }
}
```

Issue a new token after login. Never put it in a URL.

Set the session cookie to `SameSite=Lax` or `Strict` as a second layer, not the only one. It treats every subdomain as the same site, so a weak blog on `blog.example.com` can act against `app.example.com`.

## 4. When users see 419 or "expired"

Fix the cause. Do not exclude the route.

| Symptom | Likely cause |
| --- | --- |
| Only after a long time on the page | Session expired. Extend it, or refresh the token before submit |
| Every request on one domain | Wrong `SESSION_DOMAIN`, or a `Secure` cookie on a plain HTTP site |
| Only for anonymous visitors | Full-page cache serves another visitor's token. Exclude the form page, or fetch the token by AJAX |
| After login in a second tab | The token changed at login. Reload the page |
| Large uploads only | The body is over `post_max_size`, so PHP drops every field, token included |
| Embedded in another site's iframe | Third-party cookie blocked. Needs a different design |
| Returning from a payment gateway by POST | Cross-site POST by design. Exempt that one path and verify the gateway's signature |

## 5. Prove it

Laravel skips its CSRF middleware during automated tests, so a green suite proves nothing here. Test the running staging app with a real session cookie:

```bash
curl -s -o /dev/null -w '%{http_code}\n' -X POST https://staging.example.com/profile \
  -H "Cookie: $STAGING_COOKIE" -H 'Origin: https://other.example' -H 'Sec-Fetch-Site: cross-site' -d 'name=Test'
```

Expect 403 or 419, and check that the record did not change. Repeat without the two headers and without a token. Then submit the real form in a browser and confirm that it works. Do both for one form, one AJAX call, and every exempted path.

## Report

List the state-changing routes checked, each exception with the control that replaces it, GET routes converted, cookie settings, and the status codes from the test. Name any integration that posts to the app from outside, because it may break. Ask before deploying changes to login, checkout or payment return routes.
