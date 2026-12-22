---
name: php-money-calculations
description: Calculates prices, tax, discounts and splits in PHP without lost or extra cents, using integers in minor units or decimal strings. Use when totals are off by 0.01, an invoice does not add up, (int) of a price loses a cent, a payment gateway rejects the amount, a bill must be split between people, refunds do not match the charge, or the user asks how to store money, round tax or choose between bcmath, integers and a money library.
license: MIT
---

# PHP money calculations

Floats are only half of the problem. The other half is rounding: at which step, in which direction, and who gets the leftover cent. That is a business decision, so write it down before coding.

## 1. Settle the rules with the user

- Do prices include tax or not?
- Is tax rounded per line or on the total? Both exist, and they give different totals. Local tax rules or the accounting software may decide it.
- Which rounding for halves: up, or to even?
- Where does a discount apply, before or after tax, and how is it spread over lines with different tax rates?
- Which currencies? Not all have two decimals: JPY has none, KWD has three.

If a gateway or accounting system computes the same total, copy its order of steps, and compare with ten real invoices.

## 2. Represent money

| Option | Good for | Watch out |
| --- | --- | --- |
| Integer minor units (`1999` for 19.99) | Most shops and payment APIs | The number needs its currency beside it |
| Decimal string with BCMath | Unit prices with 4 decimals, rates | Every function needs an explicit scale |
| `BcMath\Number` (8.4+) | Same, with operators | Round yourself at the end |
| `brick/money` or `moneyphp/money` | Several currencies, allocation | Choose the rounding and allocation mode yourself |
| Float | Display and charts | Never for a stored or charged amount |

In MySQL use `DECIMAL(12,2)` or `BIGINT` minor units, never `FLOAT` or `DOUBLE`. PDO returns decimals as strings; keep them that way.

## 3. Convert without losing a cent

`(int) (19.99 * 100)` is 1998, because the product is slightly below 1999. Parse the text instead:

```php
function toMinor(string $amount): int
{
    if (preg_match('/^(-?)(\d{1,12})(?:\.(\d{1,2}))?\z/', $amount, $m) !== 1) {
        throw new InvalidArgumentException("Not an amount: $amount");
    }
    $minor = (int) $m[2] * 100 + (int) str_pad($m[3] ?? '', 2, '0');

    return $m[1] === '-' ? -$minor : $minor;
}
```

If only a float is available, `(int) round($value * 100)` is the least bad choice.

- `is_numeric()` accepts `1e5` and `" 12"`. Do not use it as the check for an amount.
- `1,250.00` and `1.250,00` are the same price in two countries. Clean up input by the user's locale, not by removing commas.
- `number_format()` is for display. Its result has thousands separators and cannot go back into a calculation.

## 4. Calculate

Keep rates as integers too. 17.5% is 1750 basis points:

```php
function percentOf(int $minor, int $basisPoints): int
{
    $product = abs($minor) * $basisPoints;
    $rounded = intdiv($product + 5000, 10000);

    return $minor < 0 ? -$rounded : $rounded;
}

$net = 19990;
$tax = percentOf($net, 1750);
$gross = $net + $tax;
```

This rounds halves away from zero, so a refund is the exact mirror of the charge.

- Derive the third number by subtraction, never by a second rounding. For tax-inclusive prices compute the net part, then `tax = gross - net`.
- `bcadd()`, `bcmul()` and `bcdiv()` **cut off**, they do not round: `bcadd('1.005', '0', 2)` is `1.00`. Calculate with extra digits and round once at the end. `bcround()` exists from PHP 8.4.
- `round()` on floats gives surprises near a half, and its behavior changed in PHP 8.4. Recheck saved totals if the project upgrades.
- Integers above `PHP_INT_MAX` silently become floats. This matters only for huge sums or currencies kept with many decimals.

## 5. Split without losing the remainder

100.00 in three parts is 33.34, 33.33 and 33.33. The parts must add up to the whole:

```php
/**
 * @param non-empty-list<int> $weights
 * @return list<int>
 */
function allocate(int $minor, array $weights): array
{
    $total = array_sum($weights);
    if ($total <= 0 || min($weights) < 0) {
        throw new InvalidArgumentException('Weights must be zero or more, with a positive sum.');
    }
    $sign = $minor < 0 ? -1 : 1;
    $amount = abs($minor);
    $parts = array_map(static fn (int $w): int => intdiv($amount * $w, $total), $weights);
    $rest = $amount - array_sum($parts);
    foreach ($weights as $i => $w) {
        if ($rest === 0) {
            break;
        }
        if ($w > 0) {
            $parts[$i]++;
            $rest--;
        }
    }

    return array_map(static fn (int $p): int => $sign * $p, $parts);
}
```

Use the same function to spread a cart discount over lines (weights are the line totals), and store the share on each line. A partial refund then uses the stored share and does not calculate again.

## 6. Store and send

- Save the results: unit price, quantity, discount, tax rate, tax amount, total and currency. Never rebuild an old invoice from today's prices or rates.
- Give each amount its currency. Adding two currencies should throw, not add.
- Save the exchange rate, its date and its source with the converted amount.
- Payment APIs differ. Some want minor units, some a decimal string, and zero-decimal currencies have their own rule. Read the provider's page for each currency.
- Never take a price or total from the browser. Recalculate on the server and compare what the gateway says was paid with what was due, including the currency.

## 7. Test

Check these properties over many random amounts: parts add up to the whole, the sum of lines equals the total, charge plus full refund is zero, and no result is a float. Then test 0.01, a 100% discount, three equal lines, and a currency without decimals.

## Report

State the rules agreed (tax basis, rounding step, rounding direction, who gets the remainder), the storage format, places where floats were removed, and old records whose stored totals do not match. Do not correct stored invoices; list them and let the user decide.
