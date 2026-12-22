---
name: debug-production-only-bug
description: Finds bugs that only appear on the live server or for real users and never locally, by listing every difference between the environments and gathering evidence without harming production. Use for "works on my machine", errors only on the live site, only behind the CDN, only under load, only for some customers, only after a deploy, or only at certain times. Covers PHP, Laravel, WordPress and Node apps.
license: MIT
---

# Bugs that only happen in production

Production is a different system that happens to run the same code. The bug lives in one of the differences. List them, then test them one at a time, without breaking things for real users while you look.

## 1. Collect evidence before theories

- The exact error and the time, from the server log or error tracker, not from a screenshot.
- Who is affected: every user, one user, one role, one browser, one region.
- When it started, and what changed then: deploy, package update, PHP upgrade, data import, traffic peak, certificate renewal, provider maintenance.
- Frequency. "Sometimes" usually means concurrency, one of several servers, a cache expiry or a time-based rule.

Find one failing request and follow it: its request ID or time stamp in the web server log, the app log, the queue log and the database slow log.

## 2. Go through the differences

| Area | Typical production-only cause |
| --- | --- |
| Caches | Config, route or view cache built with old values; OPcache with timestamp checks off; CDN serving an old page or a cached error |
| Configuration | A missing `.env` key that has a local default; `APP_DEBUG` off hides the message; a different queue or cache driver |
| Versions | PHP minor version, missing extension, different MySQL or MariaDB with stricter SQL modes, different ICU or OpenSSL |
| File system | Case-sensitive file names, permissions, owner of files created by cron vs PHP-FPM, `open_basedir`, read-only folders, full disk |
| Network | Behind a proxy or load balancer: wrong scheme or IP unless trusted proxies are set; outgoing firewall; DNS; IPv6 |
| Multiple servers | Sessions or uploads stored on local disk; one server with old code; scheduled tasks running on each server |
| Data | Volume (timeouts, memory), real-world values (long names, emojis, Urdu text, nulls, old records from before a migration) |
| Time | Server time zone, daylight saving, month end, a token or certificate expiring, cron schedules |
| Concurrency | Two requests at once: double orders, lost updates, lock waits. Rare locally because only one person clicks |
| Limits | `memory_limit`, `max_execution_time`, upload size, PHP-FPM workers exhausted, provider rate limits |
| Third parties | Live keys instead of sandbox, webhooks reaching production only, stricter validation in live mode |
| Users | Browser extensions, old cached JavaScript, translation tools changing the page, very slow phones |

For each row, decide in a minute: possible or ruled out, and why. Keep the list in the notes.

## 3. Look safely

- **Read-only first.** Logs, `SELECT` queries, config dumps with secrets removed, `php -m`, `php -i | grep`, the deployed commit hash.
- **Compare config at runtime:** for Laravel, `php artisan about` and `php artisan config:show app` on both sides. For WordPress, Site Health information. Remove secrets before sharing.
- **Add evidence, not experiments.** A log line with context (IDs, durations, branch taken) deployed through the normal process is fine. Editing files on the server is not: it is lost on the next deploy and changes what you are measuring.
- **Narrow verbose logging** to one user, one route or a short time, and remove it afterwards. Never turn on `APP_DEBUG` or `WP_DEBUG_DISPLAY` on a public site; it shows secrets and paths.
- **Reproduce on a copy.** A staging server with production versions and an anonymized copy of the data catches most data and version bugs. Block outgoing mail and payments there.

## 4. Classic cases worth checking first

- **HTTPS links become HTTP, or redirect loops:** the app does not trust the proxy's `X-Forwarded-Proto` header. Configure trusted proxies.
- **Users are logged out at random:** several servers with file sessions, or a cookie domain mismatch.
- **Works right after deploy, fails later:** an expiring cache entry, a queue worker still running old code, or a cron job using a different PHP binary.
- **Error only for some records:** data created before a validation rule existed. Query for the odd ones.
- **Slow or failing only at peak:** PHP-FPM `max_children` reached, database connections exhausted, a lock held by a report query. Check the FPM log for "server reached max_children".
- **Class not found after deploy:** file name case, or a stale optimized autoloader.

## 5. Confirm the cause

A difference becomes the cause when changing only that difference makes the bug appear or disappear. Reproduce it on staging by copying that one setting, version or data row. Then write a test with the same input if the bug can be expressed in code.

## 6. Fix, deploy, watch

Ship the fix through the normal pipeline. Then watch the same logs and the error rate for long enough to cover the original frequency: an hourly bug needs at least a few hours, a month-end bug needs a reminder for next month-end.

Add a guard so it cannot happen silently again: a startup check for the missing config key, a health check for the extension, a constraint for the bad data, a monitor for the limit.

## Report

Give the difference that caused it, the evidence, how it was confirmed, the fix and how it was deployed, what was watched afterwards, and other differences found along the way. Any change on the live server, restarts, data repairs and contacting customers need the user's approval.
