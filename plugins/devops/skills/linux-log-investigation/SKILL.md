---
name: linux-log-investigation
description: Answers questions from server logs with evidence, such as what happened at a given time, who is hitting the site, why errors started, or whether a login or file was abused. Use when asked to "check the logs", or for traffic spikes, 500 errors, suspected attacks and incident time lines in Nginx, Apache, PHP-FPM, MySQL, journald or auth logs. For gateway errors alone use nginx-502-504-debug.
license: MIT
---

# Investigating server logs

Logs answer precise questions badly asked. Turn "the site was slow" into a time window, a URL and a number before searching, and always check that the log you read covers the moment you ask about.

## 1. Fix the question and the clock

- What was seen, by whom, on which URL, and at what time in which time zone?
- Compare clocks: `date; date -u; timedatectl | grep zone`. Nginx logs local time with an offset, PHP and Laravel may log in another zone, journald converts to yours, and the user reports in theirs. Write one table in UTC.
- What changed just before? Deploys, cron, package upgrades (`/var/log/apt/history.log`), certificate renewals, reboots (`last -x | head`).

## 2. Find the right log

```bash
sudo nginx -T 2>/dev/null | grep -E '^\s*(server_name|access_log|error_log)'
sudo ls -lt /var/log/nginx /var/log/php* /var/log/mysql 2>/dev/null | head -n 40
sudo lsof -nP 2>/dev/null | awk '$NF ~ /\.log$/ {print $1, $NF}' | sort -u
journalctl --list-boots | tail -n 3
```

- Rotation: yesterday is in `access.log.1`, older days in `.gz`. Use `zgrep` and `zcat -f`, which read both kinds.
- If the first line of the oldest file is later than the incident, say so. Do not answer from logs that do not cover it.
- An empty error log can mean "no errors", "wrong file", or "disk was full". Check the size over time.
- Work on a copy when it may be evidence, and do not restart, rotate or clean anything first.

## 3. Read the format before counting

In the default `combined` format, split on spaces: `$1` client, `$4` time, `$6` method, `$7` path, `$9` status, `$10` bytes. The user agent is field 6 when splitting on quotes (`-F'"'`). Check one line first, since custom formats move everything.

**Client address.** Behind a CDN or load balancer `$1` is the proxy. Rankings by IP address are then worthless until the real IP module is set for the proxy's ranges. `X-Forwarded-For` alone can be forged by the visitor.

## 4. Counting recipes

```bash
LOG=/var/log/nginx/access.log

# Requests per minute: find when it started
awk '{print substr($4, 2, 17)}' "$LOG" | sort | uniq -c | sort -k2 | tail -n 60

# Status codes in one window (same day, so text comparison works)
awk '{t = substr($4, 2)} t >= "21/Dec/2026:14:00:00" && t < "21/Dec/2026:14:15:00" {print $9}' "$LOG" | sort | uniq -c | sort -rn

# Which URLs give 5xx, without the query string
awk '$9 ~ /^5/ {split($7, u, "?"); print $9, u[1]}' "$LOG" | sort | uniq -c | sort -rn | head -n 20

# Top clients, then what one client did
awk '{print $1}' "$LOG" | sort | uniq -c | sort -rn | head -n 20
awk '$1 == "203.0.113.7" {split($7, u, "?"); print $6, u[1], $9}' "$LOG" | sort | uniq -c | sort -rn | head -n 20

# User agents
awk -F'"' '{print $6}' "$LOG" | sort | uniq -c | sort -rn | head -n 20
```

The text comparison works only within one day: `01/Jan` sorts before `31/Dec`. Across days, choose files by date first.

Get the share, not only the count. 500 errors out of 600 requests to one URL is a bug. 500 out of 5 million is a different conversation. Compare with the same hour last week.

**Response time** is not in the default format. Add it now for next time:

```nginx
log_format timed '$remote_addr [$time_iso8601] "$request" $status $body_bytes_sent '
                 'rt=$request_time urt=$upstream_response_time id=$request_id';
```

## 5. Join the layers

For one failing request, follow it down: access log (time, status), Nginx error log (same second), FPM log, application log, MySQL error or slow log, and the kernel.

```bash
sudo journalctl --since '2026-12-21 13:55' --until '2026-12-21 14:20' -p warning --no-pager
sudo journalctl -u nginx -u php8.4-fpm -u mysql --since '2026-12-21 13:55' --until '2026-12-21 14:20' --no-pager
sudo journalctl -k --since '2026-12-21 13:55' --no-pager | grep -iE 'oom|error|reset'
```

**The first error matters, not the most frequent one.** "Too many connections" repeated 9,000 times is the result. The cause is often one line a minute earlier.

Pass a request ID from Nginx to the application (`fastcgi_param HTTP_X_REQUEST_ID $request_id;`) and log it, so the next investigation takes minutes.

## 6. Logins and suspected abuse

```bash
sudo journalctl -t sshd -t sshd-session --since '-7 days' --no-pager > /tmp/ssh.txt
grep -c 'Failed ' /tmp/ssh.txt
grep 'Accepted ' /tmp/ssh.txt | awk '{print $7, $9, $11}' | sort | uniq -c   # method, user, address
last -ai | head -n 20
sudo journalctl _COMM=sudo --since '-7 days' --no-pager | grep COMMAND
```

Newer OpenSSH versions (9.8 and later) log logins as `sshd-session`, so a search for `sshd` alone can miss them.

- Failed logins from many addresses are background noise. An **accepted** login from an unknown address or at an odd hour is the finding.
- In web logs, look for `POST` requests to files in upload folders, long base64 or `../` in parameters, and one address trying many logins. Then check whether any got **200 with an unusual size**. A probe that got 404 is not a break-in.
- A 200 on `/.env` or `/backup.zip` may be the app's own error page. Request it yourself and look.
- An attacker with root can edit logs. Compare with the provider's network graphs and with logs kept elsewhere.
- If a break-in is likely, stop investigating on the live machine. Ask the user about isolating it and taking a snapshot.

## 7. Weigh the evidence

- Two things at the same time are a lead, not a cause. Look for the mechanism, or show that it repeats.
- Search for what would prove you wrong: did it also happen on days without the deploy?
- State gaps: sampled logs, missing hours, unknown client addresses.
- Logs hold personal data and sometimes tokens in URLs. Mask addresses, emails and query strings in anything you share. Report a secret found in a log as its own finding: rotate it and stop logging it.

## Report

Answer the question in the first sentence with a confidence level. Then a time line in UTC and local time, the few log lines that prove it with file names, the numbers with a normal baseline, what was ruled out, what the logs cannot show, and the logging to add. Reading logs is safe. Blocking addresses, isolating a server or deleting logs needs approval.
