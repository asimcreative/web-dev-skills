---
name: linux-systemd-service
description: Writes and debugs systemd units and timers for queue workers, Node or Python apps and scheduled scripts on Linux. Use when a process must survive logout, crash and reboot, when replacing nohup, screen, pm2 or Supervisor, or for "code=exited, status=203/EXEC", "status=217/USER", "Start request repeated too quickly", jobs killed during a deploy, or variables that are missing only in the service.
license: MIT
---

# systemd services for apps

A unit that starts is easy. The faults appear later: a deploy kills a payment job half way, a crash loop stops after five tries, or the service runs an old release for a week.

## 1. Gather facts

- The full path of the program (`command -v php8.4 node`). systemd has no shell, no aliases and no `nvm`. A binary under `/home/deploy/.nvm/` breaks at the next Node upgrade.
- The user it must run as. Never root for an app. Use the same user or group as the web app, or log and cache files get the wrong owner.
- The longest job or request it handles. This sets the stop timeout.
- What it needs: database, Redis, a mounted disk.
- `systemctl --version`, because some options are recent.

## 2. A queue worker

`/etc/systemd/system/shop-worker@.service`. The `@` makes it a template, so several copies run from one file:

```ini
[Unit]
Description=Shop queue worker %i
Wants=network-online.target
After=network-online.target mysql.service redis-server.service

[Service]
Type=exec
User=deploy
Group=www-data
UMask=0002
WorkingDirectory=/var/www/shop/current
ExecStart=/usr/bin/php8.4 artisan queue:work --sleep=3 --tries=3 --timeout=120 --max-time=3600
Restart=always
RestartSec=5
KillMode=mixed
TimeoutStopSec=150
MemoryMax=512M
NoNewPrivileges=true
PrivateTmp=true

[Install]
WantedBy=multi-user.target
```

```bash
sudo systemd-analyze verify /etc/systemd/system/shop-worker@.service
sudo systemctl daemon-reload
sudo systemctl enable --now shop-worker@{1..3}.service
systemctl status 'shop-worker@*' --no-pager
```

Why each line is there:

- **`Restart=always`**, not `on-failure`. A worker that ends normally after `--max-time` or `queue:restart` exits with 0 and must come back.
- **`RestartSec=5`.** The default is 100 ms. With it, a missing database causes five failures in under a second, the start limit is reached, and systemd gives up for good.
- **`TimeoutStopSec` above `--timeout`,** and the queue's `retry_after` above `--timeout` too. Otherwise jobs are killed, or run twice.
- **`KillMode=mixed`.** The default sends the stop signal to child processes as well, so an `ffmpeg` or PDF process dies while the worker politely finishes. `mixed` signals the main process first.
- **`After=` is order only.** It does not wait until MySQL accepts connections, and it does not start MySQL. The app must retry.
- **`Type=exec`** reports a missing binary or user as a failed start. `Type=simple` claims success.

## 3. A Node app

```ini
[Service]
Type=exec
User=shop
WorkingDirectory=/srv/shop
Environment=NODE_ENV=production PORT=3000 HOST=127.0.0.1
EnvironmentFile=/etc/shop/shop.env
ExecStart=/usr/bin/node dist/server.js
Restart=always
RestartSec=3
SuccessExitStatus=143
TimeoutStopSec=30
```

- Start `node` itself, not `npm start`. npm does not always pass signals on, so the app is killed instead of closing.
- Handle `SIGTERM` in the app: stop accepting requests, finish open ones, close the database, exit.
- Listen on `127.0.0.1` behind Nginx.
- `Restart=always` hides a crash loop. Alert on it, see step 6.

## 4. Environment files are not shell files

`EnvironmentFile` takes plain `KEY=value` lines. No `export`, no `$(command)`, and no `$OTHER` expansion. Set owner root and mode `600`; systemd reads it before switching user. `Environment=` in a unit is readable by every local user through `systemctl show`, so never put secrets there. In `ExecStart`, a literal `%` is written `%%` and a literal `$` is `$$`. Pipes, `&&` and `>` need `/bin/sh -c`, or better, a script.

Laravel reads its own `.env`. Do not load the same file through systemd too, because real environment variables win over `.env` and later edits seem to be ignored.

## 5. Deploys and restarts

- A running process keeps the code it started with, and a `WorkingDirectory` through a `current` symlink is resolved at start. **Every deploy must restart the service.**
- For Laravel, `php artisan queue:restart` asks workers to finish the current job and exit, and systemd starts them on the new code. It uses the cache, so it does nothing if the cache store differs or is `array`.
- `systemctl restart` waits up to `TimeoutStopSec`. Allow for that in the deploy script.
- Let the deploy user restart one exact unit:

```text
deploy ALL=(root) NOPASSWD: /usr/bin/systemctl restart shop-web.service
```

Edit it with `visudo -f /etc/sudoers.d/shop`. No wildcards, and do not add `systemctl status` or `edit`: a pager or editor started as root gives a root shell.

After changing a unit file, `daemon-reload` and then `restart`. Reload alone does not change the running process. For package-owned units use `systemctl edit name`, so upgrades do not overwrite the change. To replace `ExecStart` in such a drop-in, first clear it with an empty `ExecStart=` line.

## 6. Debug by the message

```bash
systemctl status shop-web --no-pager -l
journalctl -u shop-web -n 100 --no-pager
systemctl cat shop-web
systemctl show shop-web -p NRestarts,ExecMainStatus,MemoryCurrent,MemoryPeak
```

| Status | Cause |
| --- | --- |
| `203/EXEC` | Wrong path, no `x` bit, missing or CRLF `#!` line |
| `200/CHDIR` | `WorkingDirectory` missing or not readable by the user |
| `217/USER` | The user does not exist |
| `226/NAMESPACE` | A path in `ReadWritePaths=` or similar does not exist |
| `Start request repeated too quickly` | A crash loop. Read the earlier lines, fix it, then `systemctl reset-failed` |
| `status=9/KILL` after a stop | Stop timeout passed. Raise it or fix signal handling |
| `oom-kill` | Over `MemoryMax` or the machine is out of memory |

If it works by hand but not in the service, copy the conditions: `sudo -u shop env -i /usr/bin/node /srv/shop/dist/server.js` from the working directory.

`NRestarts` that keeps rising means a crash loop that still looks "active". Monitor it, and add an `OnFailure=` unit that sends an alert.

## 7. Timers instead of cron

A timer gives logs, overlap protection and a catch-up after downtime. It needs `backup.service` (`Type=oneshot`) and `backup.timer`:

```ini
[Timer]
OnCalendar=*-*-* 02:15:00 UTC
RandomizedDelaySec=300
Persistent=true

[Install]
WantedBy=timers.target
```

Enable the **timer**, not the service. Check with `systemd-analyze calendar '*-*-* 02:15:00 UTC'` and `systemctl list-timers`. A timer never starts a second copy while the first is running.

## 8. Tighten later

When it is stable, look at `systemd-analyze security shop-web` and add `ProtectSystem=strict` with `ReadWritePaths=`, `ProtectHome=true` (not if the app lives in `/home`), and `CapabilityBoundingSet=`. Add one at a time. Do not use `MemoryDenyWriteExecute=true` for Node or PHP with JIT; they create executable memory and crash.

## Prove it

Kill the main process (`systemctl kill -s KILL shop-web`) and see it return. Stop it during a long test job and see the job finish. Reboot at an agreed time and check `systemctl --failed`.

## Report

Give the unit files, the user, how to restart and read logs, the stop timeout with its reason, the restart test results, and the deploy step to add. Ask before restarting a live worker or removing the old process manager. Never run both, or jobs and timers run twice.
