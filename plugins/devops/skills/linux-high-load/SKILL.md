---
name: linux-high-load
description: Finds which process, query or visitor is using CPU, memory or disk IO on a Linux web server and fixes the cause. Use when load average is high, a server is slow or freezes, top shows php-fpm, mysqld or kswapd0 at the top, processes are "Killed" by the OOM killer, or a VPS shows high steal or iowait.
license: MIT
---

# High load on a Linux server

"Load is 12" says nothing by itself. Load counts processes that want CPU **and** processes stuck waiting for disk, so a server can have load 40 with an idle CPU. Find which resource is short before restarting anything.

## 1. Capture the evidence first

A restart hides the cause. Save this, then act:

```bash
{ date; uptime; nproc; free -m; vmstat 1 5; head -n 20 /proc/pressure/{cpu,memory,io}
  ps -eo pid,ppid,user,stat,wchan:20,pcpu,rss,etime,args --sort=-pcpu | head -n 30
  ps -eo pid,user,rss,etime,args --sort=-rss | head -n 20
  ss -s; } > ~/load-$(date +%F-%H%M).txt 2>&1
```

## 2. Name the resource

| Sign | Short of | Go to |
| --- | --- | --- |
| `vmstat` `r` well above `nproc`, `us` high | CPU, in applications | Step 3 |
| `sy` high | Kernel work: forking, networking, swapping | Step 3, count processes |
| `b` above 0, `wa` high, `D` states in `ps` | Disk | Step 5 |
| `si` and `so` not zero all the time | Memory, seen as disk load | Step 4 |
| `st` above a few percent | The physical host is overcommitted, or CPU credits are used up | Provider or plan |
| All quiet but the site is slow | Waiting on locks, an outside API or the worker limit | Step 6 |

`/proc/pressure` gives the clearest answer: `some avg60` is the share of the last minute in which at least one task waited for that resource. Compare load with `nproc`: 4 on eight cores is healthy.

`ps` shows CPU averaged over a process's life. For current use take `top -b -n 2 -d 2`, and read the second block.

## 3. CPU

**PHP-FPM.** Many busy workers are a result. Find which requests are behind them:

- Access log for the last minutes: top URLs and top clients (see linux-log-investigation). One crawler on a filter page, `xmlrpc.php`, `wp-login.php` or a search URL is the most common cause.
- FPM status page or slow log: set `request_slowlog_timeout = 5s` and `slowlog` in the pool. It writes a PHP stack trace for each slow request.
- `sudo strace -c -p PID` for ten seconds shows whether one process computes or waits. It slows the process, so keep it short.

**MySQL.** High CPU in `mysqld` is almost always a query without a good index:

```sql
SELECT id, user, db, time, state, LEFT(info, 200) AS query
FROM information_schema.processlist
WHERE command <> 'Sleep' ORDER BY time DESC LIMIT 20;
```

Many copies of one query mean a cache expired or a page is under attack. Run `EXPLAIN` on it. Kill a `SELECT` if needed. Do not kill a long `UPDATE` or `ALTER` casually: the rollback can take longer than the statement.

**Unknown process** with a random name, running from `/tmp`, `/dev/shm` or a web user's home, at 100% CPU: treat it as a break-in. Record `ls -l /proc/PID/exe`, the command line, the parent and `ss -tpn`. Check the cron of every user. Killing it alone brings it back.

## 4. Memory

```bash
free -m
sudo journalctl -k --since '-1 day' | grep -iE 'out of memory|oom-kill|killed process'
ps -C php-fpm8.4 -o rss= | awk '{s+=$1; n++} END {if (n) printf "%d workers, %.0f MB average, %.0f MB total\n", n, s/n/1024, s/1024}'
```

- Read `available`, not `free`. Linux uses spare memory for file cache on purpose.
- The process that was killed is the largest, not always the guilty one. MySQL dies because PHP grew.
- Size the pool: `pm.max_children` = memory left for PHP divided by the average worker size. RSS counts shared memory more than once, so this is a safe estimate. Raising `max_children` on a server that is already swapping makes everything slower.
- Check the total of all pools, not one. Ten sites with 20 children each can ask for ten times the memory.
- A worker that grows for hours has a leak. `pm.max_requests = 500` hides it for FPM; queue workers need `--max-jobs` or `--max-time`.
- `kswapd0` using CPU means memory pressure, not a CPU problem.

## 5. Disk

```bash
iostat -xz 2 5
sudo iotop -oPa -n 5 -b
```

`iostat` comes from `sysstat`. Look at `await` (time per request) rather than `%util`, which says little on SSD and network disks. Usual causes: a backup or `du` running in office hours, queries that build temporary tables on disk, swapping, verbose logs, or a cloud volume that ran out of burst credit. Move the job, or run it with `ionice -c3 nice -n 19`.

## 6. Quiet server, slow site

All FPM workers can be asleep, waiting for a payment API without a timeout. The FPM log says `server reached pm.max_children`, CPU is idle and Nginx returns 504. The fix is a short timeout and moving the call to a queue, not more workers. In MySQL, look for `Waiting for table metadata lock`, and for idle transactions left open.

## 7. Relief, then cure

Safe quick relief, in order: block or rate-limit the abusive client, stop the heavy job, kill the one bad query, serve cached pages. Restarting PHP-FPM buys minutes and drops running requests. Restarting MySQL empties its cache and usually makes the next ten minutes worse.

Then fix the cause: an index, a timeout, a cache, a rate limit, a schedule. Suggest a larger server only when the numbers show real demand after that. Compare the same figures again at the same time of day.

Install `sysstat` and enable its collection, so the next incident has a history (`sar -q`, `sar -r`).

## Report

Give the time line, the short resource with figures, the responsible process, URL, query or client, what was changed for relief, the lasting fix, and before and after numbers. Get approval before killing database writes, restarting MySQL or changing pool sizes in production.
