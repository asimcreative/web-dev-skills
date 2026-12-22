---
name: test-legacy-characterization
description: Writes characterization tests that record what old, untested code does today, including its bugs, so it can be changed or refactored without surprises. Use before touching a legacy module, a function nobody understands, a large controller or a report whose output must stay identical, when there is no spec, or when the user says "do not change behavior". Covers golden master snapshots, seams, frozen time and recorded HTTP.
license: MIT
---

# Characterization tests for legacy code

The goal is not to prove the old code is right. It is to notice when its behavior changes. So you test what it **does**, not what it should do, and you leave known bugs in place until someone decides to fix them on purpose.

## 1. Choose the boundary

Test at the outermost point you can control and observe, because inner code is what you are about to change:

| Code shape | Boundary |
| --- | --- |
| Function or class with inputs and a return value | Call it directly |
| Controller or page | HTTP request in a feature test, compare status, body and database |
| Report, export, PDF, invoice | The generated file or its text |
| Cron job or command | Run it, compare database rows and files afterwards |
| Code that sends mail or calls APIs | Fake the mailer and HTTP client, compare what would have been sent |

If nothing can be called in isolation, find a **seam**: a place where you can replace one dependency without editing logic. Common ones are a constructor parameter, a method you can override in a test subclass, a global function wrapped once, or a config value. Make only the smallest change needed to create the seam, and keep it in its own commit.

## 2. Remove randomness

Outputs must be the same on every run before they can be compared:

- **Time:** freeze it. In Laravel `$this->travelTo(...)`, with Carbon `Carbon::setTestNow(...)`. Plain `date()` and `time()` calls need a seam.
- **Random values and IDs:** seed the generator, or replace them in the output with placeholders before comparing.
- **Order:** sort rows when the code does not define an order. Unordered SQL results vary.
- **Environment:** fix the locale and time zone in the test setup.
- **External calls:** record real responses once (with secrets removed) and replay them.

## 3. Generate many inputs, record the outputs

A golden master test runs the code over a wide set of inputs and stores the results. The first run writes the file; later runs compare.

```php
use PHPUnit\Framework\Attributes\DataProvider;
use PHPUnit\Framework\TestCase;

final class LegacyPriceCharacterizationTest extends TestCase
{
    public static function cases(): iterable
    {
        foreach (['retail', 'wholesale', 'staff', ''] as $type) {
            foreach ([0, 1, 999, 1000, 1001, 250000] as $amount) {
                foreach ([null, 'EID10', 'EXPIRED'] as $coupon) {
                    yield "$type-$amount-" . ($coupon ?? 'none') => [$type, $amount, $coupon];
                }
            }
        }
    }

    #[DataProvider('cases')]
    public function test_price_is_unchanged(string $type, int $amount, ?string $coupon): void
    {
        $actual = json_encode(legacy_price($type, $amount, $coupon), JSON_PRETTY_PRINT | JSON_PRESERVE_ZERO_FRACTION);
        $file = __DIR__ . '/snapshots/price/' . md5("$type|$amount|$coupon") . '.json';

        if (!is_file($file)) {
            file_put_contents($file, $actual);
            $this->markTestIncomplete("Recorded new snapshot $file. Review it, then run again.");
        }

        $this->assertSame(file_get_contents($file), $actual);
    }
}
```

Pick inputs from real usage where possible: production values from logs or an anonymized database copy, plus boundaries around every number and string you see in the code. Snapshot libraries such as `spatie/phpunit-snapshot-assertions` do the same with less code.

Capture everything that is part of the behavior: return value, exceptions and their messages, database changes, files written, mails and events. A test that only checks the return value lets a side effect change silently.

## 4. Check that the tests can fail

Pinned tests that never fail give false comfort. Check them:

1. Look at code coverage for the module. Branches that no input reaches need more inputs.
2. Make small deliberate changes to the code: flip a `<` to `<=`, remove a line, change a constant. At least one test must fail each time. Mutation testing with Infection does this automatically for PHP; run it on this module only, because it is slow.
3. Revert the changes.

## 5. Record known bugs, do not fix them

When the recorded output looks wrong (a negative price, a missing tax line), do not correct it in the snapshot. Write it down in a list for the user: input, current output, what seems right. Fixing a bug during a refactor mixes two changes and makes both harder to review. A bug fix becomes its own later change, where the snapshot is updated on purpose.

## 6. Use them while changing the code

- Run the characterization tests after every small step.
- When one fails, find out why before accepting the new output. Updating snapshots in bulk with a flag defeats the purpose.
- Once the code is clean and has proper tests that state the real rules, the golden master can be deleted. Say so in the plan, or it stays forever and blocks intended changes.

## Report

Give the boundary chosen and why, the number of recorded cases, coverage of the module, the result of the mutation check, the list of suspected bugs found with their inputs, and any seam you had to add. Using real customer data for inputs needs the user's approval and anonymization.
