---
name: laravel-rate-limiting
description: Designs and fixes rate limits in Laravel for login, OTP, password reset, public APIs, exports and other expensive actions, using named limiters, sensible keys and a shared cache store. Use when users get 429 Too Many Requests on pages they barely used, limits never trigger, everyone behind one office network is blocked together, brute force or SMS abuse is happening, or limits stop working across several servers. For calling outside APIs politely use api-rate-limit-client.
license: MIT
---

# Laravel rate limiting

A limit is only as good as its key and its store. Most broken limits count the wrong thing (everyone shares one IP), count in the wrong place (a per-server store), or share one counter between unrelated routes.

## 1. List what needs a limit

For each action write: who calls it (guest, user, API client), what abuse looks like, and what a normal heavy user does. Typical set:

| Action | Key | Example limit |
| --- | --- | --- |
| Login | email plus IP, and IP alone | 5 per minute per pair, 50 per minute per IP |
| OTP or SMS send | phone number, and user or IP | 3 per 10 minutes, a daily cap |
| Password reset | email, and IP | 3 per hour |
| Public API | API key or user id | Agreed per plan |
| Export, PDF, report | user id | A few per hour |
| Search, contact form | IP | Generous, to stop scripts only |

Numbers are business decisions. Propose them, then confirm with the user.

## 2. Name every limiter

```php
RateLimiter::for('login', function (Request $request) {
    $email = Str::lower((string) $request->input('email'));

    return [
        Limit::perMinute(5)->by('pair:'.$email.'|'.$request->ip()),
        Limit::perMinute(50)->by('ip:'.$request->ip()),
    ];
});

RateLimiter::for('exports', fn (Request $request) => Limit::perHour(5)
    ->by('user:'.$request->user()->id)
    ->response(fn (Request $request, array $headers) => response()->json(
        ['message' => 'Export limit reached. Try again later.'], 429, $headers,
    )));
```

Apply with `->middleware('throttle:login')`.

- **Avoid the plain `throttle:60,1` form on several routes.** Its key is only the user id, or domain and IP for guests, so every route using it shares one counter. Using one page burns the budget of another.
- **Prefix each `by()` key** when a limiter returns several limits, or two limits with the same key share a counter.
- **Lowercase and trim emails** in keys, or `A@x.com` and `a@x.com` get separate budgets.
- `Limit::none()` for trusted roles, decided inside the closure.

## 3. The IP must be real

Behind a load balancer, CDN or Cloudflare, `$request->ip()` is the proxy's address unless trusted proxies are set in `bootstrap/app.php`:

```php
$middleware->trustProxies(at: ['10.0.0.0/8']);
```

Without it, all users share one key and are blocked together. With `at: '*'` on a server reachable directly, attackers can send any `X-Forwarded-For` and get a fresh budget each time. Trust only your proxy ranges. Many users behind one office or mobile network NAT also share an IP, so prefer user or account keys after login.

## 4. The store must be shared

Limits live in the cache store (`config('cache.limiter')` or the default store). The `array` store forgets everything per request, and `file` counts per server. With more than one server use Redis, Memcached or the database store. With Redis you can switch the middleware with `$middleware->throttleWithRedis()`.

## 5. Limits inside code

For actions that are not one route, such as sending an OTP from several places:

```php
$key = 'otp:'.$phone;

if (RateLimiter::tooManyAttempts($key, 3)) {
    throw ValidationException::withMessages([
        'phone' => __('Please wait :seconds seconds.', ['seconds' => RateLimiter::availableIn($key)]),
    ]);
}

RateLimiter::increment($key, decaySeconds: 600);
```

When many requests arrive at once, check the value that `increment()` returns instead of calling `tooManyAttempts()` first; on Redis, Memcached and the database store the increment is atomic. Clear a login key after success with `RateLimiter::clear($key)`.

To count only some responses, such as failed lookups that suggest enumeration, use `->after(fn (Response $response) => $response->status() === 404)` on the limit.

For queued jobs that call limited outside services, use the `RateLimited` job middleware instead of sleeping in the job.

## 6. Tell the client

The middleware returns 429 with `Retry-After` and `X-RateLimit-*` headers. Make sure the frontend shows a clear message and waits, and that API docs state the limits. Do not reveal through different messages whether an email exists.

## 7. Prove it

Feature tests: the sixth login attempt in a minute gets 429, a different email from the same IP still works until the IP limit, two routes with different limiters do not share counts, and a success clears the counter. Use `$this->travel(61)->seconds()` to test the reset. In staging, check that two requests from different machines show different IPs in logs.

## Report

List each limiter with key, numbers and routes, the cache store, trusted proxy ranges, the client message, and the tests. Lowering limits on a live API affects paying clients: get the user's approval and announce it first.
