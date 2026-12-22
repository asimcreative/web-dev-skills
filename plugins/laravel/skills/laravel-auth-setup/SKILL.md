---
name: laravel-auth-setup
description: Chooses and sets up login for a Laravel 12 or 13 app, covering starter kit, Fortify, hand-written controllers, Sanctum or Passport, with sessions, throttling, password reset, email verification and two-factor done right. Use when starting authentication, adding login to an existing app, deciding between session and token auth, or fixing "419 Page Expired", login loops, users logged out at random, or a reset flow that reveals which emails exist.
license: MIT
---

# Laravel auth setup

Most login bugs come from the wrong choice at the start, such as tokens in `localStorage` for an app that could use a cookie, or a hand-written login that forgets to regenerate the session. Decide the shape first, then use the tested code Laravel already ships.

## 1. Learn the facts first

- Who logs in: staff, customers, both? Do they need separate guards or just roles?
- Which clients: Blade or Livewire pages, an Inertia app, a separate SPA, mobile apps, third-party integrations?
- Same domain or not? An SPA on `app.example.com` with an API on `api.example.com` can still share a cookie. One on another domain cannot.
- What already exists: a `users` table with hashed passwords, a legacy hash format, social login, SSO?

## 2. Choose

| Situation | Use |
| --- | --- |
| New app with Blade, Livewire, React, Vue or Svelte pages | A starter kit (`laravel new`). It uses Fortify for the backend and gives you the pages |
| Existing app that needs login routes, any frontend | Fortify alone, then write the views |
| SPA on the same top-level domain | Sanctum SPA mode: session cookie, no tokens (see laravel-sanctum-api) |
| Mobile app or a script calling your API | Sanctum personal access tokens |
| Other companies' apps get access on behalf of your users, or an MCP server for AI clients | Passport (OAuth2) |
| Login handled by an identity provider | Socialite, or the WorkOS variant of the starter kits |

Write your own controllers only when the flow is unusual, such as phone and OTP login. Even then, copy the order of steps from Fortify.

Prefer the cookie session for any browser client. A token stored in `localStorage` can be read by any script that runs on the page.

## 3. Hand-written login: do not skip these steps

```php
public function store(LoginRequest $request): RedirectResponse
{
    $key = Str::lower($request->input('email')).'|'.$request->ip();

    if (RateLimiter::tooManyAttempts($key, 5)) {
        throw ValidationException::withMessages([
            'email' => __('auth.throttle', ['seconds' => RateLimiter::availableIn($key), 'minutes' => 1]),
        ]);
    }

    if (! Auth::attempt($request->only('email', 'password'), $request->boolean('remember'))) {
        RateLimiter::hit($key, 60);

        throw ValidationException::withMessages(['email' => __('auth.failed')]);
    }

    RateLimiter::clear($key);
    $request->session()->regenerate();

    return redirect()->intended(route('dashboard'));
}

public function destroy(Request $request): RedirectResponse
{
    Auth::guard('web')->logout();
    $request->session()->invalidate();
    $request->session()->regenerateToken();

    return redirect('/');
}
```

- Without `session()->regenerate()` an attacker who planted a session ID before login owns the session after it.
- Use the same error for "no such user" and "wrong password".
- Key the limiter on email and IP together. IP alone blocks an office behind one address, and email alone lets an attacker lock out any user.
- Block inactive or banned users inside the attempt, not after it: add `'active' => true` to the credentials, or a closure such as `fn ($query) => $query->whereNull('banned_at')` as an extra array item.

## 4. Password reset and verification

- Show the same success message whether or not the email exists. The default broker statuses (`passwords.user`) tell an attacker which emails are registered.
- Keep the reset token lifetime short (`auth.passwords.users.expire`, in minutes) and the `throttle` setting on.
- After a reset or a password change, call `Auth::logoutOtherDevices($password)` (needs the `AuthenticateSession` middleware on the routes) or delete the user's other sessions and tokens.
- Add `MustVerifyEmail` to the user model and the `verified` middleware to the routes that need it. Mail must be queued, or slow SMTP makes registration slow.

## 5. Two-factor and passkeys

Fortify provides TOTP two-factor with recovery codes, and recent versions also passkeys. Enable them with `Features::twoFactorAuthentication([...])` and `Features::passkeys(...)` in `config/fortify.php`. Keep the `confirm` option on, so a user who scans the QR code wrong is not locked out. Passkeys need HTTPS and the correct `relying_party_id` (the domain) in config.

Read the Fortify docs for your installed version before enabling passkeys; the feature is new and its options may change.

## 6. Fix the common errors

| Symptom | Usual cause |
| --- | --- |
| 419 Page Expired | Missing `@csrf`, session expired, `SESSION_DOMAIN` or `APP_URL` wrong, or the session cookie is `secure` on plain HTTP |
| Login works, next page is logged out | Session driver not shared between servers, `SESSION_DOMAIN` mismatch, or a cookie larger than the browser limit |
| Logged out after deploy | `APP_KEY` changed, session table or Redis prefix changed, or `SESSION_COOKIE` name changed |
| Redirect loop at login | `guest` and `auth` both on the same route, or the redirect target requires `verified` |
| Everyone logged out after a Laravel 13 upgrade | Session serialization set to `json`, or the cookie name default changed |

Behind a load balancer, configure `$middleware->trustProxies(at: [...])` in `bootstrap/app.php` or secure cookies and redirects break.

## 7. Prove it

Write feature tests for: login success, wrong password, throttling after five tries, logout invalidates the session, reset with an unknown email shows the generic message, unverified user blocked from a `verified` route, and a guest redirected from a protected page.

## Report

State the chosen approach and why, packages installed, routes added (`php artisan route:list --path=login` and similar), the throttle rules, how resets and verification behave, and the tests. Ask before changing how existing users log in, invalidating sessions, or sending mail to real users.
