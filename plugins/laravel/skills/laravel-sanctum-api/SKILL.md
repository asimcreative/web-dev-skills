---
name: laravel-sanctum-api
description: Sets up Laravel Sanctum for SPA cookie authentication or personal access tokens, with abilities, expiry, revocation and the CORS and session settings that make it work. Use when a SPA gets 401 or 419 from the API, "CSRF token mismatch" on /login, tokens never expire, mobile or third-party clients need tokens, or tokenCan() and abilities middleware behave unexpectedly. For picking the overall login approach, see laravel-auth-setup.
license: MIT
---

# Laravel Sanctum API

Sanctum has two separate modes that share one guard, and most bugs come from mixing them: a browser SPA juggling tokens it does not need, or a first-party SPA that never reaches the cookie path because one setting is off.

## 1. Pick the mode per client

| Client | Mode |
| --- | --- |
| SPA served from the same top-level domain as the API | Session cookie (stateful). No tokens |
| Mobile app, CLI, server-to-server, customer integrations | Personal access token in `Authorization: Bearer` |
| SPA on an unrelated domain | Tokens, or move it under your domain. Cookies will not be sent cross-site |

Install with `php artisan install:api`. It adds `routes/api.php`, Sanctum and its migration. Add the `HasApiTokens` trait to the user model.

## 2. SPA cookie mode

In `bootstrap/app.php`:

```php
->withMiddleware(function (Middleware $middleware): void {
    $middleware->statefulApi();
})
```

Settings that must agree:

- `SANCTUM_STATEFUL_DOMAINS`: the SPA's host, with port in development (`localhost:5173,app.example.com`). Sanctum decides "stateful" from the `Referer` or `Origin` header matching this list.
- `SESSION_DOMAIN=.example.com` when the SPA and API are on different subdomains.
- `config/cors.php`: `supports_credentials => true`, the SPA origin in `allowed_origins` (not `*`), and `sanctum/csrf-cookie` in `paths`.
- The client sends credentials and the XSRF header. With `fetch`, use `credentials: 'include'`. With Axios set `withCredentials` and `withXSRFToken`.
- First call `GET /sanctum/csrf-cookie`, then `POST /login` (a normal session login route), then call `/api/...` routes protected by `auth:sanctum`.

| Symptom | Check |
| --- | --- |
| 419 on login | The csrf-cookie call was skipped, the XSRF header is missing, or the domain or port is not in the stateful list |
| Login works, `/api/user` returns 401 | Origin not in `SANCTUM_STATEFUL_DOMAINS`, so Sanctum looked for a token instead of the session |
| Works locally, fails on staging | `SESSION_DOMAIN`, HTTPS-only cookies on HTTP, or a proxy dropping the `Referer` |

## 3. Token mode

Issue tokens from an endpoint that checks the password and throttles:

```php
Route::post('/tokens', function (Request $request) {
    $data = $request->validate([
        'email' => ['required', 'email'],
        'password' => ['required', 'string'],
        'device_name' => ['required', 'string', 'max:100'],
    ]);

    $user = User::where('email', $data['email'])->first();

    if (! $user || ! Hash::check($data['password'], $user->password)) {
        throw ValidationException::withMessages(['email' => __('auth.failed')]);
    }

    $token = $user->createToken($data['device_name'], ['orders:read'], now()->addDays(30));

    return response()->json(['token' => $token->plainTextToken], 201);
})->middleware('throttle:6,1');
```

Facts that matter:

- The database stores a SHA-256 hash. The plain token is shown once; it cannot be recovered later.
- Tokens never expire by default (`expiration` is `null`). Set `expires_at` per token or `sanctum.expiration` in minutes, and schedule `sanctum:prune-expired --hours=24`.
- Set `SANCTUM_TOKEN_PREFIX` (for example `myapp_`) so secret scanners can detect leaked tokens.
- Revoke on logout with `$request->user()->currentAccessToken()->delete()`, and revoke all with `$user->tokens()->delete()` after a password change.
- `last_used_at` is updated on every request, which is one write per API call. Keep it in mind on busy APIs.

## 4. Abilities

```php
$middleware->alias([
    'abilities' => \Laravel\Sanctum\Http\Middleware\CheckAbilities::class,
    'ability' => \Laravel\Sanctum\Http\Middleware\CheckForAnyAbility::class,
]);

Route::get('/orders', OrderIndex::class)->middleware(['auth:sanctum', 'abilities:orders:read']);
```

- Abilities limit the token, not the user. Still authorize with policies, since a token with `orders:write` must not edit another customer's order.
- A request authenticated by the session cookie has a transient token where `tokenCan()` always returns `true`. That is intended for first-party SPAs, so do not use abilities as the only guard on routes the SPA can call.
- The default ability list is `['*']`. Always pass an explicit list when creating tokens for third parties.

## 5. Prove it

```php
public function test_token_without_ability_is_rejected(): void
{
    Sanctum::actingAs(User::factory()->create(), ['orders:read']);

    $this->postJson('/api/orders', [])->assertForbidden();
}
```

Also test: an expired token returns 401, a revoked token returns 401, the token endpoint throttles, and one user's token cannot read another user's records. For SPA mode, test the full flow once in the browser or with a client that keeps cookies, because `actingAs` skips the cookie path.

## Report

State the mode per client, the environment values (`SANCTUM_STATEFUL_DOMAINS`, `SESSION_DOMAIN`, CORS origins), token expiry and pruning, the abilities list and where it is enforced, and the tests. Ask before revoking existing tokens in production, since it logs out real users and integrations.
