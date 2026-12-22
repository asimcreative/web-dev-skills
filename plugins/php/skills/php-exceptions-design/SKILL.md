---
name: php-exceptions-design
description: Designs exception types and decides where to throw, wrap, catch and log in a PHP codebase. Use when code returns false or error arrays, swallows errors in empty catch blocks, logs the same error five times, shows raw database messages to visitors, uses catch (Exception) and misses a TypeError, or when the user asks for custom exceptions or an error handling strategy. For finding the cause of one live error use php-error-debugging.
license: MIT
---

# PHP exceptions design

Most PHP projects have too many `catch` blocks, not too few. The goal is few places that catch, each with a real decision, and one place that logs.

## 1. Survey first

```bash
grep -rnE 'catch ?\(' --include='*.php' src | wc -l
grep -rnE -A2 'catch ?\(\\?(Exception|Throwable)' --include='*.php' src
grep -rnE 'return false;|@[a-z_]+\(' --include='*.php' src
```

For each `catch`, ask what it decides. "Log and throw again", "log and return null" and "nothing" are the ones to remove.

## 2. Throw or return?

| Situation | Do |
| --- | --- |
| Normal outcome the caller always handles (not found in a search, coupon expired) | Return `null`, an enum or a result object |
| Caller asked for something that must exist | Throw: `getOrder()` throws, `findOrder()` returns null |
| Form input is wrong | Return a list of messages; an exception carries only the first |
| Broken rule in the code (negative quantity reached the domain) | Throw a `LogicException` or `InvalidArgumentException` |
| Outside system failed | Throw a `RuntimeException` of your own type |

Name the pairs the same way across the project, so `get` and `find` always mean this.

## 3. A small set of types

Create a type only when some code will catch it separately or the error page differs. One marker interface per module lets callers catch the whole group:

```php
interface PaymentException extends Throwable {}

final class CardDeclined extends RuntimeException implements PaymentException
{
    public function __construct(
        public readonly string $orderId,
        public readonly string $reason,
        ?Throwable $previous = null,
    ) {
        parent::__construct("Card declined for order $orderId: $reason", 0, $previous);
    }
}

final class GatewayUnavailable extends RuntimeException implements PaymentException {}
```

- Split by what the caller can do: ask for another card, retry later, or call support. Not by where it happened.
- Carry data in properties. Code that parses the message breaks on the next wording change.
- `$code` must be an int. `PDOException::getCode()` can be a string such as `'23000'`, and passing that on throws a `TypeError`.
- Put ids in the message, never passwords, tokens or card numbers. Mark such parameters with `#[\SensitiveParameter]` so stack traces hide them.

## 4. Wrap at borders

When an outside library fails, translate once and keep the original:

```php
try {
    $response = $this->http->post('/charges', $payload);
} catch (HttpTimeout $e) {
    throw new GatewayUnavailable('No answer from the gateway.', previous: $e);
}
```

- Without `previous` the real cause is gone from the log.
- Wrap only the lines that can fail that way. A `try` around 40 lines turns your own typo into "gateway unavailable".
- Do not wrap at every layer. Once per border is enough.
- A timeout on a payment does not mean failed. The type must say "unknown", so the caller checks the status instead of charging again.

## 5. Catch in few places

Catch only where you can recover, translate, clean up, or finish the request.

- **`Exception` does not include `TypeError`, `ValueError` or `DivisionByZeroError`.** Those are `Error`. Use `Throwable` at the outer edge and for rollbacks, and a specific type everywhere else.
- Cleanup belongs in `finally`. Do not `return` there: it discards the exception, and PHP 8.6 deprecates it.
- In a loop over jobs or rows, catch per item, record the failure and go on, but stop when every item fails for the same reason, such as a lost database.
- Order matters: the first matching `catch` wins, so put specific types first.

## 6. One edge handler

Everything not handled ends in one place per entry point (web, CLI, worker):

```php
set_error_handler(static function (int $level, string $message, string $file, int $line): bool {
    if (!(error_reporting() & $level)) {
        return false;
    }
    if (in_array($level, [E_DEPRECATED, E_USER_DEPRECATED], true)) {
        error_log("Deprecated: $message in $file:$line");

        return true;
    }
    throw new ErrorException($message, 0, $level, $file, $line);
});

set_exception_handler(static function (Throwable $e): void {
    $id = bin2hex(random_bytes(6));
    error_log("[$id] $e");
    if (!headers_sent()) {
        http_response_code(500);
        header('Content-Type: text/plain; charset=utf-8');
    }
    echo "Something went wrong. Reference: $id";
});
```

- `(string) $e` includes the class, message, trace and all previous exceptions.
- The reference number lets support find the log line without showing details to the visitor.
- Turning warnings into exceptions is right for new code. In a legacy project it turns harmless notices into dead pages, so log first, clean up, then throw.
- Fatal errors such as memory exhaustion skip these handlers. Read `error_get_last()` in a shutdown function if you must record them.
- With an exception handler set, PHP exits with code **0** after an uncaught exception, so cron and CI see success. In CLI scripts end the handler with `exit(1)`.

## 7. Change old code safely

Turning `return false` into an exception breaks callers that check for it. Add a new method that throws, let the old one call it and return `false`, move the callers, then delete the old one.

Test the failure paths: the right type is thrown, `getPrevious()` holds the cause, nothing was written, and the visitor sees no internals.

## Report

Show the exception types with who catches each, the catch blocks removed and why, functions that changed from returning false to throwing with their callers, and errors that used to be hidden and will now appear in the log.
