<?php

declare(strict_types=1);

// Usage: php csv-inspect.php file.csv [max_rows]
// Reports encoding, BOM, line endings, likely delimiter, uneven rows and risky cells.
// Reads the file as a stream and never changes it. Exit code 1 means problems were found.

if ($argc < 2 || !is_file($argv[1])) {
    fwrite(STDERR, "Usage: php csv-inspect.php file.csv [max_rows]\n");
    exit(2);
}
$path = $argv[1];
$maxRows = isset($argv[2]) ? max(1, (int) $argv[2]) : 100000;
$problems = 0;

$handle = fopen($path, 'rb');
if ($handle === false) {
    fwrite(STDERR, "Cannot open $path\n");
    exit(2);
}
$head = (string) fread($handle, 65536);
rewind($handle);

$boms = ["\xEF\xBB\xBF" => 'UTF-8', "\xFF\xFE" => 'UTF-16LE', "\xFE\xFF" => 'UTF-16BE'];
$bom = 'none';
foreach ($boms as $bytes => $name) {
    if (str_starts_with($head, $bytes)) {
        $bom = $name;
    }
}
printf("BOM: %s\n", $bom);
if (str_starts_with($bom, 'UTF-16')) {
    echo "UTF-16 file: convert to UTF-8 before parsing (see SKILL.md).\n";
    exit(1);
}

$crlf = substr_count($head, "\r\n");
$lf = substr_count($head, "\n") - $crlf;
$cr = substr_count($head, "\r") - $crlf;
printf("Line endings in first 64 KB: CRLF %d, LF %d, CR only %d\n", $crlf, $lf, $cr);
if ($cr > 0 && $crlf + $lf === 0) {
    echo "Old Mac line endings: fgetcsv() will see one long row.\n";
    $problems++;
}

$sample = $head;
if (strlen($sample) === 65536) {
    $sample = substr($sample, 0, (int) strrpos($sample, "\n"));
}
$candidates = [',' => 0, ';' => 0, "\t" => 0, '|' => 0];
$sampleLines = array_slice(explode("\n", $sample), 0, 20);
foreach (array_keys($candidates) as $d) {
    $counts = array_map(static fn (string $l): int => substr_count($l, $d), array_filter($sampleLines, static fn (string $l): bool => trim($l) !== ''));
    $candidates[$d] = $counts === [] ? 0 : min($counts);
}
arsort($candidates);
$delimiter = (string) array_key_first($candidates);
printf("Likely delimiter: %s\n", $delimiter === "\t" ? 'TAB' : $delimiter);

$rowNo = 0;
$width = null;
$uneven = 0;
$risky = 0;
$zeros = 0;
$badUtf8 = 0;
while ($rowNo < $maxRows && ($row = fgetcsv($handle, null, $delimiter, '"', '')) !== false) {
    $rowNo++;
    if ($row === [null]) {
        continue;
    }
    $width ??= count($row);
    if (count($row) !== $width) {
        if (++$uneven <= 5) {
            printf("Row %d has %d fields, header has %d\n", $rowNo, count($row), $width);
        }
    }
    foreach ($row as $cell) {
        $cell = (string) $cell;
        if (!mb_check_encoding($cell, 'UTF-8') && ++$badUtf8 === 1) {
            printf("Row %d is not valid UTF-8 (probably Windows-1252)\n", $rowNo);
        }
        if ($cell !== '' && strpbrk($cell[0], "=+-@\t\r") !== false && !is_numeric($cell)) {
            $risky++;
        }
        if (preg_match('/^0\d{3,}$/', $cell) === 1) {
            $zeros++;
        }
    }
}
fclose($handle);

printf("Rows read: %d\n", $rowNo);
printf("Rows with a different field count: %d\n", $uneven);
printf("Cells that are not valid UTF-8: %d\n", $badUtf8);
printf("Cells starting with = + - @ tab or CR: %d\n", $risky);
printf("Numbers with leading zeros (phone, CNIC, postcode): %d\n", $zeros);
$problems += ($uneven > 0 ? 1 : 0) + ($badUtf8 > 0 ? 1 : 0);
exit($problems > 0 ? 1 : 0);
