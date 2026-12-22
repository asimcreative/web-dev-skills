---
name: php-opcache-fpm-tuning
description: Sizes PHP-FPM pools and OPcache from measured memory and traffic, and makes deploys work with cached code. Use when the error log says "server reached pm.max_children setting", Nginx returns 502 or 504 under load, the server swaps or the OOM killer stops PHP, old code keeps running after a deploy, OPcache is full or restarting, or the user asks about JIT or FPM settings. For finding which request is slow use php-memory-profiling; for other gateway errors use nginx-502-504-debug.
license: MIT
---

# PHP OPcache and FPM tuning

Copied settings are the usual cause: `pm.max_children = 50` on a 2 GB server lets PHP take more memory than exists, and under load the server swaps instead of answering. Every number here comes from a measurement on the server itself.

## 1. Collect the facts

```bash
php-fpm8.4 -tt 2>&1 | grep -E 'pm\.|request_|listen ='
free -m
nproc
grep -c 'max_children' /var/log/php8.4-fpm.log
ps -C php-fpm8.4 -o rss= | sort -n | awk '{a[NR]=$1} END {print "workers", NR, "median MB", a[int(NR/2)+1]/1024, "max MB", a[NR]/1024}'
```

Adjust the binary and log names to the installed version. Note the other big users of memory on the same machine: MySQL, Redis, search engines, queue workers.

Turn on the status page for the pool, reachable only from localhost:

```ini
pm.status_path = /fpm-status
request_slowlog_timeout = 5s
slowlog = /var/log/php-fpm/$pool.slow.log
```

`curl -s 'http://127.0.0.1/fpm-status?full'` (through Nginx with an allow rule) shows `listen queue`, `max listen queue`, `max children reached`, `active processes` and `slow requests`. A queue above zero means requests are waiting for a free worker.

## 2. Size pm.max_children

```text
max_children = (RAM for PHP) / (memory per worker)
```

- **RAM for PHP** is total memory minus the OS, database and caches, minus some margin. On a 4 GB server that also runs MySQL with a 1 GB buffer pool, PHP may get about 2 GB.
- **Memory per worker** is the median from the busy period, not right after a restart. RSS counts the shared OPcache memory in every process, so it overstates; the `Pss` value in `/proc/PID/smaps_rollup` is more exact.
- More children than CPU cores is normal, because workers mostly wait on the database and the network. Too many cause swapping, which is worse than a queue.

If the result is small, find out why workers are big (php-memory-profiling) before buying more RAM. A few report pages with a high `memory_limit` can go to a separate pool.

**Process manager:**

| Mode | Use when |
| --- | --- |
| `static` | Dedicated server, steady traffic; no spawn delay |
| `dynamic` | Shared server with other services; set spare servers to a few per core |
| `ondemand` | Many small sites on one box; first request after idle pays the start |

Set `pm.max_requests = 500` or similar to recycle workers that slowly leak memory.

## 3. Timeouts that agree

From inside out: PHP `max_execution_time` < FPM `request_terminate_timeout` < Nginx `fastcgi_read_timeout`. If Nginx gives up first, the user gets a 504 while PHP keeps running and may still finish the order. If FPM kills first, the log shows "execution timed out" and the user gets a 502.

On the usual non-thread-safe Linux builds, `max_execution_time` counts CPU time, not time waiting for the database or an API. `request_terminate_timeout` counts wall time, so it is the one that really protects the pool.

Long tasks (imports, reports) belong in a queue or CLI, not in a request with a 10-minute timeout.

## 4. OPcache

```ini
opcache.enable = 1
opcache.memory_consumption = 256
opcache.interned_strings_buffer = 32
opcache.max_accelerated_files = 50000
opcache.validate_timestamps = 0
```

Check real use through the web server, because the CLI has its own cache:

```php
$s = opcache_get_status(false);
printf(
    "used %d MB, free %d MB, wasted %.1f%%, scripts %d of %d, strings %d of %d MB, restarts %d, hit rate %.1f%%\n",
    $s['memory_usage']['used_memory'] / 1048576,
    $s['memory_usage']['free_memory'] / 1048576,
    $s['memory_usage']['current_wasted_percentage'],
    $s['opcache_statistics']['num_cached_scripts'],
    $s['opcache_statistics']['max_cached_keys'],
    $s['interned_strings_usage']['used_memory'] / 1048576,
    $s['interned_strings_usage']['buffer_size'] / 1048576,
    $s['opcache_statistics']['oom_restarts'] + $s['opcache_statistics']['hash_restarts'],
    $s['opcache_statistics']['opcache_hit_rate'],
);
```

- Count the PHP files including `vendor/` (`find . -name '*.php' | wc -l`) and set `max_accelerated_files` above that.
- Restarts greater than 0 mean the cache filled up and was emptied under load. Raise the memory.
- Since PHP 8.5, OPcache is always built in and loaded; remove `zend_extension=opcache` lines, which now emit a warning. `opcache.enable` still works.
- The shared memory is created once by the FPM master, so `opcache.memory_consumption` set per pool with `php_admin_value` never takes effect. Before 8.5 it failed silently; from 8.5 it reports a failure. Set it in the main `php.ini`.

## 5. Deploys with validate_timestamps = 0

With timestamps off, PHP never notices new files. After every deploy reload FPM (`systemctl reload php8.4-fpm`), which is graceful, or call `opcache_reset()` through a protected web endpoint. Running `opcache_reset()` from the CLI clears only the CLI cache.

With symlink deploys (`current -> releases/42`), OPcache and the realpath cache may keep serving the old release. In Nginx pass `$realpath_root` instead of `$document_root` for `SCRIPT_FILENAME` and `DOCUMENT_ROOT`, and reload FPM after switching the link.

`opcache.preload` can speed up large frameworks but needs an FPM restart for every change, and does not work on Windows. Measure before using it.

## 6. JIT

The JIT helps CPU-heavy work such as image math or long calculations. Typical web pages wait on the database and gain little. From PHP 8.4 it is off by default with `opcache.jit=disable`; enable it with `opcache.jit=tracing` and keep `opcache.jit_buffer_size` (64M by default). Turn it on only after a load test shows a gain, and check that extensions such as Xdebug or some profilers are not loaded, since they disable it.

## 7. Verify under load

Change one setting, reload, and load test the real pages with a tool such as k6 or wrk against a staging copy at the expected peak. Watch the FPM status page, `free -m` and swap during the test. Success is: no listen queue at peak, no swap, no OPcache restarts, and stable response times.

## Report

Give the measurements (RAM, worker size, file count, current peak), the old and new values with the calculation, the deploy step for cache reset, and before and after load test results. Reloading or restarting FPM on a live server needs the user's approval and a quiet moment.
