---
name: php-csv-processing
description: Reads and writes CSV files in plain PHP with the right encoding, delimiter, quoting and memory use, and protects exports against formula injection. Use when an import shows garbled letters or a strange first column name, Excel opens an export as one column or drops leading zeros, rows shift because of a comma or line break in a field, a large import runs out of memory, fgetcsv warns about the escape parameter, or exported cells start with = + - @. For Laravel imports use laravel-excel-import.
license: MIT
---

# PHP CSV processing

CSV has no single standard. Every file from a client, bank or marketplace is a small new format. Look at the real file before writing the parser, and assume the next file will differ.

## 1. Inspect the file first

Run the inspector on a real sample. It reads the file without changing it and reports BOM, line endings, likely delimiter, uneven rows, broken encoding and risky cells:

```bash
php scripts/csv-inspect.php customers.csv
```

The script is in [scripts/csv-inspect.php](scripts/csv-inspect.php). Exit code 1 means it found something to handle. Also ask the user where the file comes from and whether its layout changes; a bank export changes after their software update.

## 2. Read correctly

```php
function readCsv(string $path, string $delimiter = ','): Generator
{
    $handle = fopen($path, 'rb');
    if ($handle === false) {
        throw new RuntimeException("Cannot open $path");
    }
    try {
        $header = fgetcsv($handle, null, $delimiter, '"', '');
        if ($header === false) {
            return;
        }
        $header[0] = preg_replace('/^\xEF\xBB\xBF/', '', (string) $header[0]);
        $header = array_map(static fn ($h): string => strtolower(trim((string) $h)), $header);
        $line = 1;
        while (($row = fgetcsv($handle, null, $delimiter, '"', '')) !== false) {
            $line++;
            if ($row === [null]) {
                continue;
            }
            if (count($row) !== count($header)) {
                throw new UnexpectedValueException("Row $line has " . count($row) . ' fields, expected ' . count($header));
            }
            yield $line => array_combine($header, $row);
        }
    } finally {
        fclose($handle);
    }
}
```

- **Pass the escape character as `''`.** The default backslash is not part of the CSV format: a field like `"C:\"` swallows the rest of the line. PHP 8.4 deprecates relying on the default, so pass all four arguments everywhere.
- **Strip the BOM.** Excel adds one, and then the first header is not `id` but `\xEF\xBB\xBFid`, so `$row['id']` is missing.
- A blank line comes back as `[null]`. Skip it.
- `$line` counts records, not physical lines. A quoted field may contain a line break, so do not read with `fgets()` and `explode()`.
- Map columns by header name, not by position. Check that required headers exist and stop with a clear message if not.
- From PHP 8.6 the CSV methods of `SplFileObject` are deprecated. Use `fgetcsv()` on a stream.

## 3. Encoding

Files from Excel on Windows are often Windows-1252, and some Excel "Unicode text" exports are UTF-16 with tabs. Convert while reading, with a stream filter:

```php
$handle = fopen($path, 'rb');
stream_filter_append($handle, 'convert.iconv.Windows-1252/UTF-8', STREAM_FILTER_READ);
```

For UTF-16, open `php://filter/read=convert.iconv.UTF-16%2FUTF-8/resource=` followed by the path, and use a tab delimiter. Check a sample for `mb_check_encoding($cell, 'UTF-8')` after conversion; never guess per row.

## 4. Validate each row and keep going

An import that dies at row 40,000 with no report is the common complaint. For each row:

- trim cells, convert empty strings to `null` where the column allows it
- parse numbers and dates with explicit formats (`1.234,50` and `03/04/2026` depend on the country)
- collect errors as row number, column and message, and continue

Then decide with the user: import valid rows and return an error file, or import nothing if any row fails. For money and stock, all or nothing is usually right.

## 5. Large imports

- Stream with the generator above; memory stays flat whatever the file size.
- Insert in batches of 500 to 1,000 rows, each batch in a transaction, with prepared statements reused.
- Make it restartable: record the last finished line, or use a natural key with `INSERT ... ON DUPLICATE KEY UPDATE`, so a second run does not double the data.
- Run big imports from the command line or a queue, not in a web request.
- `LOAD DATA LOCAL INFILE` is much faster but needs local infile enabled on both client and server, which is a security setting. Ask before turning it on.

## 6. Write exports

```php
function csvCell(mixed $value): string
{
    $text = (string) $value;
    if ($text !== '' && !is_numeric($text) && strpbrk($text[0], "=+-@\t\r") !== false) {
        return "'" . $text;
    }

    return $text;
}

$out = fopen('php://output', 'wb');
header('Content-Type: text/csv; charset=utf-8');
header('Content-Disposition: attachment; filename="orders.csv"');
fwrite($out, "\xEF\xBB\xBF");
fputcsv($out, ['Order', 'Customer', 'Phone', 'Total'], ',', '"', '', "\r\n");
foreach ($orders as $order) {
    fputcsv($out, array_map(csvCell(...), [$order['number'], $order['customer'], $order['phone'], $order['total']]), ',', '"', '', "\r\n");
}
fclose($out);
```

- **Formula injection.** A customer named `=HYPERLINK(...)` becomes a live formula when staff open the export. Prefix text that starts with `=`, `+`, `-`, `@`, tab or carriage return with an apostrophe. Real numbers like `-50` stay numbers.
- **The BOM is for Excel.** Without it Excel shows UTF-8 text as garbled. Leave it out when a program, not a person, reads the file, and ask the receiving system.
- **Leading zeros.** Excel turns `03001234567` into a number and drops the zero. The file is right; tell users to import the column as text, or offer an XLSX export.
- In countries where the comma is the decimal separator, Excel expects `;`. Offer a choice, or ask which version the users have.
- Stream rows from the database in a loop; do not build a big array first.

## Report

State the detected encoding, delimiter and layout, the rules for each column, counts of imported, skipped and failed rows with the error file, and the injection protection on exports. Importing into the live database, and deleting or overwriting rows, needs the user's approval.
