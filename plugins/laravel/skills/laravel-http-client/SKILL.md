---
name: laravel-http-client
description: Builds a Laravel client class for a third-party API with the Http facade, using explicit timeouts, retries limited to safe failures, idempotency keys and Http::fake tests. Use when an API call hangs a page or job, a provider 500 was saved as data, retries created duplicates, a 404 check never runs, or tests make real HTTP calls. For limits shared across workers see api-rate-limit-client; to diagnose a failing call see api-integration-debug.
license: MIT
---

# Laravel HTTP client

Three defaults of the `Http` facade cause most integration bugs: a 4xx or 5xx response does not throw, a call can wait 30 seconds, and `retry()` repeats every failure, including a 422 and a POST that already created the record. Set all three on purpose, in one class per provider.

## 1. Learn the provider and the caller

From the provider's docs, or by asking the user:

- Base URL for live and sandbox, and how to authenticate (static token, basic auth, OAuth token that expires).
- Rate limits, and whether a 429 comes with `Retry-After`.
- Which writes accept an idempotency key. Without one, a retried POST can create a second record.
- The error body format and the success shape you will read.

Then find where the call runs. Inside a web request the user waits for every attempt; inside a queued job the job's `$timeout` must be longer than the client's worst case.

## 2. One client class per provider

```php
final class CrmClient
{
    public function __construct(private string $baseUrl, private string $token) {}

    public function createContact(string $idempotencyKey, array $data): string
    {
        $id = $this->request()
            ->withHeaders(['Idempotency-Key' => $idempotencyKey])
            ->post('/contacts', $data)
            ->throw()
            ->json('data.id');

        if (! is_string($id) || $id === '') {
            throw new UnexpectedValueException('CRM response has no data.id');
        }

        return $id;
    }

    public function findContact(string $id): ?array
    {
        $response = $this->request()->withUrlParameters(['id' => $id])->get('/contacts/{id}');

        return $response->notFound() ? null : $response->throw()->json('data');
    }

    private function request(): PendingRequest
    {
        return Http::baseUrl($this->baseUrl)
            ->withToken($this->token)
            ->acceptJson()
            ->connectTimeout(3)
            ->timeout(10)
            ->retry(3, fn (int $attempt, Throwable $e) => $this->delayMs($attempt, $e), $this->shouldRetry(...), throw: false);
    }

    private function shouldRetry(Throwable $e): bool
    {
        return $e instanceof ConnectionException
            || ($e instanceof RequestException && ($e->response->serverError() || $e->response->tooManyRequests()));
    }

    private function delayMs(int $attempt, Throwable $e): int
    {
        $retryAfter = $e instanceof RequestException ? $e->response->header('Retry-After') : '';

        return ctype_digit($retryAfter) ? min((int) $retryAfter * 1000, 10_000) : $attempt * 500 + random_int(0, 250);
    }
}
```

Bind it in a service provider with values from `config('services.crm.*')`. Never call `env()` outside config files: after `config:cache` it returns `null`.

Why each line is there:

- **Timeouts.** The defaults are 10 seconds to connect and 30 in total. Set both. The worst case is roughly tries times timeout plus the delays: here about 32 seconds, or about 50 if the provider asks for the capped 10-second wait twice. That fits a job with `$timeout = 60`, not a page load. In a web request use one attempt, or move the call to a queue.
- **Only safe retries.** A 400, 401, 403, 404 or 422 will fail the same way again and only uses up the rate limit. The `when` callback retries only connection failures, 5xx and 429.
- **Writes need an idempotency key.** A timeout after the provider saved the record looks like a failure. Retry a POST only when the provider honours a key, and derive the key from your own record (`'project-'.$project->id`) so a retried job sends the same one. With no key support, do not retry writes; look up the record by your reference before trying again. The `when` callback receives the HTTP method as a third argument (`?string $method`) if one client must treat reads and writes differently.
- **`throw: false` is deliberate.** With `retry()` and the default `throw: true`, every failed final response throws, even a single 404 the callback refused to retry, so a `notFound()` check after it never runs. With `throw: false`, handle the statuses you expect, then call `throw()`. A `ConnectionException` is thrown either way.
- **Check the shape.** `json('data.id')` returns `null` when the provider renames a field. Fail loudly instead of saving `null`.
- **Secrets in headers, not query strings.** URLs end up in access logs and error reports.

## 3. Failures at the boundary

- `ConnectionException` and `RequestException` both extend `HttpClientException`. Catch them where you can act: show a message, mark the record for retry, or let a job fail.
- Inside a job, let the exception escape so the queue's `backoff` applies. HTTP retries multiply with job tries: 3 attempts times 5 tries is 15 calls per record. See laravel-queued-jobs.
- `RequestException` messages include the start of the response body, 120 characters by default. If the provider echoes personal data, keep that limit; `RequestException::dontTruncate()` writes whole bodies to the logs.
- `Http::pool()` returns a `ConnectionException` object in place of a response when one request cannot connect. Check `instanceof Response` before reading each entry.
- `Http::globalOptions(['connect_timeout' => 3, 'timeout' => 10])` in `AppServiceProvider::boot()` sets defaults for every call, including packages that use the facade. Per-request `timeout()` still overrides it.
- Never pass a URL from user input to the client without checks; see php-curl-requests for SSRF guards.

## 4. Test with fakes

```php
beforeEach(function () {
    Http::preventStrayRequests();
    Sleep::fake();
});

it('retries a 503 and sends the same idempotency key', function () {
    Http::fake(['crm.test/api/v1/contacts' => Http::sequence()
        ->push(['error' => 'busy'], 503)
        ->push(['data' => ['id' => 'c_1']], 201)]);

    expect(app(CrmClient::class)->createContact('project-7', ['name' => 'Acme']))->toBe('c_1');

    Http::assertSentCount(2);
    Http::assertSent(fn (Request $request) => $request->method() === 'POST'
        && $request->hasHeader('Idempotency-Key', 'project-7')
        && $request['name'] === 'Acme');
    Sleep::assertSleptTimes(1);
});

it('does not retry a 422', function () {
    Http::fake(['crm.test/*' => Http::response(['error' => 'invalid'], 422)]);

    expect(fn () => app(CrmClient::class)->createContact('k', []))->toThrow(RequestException::class);
    Http::assertSentCount(1);
});
```

Cover at least: success, a retried 5xx, a 429 with `Retry-After` (`Sleep::assertSequence([Sleep::usleep(2_000_000)])`), a 4xx that is not retried, `Http::failedConnection()`, and a response with the expected field missing.

- `Http::preventStrayRequests()` belongs in the base `TestCase::setUp()` so no test reaches a real API.
- `Sleep::fake()` stops retry delays from slowing the suite. The client sleeps through `Illuminate\Support\Sleep`.
- A sequence that runs out throws `OutOfBoundsException: A request was made, but the response sequence is empty`. That makes an extra retry visible.
- The first stub that matches a URL wins, and calling `Http::fake()` again does not replace it. A stub in a shared `beforeEach` beats a test's own stub for the same URL, so register stubs in the test that needs them.
- Build fake bodies from real sandbox responses saved as JSON fixtures, so field names match the provider. To catch the provider changing shape, see api-contract-tests.

## 5. Check against the sandbox

Run one call per method with sandbox credentials, for example with `php artisan tinker`, and compare the real body with the fixtures.

## Report

Give the client's methods, timeouts, which statuses are retried and how often, the idempotency key used for each write, the worst-case duration against the caller's limit, and the tests. Ask the user before any call with live credentials that creates, charges, sends or deletes something at the provider.
