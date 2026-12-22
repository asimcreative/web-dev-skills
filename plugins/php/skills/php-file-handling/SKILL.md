---
name: php-file-handling
description: Reads, writes, locks, streams and serves files in PHP safely, including large files, temp files, atomic writes, downloads and paths built from user input. Use when a script runs out of memory on a big file, two requests corrupt the same file, a half-written file was read, a download is broken or slow, uploads or ZIP entries can escape their folder, or errors such as "Allowed memory size exhausted", "Permission denied" when opening a file or "open_basedir restriction in effect" appear.
license: MIT
---

# PHP file handling

File code works in testing because one request at a time touches small files. In production two requests write at once, the file is 2 GB, the disk is full, and a file name comes from the user.

## 1. Paths from outside

Any part of a path that a user, an upload, a ZIP entry or a database row can change is an attack on your file system until checked.

```php
function safePath(string $baseDir, string $relative): string
{
    $base = realpath($baseDir);
    if ($base === false || str_contains($relative, "\0")) {
        throw new InvalidArgumentException('Bad path.');
    }
    $full = realpath($base . DIRECTORY_SEPARATOR . $relative);
    if ($full === false || !str_starts_with($full, $base . DIRECTORY_SEPARATOR)) {
        throw new InvalidArgumentException('Path outside the allowed folder.');
    }

    return $full;
}
```

- Compare with the trailing separator. Otherwise `/srv/uploads-old` passes a check for `/srv/uploads`.
- `realpath()` returns `false` for files that do not exist yet. For a new file, check the real path of its folder, then add a file name you made yourself.
- Better than checking: do not use the name at all. Store files under a random name or the record id, and keep the original name in the database for display.
- Never pass user input to `include`, `require`, `file_get_contents()` with a URL wrapper, or `unlink()`. Wrappers such as `php://filter` and `phar://` turn a read into code execution.

## 2. Large files

`file()`, `file_get_contents()` and `fread($h, filesize(...))` load everything. Stream instead:

```php
function lines(string $path): Generator
{
    $handle = fopen($path, 'rb');
    if ($handle === false) {
        throw new RuntimeException("Cannot open $path");
    }
    try {
        while (($line = fgets($handle)) !== false) {
            yield rtrim($line, "\r\n");
        }
    } finally {
        fclose($handle);
    }
}
```

- Copy with `stream_copy_to_stream()`, which never holds the whole file.
- Count memory in the right unit: a 300 MB CSV read into an array needs far more than 300 MB.
- For downloads that take minutes, `max_execution_time` usually does not count time spent waiting for I/O on Linux, but the web server and FPM `request_terminate_timeout` do.

## 3. Writing without corruption

**Readers must never see half a file.** Write to a temporary file in the same folder, then rename:

```php
function writeAtomic(string $path, string $data): void
{
    $tmp = tempnam(dirname($path), '.tmp-');
    if ($tmp === false || file_put_contents($tmp, $data) !== strlen($data)) {
        @unlink((string) $tmp);
        throw new RuntimeException("Cannot write $path");
    }
    chmod($tmp, 0644);
    if (!rename($tmp, $path)) {
        @unlink($tmp);
        throw new RuntimeException("Cannot replace $path");
    }
}
```

- Same folder means same file system; a rename across disks is a copy and not atomic.
- `tempnam()` creates the file with mode 0600, so set the final mode before renaming.
- If the folder does not exist, `tempnam()` silently uses the system temp folder with a notice. That breaks the rename trick.
- `file_put_contents()` returns the byte count. On a full disk it can be fewer than you asked for.

**Two writers on the same file** need a lock, held during the whole read and change:

```php
$handle = fopen($counterFile, 'c+');
if ($handle === false || !flock($handle, LOCK_EX)) {
    throw new RuntimeException('Cannot lock counter.');
}
try {
    $value = (int) stream_get_contents($handle) + 1;
    ftruncate($handle, 0);
    rewind($handle);
    fwrite($handle, (string) $value);
    fflush($handle);
} finally {
    flock($handle, LOCK_UN);
    fclose($handle);
}
```

- Mode `c+` opens without truncating. `w` empties the file before you hold the lock.
- Locks are advisory: only code that also calls `flock()` waits. They are unreliable on NFS and do not work across servers. With more than one server, use the database.
- `LOCK_EX | LOCK_NB` returns at once; the third argument tells you if it would block. Use it for "only one copy of this cron job".
- For counters, sequences and anything with money, a database row is better than a file.

## 4. Temporary files

- `tmpfile()` is deleted when closed or when the script ends, also after a crash. Prefer it.
- `php://temp/maxmemory:5242880` stays in memory up to 5 MB, then moves to disk.
- Named files from `tempnam()` must be removed in `finally`. Old ones fill `/tmp` and break uploads for the whole server.
- `sys_get_temp_dir()` may be shared with other sites on the server. Do not put private data there with a guessable name.

## 5. Serving a file

```php
$path = safePath(STORAGE_DIR, $document->storedName);
while (ob_get_level() > 0) {
    ob_end_clean();
}
header('Content-Type: application/pdf');
header('Content-Length: ' . filesize($path));
header('Content-Disposition: attachment; filename="invoice.pdf"; filename*=UTF-8\'\'' . rawurlencode($document->displayName));
header('X-Content-Type-Options: nosniff');
readfile($path);
exit;
```

- Check the user's right to this file first. Files in a public folder skip all checks; keep them outside the document root.
- Output buffers in the stack copy the whole file into memory, and any stray space before it corrupts the download. Clear them first.
- `session_write_close()` before a long download, or the user's other tabs wait for the session lock.
- For big files let the web server send it: `X-Accel-Redirect` on Nginx, `X-Sendfile` on Apache with the module.
- Set the type yourself. Never send an uploaded HTML or SVG file inline from your own domain.

## 6. Errors

Most file functions return `false` and print a warning. Check every return, and read `error_get_last()['message']` for the reason. Typical causes:

| Message | Cause |
| --- | --- |
| Permission denied | Web user differs from the owner (FTP, deploy user, cron as root). See linux-permissions-fix |
| open_basedir restriction in effect | Path outside the allowed list; also hits `/tmp` |
| No such file or directory | Relative path resolved from another working directory; use `__DIR__` |
| Stale results after a change | `stat()` cache; call `clearstatcache()` |

From PHP 8.6, `fclose()`, `file_put_contents()` and `copy()` also return `false` when the final flush fails, and file functions throw `ValueError` on a path containing a NUL byte.

## Report

List the paths that came from outside and how each is checked now, the writes made atomic or locked, peak memory before and after on the largest real file, and where temporary files go and are cleaned. Deleting or moving existing user files needs the user's approval.
