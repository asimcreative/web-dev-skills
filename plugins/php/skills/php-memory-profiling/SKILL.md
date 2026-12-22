---
name: php-memory-profiling
description: Finds why PHP code is slow or uses too much memory by measuring with memory_get_peak_usage, hrtime, Xdebug or SPX profiles and FPM slow logs, then fixing the largest cost. Use when a script dies with "Allowed memory size of ... bytes exhausted", a queue worker or daemon grows until it is killed, an export or report gets slower with data size, a page is slow but the database looks fine, or the user asks to profile or optimize PHP. For slow SQL use mysql-slow-log-triage or mysql-explain-reader.
license: MIT
---

# PHP memory and speed profiling

Guessing is the usual mistake: someone rewrites a loop that takes 2% of the time. Measure, change one thing, and measure again with the same input.

## 1. Reproduce with numbers

Pick one slow request or job and a fixed input that shows the problem, ideally production-sized data on a copy. Record the baseline:

```php
$start = hrtime(true);
memory_reset_peak_usage();

runTheThing();

printf(
    "%.1f ms, peak %.1f MB, now %.1f MB\n",
    (hrtime(true) - $start) / 1e6,
    memory_get_peak_usage() / 1048576,
    memory_get_usage() / 1048576,
);
```

- `memory_get_peak_usage()` without `true` measures what PHP uses; with `true` it measures what PHP took from the system. The limit applies to the second, so it is the one in the error message.
- `memory_reset_peak_usage()` exists since PHP 8.2. Use it to measure stages one after another.
- Run it three times. The first run fills OPcache and file caches.

## 2. Split the time

Before any profiler, see where the time goes:

| Check | Tells you |
| --- | --- |
| Time inside database calls (log around `execute()`) | Whether PHP is even the problem |
| Number of queries per request | N+1 patterns: 500 small queries cost more than one big one |
| Time in HTTP calls to other services | Waiting, not CPU |
| CPU time (`getrusage()`) against wall time | Low CPU and high wall time means waiting on I/O, locks or the network |

If most time is waiting, a PHP profiler will not help. Fix the queries, add timeouts, or move the call to a queue.

## 3. Profile the PHP part

Never enable a profiler for all production traffic. Use it on a copy, or trigger it for single requests.

**Xdebug** writes cachegrind files for tools such as KCachegrind, QCachegrind or PhpStorm:

```ini
xdebug.mode = profile
xdebug.start_with_request = trigger
xdebug.output_dir = /tmp/xdebug
```

Request the page with `?XDEBUG_TRIGGER=1`, or run `XDEBUG_TRIGGER=1 php script.php`. Under systemd, PHP-FPM often has a private `/tmp`, so the files land in a folder like `/tmp/systemd-private-*-php-fpm.service-*/tmp/xdebug`. Xdebug slows everything down by a large factor, and functions with many small calls look worse than they are. Use the result to find the hot path, then confirm with plain timing.

**SPX** has less overhead and a web UI with a timeline and memory per function; run `SPX_ENABLED=1 SPX_REPORT=full php script.php`. Its web UI must stay behind `spx.http_key` and an IP allow list. Commercial profilers (Blackfire, Tideways) are fine in production with sampling.

Read the profile by **inclusive** time from the top: follow the most expensive child until a function's own time is large. That is the place to change.

## 4. Memory: find the big holder

Typical causes, roughly in order:

- **Whole results in memory.** `fetchAll()`, `file()`, `json_decode()` of a huge file, building a full array before writing it out. Stream: loop over the statement, read line by line, write each row as you go. With MySQL, also use an unbuffered query on a separate connection for very large results.
- **Copies.** `array_map()` and `array_filter()` on a big array create a second one; doing three in a row holds several at once. A `foreach` that changes items in place uses one.
- **Strings built by `.=`** for a large export. Write to a stream instead.
- **Objects for every row.** An ORM entity per row costs far more than an array. For reports, select only the needed columns as arrays.
- **Images.** A decoded photo needs width times height times about 5 bytes (see php-image-processing).

Find the line with stage measurements: print `memory_get_usage()` after each step and watch for the jump.

## 5. Memory: leaks in long-running workers

A worker that grows by a little per job and is killed after hours keeps something from every job. To find it:

1. Log `memory_get_usage()` after each job, plus `gc_collect_cycles()` once to see whether the growth is real or just uncollected cycles.
2. Run the same job 1,000 times in a loop. Steady growth per job is a leak; growth that stops is a cache filling up.
3. Look for anything static or global that collects: in-memory caches without a size limit, query or event logs kept by a framework in debug mode, listeners added on each job, logger buffers, arrays used as "seen ids".

Fixes: cap or clear caches between jobs, turn off debug query logging in workers, and set a job limit so the supervisor restarts the worker regularly. A restart limit is a safety net, not the fix.

Raising `memory_limit` is right only when the job truly needs the memory and runs rarely. For web requests, raising it lets fewer FPM workers fit in RAM (see php-opcache-fpm-tuning).

## 6. Speed fixes that usually matter

- Lookups in a loop: `in_array()` over a big list is slow; build a key map once and use `isset($map[$key])`.
- Repeated work: the same query, regex compile or date parsing inside a loop. Move it out.
- Sorting with a comparison that does heavy work per call. Compute the sort key once.
- Many small file reads or remote calls. Batch them.
- Check that OPcache is on for the web server. Without it, every request compiles all files.

Micro changes, such as single against double quotes, `count()` in the loop condition, or `++$i`, do not matter. Do not spend review time on them.

## 7. Prove the change

Run the same input as in step 1 and compare time and peak memory, three runs each. Check that the output is byte-identical to before, for example with a checksum of the export. Then watch the production numbers (FPM slow log, worker memory) for a few days.

## Report

Give the baseline and final numbers on the same input, the profile finding that pointed to the change, what was changed and why, the output comparison, and remaining costs that are outside PHP (database, remote services). Enabling a profiler on a production server needs the user's approval.
