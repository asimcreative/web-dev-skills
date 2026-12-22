---
name: mysql-fulltext-search
description: Builds product, article or customer search with MySQL FULLTEXT indexes, safe boolean queries, useful ranking and fallbacks for short words and codes. Use when LIKE '%word%' is slow, when a full-text search returns nothing for words such as "x5", "wi-fi" or "how", for error 1191 "Can't find FULLTEXT index" or a syntax error from user input, or when deciding between MySQL and a search engine.
license: MIT
---

# MySQL full-text search

Full-text search is fast and easy to add. The complaints come later: "the search does not find it". Nearly always the word was too short, was on the stopword list, was split at a hyphen, or was a product code that needs another kind of search.

## 1. Collect real searches first

Take 20 real queries from the site's search log, and write down the result people expect. Sort them into words, codes (SKU, order number, phone), and names. Codes should go to a normal index with `=` or `LIKE 'ABC%'`, not to full-text.

Say early if the need is beyond MySQL: spelling mistakes, synonyms, filters with counts, or word forms. Full-text does not know that `shirt` and `shirts` belong together. Then compare a search engine such as Meilisearch, Typesense or OpenSearch.

## 2. Create the index

```sql
SHOW VARIABLES WHERE Variable_name IN ('innodb_ft_min_token_size', 'ngram_token_size', 'innodb_ft_enable_stopword');

ALTER TABLE products ADD FULLTEXT INDEX products_name_description_ft (name, description);
ALTER TABLE products ADD FULLTEXT INDEX products_name_ft (name);
```

- `MATCH()` must list **exactly** the columns of one index, otherwise error 1191. If you want to rank the name higher than the description, you need the second index too.
- The first full-text index on a table rebuilds it, and all full-text index builds block writes. Add them one at a time (InnoDB refuses two in one statement) and at a quiet hour.
- A table with a full-text index loses instant `ADD COLUMN`.

## 3. Know what is not in the index

| Searched text | Result with defaults | Why |
| --- | --- | --- |
| `x5`, `15`, `TV` | Nothing | InnoDB leaves out words under 3 characters (MyISAM: under 4) |
| `the`, `how`, `com`, `about` | Nothing | Stopword list. With `+how +learning` the whole query returns **nothing** |
| `wi-fi` | Nothing | Split into `wi` and `fi`, both too short |
| `shirt` | Not `shirts` | No word forms. `shirt*` finds both |
| `irt` | Not `shirt` | Only the beginning of a word can match |

To index shorter words set `innodb_ft_min_token_size = 2` in the configuration, restart, and rebuild every full-text index (`DROP INDEX` and `ADD FULLTEXT`). For a shop with names such as "15" or "x5" this is worth it. On managed databases it is set in the parameter group.

To use your own stopwords, or none, the setting must be active in the session **when the index is built**:

```sql
SET SESSION innodb_ft_enable_stopword = OFF;
ALTER TABLE products DROP INDEX products_name_ft;
ALTER TABLE products ADD FULLTEXT INDEX products_name_ft (name);
```

Chinese, Japanese and Thai have no spaces between words, so they need `WITH PARSER ngram`. The ngram parser also leaves out every piece that **contains** a stopword. With the default list, all pairs with `a` or `i` are missing, so turn stopwords off for Latin text. Urdu and Arabic use spaces and work with the default parser.

## 4. Turn user input into a query

Never pass raw input to `BOOLEAN MODE`. Even as a bound parameter, `C++`, `user@example.com` or a lone `"` gives a syntax error, because `+ - > < ( ) ~ * " @` are operators.

```php
/** Builds "+cotton* +shirt*" from user text. Returns null when nothing is searchable. */
function booleanQuery(string $input, int $minLength = 3): ?string
{
    $words = preg_split('/[^\p{L}\p{M}\p{N}]+/u', mb_strtolower($input), -1, PREG_SPLIT_NO_EMPTY) ?: [];
    $words = array_filter($words, fn (string $w) => mb_strlen($w) >= $minLength);
    $words = array_slice(array_values(array_unique($words)), 0, 8);

    return $words === [] ? null : implode(' ', array_map(fn (string $w) => "+{$w}*", $words));
}
```

- The `*` also protects: a word with `*` is not dropped as a stopword, so `+how*` does not empty the result.
- Short words are removed here, not required, because `+x5` would make the query return nothing. When a short word or a digit was removed, use the fallback in step 5.
- The limit of eight words keeps a pasted paragraph from becoming a slow query.

## 5. Query and rank

```sql
SELECT id, name,
       3 * MATCH(name) AGAINST('+cotton* +shirt*' IN BOOLEAN MODE)
         + MATCH(name, description) AGAINST('+cotton* +shirt*' IN BOOLEAN MODE) AS score
FROM products
WHERE MATCH(name, description) AGAINST('+cotton* +shirt*' IN BOOLEAN MODE)
ORDER BY score DESC, id DESC
LIMIT 20;
```

- Boolean mode does not sort by relevance. Natural language mode does, but only if the query has no other order. Always write `ORDER BY`.
- Scores mean something only inside one query. Do not show them, and do not set a fixed minimum.
- An `OR` between `MATCH` and another condition (`OR sku = ?`) makes MySQL scan the table. Use `UNION`, or run the code lookup first.
- MySQL uses only the full-text index for the table in this query. A filter such as `category_id = 5` is checked afterwards, so a common word together with a narrow filter is slow.

Search in this order in the application:

1. If the input looks like a code, try an exact match on SKU or number.
2. Full-text with `+word*` for each word.
3. If there are no results, the same words without `+`, so that any word may match.
4. If the words are too short, `name LIKE '%x5%'` with a `LIMIT`. Escape `%`, `_` and `\` in the input.

## 6. Freshness and maintenance

- New rows can be found only after the **commit**. A test that runs inside a transaction which is rolled back, the default in many frameworks, finds nothing. Commit in search tests.
- Deleted rows stay in the index files and are filtered out. After many changes run `OPTIMIZE TABLE` with `innodb_optimize_fulltext_only = ON`, several times on large tables.
- After a bulk import, run `ANALYZE TABLE`.

## Prove it

Run the 20 real searches again, and show expected against found. Include one with a stopword, one with two characters, one with `+` or `"`, one in the site's second language, and an empty string. Compare time with the old `LIKE` on production-size data.

## Report

Give the index statements, settings changed and whether a restart was needed, the query builder with its tests, the before and after table of the 20 searches, and the known limits such as spelling mistakes. Index builds and restarts on production need the user's approval.
