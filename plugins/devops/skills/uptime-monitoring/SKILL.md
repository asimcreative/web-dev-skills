---
name: uptime-monitoring
description: Designs uptime checks and alerts for websites, APIs, cron jobs, queues, backups, certificates and domains, so real failures wake someone and noise does not. Use when customers report outages before the team does, the monitor says "up" while checkout is broken, alerts are ignored because there are too many, a cron job died silently, a certificate expired, or the user asks for a health endpoint or status page.
license: MIT
---

# Uptime monitoring people trust

Two failures ruin monitoring: checks that stay green while the business is down, and alerts so frequent that people mute them. Start from what must work, not from what is easy to ping.

## 1. List what must work

Ask the user for the few actions that earn money or cause calls when broken. For each, write down who notices today, how fast someone must react, and who that is. An alert without a named person is a log entry.

| Thing that breaks | Check that notices it |
| --- | --- |
| Site down | HTTP request from outside, checking the status **and** a text that only a working page has |
| Database down behind a cached home page | An uncached page or a health endpoint |
| Login or checkout broken | A scripted journey on a test account every 5 to 15 minutes |
| Cron, queue, backup stopped | Heartbeat: the job calls a URL when it finishes, silence raises the alert |
| Certificate or domain expiring | Expiry date check |
| Mail not arriving | A daily test message to a mailbox that is checked |
| Disk, memory | Agent on the server, with a trend |

Checks from the same server, or the same provider, miss network and provider failures. Use at least one external service.

## 2. Health endpoints

Use two, because they answer different questions:

- **Live:** the process answers. No dependencies. For restarts and container health checks.
- **Ready:** the database and cache answer within a short timeout. For the external monitor and deploy checks.

```php
Route::get('/health', function () {
    $ok = true;
    $checks = [
        'database' => fn () => DB::selectOne('select 1'),
        'cache' => function () {
            Cache::put('health', 'ok', 10);
            throw_unless(Cache::get('health') === 'ok', RuntimeException::class);
        },
    ];
    $result = [];
    foreach ($checks as $name => $check) {
        try {
            $check();
            $result[$name] = 'ok';
        } catch (Throwable $e) {
            report($e);
            $result[$name] = 'failed';
            $ok = false;
        }
    }

    return response()->json($result, $ok ? 200 : 503)->header('Cache-Control', 'no-store');
});
```

- Laravel's built-in `/up` route only proves the framework boots. It does not touch the database.
- Return 503 on failure. Many pages show an error with status 200, and the monitor stays green.
- Never show versions, hostnames or exception text to the public.
- Do not call third parties here. Their outage would mark your site as down, or a load balancer would remove every server at once. Monitor them separately.
- Set a short database connection timeout, or the check hangs instead of failing.
- Exclude the path from the CDN cache and from bot protection. Allow the monitor by a secret header rather than by IP where possible.

## 3. Heartbeats for silent jobs

A cron job that stopped running sends no error. Reverse the logic: the job reports success, and the monitor alerts when a report is late.

```bash
#!/usr/bin/env bash
set -euo pipefail
/usr/local/bin/nightly-export
curl -fsS --max-time 10 --retry 3 -o /dev/null "https://monitor.example/ping/EXPORT_ID"
```

`set -e` ensures that a failed job does not ping. Set the grace period to the usual duration plus a margin. For queues, dispatch a small job every five minutes that sends the ping: this proves that the scheduler, the queue and the worker all run. In Laravel's scheduler, `pingOnSuccess($url)` does the same for a command.

## 4. Alert rules

- **Confirm before alerting.** Two or three failures in a row, or failures from two regions. One lost packet at night is not an incident.
- **Interval:** one minute for revenue pages, five for the rest. The detection time is about interval times confirmations plus the timeout. Compare that with what the user promised customers.
- **Two levels only.** *Wake someone*: customers are affected now and a person can act. *Next working day*: expiry in three weeks, disk at 80%.
- **Alert on symptoms.** "Checkout fails" wakes someone. "CPU is 90%" does not, unless customers feel it.
- **Predict where possible.** "Disk full in 3 days" beats "disk 90%".
- **Group.** If the database is down, send one alert, not twenty.
- **Send a recovery message**, and repeat an unanswered alert to a second person.
- **Do not route alerts through what they watch.** Mail alerts about a dead mail server never arrive. Use push, SMS or a call for the urgent level.

Certificates now live shorter: many are valid for 90 days or fewer, and some for only days. A fixed "30 days left" rule can be always on. Alert when a third of the lifetime is left, because automatic renewal should already have happened. Check the certificate the server really sends, not the file on disk:

```bash
echo | openssl s_client -connect example.com:443 -servername example.com 2>/dev/null | openssl x509 -noout -enddate -issuer
```

## 5. Write what to do

Each urgent alert links to a note with five lines: what it means for customers, the first command or page to open, how to roll back, who else to call, and how to post on the status page. Host the status page somewhere else than the site.

## 6. Test every alert

A check that has never failed is unproven. With the user's agreement, and on staging where possible:

1. Break it: a wrong text to look for, a stopped worker, a paused cron entry.
2. Measure the time until the phone rings, and check that the right person got it.
3. Restore, and confirm the recovery message.

Pause checks during planned maintenance with an end time, so they come back on their own.

## 7. Keep it trusted

Once a month, look at every alert that was sent. If nobody acted, change or delete it. For each outage that customers reported first, add the missing check. Report availability from the external monitor, and say what it counts: 99.9% allows about 43 minutes in a 30-day month.

## Report

Give a table of checks (target, type, interval, who is alerted, urgent or not), the health endpoint added, which alerts were tested and how long they took, and what is still not covered. Creating paid accounts, adding phone numbers and breaking live services for a test need the user's approval.
