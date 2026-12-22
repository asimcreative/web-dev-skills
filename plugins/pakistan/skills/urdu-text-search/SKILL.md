---
name: urdu-text-search
description: Makes search, duplicate checks and sorting work for Urdu text in MySQL, PHP and JavaScript by normalising look-alike letters, marks, joiners and digits. Use when an Urdu word is visible in the table but search finds nothing, when ی and ي or ک and ك do not match, when short Urdu words are missing from FULLTEXT, when lists sort ٹ ڈ گ in the wrong place, or when Roman Urdu users cannot find Urdu titles.
license: MIT
---

# Urdu text search

Two Urdu words can look the same on screen and be different characters. Arabic keyboards, Word files and old InPage conversions all leave other letters behind. A collation does not solve it, as the next table shows.

## 1. What MySQL really treats as equal

Tested on MySQL 8.4:

| Pair | `utf8mb4_0900_ai_ci` and `utf8mb4_unicode_ci` | `utf8mb4_general_ci` |
| --- | --- | --- |
| Urdu ی and Arabic ي | Different | Different |
| Urdu ک and Arabic ك | Different | Different |
| Urdu ہ and Arabic ه | Different | Different |
| آ as one character, and ا + madda | **Different** | Different |
| With and without zabar, zer, pesh | Equal | Different |
| ۵ and 5 | Equal | Different |
| With and without the zero width non-joiner | Equal | Different |

So: never use `general_ci` for Urdu, and do not expect any collation to join the look-alike letters. Normalise the text yourself.

First find out what is stored. This shows the characters behind a word that "does not match":

```sql
SELECT title, HEX(CONVERT(title USING utf16)) FROM posts WHERE id = 42;
```

`06CC` is the Urdu yeh, `064A` the Arabic one, `0649` alef maksura. `06A9` is the Urdu kaf, `0643` the Arabic one.

## 2. One function for the search key

```php
function urduSearchKey(string $text): string
{
    if (class_exists(Normalizer::class)) {
        $text = Normalizer::normalize($text, Normalizer::FORM_KC) ?: $text;
    }
    $text = strtr($text, [
        'ي' => 'ی', 'ى' => 'ی', 'ك' => 'ک', 'ه' => 'ہ', 'ة' => 'ہ', 'ۃ' => 'ہ', 'ۂ' => 'ہ', 'ۓ' => 'ے',
        'آ' => 'ا', 'أ' => 'ا', 'إ' => 'ا', 'ٱ' => 'ا', 'ؤ' => 'و',
        '۰' => '0', '۱' => '1', '۲' => '2', '۳' => '3', '۴' => '4', '۵' => '5', '۶' => '6', '۷' => '7', '۸' => '8', '۹' => '9',
        '٠' => '0', '١' => '1', '٢' => '2', '٣' => '3', '٤' => '4', '٥' => '5', '٦' => '6', '٧' => '7', '٨' => '8', '٩' => '9',
    ]);
    // Marks, tatweel, joiners and direction characters.
    $text = preg_replace('/[\x{0610}-\x{061A}\x{0640}\x{064B}-\x{065F}\x{0670}\x{200B}-\x{200F}\x{202A}-\x{202E}\x{2066}-\x{2069}\x{FEFF}]/u', '', $text) ?? $text;

    return mb_strtolower(trim(preg_replace('/[\s\p{P}]+/u', ' ', $text) ?? $text));
}
```

- Use it for a **separate search column** and for the user's query. Never overwrite the original text, because names and Quranic text need their marks and letters.
- `FORM_KC` also turns presentation forms from old PDF copies (`ﻋﻠﯽ`) into normal letters.
- Do not join `ھ` with `ہ`. They make different words (`بھر`, `بہر`). The same goes for `ں` and `ن`. If users mix them, add that as a second, weaker match.
- The mapping of `آ` to `ا` finds more and is less exact (`آم`, `ام`). Good for a search box, wrong for a unique key.

## 3. Add it to a table

```sql
ALTER TABLE posts ADD COLUMN search_text MEDIUMTEXT NULL;
```

1. Fill `search_text` in code when the row is saved: title, body without HTML, and tags.
2. Backfill in batches by ID with the same function. Do not write the rules again in SQL, or the two drift apart.
3. Search `search_text` with the normalised query.
4. Add a test which saves with an Arabic keyboard and finds with an Urdu one.

For a small table, `LIKE '%word%'` on this column is enough. Escape `%`, `_` and `\` in the query.

## 4. FULLTEXT in MySQL

```sql
ALTER TABLE posts ADD FULLTEXT INDEX posts_search (search_text);
SELECT id, title FROM posts
WHERE MATCH(search_text) AGAINST('+بارش +کراچی' IN BOOLEAN MODE)
LIMIT 20;
```

Traps seen in tests:

- InnoDB skips words shorter than `innodb_ft_min_token_size`, which is **3** by default. `آب`, `غم` and `دل` are never found. The setting needs a restart and a rebuild of the index. Before that, use `LIKE` for one- and two-letter terms.
- A zero width non-joiner splits a word. `خوش‌بو` is indexed as `خوش` only, and a search for `خوشبو` finds nothing. The search key removes it.
- There is no Urdu stemming. `کتاب` does not find `کتابیں`. Use `کتاب*` in boolean mode.
- There is no Urdu stop word list, so `کے`, `میں` and `ہے` fill the index. Remove a short list of such words from the query only, not from the text, and never when nothing else is left.
- Clean `+ - * " ( ) < > ~ @` from user input before boolean mode, or a stray character gives a syntax error.

A phrase of several words can be typed with or without a space (`کے لیے`, `کیلئے`). A trigram or `ngram` index accepts more variants. It costs index size, so measure it. For large sites use a search engine, and check that it does the same normalising. If not, send it `search_text`.

## 5. Sorting

By code point, `ٹ پ چ ڈ گ` come after all Arabic letters, so a city list looks random. `utf8mb4_0900_ai_ci` and `utf8mb4_unicode_ci` placed them correctly in a test with 15 words (آ ب پ ت ٹ ج چ د ڈ ژ ک گ ن ہ ی). `general_ci` did not.

```js
cities.sort(new Intl.Collator('ur').compare);
```

```php
$collator = new Collator('ur');
$collator->sort($cities);
```

A plain `sort()` in PHP or JavaScript, and Eloquent's `sortBy` on a collection, use code points. Sort in the database or with the collator, never both ways in one product. Sort by the clean value, since an invisible direction mark at the start moves a name to the end.

## 6. Roman Urdu queries

Many people type `barish karachi` to find `بارش`. Options, from cheap to costly:

1. Save a Roman form of the title beside the Urdu one (slug or keywords) and search both.
2. Keep a synonym table filled from the search log: `barish, baarish -> بارش`. Start with the 100 most used queries without results.
3. Phonetic matching. It needs testing by an Urdu reader, because it also brings wrong results.

Do not turn Urdu into Roman letters by table alone and expect a match. Short vowels are not written, so `بارش` becomes `barsh`.

## 7. Prove it

| Typed | Must find |
| --- | --- |
| `علي` (Arabic yeh) | `علی` |
| `كتاب` (Arabic kaf) | `کتاب` |
| `مُحَمَّد` | `محمد` |
| `خوشبو` | `خوش‌بو` with a joiner |
| `14 اگست` | `۱۴ اگست` |
| `بارش،` | `بارش` |
| `بہر` | not `بھر` |

Collect 20 real queries without results from the log, run them before and after, and give both counts. Check speed with `EXPLAIN` on production-like size.

## Report

State what was wrong in the stored text (with code points), the rules used, columns and indexes added, rows filled, before and after results, words too short for the index, and cases left for a person. Ask before a backfill or a table change on production, and never change the original Urdu text without permission.
