---
name: pakistan-mobile-numbers
description: Normalises Pakistani mobile numbers to one stored form and checks them on forms, imports and duplicate searches. Use when 0300-1234567, +92 300 1234567 and 923001234567 are saved as three customers, when an SMS gateway or wa.me link rejects a number, when Excel removed the leading zero, or when code guesses Jazz, Zong, Telenor or Ufone from the prefix. For sending codes use pakistan-sms-otp.
license: MIT
---

# Pakistan mobile numbers

One number arrives in six spellings. If each screen cleans it differently, duplicates, blocked lists and order history all stop working. Normalise once, at the edge, and store one form.

## 1. Decide the storage form

Store E.164 text: `+923001234567` (13 characters, `VARCHAR(16)` with an index). Convert only when you leave the system:

| Destination | Form |
| --- | --- |
| Database, API, comparisons | `+923001234567` |
| `wa.me` link and many local SMS gateways | `923001234567` |
| `tel:` link | `tel:+923001234567` |
| Shown to local users | `0300 1234567` |

Read the gateway's documentation for its form. Some want `03001234567`, and a wrong form can be accepted and then never delivered.

## 2. Normalise

```php
function normalizePkMobile(mixed $value): ?string
{
    if (! is_string($value) && ! is_int($value)) {
        return null;
    }
    // Arabic-Indic (U+0660) and Urdu (U+06F0) digits: the low 4 bits are the value.
    $value = preg_replace_callback('/[\x{0660}-\x{0669}\x{06F0}-\x{06F9}]/u',
        fn (array $d): string => (string) (mb_ord($d[0]) & 0xF), (string) $value) ?? '';
    $value = preg_replace('/[\s\-.()\x{00A0}\x{200B}-\x{200F}\x{202A}-\x{202E}\x{2066}-\x{2069}]+/u', '', $value) ?? '';

    // Nothing, 0, 92, +92 or 0092, then an optional trunk zero after the country code.
    return preg_match('/^(?:(?:\+|00)?920?|0)?(3\d{9})$/D', $value, $m) === 1
        ? '+92' . $m[1]
        : null;
}
```

Why the odd parts matter:

- Numbers copied from WhatsApp or phone contacts often carry invisible direction marks (`U+202A`, `U+202C`). They look right and fail every regex.
- `+92 (0)300 1234567`, `+92 0300 1234567` and `0092 0300 1234567` are common on business cards and in contacts. The trunk zero must go.
- The bare `3001234567` is accepted because this field is for Pakistani mobiles only (step 4). Do not run this function on an international field.
- `3\d{9}` checks the shape only. It is not a list of operator prefixes (step 3).
- Return `null`, not the raw input. A "best effort" value poisons the duplicate check.

Do the same in JavaScript only to help the user. The server result is the one that counts.

## 3. Do not over-validate

- **Do not keep a list of prefixes per network.** Numbers move between networks and keep their prefix, so `0300` does not prove the network. New ranges also appear, and a hard-coded list rejects real customers.
- libphonenumber is stricter than "3 plus nine digits". It allows only ranges in its current data (late 2026 data accepts `0364`, `037x` and `039x` but not `038x`), so keep the library updated, or use it as a warning and not a block.
- A valid shape does not mean the SIM is active or belongs to this person. Only a delivered code shows control of the number.
- Operators reissue old numbers. Never use a phone number as the only key for account recovery.
- Reject obvious fillers such as `03000000000` or `03001234567` at checkout only. In a test system they are useful.

Decide on two groups before writing the rule:

- **Landlines** (`021`, `042`, `051` and others): valid contact numbers that cannot receive SMS. Use a separate optional field.
- **Overseas customers** who order for family in Pakistan: accept an international number for the buyer and a Pakistani mobile for the receiver. Use libphonenumber for the buyer field.

## 4. The form field

```html
<label for="mobile">Mobile number</label>
<input id="mobile" name="mobile" type="tel" inputmode="tel" autocomplete="tel"
       placeholder="0300 1234567" maxlength="25" required>
```

If the page shows a fixed `+92` prefix beside the box, users still type `0300...`. Accept `3001234567`, `03001234567` and `+923001234567` there and build the number on the server. In a right-to-left page add `dir="ltr"` to the input, or the plus sign jumps to the wrong end.

## 5. Clean existing data

Work on a copy first. Classify before you change anything:

```sql
SELECT
  CASE
    WHEN phone REGEXP '^[+]923[0-9]{9}$' THEN 'clean'
    WHEN REGEXP_REPLACE(phone, '[^0-9]', '') REGEXP '^(0|920?|00920?)3[0-9]{9}$' THEN 'fixable'
    WHEN REGEXP_REPLACE(phone, '[^0-9]', '') REGEXP '^3[0-9]{9}$' THEN 'lost leading zero'
    WHEN phone REGEXP 'E[+]' THEN 'spreadsheet damage'
    ELSE 'review by hand'
  END AS kind,
  COUNT(*) AS total
FROM customers
GROUP BY kind;
```

- `REGEXP_REPLACE` needs MySQL 8 or MariaDB 10.0.5 and newer.
- "Lost leading zero" (`3001234567`) is safe to fix in an import from Pakistan. Do not accept it on an international form.
- `9.23E+11` has lost digits. It cannot be repaired. Ask for the original file and import the column as text.
- Two numbers in one field (`0300..., 0321...`) need a split into a second column, not a guess.

Write the result to a new column, for example `phone_e164`, compare counts, then switch the code. After normalising, real duplicates appear. Families share a phone, so do not merge accounts on phone alone and do not add a unique index before the user decides that rule.

## 6. Tests to keep

| Input | Result |
| --- | --- |
| `0300-1234567`, `+92 300 1234567`, `00923001234567`, `3001234567` | `+923001234567` |
| `+92 (0)300 1234567`, `+92 0300 1234567`, `0092 0300 1234567` | `+923001234567` |
| `۰۳۰۰۱۲۳۴۵۶۷` (Urdu), `٠٣٠٠١٢٣٤٥٦٧` (Arabic-Indic), a value wrapped in `U+202A` and `U+202C` | `+923001234567` |
| `021-35123456`, `+92 21 35123456`, `0300123456`, `30012345678`, `03001234567 ext 2`, `null` | `null` |

## Report

Give the stored format, each place that now calls the normaliser (forms, API, imports, search, blocked list), the counts from the classification, rows that need a person, and the plan for duplicates. Ask before updating or merging live customer rows, and before sending any test SMS to a real number.
