---
name: api-error-format
description: Gives an API one error format, based on RFC 9457 problem details (application/problem+json), that clients can act on in code. Use when endpoints return errors in different shapes, when clients parse error message text, when validation errors need field names, when a 500 leaks a stack trace or SQL, when an API returns an HTML error page instead of JSON, or when replacing the older RFC 7807 format.
license: MIT
---

# API error format

A client needs three things from an error: a stable code to branch on, a text it may show, and an ID support can search for. Most APIs give a sentence, and then clients match on the sentence.

## 1. Find every source of errors

Collect real samples first. Errors come from more places than the controllers:

- validation, authentication, authorization and "not found" handling in the framework
- unknown routes, wrong method, body too large, too many requests
- the web server, load balancer or CDN (their 413, 502, 503 and 504 are HTML by default)
- upstream services whose errors are passed through
- uncaught exceptions and database errors

Check who already depends on the current shape. Changing an error body is a breaking change for a public API.

## 2. The format

```http
HTTP/1.1 422 Unprocessable Content
Content-Type: application/problem+json
Cache-Control: no-store

{
  "type": "https://api.example.com/problems/validation-failed",
  "title": "The request has invalid fields.",
  "status": 422,
  "detail": "2 fields need to be corrected.",
  "instance": "https://api.example.com/errors/01JD8Z7K",
  "request_id": "01JD8Z7K",
  "errors": [
    { "pointer": "#/items/0/quantity", "code": "min", "detail": "Quantity must be at least 1." },
    { "pointer": "#/email", "code": "invalid", "detail": "Enter a valid email address." }
  ]
}
```

What the RFC says, and what people get wrong:

- **`type` is the identifier.** A URI that never changes. Clients compare it as a string and should not fetch it automatically. If it is missing, it means `about:blank`, which says "nothing more than the status code"; the title should then be the standard phrase for that status.
- **`title` belongs to the type.** It stays the same for every occurrence, apart from translation. The part that varies goes in `detail`.
- **`detail` is for people.** Clients must not parse it. If code needs a number from it, add the number as its own member.
- **`status` must equal the real HTTP status.** It is a copy for logs. If a proxy changes the status, the two can differ, and client code should use the real one.
- **`instance`** identifies this occurrence. Prefer an absolute URI. A relative one is resolved against the request URL and can end up meaning something else.
- **Extra members** are allowed, and clients must ignore the ones they do not know. Keep names to letters, digits and underscores, starting with a letter, three characters or more.
- **`errors`** is not a standard member. It is an extension that the RFC uses as an example, so document its shape yourself. `pointer` is a JSON Pointer into the body; use a separate member such as `parameter` for query and header errors.
- **Several different problems at once:** return the most important one. Do not invent a mixed list. Several failures of the same type, like validation, belong together.

## 3. Choose the types

Keep the list short: one type for each thing a client would handle differently. Test each candidate with "what would the client do?"

| Type | Status | Client action |
| --- | --- | --- |
| `validation-failed` | 422 | Mark the fields |
| `insufficient-stock` | 409 | Refresh the cart, show `available` |
| `token-expired` | 401 | Refresh once, then log in again |
| `rate-limited` | 429 | Wait for `Retry-After` |
| `upstream-unavailable` | 503 | Retry later |

For everything else, `about:blank` with the right status is enough. Put the list in one file that the code and the docs share.

## 4. One place that builds it

Throw typed exceptions in the code, and convert them in the framework's central exception handler. No controller should build an error array by hand.

```php
function problem(int $status, string $type, string $title, ?string $detail = null, array $extra = []): never
{
    $body = array_filter([
        'type' => $type === 'about:blank' ? $type : 'https://api.example.com/problems/'.$type,
        'title' => $title,
        'status' => $status,
        'detail' => $detail,
    ], static fn ($value) => $value !== null) + $extra;

    http_response_code($status);
    header('Content-Type: application/problem+json');
    header('Cache-Control: no-store');
    echo json_encode($body, JSON_UNESCAPED_SLASHES | JSON_INVALID_UTF8_SUBSTITUTE | JSON_THROW_ON_ERROR);
    exit;
}
```

- `JSON_INVALID_UTF8_SUBSTITUTE` matters. Without it, one bad byte in user input makes the error handler itself fail.
- The `+` operator keeps the standard members if `$extra` has the same key.
- **Unexpected exceptions:** log the full exception with the request ID. Send only a generic title and that ID. No class names, file paths, SQL, or messages passed on from another service.
- **Login and password reset:** the same type, text and timing whether or not the account exists. An "email already taken" error on a public form tells a stranger the same thing.
- **CORS:** error responses need the same CORS headers as successful ones. Otherwise the browser hides the body, and the developer sees only a "CORS error".
- **Web server and CDN errors:** configure a JSON body for `/api` paths, or document that clients must check `Content-Type` before parsing.

In Laravel, requests without `Accept: application/json` can get an HTML page or a redirect to the login route. Use `shouldRenderJsonWhen` in `bootstrap/app.php` for `api/*`.

## 5. The client side

```js
async function readProblem(response) {
  const type = response.headers.get('content-type') ?? '';
  if (/^application\/(problem\+)?json\b/i.test(type)) {
    const body = await response.json().catch(() => null);
    if (body && typeof body === 'object') return { type: 'about:blank', ...body, status: response.status };
  }
  return { type: 'about:blank', title: response.statusText || 'Request failed', status: response.status };
}
```

It works for problem details, for plain JSON errors and for an HTML 502.

## 6. Prove it

Trigger each of these and check status, `Content-Type` and body: malformed JSON, missing field, no token, someone else's record, unknown route, wrong method, oversized body, rate limit, and a forced exception with debug mode off. Turn the list into tests. Also search the 500 response for a file path, `SQLSTATE` and a stack trace.

## Report

Show the before and after for each source, the list of types with their client action, and which clients must change. If the API is public, give a transition plan, for example sending the old members beside the new ones for a period, and get the user's approval before removing the old shape.
