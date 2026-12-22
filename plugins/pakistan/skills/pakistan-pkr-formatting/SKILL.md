---
name: pakistan-pkr-formatting
description: Formats rupee amounts with lakh and crore grouping, short forms and amounts in words, and parses typed amounts safely. Use when 12345678 shows as 12,345,678 instead of 1,23,45,678, when Intl or NumberFormat with en-PK gives million style commas, when paisa disappear, when a cheque, receipt or invoice needs the amount in words, or when "Rs. 1,500/-" from a form is read as 1.
license: MIT
---

# Pakistan PKR formatting

The obvious call, `Intl.NumberFormat('en-PK')`, groups like an American bank. It looks right up to 99,999, so the mistake is found on the first big invoice.

## 1. What the built-in formatters really do

Checked on Node 22 (CLDR 48) and PHP 8.3 with ICU 72, for `12345678.5`:

| Call | Output |
| --- | --- |
| `en-PK`, `ur-PK` or `ur`, plain number | `12,345,678.5` |
| `en-PK`, currency PKR | `Rs 12,345,679` (paisa lost) |
| `en-IN`, plain number | `1,23,45,678.5` |
| `en-IN`, currency PKR, 2 decimals | `PKR 1,23,45,678.50` |
| `ur-PK`, compact | `1.2 کروڑ` |

Three lessons:

- For lakh and crore commas, use the `en-IN` **number** format and add your own `Rs`.
- PKR has zero default decimals in this data. Set the fraction digits yourself, or `.50` is rounded away on screen while the database keeps it.
- The space after `Rs` in currency output is a non-breaking space (`U+00A0`). Tests that compare with a normal space fail, and so do string searches.

Other runtimes carry other locale data. Pin the behaviour with tests, not with trust.

## 2. Decide the house style first

Ask once and write it down: grouping (lakh or million), symbol (`Rs`, `Rs.` or `PKR`), decimals (always, never, or only when not zero), and the spelling "Lakh" or "Lac". Mixed styles on one invoice look like an error.

- Local customers: `Rs 1,25,000`.
- Foreign clients and bank documents: `PKR 125,000`. Lakh commas confuse readers abroad.
- Avoid the `₨` sign. Many fonts draw it badly, and `Rs` is clear to everybody.

## 3. JavaScript

```js
const lakh = new Intl.NumberFormat('en-IN', { maximumFractionDigits: 0 });

/** @param {number} paisa whole number of paisa */
export function formatPKR(paisa) {
  if (!Number.isSafeInteger(paisa)) throw new TypeError('Amount must be whole paisa');
  const abs = Math.abs(paisa);
  const rest = abs % 100;
  const text = lakh.format((abs - rest) / 100) + (rest ? '.' + String(rest).padStart(2, '0') : '');
  return `${paisa < 0 ? '-' : ''}Rs ${text}`;
}

export function shortPKR(paisa) {
  const units = [[1e9, 'arab'], [1e7, 'crore'], [1e5, 'lakh']];
  const rupees = Math.round(Math.abs(paisa) / 100);
  for (const [size, name] of units) {
    if (rupees >= size) return `Rs ${Math.floor((rupees * 100) / size) / 100} ${name}`;
  }
  return `Rs ${lakh.format(rupees)}`;
}
```

`shortPKR` rounds down, so 99,99,999 reads `99.99 lakh` and never "100 lakh". Use short forms on dashboards and property cards only. Never on an invoice, a payment button or a confirmation message.

## 4. PHP

```php
function formatPkr(int $paisa): string
{
    $abs = abs($paisa);
    $rupees = (string) intdiv($abs, 100);
    if (strlen($rupees) > 3) {
        $head = preg_replace('/\B(?=(\d{2})+$)/', ',', substr($rupees, 0, -3));
        $rupees = $head . ',' . substr($rupees, -3);
    }
    $rest = $abs % 100;

    return ($paisa < 0 ? '-' : '') . 'Rs ' . $rupees . ($rest ? sprintf('.%02d', $rest) : '');
}
```

`number_format()` cannot do this. For words, cheque wording and exact decimal strings, `asimcreative/pkr-amount` on Packagist is a small dependency-free option.

## 5. Reading typed amounts

People type `1,500/-`, `Rs. 1,23,456.50`, `۱٬۲۵٬۰۰۰` and `1.5 lakh`. A cast stops at the first comma, so `(int) '1,500'` is `1`.

- Remove the prefix (`Rs`, `Rs.`, `PKR`, `₨`) and the ending (`/-`, `/=`), then convert Urdu and Arabic digits and the separators `٬` and `٫`.
- Accept commas only in valid lakh or thousand positions. Reject `1,5`. It may mean 1.5 or 15, and guessing with money is wrong.
- Convert to paisa from the text, not through a float: split at the point and pad to two digits.
- Send plain numbers between systems. Formatting happens at the last step, never in the database, API or CSV.

## 6. Amount in words

`1,23,456.75` is "One Lakh Twenty-Three Thousand Four Hundred Fifty-Six Rupees and Seventy-Five Paisa". On a cheque: "Rupees ... Only".

- Do not adapt a million and billion function. It produces "One Hundred Twenty-Three Thousand".
- PHP's `NumberFormatter::SPELLOUT` with English also gives the million system.
- Urdu number words from 1 to 99 are irregular. Do not generate them from rules or from memory. Use a reviewed list with tests, or leave Urdu words out of financial documents.
- Words and figures must come from the same integer. A mismatch makes a cheque invalid in practice.

## 7. Spreadsheets and shop platforms

Excel custom format for positive amounts, keeping the cell numeric:

```text
[>=10000000]##\,##\,##\,##0;[>=100000]##\,##\,##0;##,##0
```

It uses both conditions for size, so negative amounts fall into the last part and show million commas. Use a separate column style for credits.

WooCommerce groups by thousands only. Change the text with its filter and leave stored prices alone:

```php
add_filter('formatted_woocommerce_price', static function ($formatted, $price, $decimals) {
    if (get_woocommerce_currency() !== 'PKR') {
        return $formatted;
    }

    return preg_replace('/^Rs /', '', formatPkr((int) round((float) $price * 100)));
}, 10, 3);
```

## 8. Tests to keep

`0`, `99999`, `100000`, `9999999`, `10000000`, `1.50`, `-1500`, and one amount above 1 arab. Check screen, PDF, email and export for the same order.

## Report

State the agreed style, the places changed, the ones left in million style on purpose, and test results. Say clearly that stored values were not touched. Ask before changing the format on documents that customers or an accountant already receive.
