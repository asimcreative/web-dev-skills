---
name: laravel-excel-import
description: Builds or fixes imports of large CSV and Excel files in Laravel with row-level error reports, low memory use and safe restarts. Use when an import times out, hits "Allowed memory size", stops halfway, creates duplicates when run again, loses leading zeros, shows dates as numbers like 45992, or fails with "too many placeholders". For CSV handling in plain PHP use php-csv-processing.
license: MIT
---

# Laravel Excel and CSV import

An import that works with 200 rows fails with 200,000 for three reasons: the file is loaded whole, one bad row stops everything, and nobody can run it again safely. Design for bad rows and for a second run from the start.

## 1. Look at the real file

Ask for an actual file, not a description. Check:

- Rows, columns, sheets, and whether the header is on the first row.
- Encoding (`file -i products.csv`), delimiter (Excel in many regions saves `;`), and a UTF-8 BOM in front of the first header.
- The natural key that identifies a row, such as SKU. Without one, a second run cannot be safe.
- Damage Excel already did: `00123` saved as `123`, phone numbers as `9.23E+11`, codes turned into dates. Code cannot repair this. Ask for a new export with those columns formatted as text.

Agree what happens to existing records (update, skip or report) and what a blank cell means (keep the old value or clear it). A wrong answer here destroys data quietly.

## 2. Pick the reader

| Case | Use |
| --- | --- |
| CSV of any size | `fgetcsv` in a loop, no package |
| Large XLSX | `openspout/openspout`, which streams rows |
| Small XLSX, styles, formulas, several sheets | `maatwebsite/excel` |

Laravel Excel 4 needs PHP 8.3 and Laravel 12 or newer; read its upgrade guide when coming from 3.1. It builds on PhpSpreadsheet, which keeps a lot per cell, so use `WithChunkReading` for big files. Recent OpenSpout releases need a newer PHP than 8.3, so let Composer pick a version that fits the server.

## 3. Shape of the work

1. The upload request validates type and size, stores the file on a private disk, creates an `imports` row and returns.
2. A queued job or command reads the file. The connection's `retry_after` must be longer than the job timeout, or a second worker starts the same import.
3. Progress (`last_record`, `ok`, `failed`, `status`) is saved after every batch.
4. The user gets counts and an error file.

## 4. The loop

```php
$header = fgetcsv($handle, escape: '');
$header = array_map(fn ($h) => strtolower(trim((string) $h, " \t\n\r\0\x0B\u{FEFF}")), $header ?: []);

$record = 1;
$batch = [];

while (($row = fgetcsv($handle, escape: '')) !== false) {
    if (++$record <= $import->last_record || $row === [null]) {
        continue;
    }

    $data = count($row) === count($header) ? array_combine($header, array_map('trim', $row)) : null;

    $error = $data === null
        ? 'Wrong number of columns'
        : Validator::make($data, $rules)->errors()->first();

    if ($error) {
        fputcsv($errors, [$record, $error, ...$row], escape: '');

        continue;
    }

    $batch[$data['sku']] = ['sku' => $data['sku'], 'name' => $data['name'], 'price' => $data['price']];

    if (count($batch) === 500) {
        $this->save($import, $batch, $record);
        $batch = [];
    }
}

$this->save($import, $batch, $record);
```

`save()` writes the rows and the checkpoint in one transaction, so a crash never separates them:

```php
DB::transaction(function () use ($import, $batch, $record) {
    if ($batch !== []) {
        DB::table('products')->upsert(array_values($batch), ['sku'], ['name', 'price']);
    }

    $import->update(['last_record' => $record]);
});
```

`$record` counts CSV records, not file lines. A quoted cell with a line break is one record over two lines, so name the column "record" in the error file.

## 5. Details that break imports

- **`upsert` needs a real unique index.** MySQL ignores the second argument and uses the table's unique keys. Without one you get plain inserts and duplicates.
- **`upsert` skips model events**, and `DB::table()` fills no timestamps. Reindex search and clear caches afterwards.
- **Key the batch by the natural key.** Two rows for one SKU in one statement fail on PostgreSQL.
- **Keep batches small.** MySQL allows 65,535 placeholders per statement, counted as rows times columns. 500 to 1,000 rows is a good size.
- **No query per row.** Load lookups such as category name to id once into an array, and check `exists` or `unique` against it rather than with validation rules that query each time.
- **Excel dates are serial numbers.** Let the reader convert them. For CSV demand one format with `date_format`; `03/04/2026` has two meanings.
- **State the number format.** `1,250.00` and `1.250,00` need an explicit rule.
- **Never use `insertOrIgnore` to skip bad rows.** On MySQL it also stores truncated or empty values without an error.
- **Error files are opened in Excel.** Prefix cells that start with `=`, `+`, `-` or `@` with a single quote, or a hostile row becomes a formula.

## 6. Prove it

- Dry run first: read and validate everything, write nothing, show the counts.
- Run twice: the second run must change no counts.
- Stop the worker halfway, start it again, compare totals.
- Watch `memory_get_peak_usage(true)` with ten times the expected rows. It should stay flat.
- Source records must equal created plus updated plus rejected plus duplicates in the file.

## Report

Give records read, created, updated and rejected with the top reasons, where the error file is, the key used, how to resume, and the peak memory and run time. Take a backup and get approval before importing into production tables.
