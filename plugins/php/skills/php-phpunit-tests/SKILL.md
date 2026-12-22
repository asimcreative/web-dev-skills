---
name: php-phpunit-tests
description: Writes PHPUnit unit tests that catch real bugs in plain PHP, with data providers and the right kind of test double, and sets up a strict phpunit.xml. Use when the user asks for unit tests, wants to upgrade PHPUnit, sees "No tests executed", tests that silently stopped running, "No expectations were configured for the mock object", "This test did not perform any assertions", or tests that break on every refactor. For Laravel HTTP tests use laravel-pest-feature-tests.
license: MIT
---

# PHP PHPUnit tests

Two kinds of tests are worse than none: those that repeat the code in mocks and pass whatever happens, and those that silently no longer run. Check for both before adding more.

## 1. Pick the version

| PHPUnit | Needs | Bug fixes until |
| --- | --- | --- |
| 13 | PHP 8.4+ | Feb 2028 |
| 12 | PHP 8.3+ | Feb 2027 |
| 11 | PHP 8.2+ | Ended; only kept working on new PHP |

On upgrades, these change results without a clear error:

- **PHPUnit 12 ignores annotations in doc comments.** `/** @test */`, `@dataProvider` and `@group` do nothing. A method marked only with `@test` is skipped without a word. Convert to `#[Test]`, `#[DataProvider('cases')]`, `#[Group('slow')]`, and compare `--list-tests` before and after.
- Data provider methods must be `public static`.
- PHPUnit 12 removed `getMockForAbstractClass()`, `getMockForTrait()` and `addMethods()`.
- PHPUnit 13 removed `assertContainsOnly()` and deprecates `any()`. It adds `withParameterSetsInOrder()`, which fills the gap left by the old `withConsecutive()`.

## 2. Make the runner strict

```xml
<?xml version="1.0" encoding="UTF-8"?>
<phpunit xmlns:xsi="http://www.w3.org/2001/XMLSchema-instance"
         xsi:noNamespaceSchemaLocation="vendor/phpunit/phpunit/phpunit.xsd"
         bootstrap="vendor/autoload.php"
         cacheDirectory=".phpunit.cache"
         executionOrder="random"
         failOnWarning="true"
         failOnRisky="true"
         failOnNotice="true"
         failOnDeprecation="true"
         beStrictAboutOutputDuringTests="true">
    <testsuites>
        <testsuite name="unit">
            <directory>tests/Unit</directory>
        </testsuite>
    </testsuites>
    <source>
        <include>
            <directory>src</directory>
        </include>
    </source>
</phpunit>
```

Random order finds tests that depend on each other. When one fails, the output shows the seed; repeat with `--random-order-seed` (renamed `--random-seed` in 13.5). Run with `--display-all-issues` to see the details behind notices and deprecations.

## 3. Decide what to test

Start where a mistake costs money or cannot be seen: calculations, permissions, state changes, parsing of outside data. For each rule list the cases before writing:

- the normal case
- each side of every limit (0, 1, exactly the limit, one over)
- empty, null and duplicate input
- what must **not** happen: no charge, no mail, state unchanged
- every bug that was ever reported here

Skip getters, framework behavior and private methods. A private method that needs its own test wants to be a class. If the code cannot be built without a database or the clock, change its constructor first (see php-dependency-injection).

## 4. Write them

```php
use PHPUnit\Framework\Attributes\DataProvider;
use PHPUnit\Framework\TestCase;

final class ShippingFeeTest extends TestCase
{
    #[DataProvider('feesByWeight')]
    public function testFeeDependsOnWeight(int $grams, int $expectedFee): void
    {
        self::assertSame($expectedFee, (new ShippingFee())->forWeight($grams));
    }

    /** @return iterable<string, array{int, int}> */
    public static function feesByWeight(): iterable
    {
        yield 'just under one kilo' => [999, 20000];
        yield 'exactly one kilo' => [1000, 20000];
        yield 'one gram over' => [1001, 30000];
    }

    public function testRejectsNegativeWeight(): void
    {
        $this->expectException(InvalidArgumentException::class);

        (new ShippingFee())->forWeight(-1);
    }
}
```

- Name the behavior, not the method. The name should explain the failure to someone who never saw the code.
- Use string keys in providers, so the report says which case failed. Do not mix unrelated rules in one provider.
- Write expected values as literals. Computing them with the same formula as the code proves nothing.
- Use `assertSame()`. `assertEquals()` accepts `"1"` for `1` and `null` for `''`. For floats use `assertEqualsWithDelta()`.
- Put `expectException()` directly before the call that should throw. Placed earlier, a mistake in the setup can satisfy it. Nothing after the throwing line runs, so check side effects with a `try`/`catch` instead.

## 5. Choose the test double

| Need | Use |
| --- | --- |
| Collaborator returns a value | `self::createStub()` |
| The call itself is the result (mail sent, event published) | `$this->createMock()` with `expects()` |
| Used in many tests, or has state (repository, clock) | A small hand-written fake class |
| Value object or pure class | The real one |

```php
$mailer = $this->createMock(Mailer::class);
$mailer->expects($this->once())
    ->method('send')
    ->with('buyer@example.com', self::stringContains('INV-0001'));
```

- PHPUnit 12.5 and later prints a notice for a mock without expectations. Turn it into a stub; do not silence it.
- Do not mock what you do not own. Wrap the vendor client in your own small interface, stub that, and cover the wrapper with one integration test.
- Do not mock `PDO`. Test queries against a real database of the same type as production, inside a transaction. SQLite accepts SQL and loose types that MySQL refuses.
- More than three doubles in a test means the class does too much.

## 6. Prove that the tests work

Break the code on purpose: change `>` to `>=`, remove a line, return early. A test must fail. If none does, that rule is not covered, whatever the coverage percentage says. For important folders a mutation testing tool such as Infection does this automatically.

```bash
vendor/bin/phpunit --list-tests | wc -l
vendor/bin/phpunit --filter ShippingFeeTest
vendor/bin/phpunit --display-all-issues
```

Coverage needs Xdebug or PCOV. Use it to find untested branches, not as a target.

## Report

List the rules now covered, cases left out and why, bugs found while testing, what you broke on purpose to check the tests, and the number of tests before and after. If a test shows that current behavior looks wrong, ask the user which is right before changing code or test.
