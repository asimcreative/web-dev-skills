---
name: security-headers-csp
description: Rolls out security headers and a Content Security Policy without breaking payments, analytics or embeds. Use when a scan gives a poor header grade, the console shows "Refused to execute inline script because it violates the following Content Security Policy directive", when choosing nonce, hash or strict-dynamic, or when adding HSTS, frame-ancestors or Permissions-Policy. Includes a script that checks the live response.
license: MIT
---

# Security headers and CSP

Two failures are common: a policy so loose that it blocks nothing (`unsafe-inline`, `https:`), and a strict one switched on in one step that breaks checkout. Measure first, report first, enforce last.

## 1. See what is really sent

Headers can come from the app, the web server, a plugin and the CDN at the same time. Read the final response, not the config:

```bash
node scripts/check-headers.mjs https://staging.example.com/
```

[scripts/check-headers.mjs](scripts/check-headers.mjs) prints missing or weak headers, cookie flags, and whether the nonce changes between two requests. Run it on the home page, a logged-in page, a 404 page and a static file. The usual surprises:

- Nginx: one `add_header` inside a `location` drops every `add_header` from the level above. Repeat them, use an include, or use `add_header_inherit merge;` (Nginx 1.29.3+). Without `always`, headers are missing on error pages.
- The same header set by both app and server. Two CSP headers are both enforced, so the result is stricter than either.

## 2. Set the simple headers

| Header | Value | Watch for |
| --- | --- | --- |
| `X-Content-Type-Options` | `nosniff` | Scripts served with a wrong type stop loading |
| `Referrer-Policy` | `strict-origin-when-cross-origin` | Use `no-referrer` on password reset pages |
| `Permissions-Policy` | `camera=(), microphone=(), geolocation=()` | Leave out features the site uses, including inside payment frames |
| `Content-Security-Policy` | `frame-ancestors 'self'` as a first step | Replaces `X-Frame-Options`; list partners who embed the site |
| `Strict-Transport-Security` | Start at `max-age=300` | See below |
| `Cross-Origin-Opener-Policy` | `same-origin-allow-popups` | `same-origin` breaks login and payment popups that report back |

Do not add `X-XSS-Protection` (or send `0`), `Expect-CT` or `Public-Key-Pins`. They are obsolete, and the first can cause problems.

**HSTS** cannot be taken back from browsers that saw it. Raise it in steps: 5 minutes, 1 week, 1 month, 1 year. Add `includeSubDomains` only after listing every subdomain, including webmail, printers and old staging hosts on plain HTTP. Treat `preload` as permanent and ask the owner first.

## 3. Choose the CSP type

| Site | Policy |
| --- | --- |
| HTML rendered per request | Nonce plus `strict-dynamic` |
| Static or fully cached HTML | Hashes of the inline scripts |
| Many third-party tags you do not control | Start with nonces for your own code, move the rest to a tag manager that passes the nonce on |

Lists of allowed domains are a weak defence, because a large CDN on the list can serve almost any script. Good starting policy:

```text
default-src 'self';
script-src 'nonce-RANDOM' 'strict-dynamic' https: 'unsafe-inline';
style-src 'self' 'unsafe-inline';
img-src 'self' data: https:;
connect-src 'self';
object-src 'none';
base-uri 'none';
form-action 'self';
frame-ancestors 'self';
```

`https:` and `'unsafe-inline'` in `script-src` are only a fallback for very old browsers. Browsers that know nonces ignore `'unsafe-inline'`, and those that know `'strict-dynamic'` ignore `https:`. `base-uri`, `form-action` and `frame-ancestors` do not fall back to `default-src`, so state them.

Things to know before writing it:

- The nonce must be random (128 bits) and new for each response. If a page cache or CDN stores the HTML, every visitor gets the same nonce and it protects nothing.
- A nonce covers `<script>` and `<style>` elements. It does not cover `onclick=""` or `style=""` attributes. Move handlers to `addEventListener`.
- With `strict-dynamic`, scripts that a trusted script adds with `createElement` run. Scripts added through `document.write` do not.
- `form-action 'self'` can also block the redirect after a form post, which breaks hosted payment pages. Add the gateway's address.
- A payment form usually needs entries in `frame-src`, `connect-src` and sometimes `img-src`. Take them from the provider's own CSP page.

In Laravel, create the nonce once per request, and Vite adds it to its own tags:

```php
use Illuminate\Http\Request;
use Illuminate\Support\Facades\Vite;

public function handle(Request $request, \Closure $next)
{
    $nonce = Vite::useCspNonce();
    $response = $next($request);
    $response->headers->set('Content-Security-Policy-Report-Only', $this->policy($nonce));

    return $response;
}
```

Your own inline scripts need `nonce="{{ Vite::cspNonce() }}"`. WordPress admin and many plugins print inline scripts without nonces, so on WordPress enforce `frame-ancestors`, `base-uri` and `object-src` first, and keep a strict `script-src` in report-only mode until the reports are clean.

## 4. Roll out

1. Send `Content-Security-Policy-Report-Only` on staging. Click through the money paths: login, search, checkout with a test card, upload, admin editor, chat widget, consent banner.
2. Send it on production for one to two weeks, so rare pages and real browsers are covered. Collect reports with both directives, because `report-uri` is deprecated but still the fallback:

   ```text
   Reporting-Endpoints: csp="https://example.com/csp-report"
   Content-Security-Policy-Report-Only: ...; report-to csp; report-uri /csp-report
   ```

3. Rate-limit the report endpoint, cap the body size and store only the fields you need. It is public and will receive junk.
4. Ignore reports caused by browser extensions (sources such as `chrome-extension:` or `moz-extension:`). Fix the ones that repeat across many visitors and point to your pages.
5. Enforce the policy. Keep a stricter one in report-only next to it for the next step, such as removing `'unsafe-inline'` from styles or adding `require-trusted-types-for 'script'`.
6. Have a switch, such as a config value, to go back to report-only without a deploy.

## 5. Prove it

- Run the script again on the same pages, and compare the nonces of two requests.
- Add a test that asserts the header on a normal page and on an error page.
- On staging, add an inline `<script>console.log('csp-check')</script>` without a nonce. The console must show a violation and no message.
- Complete one real checkout in test mode after enforcing.

CSP limits the harm of a missed escaping bug. It does not repair it, so fix known XSS findings anyway.

## Report

Show headers before and after, the policy in use and its mode, what the reports showed, third parties that forced exceptions, and the way back. Ask before enforcing the policy, raising HSTS above one week, or adding `includeSubDomains` or `preload`.
