---
name: pakistan-cnic-validation
description: Validates, formats, stores and masks Pakistani CNIC, NICOP and B-Form numbers without leaking them. Use when a form asks for a CNIC (shanakhti card), when 35202-1234567-1 and 3520212345671 are saved as different people, when a CNIC loses digits in Excel or an integer column, when a unique check on an encrypted CNIC is needed, or when full CNICs appear in logs, URLs or exports.
license: MIT
---

# Pakistan CNIC validation

The regex is the small part. The usual damage is a CNIC accepted as proof of identity, stored in plain text, or saved in two formats so the unique check never fires.

## 1. Ask why it is needed

Ask the user what breaks without it. A shop, newsletter or booking form rarely needs a CNIC. If the reason is "to avoid fake accounts", a verified mobile number does more. Drop the field when nobody can name the use.

If it stays, get three answers: who may see the full number, how long it is kept, and whether a card image is also collected. An image is more sensitive than the number and needs private storage.

## 2. What a format check proves

| Claim | True? |
| --- | --- |
| 13 digits, written 5-7-1 | Yes |
| Has a published check digit you can verify | No. Do not invent one |
| Valid format means the card exists | No. Only NADRA's own verification service can say that, under an agreement |
| Last digit is odd for men, even for women | Convention. Do not fill or reject a gender field from it |
| Works for NICOP and children's B-Form numbers | Same 13-digit shape. Say so in the label if they are accepted |

Never write "CNIC verified" in the interface after a regex. Write "format is correct" in code comments and nothing to the user.

## 3. Normalise, then validate

Store 13 digits. Add dashes only on display.

```php
function normalizeCnic(mixed $value): ?string
{
    if (! is_string($value) && ! is_int($value)) {
        return null;
    }
    $value = strtr(trim((string) $value), [
        '۰' => '0', '۱' => '1', '۲' => '2', '۳' => '3', '۴' => '4',
        '۵' => '5', '۶' => '6', '۷' => '7', '۸' => '8', '۹' => '9',
        "\u{2013}" => '-', "\u{2011}" => '-',
    ]);

    return preg_match('/^[1-9]\d{4}(-?)\d{7}\1\d$/D', $value) === 1
        ? str_replace('-', '', $value)
        : null;
}

function maskCnic(string $digits): string
{
    return substr($digits, 0, 5) . '-*******-' . substr($digits, -1);
}
```

The `\1` makes the dashes all or nothing, so `35202-12345671` fails instead of hiding a typing error. The `D` flag stops `$` from accepting a trailing newline.

Run the same function on the login, search and import paths. A search box that does not normalise will report "not found" for a stored person.

## 4. Column type and uniqueness

- Use `CHAR(13)`, never an integer. Spreadsheets and JSON consumers turn long numbers into `3.52021E+12`. JavaScript handles 13 digits, but formatted exports still lose the dashes and any leading context.
- For exports to Excel, write the dashed form. It stays text.
- To encrypt the value and still block duplicates, keep two columns: the ciphertext, and a keyed hash with a unique index.

```php
$digits = normalizeCnic($input['cnic'] ?? null);
if ($digits === null) {
    throw new InvalidArgumentException('Enter the 13 digit CNIC, for example 35202-1234567-1.');
}
$key = base64_decode((string) getenv('CNIC_INDEX_KEY'), true);
if ($key === false || strlen($key) < 32) {
    throw new RuntimeException('CNIC_INDEX_KEY is missing or too short.');
}
$index = hash_hmac('sha256', $digits, $key); // CHAR(64), UNIQUE
```

A plain `sha256(cnic)` is not protection. There are fewer than 10^13 values, so anyone with the table can compute them all. The HMAC key must live outside the database, and be different from the encryption key. Back it up: losing it breaks every lookup.

Catch the duplicate-key error on insert. A "does it exist?" query before the insert loses the race between two submissions.

**Do not reveal who is registered.** A public form that answers "this CNIC already exists" lets anyone test numbers. Say "We could not create the account, contact support or log in", and send details to the known contact.

## 5. The field itself

```html
<label for="cnic">CNIC number</label>
<input id="cnic" name="cnic" type="text" inputmode="numeric" autocomplete="off"
       maxlength="20" placeholder="35202-1234567-1" aria-describedby="cnic-help">
<p id="cnic-help">13 digits, with or without dashes. We use it only to issue your fee receipt.</p>
```

- `type="number"` drops formatting and adds spinner arrows. Do not use it.
- Allow more than 15 characters so a paste with spaces is not cut silently.
- Add dashes on blur, not on each keypress. Live masks move the cursor when a digit is corrected in the middle.

## 6. Close the leaks

Search the project for these before calling it done:

```bash
grep -rniE "cnic" --include=*.php --include=*.js --include=*.blade.php . | grep -iE "log|dump|mail|url|route|query|cache|export|csv"
```

- A CNIC in a URL ends up in access logs, browser history and analytics. Use an internal ID.
- Exception trackers record request bodies. Add `cnic` to their hidden field list.
- Lists and receipts show the masked form. Full numbers need a permission, and each view is logged.
- Card images go on a private disk behind an authorised route, never under the public folder.
- Test data must not be real people's cards. A made-up number can belong to someone, so never send it to an outside service.

Pakistan's data protection bill was still not law when this was written. Tell the user to check its status, and any rules of their regulator or of clients abroad.

## 7. Tests to keep

| Input | Expected |
| --- | --- |
| `35202-1234567-1`, `3520212345671`, `۳۵۲۰۲-۱۲۳۴۵۶۷-۱` | `3520212345671` |
| `35202-12345671`, `35202 1234567 1x`, 12 digits, 14 digits | rejected |
| Same person, dashed then plain | second insert blocked by the unique index |
| User without permission opens the record | masked value only |

## Report

State where the CNIC enters, the stored format, how uniqueness is enforced, who can see the full value, every leak found and closed, and that the check covers format only. Ask before you convert, encrypt or delete existing CNIC data, and take a backup first.
