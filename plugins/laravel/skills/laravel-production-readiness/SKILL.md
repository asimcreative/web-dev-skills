---
name: laravel-production-readiness
description: Runs a pre-launch check of a Laravel 12 or 13 app on its real server, covering debug mode, keys, caches, queue workers, scheduler, storage, HTTPS, mail, logs, backups and monitoring, and fixes or reports each gap. Use before a first launch, after moving servers, when a client asks "is it ready to go live", or when an app works locally but jobs, emails or scheduled tasks never run in production. For shared hosting deploys use cpanel-laravel-deploy.
license: MIT
---

# Laravel production readiness

Apps rarely fail at launch because of code. They fail because a worker is not running, the scheduler has no cron entry, mail still goes to a log file, debug pages are on, or nobody has ever restored a backup. Check the server, not the repository.

## 1. Collect facts

Get read access to the server or ask for command output. Run:

```bash
php artisan about
php -v && php -m
composer check-platform-reqs --no-dev
```

`about` shows environment, debug, URL, cache state and drivers in one screen. Note the hosting type (VPS, cPanel, container platform), the number of servers, and who will be paged when it breaks.

## 2. The checklist

Mark each item pass, fail or not applicable, with evidence.

**Security**
- [ ] `APP_ENV=production`, `APP_DEBUG=false`. Open a missing URL and a forced error: no stack trace.
- [ ] `APP_KEY` set and stored in the password manager. Losing it makes encrypted columns and sessions unreadable.
- [ ] `.env` is outside the web root; `https://site/.env` returns 404. The document root is `public/`.
- [ ] HTTPS everywhere, `APP_URL` with `https`, trusted proxies set if behind a load balancer, `SESSION_SECURE_COOKIE=true`.
- [ ] `composer audit` clean or each finding accepted in writing.
- [ ] No debug tools reachable: Telescope, Debugbar, phpinfo routes, `/_ignition`.

**Performance**
- [ ] `composer install --no-dev --optimize-autoloader`.
- [ ] `php artisan optimize` in the deploy script; OPcache on.
- [ ] Cache, session and queue on Redis or database, not `file` or `array` when there are several servers.

**Background work**
- [ ] Queue workers run under Supervisor or systemd, restart on failure, and restart on deploy (`php artisan reload`, or `queue:restart`).
- [ ] Worker `--timeout` is shorter than the connection's `retry_after`, or long jobs run twice.
- [ ] Cron has `* * * * * cd /path && php artisan schedule:run >> /dev/null 2>&1` with the same PHP binary and user as the web server.
- [ ] `failed_jobs` table exists and someone is alerted about failures.

**Data and files**
- [ ] `php artisan migrate --force` runs in the deploy, not by hand.
- [ ] `php artisan storage:link` done if public uploads are used. Uploads stored outside the release folder so deploys do not delete them.
- [ ] `storage` and `bootstrap/cache` writable by the web user only.
- [ ] Database and uploads backed up off the server, and **one restore tested**.

**Mail and outside services**
- [ ] `MAIL_MAILER` is a real transport; SPF, DKIM and DMARC pass for the sending domain. Send a real test mail.
- [ ] Live keys for payment and other services; webhooks point to the production URL with secrets set.

**Visibility**
- [ ] Logs rotate (`daily` with a day limit) and are readable by the team.
- [ ] Errors go to a tracker or alert channel.
- [ ] Uptime check on `/up`, plus a check that the scheduler and queue are alive. `/up` only proves the app boots, so add a listener for `DiagnosingHealth` that checks the database and cache, or a separate check.

## 3. Commands that hurt on a live server

- `php artisan optimize:clear` also runs `cache:clear`, which empties the application cache: rate limits, locks, cached reports, and sessions if they use the cache store. Use `config:clear`, `route:clear` or `view:clear` for what you need.
- `migrate:fresh`, `db:wipe` and `db:seed` on production. Add `DB::prohibitDestructiveCommands($this->app->isProduction())` in a provider; it blocks fresh, refresh, reset, rollback and wipe, but not `db:seed`, which needs its own guard.
- `php artisan down` without `--secret` locks the team out too.

## 4. Deploy script shape

```bash
set -e
php artisan down --render="errors::503" --retry=60
git pull --ff-only
composer install --no-dev --optimize-autoloader --no-interaction
php artisan migrate --force
php artisan optimize
php artisan reload
php artisan up
```

For zero downtime use release folders; see zero-downtime-deploy.

## 5. Smoke test after launch

Register or log in, do the main business action end to end (order, booking, form), confirm the email arrives, a queued job ran, a scheduled task ran on its next minute, and an upload can be downloaded again.

## Report

Give the checklist with pass, fail and evidence, the fixes made, open risks ranked, and the restore test result. Anything that changes the live server (env values, cron, workers, DNS, mail settings) needs the user's approval before you do it.
