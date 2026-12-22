---
name: cpanel-cron-setup
description: Writes, checks and debugs cron jobs in cPanel with the right PHP binary, absolute paths, logging and overlap protection. Use when a cron job does not run, works in Terminal but not in cron, runs twice, sends too many emails, breaks at a percent sign, or when Laravel schedule:run, queue:work or WordPress wp-cron must run on shared hosting. For long-running workers on a VPS use linux-systemd-service.
license: MIT
---

# Cron jobs in cPanel

A cron job that "does not run" has usually run and failed silently. Make the output visible first, then fix the cause.

## 1. Facts to collect

```bash
crontab -l; date; echo "$SHELL"; which flock
ls -d /opt/cpanel/ea-php*/root/usr/bin/php /opt/alt/php*/usr/bin/php 2>/dev/null
/usr/local/bin/php -v | head -n 1
```

- **Time zone.** Cron uses the server clock. For a job at 02:00 in Karachi on a UTC server, write `0 21 * * *`.
- **Shortest interval allowed.** Some plans refuse every-minute jobs. Then schedule Laravel tasks on five-minute marks too, because `schedule:run` only runs what is due in that exact minute.
- **PHP version of the site.** `/usr/local/bin/php` is a wrapper that picks the version for the folder it is run in. A path such as `/opt/cpanel/ea-php84/root/usr/bin/php` is fixed. Prefer the fixed path, and note that it must be changed when the site is upgraded.

Save the output of `crontab -l` before any edit. `crontab file` replaces everything, and `crontab -r` deletes it without asking.

## 2. Shape of a safe line

```text
*/5 * * * * cd /home/user/app && /usr/bin/flock -n /home/user/tmp/import.lock /opt/cpanel/ea-php84/root/usr/bin/php artisan import:orders >> /home/user/logs/import.log 2>&1
```

In the cPanel form, the five time fields have their own boxes. Paste only the command into Command.

- `cd` first. Cron starts in the home folder with a very short `PATH` and no `.bashrc`, so aliases and `nvm` do not exist.
- `flock -n` skips a run when the last one is still going. Without it a slow job piles up until the account hits its process limit.
- `2>&1` goes last. `2>&1 >> file` still mails the errors.
- Keep scripts, locks and logs outside `public_html`.
- **`%` means a new line to cron.** `date +%F` breaks the job. Write `date +\%F`, or put the command in a script, where a plain `%` is right.
- Never put a password in the line. It shows in process lists and in the cPanel screen. Use `~/.my.cnf` with mode `600`, or the app's `.env`.
- Create the log folder first. If the redirect target is missing, the command never starts.

## 3. Schedules people get wrong

| Written | What it does | Meant |
| --- | --- | --- |
| `* 2 * * *` | 60 runs, 02:00 to 02:59 | `0 2 * * *` |
| `0 9 1 * 1` | The 1st and also every Monday | One of the two fields, plus a check in the script |
| `*/7 * * * *` | 0, 7 ... 56, then 0 again: a gap of 4 minutes | A step that divides 60 |
| `0 0 31 * *` | Skips months without a 31st | `0 0 1 * *`, or a date test in the script |

Give heavy jobs an odd minute, such as `17 2`. At exactly 02:00 every account on the server is busy.

## 4. Common jobs

**Laravel scheduler**, one line per app, every minute:

```text
cd /home/user/app && /opt/cpanel/ea-php84/root/usr/bin/php artisan schedule:run >> /dev/null 2>&1
```

**Laravel queue** without a daemon, every minute:

```text
cd /home/user/app && /usr/bin/flock -n /home/user/tmp/queue.lock /opt/cpanel/ea-php84/root/usr/bin/php artisan queue:work --stop-when-empty --max-time=55 --tries=3 >> /home/user/logs/queue.log 2>&1
```

`--max-time` is checked between jobs, so a long job still runs past it. The lock is what stops overlap. Set `retry_after` in `config/queue.php` above the longest job, or a second worker repeats it.

**WordPress.** Add `define('DISABLE_WP_CRON', true);` to `wp-config.php` only after the real job works:

```text
/usr/bin/curl -fsS --max-time 120 -o /dev/null "https://example.com/wp-cron.php?doing_wp_cron"
```

If a firewall, maintenance page or basic auth blocks that URL, run `wp-cron.php` with the PHP binary from the site folder instead.

**A URL as a trigger.** Prefer a CLI command. A public URL can be called by anyone, times out with the web server, and can be cached.

## 5. Debug a job that does not work

1. Send the output to a file with `>> /home/user/logs/job.log 2>&1` and wait one cycle.
2. No file at all: the schedule never matched, the folder does not exist, or the line is commented out. Add a temporary `* * * * * date >> /home/user/logs/tick.log` line to prove cron works.
3. File exists: read the error. The usual ones are `command not found` (no full path), a Composer platform error (wrong PHP), or `Could not open input file: artisan` (no `cd`).
4. Works by hand only: repeat it with cron's environment.

```bash
env -i HOME="$HOME" PATH=/usr/bin:/bin /bin/sh -c 'cd /home/user/app && /opt/cpanel/ea-php84/root/usr/bin/php artisan schedule:list'
```

5. `$'\r': command not found` means Windows line endings. Fix with `sed -i 's/\r$//' script.sh`.
6. Runs twice: look for a second line in cPanel, a second copy of the app such as staging using the same database, and a visitor-driven WP-Cron still switched on.
7. Stops part way: the host killed it for memory or time. Work in batches.

## 6. Make failure visible

Discarding output hides the day it stops. For jobs that matter, keep a log and add a heartbeat: call a monitoring URL, or write a timestamp the app can check, only when the command succeeds (`command && curl ...`). Rotate logs, since an every-minute job can fill a small quota. cPanel's Cron Email receives anything printed, so print only errors.

## Report

List every line with its plain-language schedule in the user's time zone, the PHP path, the log file and the lock. Show the first successful run from the log. Mention lines you found but did not touch. Ask before removing a job, and before a first run that sends mail, charges money or deletes data.
