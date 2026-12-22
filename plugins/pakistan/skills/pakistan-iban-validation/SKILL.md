---
name: pakistan-iban-validation
description: Checks Pakistani IBANs with the mod-97 test, stores and displays them correctly, and protects payout details from typing errors and fraud. Use when a vendor, employee or refund form takes a bank account, when a transfer fails for an invalid IBAN, when code only checks that the value starts with PK and has 24 characters, or when payout accounts can be changed without approval.
license: MIT
---

# Pakistan IBAN validation

A wrong account number is found only after the money has left or bounced. The checksum catches typing errors cheaply. It does not say whose account it is, and that second question is where money is stolen.

## 1. The format

`PK` + 2 check digits + 4 letters for the bank + 16 characters for the account = **24 characters**.

```text
PK36 SCBL 0000 0011 2345 6702
^^   ^^^^ ^^^^^^^^^^^^^^^^^^^
PK+check  bank  account part, 16 characters, padded with zeros
```

The IBAN registry defines the account part as alphanumeric. Most Pakistani IBANs use digits only there, but a digits-only pattern can reject a real account. Accept letters and let the checksum decide.

## 2. Validate in this order

1. Remove spaces, dashes and an `IBAN:` prefix, then change to upper case.
2. Check the pattern `^PK\d{2}[A-Z]{4}[A-Z0-9]{16}$`.
3. Run mod-97: move the first four characters to the end, turn letters into numbers (A = 10 ... Z = 35), and the remainder of dividing by 97 must be 1.

```php
function normalizePkIban(string $value): ?string
{
    $iban = strtoupper(preg_replace('/^IBAN[:\s]*|[\s\-]+/i', '', trim($value)) ?? '');
    if (preg_match('/^PK\d{2}[A-Z]{4}[A-Z0-9]{16}$/D', $iban) !== 1) {
        return null;
    }

    $remainder = 0;
    foreach (str_split(substr($iban, 4) . substr($iban, 0, 4)) as $char) {
        $digits = ctype_alpha($char) ? (string) (ord($char) - 55) : $char;
        foreach (str_split($digits) as $digit) {
            $remainder = ($remainder * 10 + (int) $digit) % 97;
        }
    }

    return $remainder === 1 ? $iban : null;
}
```

Do not cast the 30-digit number to an integer or a float. It overflows, and the result is a check that passes or fails at random. In JavaScript use the same digit loop, not `Number(...) % 97`.

Error messages should name the fault: wrong length ("22 of 24 characters"), not a Pakistani IBAN, or "one character looks wrong, please compare it with your bank app". A bare "Invalid IBAN" creates support calls.

## 3. What it does not prove

- The account exists, is open, or can receive money.
- The account belongs to the person who typed it. Ask the bank or payment partner whether their transfer service returns the **account title** before sending, and show that title to a person for approval.
- The bank name is right. If you map the 4-letter code to a name, get the current list from the payment partner and fall back to showing the code. Banks merge and wallets have their own codes.

Users with only an old account number should copy the IBAN from their bank app or statement. **Do not build an IBAN from an account number.** Padding and branch digits differ by bank, and mod-97 will happily give a valid checksum to a wrong account.

## 4. Store and show

| Item | Rule |
| --- | --- |
| Column | `CHAR(24)`, upper case, no spaces, encrypted when it belongs to a person |
| Display | Groups of four in a monospaced font; `dir="ltr"` inside Urdu pages |
| Lists and emails | Masked: `PK36 SCBL **** **** **** 6702` |
| Input | `type="text"`, `autocapitalize="characters"`, `spellcheck="false"`, `maxlength="40"` so pasted spaces fit |
| Extra field | Account title exactly as the bank holds it |

## 5. Protect changes to payout details

The common fraud is not a bad checksum. Someone takes over an email or admin login, changes the IBAN, and waits for payday.

- Ask for the password or second factor again before a change.
- Tell the owner through the **old** phone and email, with a way to stop it.
- Hold payouts to a new IBAN until a second person approves it. Agree the waiting time with the user.
- Keep the history: old value (masked), new value (masked), who, when, IP.
- Copy the IBAN onto each payout record at creation. A later profile change must not redirect a payout that was already approved.
- Never accept a new account number from an email or chat message without calling a known number.

## 6. Check existing rows

Export the IDs with a script that uses the same function, not a second regex in SQL. Put the results in three groups: valid, fixable by cleaning only (spaces, lower case), and wrong. Never correct a wrong character yourself. Even a correction that makes the checksum pass can point to another person's account.

Common causes in old data: letter `O` typed for zero, `l` for `1`, a missing zero in the long run, and an account number pasted into the IBAN field.

## 7. Tests to keep

| Input | Result |
| --- | --- |
| `PK36 SCBL 0000 0011 2345 6702` | valid |
| `pk36scbl0000001123456702`, `IBAN: PK36SCBL0000001123456702` | same normalised value |
| `PK37SCBL0000001123456702` | rejected, checksum |
| `PK36SCBL0000001123456720` (two digits swapped) | rejected, checksum |
| 23 or 25 characters, `GB...` | rejected, with a clear reason |

`PK36SCBL0000001123456702` is the published example. Never use a real person's IBAN as a fixture.

## Report

State where IBANs enter, the validation used, how many stored rows are valid, fixable or wrong, how payout changes are now approved, and what still needs the bank or payment partner (title check, code list). Get the user's approval before you change a stored payout account, release a payout, or make a test transfer.
