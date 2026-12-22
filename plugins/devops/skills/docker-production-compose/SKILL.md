---
name: docker-production-compose
description: Prepares, deploys and reviews a Docker Compose stack on a single production server, including image tags, ports and firewall, secrets, log rotation, memory limits, health checks, migrations, backups and rollback. Use when a user wants to run docker compose on a VPS, asks if their compose file is production ready, sees a database port open to the internet, a disk filled by container logs, or downtime on every deploy.
license: MIT
---

# Docker Compose in production

Compose runs a single server well. It does not reschedule, scale out or roll back for you, and its defaults suit a laptop: endless logs, open ports, no limits. Your job is to close those gaps.

## 1. Decide if Compose fits

One server, a few services and a tolerance for a few seconds of restart: yes. If the user needs no interruption during host reboots, several servers or automatic scaling, say so now. Compose will not provide it.

Decide where the database lives. A managed database or one on the host is easier to back up and upgrade. In a container it is fine too, if backups are in place before launch.

## 2. Separate production from development

Keep `compose.yaml` for shared parts and `compose.prod.yaml` for production. Always name both files:

```bash
docker compose -f compose.yaml -f compose.prod.yaml config --quiet
```

`compose.override.yaml` is merged automatically only when no `-f` is given. Forget the flags once on the server and the development mounts and ports go live. Set `COMPOSE_FILE=compose.yaml:compose.prod.yaml` in the server's `.env` so plain commands are safe.

Lists such as `ports` are merged, not replaced. A port published in the base file stays published. Publish ports only in the environment files.

## 3. Production service pattern

```yaml
x-defaults: &defaults
  restart: unless-stopped
  security_opt:
    - no-new-privileges:true
  logging:
    driver: local
    options:
      max-size: "20m"
      max-file: "5"

services:
  app:
    <<: *defaults
    image: registry.example.com/shop:${APP_TAG:?set APP_TAG}
    env_file: .env.app
    secrets: [db_password]
    mem_limit: 768m
    volumes:
      - app-storage:/var/www/html/storage
    networks: [internal, web]

  queue:
    <<: *defaults
    image: registry.example.com/shop:${APP_TAG:?set APP_TAG}
    command: ["php", "artisan", "queue:work", "--max-time=3600", "--timeout=60"]
    stop_signal: SIGTERM
    stop_grace_period: 75s
    env_file: .env.app
    secrets: [db_password]
    networks: [internal, web]

  mysql:
    <<: *defaults
    image: mysql:8.4
    environment:
      MYSQL_DATABASE: shop
      MYSQL_USER: shop
      MYSQL_PASSWORD_FILE: /run/secrets/db_password
      MYSQL_RANDOM_ROOT_PASSWORD: "yes"
    secrets: [db_password]
    volumes:
      - mysql-data:/var/lib/mysql
    networks: [internal]

networks:
  internal:
    internal: true
  web:

secrets:
  db_password:
    file: ./secrets/db_password

volumes:
  mysql-data:
  app-storage:
```

The official MySQL and PostgreSQL images read `*_FILE` variables. The application does not do so by itself: it must read `/run/secrets/db_password` in its config or entrypoint. Compose bind-mounts the file, so the host file's permissions apply, and the container user must be able to read it.

## 4. Settings that prevent real incidents

- **Ports.** Docker publishes ports before `ufw` sees the traffic, so a "blocked" database port is still open. Publish only the reverse proxy, or bind to `127.0.0.1`. Check from another machine, not from the server.
- **Logs.** The default `json-file` driver never rotates. Existing containers keep their old setting until recreated.
- **Tags.** Deploy an immutable tag such as the commit hash. With `latest` you cannot say what runs, or go back.
- **Health.** Compose does not restart an unhealthy container. The status only orders startup and informs `--wait`. A monitor outside the server must alert.
- **Signals.** The `php:*-fpm` images set the stop signal to `SIGQUIT`. A worker built from that image that handles only `SIGTERM` is killed mid-job. Set `stop_signal`, and keep the grace period longer than the longest job.
- **Memory.** Without limits one worker can make the kernel kill MySQL. Leave headroom for the host.
- **Nginx and changing IPs.** Nginx resolves an upstream name once at start. After the app container is recreated it returns 502. Use Docker's DNS:

```nginx
resolver 127.0.0.11 valid=10s;
set $php app:9000;
fastcgi_pass $php;
```

- **Boot.** Run `systemctl is-enabled docker`, then reboot once before launch and see what comes back.

## 5. Deploy

Before the first production deploy, start the exact files and images on a staging server or a local machine (`docker compose -f compose.yaml -f compose.prod.yaml up -d --wait`), then run the checklist in section 7 and one backup and restore. A Compose file that was only read, never started, is not verified. If Docker is not available where you work, say so and hand the user these commands.

Build in CI and pull on the server. Building on the server uses the memory the site needs.

```bash
set -euo pipefail
grep '^APP_TAG=' .env > .previous-tag
sed -i "s/^APP_TAG=.*/APP_TAG=${NEW_TAG:?}/" .env
docker compose pull app queue
docker compose run --rm --no-deps app php artisan migrate --force
docker compose up -d --no-deps --wait --wait-timeout 90 app queue
curl -fsS --max-time 10 https://example.com/health
```

The migration runs while the old code still serves traffic, so it must be compatible with both versions. Recreating a container causes a short gap. If that is not acceptable, run two app services behind the proxy and update them one at a time.

**Rollback:** put the previous tag back in `.env` and run the same `up` command. This needs the old image, so do not prune with `-a` in the deploy script. `docker image prune -f --filter "until=168h"` removes only untagged images. A migration that dropped something is not undone by an image rollback.

## 6. Data

A volume is not a backup. Dump the database from the container to a file outside Docker, copy it to another provider, and restore it once:

```bash
docker compose exec -T mysql sh -c \
  'MYSQL_PWD="$(cat /run/secrets/db_password)" mysqldump --single-transaction --quick --no-tablespaces -u shop shop' \
  | gzip > "shop-$(date +%F-%H%M).sql.gz"
```

`MYSQL_PWD` keeps the password out of the process list, but MySQL 8.4 marks it deprecated. Check the release notes when moving to a newer image, and switch to a client option file if it is gone. Run this with `set -o pipefail`, or a failed dump leaves a small valid gzip file and a green cron job. Uploaded files in `app-storage` need their own backup.

Never change the major version of a database image on an existing volume without a tested dump. MySQL does not support going back.

## 7. Review checklist

- `docker compose config` shows no bind-mounted source code and no unexpected `ports`. Its output contains secrets, so do not share it.
- No service runs `privileged` or mounts `/var/run/docker.sock` without a stated reason. The socket is root on the host.
- `.env*` and `secrets/` are out of Git and not world-readable.
- Every service has a restart policy, a log limit and a memory plan.
- The app does not run as root, and `APP_DEBUG` is false.
- Backup and restore were both run.

## Report

List what was changed, the open ports as seen from outside, the deploy and rollback commands, the result of the restore test, and the remaining risks, ranked. Deploying, restarting, pruning and any database image change on a live server need the user's approval.
