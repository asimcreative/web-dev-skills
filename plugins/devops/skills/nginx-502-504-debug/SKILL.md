---
name: nginx-502-504-debug
description: Finds why Nginx returns 502 Bad Gateway, 503, 504 Gateway Timeout or 499 in front of PHP-FPM, Node or another upstream, using the exact error log line. Use for "connect() failed (111)", "upstream prematurely closed connection", "upstream timed out (110)", "too big header", "no live upstreams", "server reached pm.max_children", random 502 on POST requests, or Cloudflare 520 to 524.
license: MIT
---

# Nginx gateway errors

The 502 page is written by Nginx about somebody else. Raising timeouts or restarting PHP hides the reason. The error log names it in one line.

## 1. Get the line

```bash
sudo nginx -T 2>/dev/null | grep -E 'error_log|fastcgi_pass|proxy_pass|_read_timeout'
sudo tail -n 200 /var/log/nginx/error.log | grep -E 'upstream|connect\(\)|recv\(\)'
awk '$9 ~ /^(499|50[234])$/ {split($7, u, "?"); print $9, u[1]}' /var/log/nginx/access.log | sort | uniq -c | sort -rn | head
```

Then ask: every request or some? One URL or all? Since a deploy, an upgrade, or a certain hour? Who made the page? If the response has no line in the Nginx log, it came from a CDN or load balancer in front.

## 2. Read the message

| Error log says | Status | Meaning |
| --- | --- | --- |
| `connect() to unix:/run/php/... failed (2: No such file or directory)` | 502 | FPM is stopped, or the socket name has another PHP version after an upgrade |
| `connect() ... failed (13: Permission denied)` | 502 | Socket owner or mode, or SELinux (`setsebool -P httpd_can_network_connect 1` for network upstreams) |
| `connect() to unix:... failed (11: Resource temporarily unavailable)` | 502 | FPM is full and its waiting line is full too |
| `connect() failed (111: Connection refused)` | 502 | Nothing listens there: app crashed, wrong port, or `localhost` became `::1` |
| `upstream prematurely closed connection` or `recv() failed (104: Connection reset by peer)` | 502 | The worker died or closed the connection during the request |
| `upstream sent too big header while reading response header` | 502 | Large cookies or headers. Adjust buffers, then ask why they are large |
| `upstream timed out (110) while reading response header from upstream` | 504 | The app is connected but slow |
| `upstream timed out (110) while connecting to upstream` | 504 | Network, firewall or wrong address |
| `no live upstreams while connecting to upstream` | 502 | All servers were marked failed. Look at the errors before this line |
| `host not found in upstream` | Nginx does not start | DNS name in the config cannot be resolved |

**499** means the client gave up first. Many of them point to slowness, the same cause as a 504. **503** from Nginx is usually `limit_req` or `limit_conn`; otherwise the application sent it, for example in maintenance mode. "File not found." with status 404 and `Primary script unknown` is a wrong `SCRIPT_FILENAME`, not a gateway problem.

## 3. PHP-FPM

```bash
systemctl status php8.4-fpm --no-pager; ls -l /run/php/
sudo grep -hE 'max_children|exited on signal|execution timed out|terminating' /var/log/php8.4-fpm.log | tail -n 30
sudo journalctl -k --since '-2 hours' --no-pager | grep -iE 'oom|killed|segfault'
sudo php-fpm8.4 -t
```

- **`server reached pm.max_children`**: all workers are busy. First find out what they do. With idle CPU they wait for a slow API, a database lock or a session lock; more workers only add waiting. With free memory and short requests, raise the limit (memory for PHP divided by average worker size).
- **`exited on signal 11`**: a crash in PHP or an extension. Update it, or switch off the extension or JIT to confirm.
- **`exited on signal 9`** plus an OOM line in the kernel log: memory.
- **`execution timed out ... terminating`**: `request_terminate_timeout` killed it. The visitor sees 502, not 504.
- **Session locking** makes one user's parallel requests wait in line with file sessions. It looks like random 504s on pages with many AJAX calls. Close the session early.

Turn on the slow log instead of guessing:

```ini
request_slowlog_timeout = 5s
slowlog = /var/log/php8.4-fpm.slow.log
```

## 4. Node and other HTTP upstreams

- Check directly: `curl -sv http://127.0.0.1:3000/health`, `ss -tlnp | grep 3000`, and the service log around that second. An unhandled exception ends the process, and every open request gets 502 until it is back.
- **Occasional 502 on POST under light traffic** is typically a keep-alive race. Node closes idle connections after about 5 seconds, Nginx keeps them for 60, and sometimes a request is sent on a connection that is just closing. GET is retried quietly, POST is not. Make the app wait longer than the proxy:

```js
server.keepAliveTimeout = 65_000;
server.headersTimeout = 66_000;
```

  **Nginx 1.29.7 and later turns upstream keep-alive on by default**, so this can start after a server upgrade with no change in the app. Check the value the app really has, since frameworks and Node versions differ.
- Errors for a few seconds in each deploy: the old process stops before the new one listens. Use graceful shutdown and start the new process first.

## 5. Timeouts form a chain

| Layer | Setting | Default |
| --- | --- | --- |
| CDN | Cloudflare proxy read timeout, shown as 524 | 125 s (check the current value for the plan) |
| Nginx | `fastcgi_read_timeout`, `proxy_read_timeout` | 60 s between two reads |
| FPM | `request_terminate_timeout` | Off |
| PHP | `max_execution_time` | 30 s in the stock ini. On Linux it does not count time spent waiting for the database or network |
| App | HTTP client and query timeouts | Often none |

Each inner limit must be shorter than the one outside it, so the app can fail with a proper message. An outside call without a timeout is the most common root cause of 504. Set 5 to 10 seconds on it.

If work really takes minutes (exports, imports, reports), move it to a queue. If one admin page needs more time today, raise the limit for that location only:

```nginx
location = /admin/export {
    fastcgi_read_timeout 300s;
    include fastcgi_params;
    fastcgi_param SCRIPT_FILENAME $realpath_root/index.php;
    fastcgi_pass unix:/run/php/php8.4-fpm.sock;
}
```

A global 300 seconds means that one slow API can hold every worker for five minutes.

**A 504 does not mean the work failed.** PHP often keeps running after Nginx gives up, so a payment or import may have completed. Check the data before anyone clicks again.

## 6. Headers too large

```nginx
fastcgi_buffer_size 32k;
fastcgi_buffers 16 16k;
fastcgi_busy_buffers_size 32k;
```

For a proxy use the `proxy_` versions. Then find the cause: a cookie per visit that is never removed, a session stored in the cookie, or debug headers left on in production.

## 7. Fix and prove

Change one thing, run `nginx -t` and `php-fpm8.4 -t`, and reload. Then repeat the exact failing request, count 5xx for the next hour against the hour before, and test under similar load on staging. If a restart "fixed" it, the cause is still there: find what filled up.

Add `$upstream_response_time` and `$upstream_status` to the log format, and an alert on the 5xx rate, so the next case starts with data.

## Report

Quote the log line, name the cause and the layer, and give the affected URLs and time range, the change made, counts before and after, and any work that may have finished despite the error. Ask before restarting services or changing limits in production.
