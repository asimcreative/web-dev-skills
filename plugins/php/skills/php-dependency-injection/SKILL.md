---
name: php-dependency-injection
description: Restructures framework-free PHP so classes receive what they need through the constructor, and adds one composition root or a small PSR-11 container. Use when classes call new, static helpers, singletons or globals inside methods, when code cannot be tested without a real database or mail server, when the user asks for a DI container without Laravel or Symfony, or when an autowired class fails with "cannot autowire" or a circular dependency.
license: MIT
---

# PHP dependency injection

The aim is that you can see what a class needs by reading its constructor, and replace it in a test. A container is optional. Adding one while classes still reach out to globals gives you the cost and none of the benefit.

## 1. Find hidden dependencies

```bash
grep -rnE '::getInstance\(|\bglobal \$|new (PDO|mysqli|DateTime|DateTimeImmutable|Client|Mailer)\b|\b(time|date|rand|random_int|file_get_contents|curl_init|mail|getenv)\(' --include='*.php' src
```

Judge each hit:

| Found inside a method | Action |
| --- | --- |
| Database, HTTP, mail, cache, file storage | Inject |
| Current time | Inject a clock (`Psr\Clock\ClockInterface`) where rules depend on time |
| Random codes that a test must know | Inject a small generator |
| Config through `getenv()` or a global array | Inject the single value: `int $maxAttempts`, not the whole config |
| Value objects, exceptions, collections | Leave `new`; they are data |
| Pure static functions | Leave them |

## 2. Move the dependency out in small steps

For a class with many callers, change it without touching all of them at once:

1. Add an optional last constructor parameter that falls back to the old way.
2. Pass it explicitly in callers, one by one, and in tests.
3. Remove the fallback when no caller relies on it.

```php
final class InvoiceSender
{
    private Mailer $mailer;

    public function __construct(?Mailer $mailer = null)
    {
        $this->mailer = $mailer ?? Mailer::getInstance();
    }
}
```

Do not leave step 1 as the final state. A hidden default is the same problem in a new place.

## 3. Interfaces only where they pay

Create one when there are two implementations now, when it marks the border to an outside system, or when the real one is slow or costs money. A `UserService` with one `UserServiceInterface` beside it adds a file and no freedom.

Name the interface after what your code needs and keep it small. `PaymentGateway::charge(Money $amount, string $reference)` belongs to you. An interface that copies the vendor's 40 methods does not protect you from the vendor.

## 4. One composition root

Build the object graph in one file, close to the entry point:

```php
<?php
// config/services.php
use App\Billing\InvoiceRepository;
use App\Billing\InvoiceSender;
use App\Mail\SmtpMailer;

return static function (array $config): InvoiceSender {
    $pdo = new PDO($config['dsn'], $config['db_user'], $config['db_password']);

    return new InvoiceSender(
        new InvoiceRepository($pdo),
        new SmtpMailer($config['smtp_host'], (int) $config['smtp_port']),
    );
};
```

For a small app or a few scripts this is enough. Errors show in the editor, and there is nothing to learn.

## 5. A small container when wiring repeats

When many entry points need different parts of the graph, use closures that build each service once:

```php
use Psr\Container\ContainerInterface;
use Psr\Container\NotFoundExceptionInterface;

final class ServiceNotFound extends RuntimeException implements NotFoundExceptionInterface {}

final class Container implements ContainerInterface
{
    /** @var array<string, mixed> */
    private array $services = [];

    /** @var array<string, true> */
    private array $building = [];

    /** @param array<string, Closure(self): mixed> $factories */
    public function __construct(private readonly array $factories) {}

    public function get(string $id): mixed
    {
        if (array_key_exists($id, $this->services)) {
            return $this->services[$id];
        }
        if (!$this->has($id)) {
            throw new ServiceNotFound("No service '$id'.");
        }
        if (isset($this->building[$id])) {
            throw new LogicException('Circular dependency: ' . implode(' > ', array_keys($this->building)) . " > $id");
        }
        $this->building[$id] = true;
        try {
            return $this->services[$id] = $this->factories[$id]($this);
        } finally {
            unset($this->building[$id]);
        }
    }

    public function has(string $id): bool
    {
        return isset($this->factories[$id]);
    }
}
```

Install `psr/container` for the interfaces. When you want autowiring, compiled containers or scopes, take a maintained package such as PHP-DI or Symfony DependencyInjection instead of growing this one.

## 6. Traps

- **Passing the container around.** `new Report($container)` hides everything again. Only the router or front controller may call `get()`.
- **Shared state.** A container returns the same object each time. In a queue worker or a long-lived server, a service that stores the current user leaks it to the next job. Keep services stateless and pass the user as an argument.
- **Slow wiring.** Connecting to the database in a factory is fine; connecting because an unrelated service was built is not. Create such objects lazily.
- **Autowiring scalars.** A container cannot guess `string $apiKey` or `int $timeout`. Define those services explicitly.
- **Circular dependency.** Do not break it with a setter. Two classes that need each other usually hide a third job; move that part into its own class.
- **Seven or more constructor parameters.** The class does several things. Split it; do not hide the count in a parameter bag.
- **Constructors that work.** A constructor stores what it gets. No queries and no HTTP, or every test pays for them.

## 7. Prove it

Write one test for a class that could not be tested before, using a hand-written fake and no network or database. Then resolve every registered service once in CI, which catches wrong wiring before a visitor does:

```php
foreach (array_keys($factories) as $id) {
    $container->get($id);
}
```

## Report

Name the hidden dependencies found, classes changed, callers updated, remaining uses of globals or singletons and why they stay, whether a container was added or avoided, and the new tests.
