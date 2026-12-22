---
name: php-unicode-strings
description: Handles non-English text in PHP, including length, cutting, case, slugs, sorting, comparison and input clean-up for Urdu, Arabic, accented Latin and emoji. Use when text shows as question marks or boxes, json_encode returns false with "Malformed UTF-8 characters", a cut title ends in a broken character, Urdu or Arabic slugs come out empty, two equal-looking names do not match, or strtolower, strlen or ucfirst give wrong results. For text already garbled in MySQL use mysql-charset-utf8mb4.
license: MIT
---

# PHP Unicode strings

A PHP string is a list of bytes. Functions without `mb_`, `grapheme_` or the `u` flag count and cut bytes, and it works until the first name that is not plain English.

## 1. Locate where it breaks

Do not convert anything before you have seen the bytes. Follow one bad value from input to output:

```php
var_dump($value, bin2hex($value), mb_check_encoding($value, 'UTF-8'));
```

| Seen | Meaning |
| --- | --- |
| `é` stored as `c3a9` | Correct UTF-8; the problem is in the output (header, font, connection) |
| `é` stored as `e9` | Windows-1252 or Latin-1, needs one conversion |
| `c383c2a9` | Encoded twice, some layer converted correct text again |
| `3f` (`?`) | Data already lost at an earlier step; no conversion can bring it back |
| `efbbbf` at the start | Byte order mark, strip it |

Then check each layer once: file encoding, HTML `<meta charset>`, `Content-Type` header, database connection charset (`utf8mb4`), and `mb_internal_encoding()`.

`utf8_encode()` is deprecated and only ever converted Latin-1. Use `mb_convert_encoding($s, 'UTF-8', 'Windows-1252')`, once, at the point where the foreign text enters. `mb_detect_encoding()` guesses. Use it only with a short ordered list and strict mode, UTF-8 first.

## 2. Pick the right function

| Task | Use | Not |
| --- | --- | --- |
| Limit for a `VARCHAR(n)` column | `mb_strlen()` | `strlen()` |
| Characters as a person counts them | `grapheme_strlen()` | `mb_strlen()`: a family emoji counts 5 |
| Cut to n characters | `grapheme_substr()` | `substr()`, which leaves half a character |
| Cut to n **bytes** (SMS, API limit) | `mb_strcut()` | `substr()` |
| Shorten with an ellipsis | `mb_strimwidth($s, 0, 60, '…', 'UTF-8')` | |
| Upper and lower case | `mb_strtoupper()`, `mb_strtolower()` | `ucfirst()` does nothing to `élan` |
| First letter, padding, trim | `mb_ucfirst()`, `mb_trim()` (8.4+), `mb_str_pad()` (8.3+) | `trim()` leaves non-breaking spaces |
| Split into characters | `mb_str_split()` or `grapheme_str_split()` (8.4+) | `str_split()` |
| Compare without case | `mb_convert_case($s, MB_CASE_FOLD)` on both | `strcasecmp()` |
| Sort names | `Collator` with a locale | `sort()`, which puts `Zebra` before `apfel` |

Bytes are right for file sizes, hashing, HTTP `Content-Length` and signatures. Do not replace `strlen()` blindly.

Never put a multibyte character in the second argument of `trim()`. It removes single bytes and can damage the neighbors.

Never use `levenshtein()`, `similar_text()`, `wordwrap()` or `strrev()` on such text; they work on bytes. PHP 8.5 adds `grapheme_levenshtein()`.

## 3. Clean input at the border

One function, used for every text field, before validation:

```php
function cleanText(string $value): string
{
    if (!mb_check_encoding($value, 'UTF-8')) {
        throw new InvalidArgumentException('Text is not valid UTF-8.');
    }
    $value = Normalizer::normalize($value, Normalizer::FORM_C);
    $value = preg_replace('/[^\P{Cc}\t\n]+/u', '', $value);

    return preg_replace('/^[\s\p{Z}]+|[\s\p{Z}]+$/u', '', $value);
}
```

- `é` can be one code point or `e` plus an accent. They look the same and are not equal. NFC gives one form, so do it on both the stored and the searched value.
- Use NFC for storage. NFKC also changes meaning (`²` becomes `2`), so keep it for search keys and usernames.
- Do not strip zero-width joiners from all text. Emoji and correct Urdu or Persian spelling use U+200C and U+200D. Remove them only from search keys and slugs.
- For user names shown to others, `Spoofchecker` from `intl` finds look-alike letters from other scripts.

`mb_scrub()` replaces broken bytes with `?`. Good for logs, wrong for data you want to keep.

## 4. Slugs

Decide first: transliterate or keep the script.

```php
function asciiSlug(string $title): string
{
    $ascii = transliterator_transliterate('Any-Latin; Latin-ASCII; Lower()', $title);

    return trim(preg_replace('/[^a-z0-9]+/', '-', $ascii), '-');
}

function nativeSlug(string $title): string
{
    $title = Normalizer::normalize($title, Normalizer::FORM_C);
    $title = str_replace("\u{200C}", '-', mb_strtolower($title, 'UTF-8'));

    return trim(preg_replace('/[^\p{L}\p{M}\p{N}]+/u', '-', $title), '-');
}
```

- Automatic transliteration of Urdu and Arabic drops the short vowels and reads badly (`اردو` becomes `ardw`). Keep the script, or let the editor type a Latin slug.
- Keep `\p{M}`, or vowel marks split the word.
- `iconv('UTF-8', 'ASCII//TRANSLIT', ...)` gives different results on Linux, Alpine and Windows. Avoid it.
- Handle an empty result (a title of only emoji) with the id. Slugs in non-Latin scripts are percent-encoded in URLs and each letter takes 6 characters, so cap the length.

## 5. Urdu and Arabic

- The same word is typed with different code points: Arabic yeh `ي` (U+064A) or Urdu yeh `ی` (U+06CC), and Arabic kaf `ك` (U+0643) or `ک` (U+06A9). Unicode normalization does **not** merge them. Map them yourself in a search key, and keep the original for display.
- Vowel marks are combining characters. For matching, remove `\p{Mn}` from the search key. Do not decompose first: that also turns `آ` into `ا`.
- Digits come in three sets: `0-9`, `٠-٩` and `۰-۹`. Convert before checking phone numbers and amounts:

```php
$digits = preg_replace_callback(
    '/\p{Nd}/u',
    static fn (array $m): string => (string) IntlChar::charDigitValue($m[0]),
    $input,
);
```

- Do not reverse strings to fix display. Direction belongs to HTML (`dir="rtl"`, `<bdi>`), and joined letter shapes to the font. PDF libraries need a font with the shaping tables.

## 6. JSON and HTML

- `json_encode()` returns `false` on one broken byte. Always pass `JSON_THROW_ON_ERROR`, find the source, and use `JSON_INVALID_UTF8_SUBSTITUTE` only in logs.
- `JSON_UNESCAPED_UNICODE` keeps text readable and smaller; the default `\u` form is also valid. It is not the cause of garbled output.
- `htmlspecialchars()` is enough for escaping. Do not use `htmlentities()` on UTF-8 pages.

## 7. Test with real strings

Put these in a data provider and send each through save, load, search, cut, slug, JSON and email subject: `Zoë`, `Straße`, `İstanbul`, `آپ کا شکریہ`, `اُردُو`, `كتاب` against `کتاب`, `👨‍👩‍👧`, `e` followed by U+0301, and a string that is one byte over the limit.

## Report

Name the layer where the text broke with the bytes before and after, the functions replaced, the normalization rule chosen, and how many stored rows still hold broken text. Converting stored rows needs a backup and the user's approval.
