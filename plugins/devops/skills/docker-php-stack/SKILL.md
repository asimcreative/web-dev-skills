---
name: docker-php-stack
description: Builds or repairs a local PHP development stack with Docker Compose, covering Nginx, PHP-FPM, MySQL, Redis, a mail catcher, queue worker and Xdebug. Use when the user wants to dockerize a Laravel, WordPress or plain PHP project, or reports "SQLSTATE[HY000] [2002] Connection refused", "File not found.", permission denied in storage, root-owned files, or a slow site on Docker Desktop. For live servers use docker-production-compose instead.
license: MIT
---

# Local PHP stack with Compose

Most broken PHP stacks fail in the same few places: a hostname of `localhost`, a file path that differs between Nginx and PHP, a user ID that does not match the host, or a database that was "ready" too early. Settle those four and the rest is ordinary.

## 1. Learn the facts first

- PHP version: read `require.php` in `composer.json` and the version production runs. Match production, not the newest tag.
- Extensions: run `composer check-platform-reqs` and look for `ext-*` in `composer.lock`.
- Database engine and version in production. MySQL and MariaDB are not interchangeable.
- Host system. Linux needs the user ID mapped. macOS and Windows have slow bind mounts.
- Ports already in use on the host (80, 3306, 6379). Laragon, XAMPP or a local MySQL often holds them.
- Existing files: `compose.yaml`, `docker-compose.yml`, Laravel Sail. Extend what is there instead of adding a second stack.

## 2. Compose file

```yaml
x-php: &php
  build:
    context: .
    dockerfile: docker/php/Dockerfile
    args:
      HOST_UID: ${HOST_UID:-1000}
      HOST_GID: ${HOST_GID:-1000}
      INSTALL_XDEBUG: ${INSTALL_XDEBUG:-0}
  environment:
    XDEBUG_MODE: ${XDEBUG_MODE:-off}
    XDEBUG_CONFIG: client_host=host.docker.internal
  volumes:
    - .:/var/www/html
  extra_hosts:
    - "host.docker.internal:host-gateway"
  depends_on:
    mysql:
      condition: service_healthy

services:
  app:
    <<: *php

  queue:
    <<: *php
    command: ["php", "artisan", "queue:listen", "--tries=3"]
    init: true

  nginx:
    image: nginx:stable-alpine
    depends_on: [app]
    ports:
      - "127.0.0.1:${APP_PORT:-8080}:80"
    volumes:
      - .:/var/www/html:ro
      - ./docker/nginx/default.conf:/etc/nginx/conf.d/default.conf:ro

  mysql:
    image: mysql:8.4
    environment:
      MYSQL_DATABASE: ${DB_DATABASE:?set DB_DATABASE in .env}
      MYSQL_USER: ${DB_USERNAME:?set DB_USERNAME in .env, not root}
      MYSQL_PASSWORD: ${DB_PASSWORD:?set DB_PASSWORD in .env}
      MYSQL_RANDOM_ROOT_PASSWORD: "yes"
    ports:
      - "127.0.0.1:${FORWARD_DB_PORT:-3307}:3306"
    volumes:
      - mysql-data:/var/lib/mysql
    healthcheck:
      test: ["CMD", "mysqladmin", "ping", "-h", "127.0.0.1", "--silent"]
      interval: 5s
      timeout: 3s
      retries: 20
      start_period: 30s

  redis:
    image: redis:8-alpine

  mailpit:
    image: axllent/mailpit
    ports:
      - "127.0.0.1:8025:8025"

volumes:
  mysql-data:
```

Why it looks like this:

- **Ports bind to `127.0.0.1`.** A plain `3306:3306` listens on every interface, and Docker's rules bypass `ufw`.
- **The health check uses TCP.** On first start MySQL runs a temporary server that listens only on the socket. A socket check passes too early, and migrations then fail.
- **Code is mounted at the same path in `app` and `nginx`.** Nginx sends a path, not a file. If PHP cannot see that path it answers `File not found.`
- **No top-level `version:` key.** Compose ignores it and prints a warning.

## 3. PHP image

```dockerfile
FROM php:8.4-fpm
ARG HOST_UID=1000
ARG HOST_GID=1000
ARG INSTALL_XDEBUG=0
RUN apt-get update \
 && apt-get install -y --no-install-recommends git unzip libzip-dev libicu-dev \
 && docker-php-ext-install pdo_mysql intl zip pcntl bcmath \
 && rm -rf /var/lib/apt/lists/*
RUN if [ "$INSTALL_XDEBUG" = "1" ]; then pecl install xdebug && docker-php-ext-enable xdebug; fi
COPY --from=composer:2 /usr/bin/composer /usr/bin/composer
RUN groupmod -o -g "$HOST_GID" www-data && usermod -o -u "$HOST_UID" -g www-data www-data \
 && mkdir -p /var/www/html && chown www-data:www-data /var/www /var/www/html
USER www-data
WORKDIR /var/www/html
```

Change the tag to the project's version. Xdebug is built only with `INSTALL_XDEBUG=1`, and does nothing until `XDEBUG_MODE=debug` is set in `.env`. Build it only for the people who debug: a loaded extension still costs some speed. Leave Redis out if the project does not use it, and match its major version to production. From PHP 8.5, OPcache is compiled in, so do not install it as an extension there. Never pass `HOST_UID=0`: `www-data` would become root.

## 4. Nginx

```nginx
server {
    listen 80;
    root /var/www/html/public;
    index index.php;
    client_max_body_size 32m;

    location / {
        try_files $uri $uri/ /index.php?$query_string;
    }
    location ~ \.php$ {
        fastcgi_pass app:9000;
        fastcgi_param SCRIPT_FILENAME $document_root$fastcgi_script_name;
        include fastcgi_params;
    }
    location ~ /\.(?!well-known) {
        deny all;
    }
}
```

WordPress and many plain PHP projects have no `public` folder, so change `root`.

## 5. Application settings

Inside a container, `localhost` is that container. Use service names and container ports:

```text
DB_HOST=mysql
DB_PORT=3306
MAIL_HOST=mailpit
MAIL_PORT=1025
REDIS_HOST=redis
```

From the host, a database tool uses `127.0.0.1:3307`. Mixing up the two sides causes most `Connection refused` reports. If a corrected value has no effect in Laravel, run `php artisan config:clear`.

## 6. Traps

| Symptom | Cause |
| --- | --- |
| Changed `MYSQL_PASSWORD`, still access denied | Those variables apply only when the data volume is empty. Change the user inside MySQL |
| `database files are incompatible` or the server will not start after a tag change | Engine versions cannot be swapped on the same volume. Dump, new volume, restore |
| PostgreSQL 18 or later refuses to start | The image moved its volume to `/var/lib/postgresql`. Older setups mount `/var/lib/postgresql/data` |
| Every page takes seconds on Windows or macOS | Bind mount cost. On Windows keep the project inside the WSL2 file system. Otherwise put `vendor` and `node_modules` in named volumes |
| Queue ignores code changes | `queue:work` keeps old code in memory. Use `queue:listen` in development |
| Xdebug never connects on Linux | `host.docker.internal` needs the `extra_hosts` line above. Check the host firewall on port 9003 too |
| `set -e` script fails with `not found` on Windows checkouts | CRLF line endings. Add `*.sh text eol=lf` to `.gitattributes` |

`docker compose down` keeps the database. `docker compose down -v` deletes it. Never run the second one, or offer it as a quick fix, without asking.

## 7. Prove it works

Build and start the stack and run these checks before handing it over. A Compose file or Dockerfile that was only read, never built and run, is not finished. If Docker is not available where you work, say clearly that the files are unverified and give the user these commands to run.

```bash
docker compose config --quiet
docker compose up -d --build --wait
docker compose exec app php -v
docker compose exec app composer check-platform-reqs
docker compose exec app php artisan migrate:status
docker compose exec app sh -c 'touch storage/logs/probe && ls -ln storage/logs/probe && rm storage/logs/probe'
curl -sSI http://127.0.0.1:8080/ | head -n 1
```

The probe file must show the host user's ID. Then run `down` and `up` again and confirm the data is still there.

## Report

List the services with their host ports, the versions chosen and what they were matched to, the `.env` values changed, the start command, and the one command that deletes data. Say which checks you ran and which you could not.
