---
name: security-session-hardening
description: Hardens login sessions with correct cookie attributes, ID rotation, idle and absolute timeouts, and a working "log out everywhere" after a password change or compromise. Use when sessions survive a password change, users stay logged in for months, logout does not end the session on the server, cookies lack Secure or HttpOnly, or after a token or cookie leak. For PHP ini settings and cookie basics see php-sessions-cookies.
license: MIT
---

# Session hardening

The cookie flags get attention because scanners report them. The bigger gaps are on the server: sessions that never expire, a remember-me cookie that outlives a password change, and no way to end every session of one user.

## 1. Inventory what keeps a user logged in

Write down every kind of credential and where it lives:

- Session cookie and its storage (files, database, Redis).
- Remember-me cookie. In Laravel it lasts 400 days by default.
- API tokens (Sanctum, personal access tokens), JWTs and refresh tokens, mobile app tokens.
- WordPress: auth cookies plus session tokens in user meta, application passwords.
- Trusted-device cookies from the second factor step.

"Log out everywhere" must reach all of them, or it is a promise the app does not keep.

## 2. Cookie attributes

```http
Set-Cookie: __Host-session=VALUE; Path=/; Secure; HttpOnly; SameSite=Lax
```

| Attribute | Why |
| --- | --- |
| `__Host-` prefix | The browser refuses the cookie unless it has `Secure`, `Path=/` and no `Domain`, so a subdomain cannot set or replace it |
| `Secure` | Never sent over plain HTTP |
| `HttpOnly` | Scripts cannot read it |
| `SameSite=Lax` | Not sent on cross-site POSTs. `Strict` also drops it on links from email, which surprises users |
| No `Domain` | Host only. `Domain=example.com` shares the session with every subdomain |

In Laravel: `SESSION_COOKIE=__Host-session`, `SESSION_SECURE_COOKIE=true`, `SESSION_DOMAIN` empty, `SESSION_PATH=/`. When `secure` is left at `null`, the flag depends on the request being seen as HTTPS. Behind a proxy that is not trusted, every request looks like plain HTTP and the flag disappears, so set it explicitly.

## 3. Rotate the ID at every change of privilege

Issue a new session ID on login, on the second factor step, on switching role or "log in as", and on logout. Without it, an ID planted before login stays valid after. Laravel's `Auth::login()` and `attempt()` do it; custom login code often calls `$request->session()->regenerate()` too late or not at all. In plain PHP use `session_regenerate_id(true)` and `session.use_strict_mode=1`.

## 4. Timeouts

Two clocks, both enforced on the server:

- **Idle**: ends after no activity. NIST SP 800-63B-4 suggests at most 1 hour at its middle level, 15 minutes for high-value systems.
- **Absolute**: ends a fixed time after login, whatever the activity. At most 24 hours at the middle level, 12 at the highest, up to 30 days for low-risk sites.

Laravel's `SESSION_LIFETIME` is an idle timeout. There is no absolute one built in. Store the login time and check it in middleware:

```php
public function handle(Request $request, \Closure $next)
{
    if ($request->user()) {
        $since = $request->session()->get('auth_at');
        if ($since === null) {
            $request->session()->put('auth_at', now()->timestamp);
        } elseif (now()->timestamp - $since > 12 * 3600) {
            Auth::guard('web')->logout();
            $request->session()->invalidate();
            $request->session()->regenerateToken();

            return redirect()->guest(route('login'));
        }
    }

    return $next($request);
}
```

Remember-me bypasses both clocks by design. Offer it only where the user expects it, and never on admin areas without a fresh login for sensitive actions.

## 5. Make "log out everywhere" real

Pick one mechanism that every request checks:

- **Session version.** Add `users.session_version`. Store it in the session at login; on each request, a mismatch ends the session. Bump it on password change, 2FA change, admin "sign out this user", and account recovery. It works with any session store and also kills remember-me if the version is part of that token.
- **Laravel:** add the `auth.session` middleware (`AuthenticateSession`) to authenticated routes. It ends sessions and remember-me cookies whose password hash no longer matches. Then call `Auth::logoutOtherDevices($password)` after a password change. With the database session driver you can also delete the user's rows from `sessions`. Revoke Sanctum tokens with `$user->tokens()->delete()`, and rotate `remember_token`.
- **WordPress:** `WP_Session_Tokens::get_instance($user_id)->destroy_all()` or `wp user session destroy USER --all`. Revoke application passwords separately.
- **JWT:** they cannot be revoked one by one without server state. Keep access tokens short (5 to 15 minutes), store refresh tokens on the server, and keep a per-user "not before" time.

Also show users their active sessions (device, place, last activity) with a button to end each one.

## 6. Logout

- End the session on the server, not just the cookie.
- On sign-out, send `Clear-Site-Data: "cookies", "storage"` to clear the browser side. Add `"cache"` only if pages with private data might be cached, since it clears the whole site's cache.
- Pages with private data need `Cache-Control: no-store`, so the back button after logout does not show them.

## 7. Tests

- After login, the session ID differs from the one before login.
- A session older than the absolute limit is refused even with recent activity (move the clock with `$this->travel(13)->hours()`).
- After a password change in browser A, browser B and an old remember-me cookie are logged out, and API tokens fail.
- After logout, replaying the old cookie gives a guest.
- The cookie header in the response has the prefix and all flags (check it in an HTTP test, and on staging with `curl -sI`).

## Report

Credentials found and their lifetimes, cookie settings before and after, timeouts, how logout everywhere works now and what it covers, and test results. Ask before deploying changes that will log out every current user (renaming the cookie does that), and pick a quiet time.
