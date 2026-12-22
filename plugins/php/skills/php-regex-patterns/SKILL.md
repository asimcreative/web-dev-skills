---
name: php-regex-patterns
description: Writes, tests, explains and speeds up PCRE patterns in PHP with preg_match, preg_replace and preg_split. Use when a regex matches too much or nothing, fails on Urdu, Arabic or accented text, preg_replace suddenly returns null, preg_last_error_msg says "Backtrack limit exhausted" or "Malformed UTF-8 characters", "Unknown modifier" or "No ending delimiter" appears, a pattern hangs on some input, or old ereg and mb_ereg code must be replaced.
license: MIT
---

# PHP regex patterns

Wrong matches get noticed. What gets missed is a pattern that fails with an error the code never checks, and a validation that lets a line break or a foreign digit through.

## 1. Collect examples before writing

Ask for or build two lists: strings that must match and strings that must not. Take them from real data. Include empty, very long, a trailing newline, other scripts, and near misses. The pattern is finished when both lists pass, not when it looks right.

## 2. Should it be a regex at all?

| Task | Better tool |
| --- | --- |
| Email, IP, integer range | `filter_var()`; for email then send a confirmation |
| URL parts | `parse_url()`, or the `Uri` classes from PHP 8.5 |
| HTML or XML | `Dom\HTMLDocument` (8.4+) or `DOMDocument` |
| JSON, CSV, PHP code | `json_decode()`, `fgetcsv()`, `token_get_all()` |
| Fixed text | `str_contains()`, `str_starts_with()`, `strtr()` |
| Dates | `DateTimeImmutable::createFromFormat()`; a regex accepts 31 February |

## 3. Write it readably

Choose a delimiter that is not in the pattern, use named groups, and split long patterns with `x`:

```php
$pattern = '~^
    (?<prefix>[A-Z]{2,4}) -      # series
    (?<year>\d{4}) -
    (?<number>\d{1,8})
\z~x';

if (preg_match($pattern, $input, $m) === 1) {
    $number = (int) $m['number'];
}
```

With `x`, spaces are ignored and `#` starts a comment, so escape both when you mean them, and do not use the delimiter inside a comment.

Use single-quoted PHP strings. In double quotes `\1`, `$` and `\e` are handled by PHP first.

## 4. Traps in validation

- **`$` also matches before a final newline.** `/^\d+$/` accepts `"123\n"`. End with `\z`, or add the `D` flag.
- **Anchors and `|`.** `/^cat|dog$/` means "starts with cat, or ends with dog", so `hotdog` passes. Group it: `/^(?:cat|dog)\z/`.
- **`\d` with the `u` flag matches digits of every script**, such as `٣`, and `(int) '٣'` is 0. Write `[0-9]` when you need ASCII.
- `[A-z]` includes `[ \ ] ^ _` and the backtick. Write `[A-Za-z]`.
- A dot does not match a newline without `s`, and `^` and `$` match only the whole string without `m`.
- `preg_match()` returns `0` for no match and `false` for an error. `if (!preg_match(...))` mixes them up. Compare with `=== 1`.

## 5. Unicode

Add `u` for any text a person typed. Without it, `é` is two characters, `i` does not fold it, and a cut can leave half a letter.

- `u` makes invalid UTF-8 an error: `preg_match()` gives `false`, `preg_replace()` gives `null`. Check input with `mb_check_encoding()` first.
- For words use `[\p{L}\p{M}]+`. On older PCRE versions `\w` does not include combining marks, so Urdu with vowel signs fails; newer ones changed this, which means `\w` depends on the server.
- `\p{Arabic}` covers Arabic, Urdu and Persian letters. `\p{Nd}` is any decimal digit.
- Offsets from `PREG_OFFSET_CAPTURE` are bytes, even with `u`. Use them with `substr()`, not `mb_substr()`.

The `mb_ereg` functions are deprecated in PHP 8.6. Move to `preg_*` with `u`.

## 6. Replacing

```php
$clean = preg_replace('/\s+/u', ' ', $text);
if ($clean === null) {
    throw new RuntimeException('Regex failed: ' . preg_last_error_msg());
}
```

- Without that check, one bad byte turns the whole text into `null`, and the save writes an empty field.
- `$1` and `\1` in the **replacement** are references. A price like `$1.50` in user text loses its start. Use `preg_replace_callback()` when the replacement is data.
- `'$10'` means group 10. Write `'${1}0'`.
- Put user text into a **pattern** only through `preg_quote($text, '/')`, with the delimiter as the second argument.
- Never let users supply a whole pattern.

Optional groups at the end are missing from `$m`, so reading them warns. Pass `PREG_UNMATCHED_AS_NULL` to always get every key.

## 7. Speed and hanging patterns

A pattern becomes slow when two repeated parts can match the same text, as in `(a+)+` or `(\w+\s?)*`. A 40 character input can be enough. PHP does not hang forever: it stops at `pcre.backtrack_limit` (1,000,000) and returns `false`, which careless code treats as "no match". In a security filter that means an attacker can switch the check off with a long string, so treat an error as a rejection.

Fix the pattern, not the limit:

1. Limit the input length first: `strlen($input) <= 500`.
2. Replace `.*` with what is really allowed: `"[^"]*"` and not `".*"`.
3. Make repeated parts exclusive: `\w+(?:\s\w+)*` and not `(\w+\s?)*`.
4. Stop pointless retries with possessive `\d++` or atomic `(?>...)`.
5. Anchor the start.

"JIT stack limit exhausted" comes from repeating a group many times, such as `(?:.|\n)*` on a large file. Write `.*` with the `s` flag.

Test it with bad input, not good input:

```php
$bad = str_repeat('a', 50000) . '!';
$start = hrtime(true);
$result = preg_match($pattern, $bad);
printf("%s, %.1f ms, %s\n", var_export($result, true), (hrtime(true) - $start) / 1e6, preg_last_error_msg());
```

The result must be `0`, in a few milliseconds, with "No error".

## 8. Keep the examples as a test

```php
foreach (['INV-2026-1', 'AB-2026-00000001'] as $good) {
    assert(preg_match($pattern, $good) === 1, $good);
}
foreach (['', "INV-2026-1\n", 'inv-2026-1', 'INV-26-1', 'xINV-2026-1'] as $wrong) {
    assert(preg_match($pattern, $wrong) === 0, $wrong);
}
```

`assert()` does nothing where `zend.assertions` is off, so put the lists in a PHPUnit data provider.

The same pattern may not work in JavaScript or MySQL: possessive quantifiers, `\z`, `\A` and the `x` flag are missing or different in JavaScript.

## Report

Give the pattern with one line per part, the lists it passes and fails, the time on bad input, the flags and why, and any stored values that the new pattern would now reject.
