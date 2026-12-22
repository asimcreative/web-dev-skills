---
name: php-error-debugging
description: Traces a PHP white screen, HTTP 500 or 502 to its cause by finding the right log first. Use when a page is blank, the server says "500 Internal Server Error" with nothing in the log, errors appear only on the live server, or the log shows "PHP Fatal error", "Allowed memory size exhausted", "Maximum execution time exceeded", "Class not found" or "child exited on signal 11". For error handling design use php-exceptions-design.
license: MIT
---

# PHP error debugging

A blank page or a bare 500 is almost never a mystery once the right log is open. Most time is lost reading the wrong one, or switching on `display_errors` on a live site.

## 1. Find where errors go

Ask the running web server, not the CLI, which has a different `php.ini`. A temporary admin-only file, removed afterwards:

```php
<?php
header('Content-Type: text/plain');
echo PHP_VERSION, ' ', PHP_SAPI, PHP_EOL;
echo 'ini: ', php_ini_loaded_file(), PHP_EOL;
foreach (['log_errors', 'error_log', 'display_errors', 'error_reporting', 'memory_limit', 'max_execution_time', 'open_basedir'] as $key) {
    echo $key, ' = ', var_export(ini_get($key), true), PHP_EOL;
}
```

Then look in order:

| Log | Typical location | Holds |
| --- | --- | --- |
| PHP `error_log` setting | Path from above; empty means the SAPI's own log | PHP warnings and fatal errors |
| PHP-FPM log | `/var/log/php*-fpm.log` | Crashed workers, timeouts, "max_children reached" |
| Web server error log | `/var/log/nginx/error.log`, Apache `error_log` | 502 and 504 causes, `.htaccess` errors, upstream messages |
| Application log | `storage/logs`, `var/log` | Exceptions the app caught and logged |
| cPanel | `error_log` file inside the folder of the script | PHP errors per folder |

If `log_errors` is off or the file is not writable by the PHP user, nothing is written anywhere. Fix that first, since every later step depends on it.

## 2. Reproduce and read the first error

Trigger the request again and read the newest entries with time stamps. The **first** error of the request is the cause; the ten after it are often consequences ("headers already sent", "undefined variable" after a failed include).

To see errors for yourself only, never for visitors:

- Run the same code from the CLI with the web server's user: `sudo -u www-data php -d display_errors=1 script.php`. Mind that CLI and FPM may load different extensions and ini files.
- Or log more on staging with `error_reporting = E_ALL`.

Never commit `ini_set('display_errors', '1')`, and remove debugging output such as `var_dump` before leaving.

## 3. Match the message

| Message or symptom | Likely cause | Check |
| --- | --- | --- |
| `Allowed memory size of N bytes exhausted` | Data loaded whole, or a loop that grows | The line given; see php-memory-profiling |
| `Maximum execution time of 30 seconds exceeded` | Slow query, remote call without timeout, endless loop | Slow log of FPM; timeouts on HTTP calls |
| `Class "X" not found` only on Linux | File or folder name case differs from the class | `composer dump-autoload --optimize --strict-psr` |
| `Class "X" not found` after deploy | `vendor` not updated, or an old autoloader in OPcache | `composer install`; reload FPM |
| `syntax error, unexpected ...` on a correct file | The server runs an older PHP than the code needs | `php -v` of the web SAPI |
| `Call to undefined function mb_strlen()` or `imagecreatetruecolor()` | Extension not loaded for that SAPI | `php -m` and the web info page |
| `Permission denied` / `failed to open stream` | Owner or mode of a file or folder | User of the FPM pool; see linux-permissions-fix |
| `open_basedir restriction in effect` | Path outside the allowed list, often `/tmp` | `open_basedir` value |
| `Cannot modify header information - headers already sent by (output started at file:line)` | Output before `header()` | That file and line: blank line, BOM, echo, notice |
| `Uncaught TypeError` after a PHP upgrade | Null or wrong type passed to a typed function | See php-version-upgrade |
| `child N exited on signal 11 (SIGSEGV)` in FPM log | PHP or an extension crashed | Recent extension updates; disable extensions one by one on staging |
| CLI exit code 134, or FPM reports signal 6 (SIGABRT) | Hard out-of-memory abort, which PHP 8.6 and later end with `abort()` | Memory use of that request and of the server |
| 500 with nothing in any PHP log | Web server failed before PHP: bad `.htaccess`, `php_value` under FPM | Web server error log |
| Blank page, status 200 | Output buffer swallowed a fatal error, or the code exits early | Turn on logging; search for `exit` and `@` |

On PHP 8.5 and later, fatal errors include a stack trace by default (`fatal_error_backtraces`), so a timeout or memory error shows the path that led to it.

## 4. When the message is not enough

- **Errors hidden by `@`.** The `@` operator suppresses warnings that would explain a later failure. Search the code path for `@` and look at `error_get_last()` right after the suppressed call.
- **Only some requests fail.** Compare failing and working requests: user role, data, language, which server behind the load balancer. Mixed servers with different PHP or extension versions explain many "random" errors.
- **Only after deploy.** List what changed: code, `composer.lock`, `php.ini`, environment variables, cached config. Roll back one thing on staging until it works.
- **Started without a deploy.** Disk full (`df -h`), certificate expired, a remote API changed, a cron filled a table, or the host upgraded PHP.

Add a log line with the request id and the values involved at the point of failure. A real value beats a guess about it.

## 5. Fix and confirm

Fix the cause, not the message: a wrong type means find where the bad value enters. Then repeat the exact request, check that the log stays quiet for it, and look at the log again an hour later. Write a test that repeats the failing input if the code has tests.

## Report

State the log where the error was found with the exact message and time, the cause, the fix, how it was confirmed, and other errors noticed in the log that need attention. Changing `php.ini`, restarting services or deploying a fix on production needs the user's approval.
