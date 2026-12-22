---
name: laravel-error-handling
description: Sets up exception reporting and rendering in Laravel 12 and 13 through bootstrap/app.php, custom exceptions, JSON errors for APIs and error pages that never leak internals. Use when an API returns HTML errors, a 404 response names a model class, render callbacks never fire, users see a stack trace or raw database message, the error tracker is flooded with expected errors, or custom 500 pages themselves crash. For log format and channels use laravel-logging.
license: MIT
---

# Laravel error handling

Two jobs are mixed up here: reporting (telling developers) and rendering (telling users). Most bugs come from treating them as one: expected user errors flood the tracker, and real faults show users details they should never see.

## 1. Inspect the current setup

Read `withExceptions()` in `bootstrap/app.php`, the `app/Exceptions` folder, `resources/views/errors`, and every `try`/`catch` in controllers. Check `APP_DEBUG` on each server; with `true` in production, every error page shows code, queries and environment values.

## 2. Classify exceptions

| Kind | Report? | Render as |
| --- | --- | --- |
| Validation, authorization, not found | No (Laravel ignores them) | 422, 403, 404 |
| Expected business refusal (stock gone, invalid transition) | No: implement `ShouldntReport` | 409 or 422 with a safe message |
| Outside service down | Yes, throttled | 503 or a friendly retry message |
| Bug | Yes | 500 with no details |

Make one base class per kind of business refusal with a message written for users. Never show `$e->getMessage()` from a database or library exception to users.

## 3. JSON for APIs

The Laravel 13 skeleton renders JSON for `api/*` and for requests that expect JSON. A Laravel 12 app needs this in `bootstrap/app.php`:

```php
->withExceptions(function (Exceptions $exceptions): void {
    $exceptions->shouldRenderJsonWhen(
        fn (Request $request) => $request->is('api/*') || $request->expectsJson(),
    );
})
```

Then fix what the default JSON leaks even with debug off:

- A missing model renders `No query results for model [App\Models\Invoice] 9182`, which reveals class names and confirms ids.
- `abort(500, 'Could not reach billing at 10.0.3.7')` sends that message to the client. Only `abort()` messages meant for users belong there.

```php
$exceptions->render(function (NotFoundHttpException $e, Request $request) {
    if ($request->is('api/*')) {
        return response()->json(['message' => 'Not found.'], 404);
    }
});
```

Type the closure as `NotFoundHttpException`, not `ModelNotFoundException`. Laravel converts the model exception before calling render callbacks, so a callback for the model class never runs. The original is in `$e->getPrevious()`.

Agree on one error shape for the API (message, code, errors) and keep validation's `errors` object as it is, because clients already parse it.

## 4. Custom exceptions

```php
class OutOfStock extends RuntimeException implements ShouldntReport
{
    public function __construct(public readonly string $sku)
    {
        parent::__construct("{$sku} is out of stock.");
    }

    public function render(Request $request): Response|false
    {
        return $request->expectsJson()
            ? response()->json(['message' => $this->getMessage(), 'code' => 'out_of_stock'], 409)
            : false;
    }
}
```

Returning `false` from `render()` hands the exception back to the default handler, which renders a non-HTTP exception as a 500 page. For HTML, catch it in the controller and redirect with `back()->withErrors([...])`, or return a response here too.

Add `context()` to exceptions so reports carry ids, never personal data or secrets.

## 5. Reporting without noise

- `$exceptions->dontReport([...])` or `ShouldntReport` for expected errors.
- `$exceptions->throttle(fn (Throwable $e) => ...)` with `Limit::perMinute(...)` or `Lottery::odds(...)` to stop a dead outside service from flooding the tracker.
- `$exceptions->dontReportDuplicates()` when the same exception object is reported from several places.
- `$exceptions->context(fn () => [...])` for global context such as tenant id.
- `report($e)` inside a `catch` that recovers, so the failure is still seen. An empty `catch` hides bugs for months.

## 6. Error pages

- Put views in `resources/views/errors/{status}.blade.php`, plus `4xx` and `5xx` fallbacks. Publish the defaults with `php artisan vendor:publish --tag=laravel-errors`. The fallbacks do not cover 401, 402, 403, 404, 419, 429, 500 and 503, which have their own built-in pages.
- A 500 or 503 page must not use the database, session, auth, translations from the database or the main layout with menus. When the database is down, those throw again and the user gets a blank page. Keep it static.
- Write a helpful 419 page ("the page expired, please go back and try again"), since it appears after long idle forms.
- Show a reference users can quote, such as a request id from context, not exception text.

## 7. Prove it

With `APP_DEBUG=false`, request a missing record, a forbidden record, invalid input, a business refusal and a forced exception, both as HTML and with `Accept: application/json`. Assert status codes and that no body contains a class name, file path, SQL or host. Then stop the database locally and load the 500 page.

## Report

Give the error classes and their status codes, the API error shape, what is reported and what is suppressed, the pages added, and the test results. Changing `APP_DEBUG` or exception settings on a live server needs the user's approval.
