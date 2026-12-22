---
name: docker-image-slim
description: Makes Docker images smaller, faster to build and safer with multi-stage builds, clean layers, a strict .dockerignore, build secrets and a non-root user. Use when an image is over a gigabyte, builds reinstall dependencies every time, CI pushes are slow, a scanner reports many vulnerabilities, or a token or .env file ended up inside an image. Includes PHP and Node patterns.
license: MIT
---

# Slimmer, safer Docker images

Size is usually a symptom: compilers, dev dependencies, the `.git` folder or a duplicated layer shipped to production. Find which one before rewriting the Dockerfile. Changing the base image first often costs a day and saves little.

## 1. Measure

```bash
docker image ls myapp
docker history --no-trunc --format '{{.Size}}\t{{.CreatedBy}}' myapp:latest
docker run --rm --entrypoint sh myapp:latest -c 'du -xh / 2>/dev/null | sort -rh | head -n 25'
docker run --rm --entrypoint sh myapp:latest -c 'id; ls -la; env'
```

Write down the size, the build time with a warm cache after a one-line code change, and the three largest layers. Without these numbers nobody can tell if the work helped.

Look for `.env`, `.git`, `.npmrc`, `auth.json`, tests, source maps and local logs in the listing. If a secret is there, or in `docker history`, treat it as leaked: rotate it first, then fix the build.

## 2. Pick fixes by what you found

| Finding | Fix |
| --- | --- |
| `.git`, `node_modules`, `vendor`, `.env` in the build context | `.dockerignore` |
| gcc, make, `-dev` packages | Build in one stage, copy results to a clean one |
| Two layers of nearly the same size | A `chown -R` or `chmod -R` after `COPY`. Use `COPY --chown` |
| `rm` in its own `RUN` | It hides files but saves nothing. Delete in the same `RUN` that created them |
| Dev dependencies | `composer install --no-dev`, `npm ci --omit=dev` |
| Node in a PHP runtime image | Asset stage, copy only the built files |
| Large base | Move to `-slim` or `-alpine`, after the rows above |

## 3. .dockerignore

```text
.git
.env
.env.*
!.env.example
auth.json
.npmrc
node_modules
vendor
storage/logs/*
storage/framework/cache/*
public/build
tests
*.sql
*.log
```

Without this, `COPY . .` can overwrite the image's Linux `node_modules` with the host's, which breaks native modules at runtime. If tests run inside the image in CI, do not ignore `tests`; leave them out of the final stage instead.

## 4. Multi-stage pattern for PHP

Compile extensions in one stage and copy only the results. Both stages must use the same base tag, or the extensions will not load.

```dockerfile
# syntax=docker/dockerfile:1
FROM php:8.4-fpm-alpine AS ext
RUN apk add --no-cache $PHPIZE_DEPS icu-dev libzip-dev \
 && docker-php-ext-install -j"$(nproc)" pdo_mysql intl zip bcmath pcntl opcache

FROM composer:2 AS vendor
WORKDIR /app
COPY composer.json composer.lock ./
RUN --mount=type=cache,target=/tmp/cache \
    --mount=type=secret,id=composer_auth,env=COMPOSER_AUTH \
    composer install --no-dev --no-scripts --no-autoloader --prefer-dist --ignore-platform-req=ext-*
COPY . .
RUN composer dump-autoload --no-dev --optimize --no-scripts

FROM node:24-alpine AS assets
WORKDIR /app
COPY package.json package-lock.json ./
RUN --mount=type=cache,target=/root/.npm npm ci
COPY . .
RUN npm run build

FROM php:8.4-fpm-alpine AS runtime
RUN apk add --no-cache icu-libs libzip \
 && cp "$PHP_INI_DIR/php.ini-production" "$PHP_INI_DIR/php.ini"
COPY --from=ext /usr/local/lib/php/extensions /usr/local/lib/php/extensions
COPY --from=ext /usr/local/etc/php/conf.d /usr/local/etc/php/conf.d
WORKDIR /var/www/html
COPY --from=vendor /app ./
COPY --from=assets /app/public/build ./public/build
RUN chown -R www-data:www-data storage bootstrap/cache
USER www-data
```

Notes that save time:

- Remove `opcache` from the install list on PHP 8.5 and later, where it is built in.
- The code stays owned by root, so a hijacked PHP process cannot rewrite it. Only the folders the app writes to (`storage` and `bootstrap/cache` in Laravel) belong to `www-data`. They are small, so the `chown -R` adds little.
- `--ignore-platform-req=ext-*` is acceptable only because the runtime stage is checked in step 6.
- `--no-scripts` skips Laravel package discovery. Run `php artisan package:discover` in the runtime stage or at start.
- Some front-end builds import files from `vendor` (Livewire, Filament). Then copy `vendor` into the asset stage first.
- For Node apps, build in a full stage and copy the output plus production modules. Next.js has `output: 'standalone'` for this.

## 5. Traps

- **Cache order.** Copy lock files and install before `COPY . .`. Otherwise every code change reinstalls everything.
- **`ARG` and `ENV` are not secret.** Values stay in the image history. Use `--mount=type=secret` and pass them with `docker build --secret id=composer_auth,env=COMPOSER_AUTH .`
- **Alpine uses musl.** Prebuilt glibc binaries fail with a confusing `not found`, and locale support differs. If the app uses headless Chrome, a vendor `.so` or `iconv` tricks, prefer the Debian `-slim` or default image.
- **Alpine's ICU has English data only.** Dates and currency in other locales fall back silently. Install `icu-data-full` if the app uses `intl` for them.
- **Slim images may lack CA certificates or time zone data.** Outgoing HTTPS then fails only in production. Test one real HTTPS call.
- **Floating tags change under you.** Pin at least the minor version. For repeatable builds pin the digest and let a bot update it, or security fixes never arrive.
- **A smaller image is not a patched image.** Rebuild on a schedule with `docker build --pull`.
- **`USER` breaks writes.** Before switching, list the folders the app writes to and give only those to the user.

## 6. Prove nothing was lost

Build the new image next to the old one (`docker build --pull -t myapp:new .`, with the current image tagged `myapp:old`) and run every check below. A Dockerfile that was never built and started is not finished. If Docker is not available where you work, say clearly that the Dockerfile is unverified and give the user these commands.

Compare the old and new image, not only the size:

```bash
diff <(docker run --rm myapp:old php -m) <(docker run --rm myapp:new php -m)
docker run --rm myapp:new php -r 'var_dump(file_get_contents("https://example.com") !== false);'
docker run --rm myapp:new sh -c 'id -u; test ! -e .env && test ! -e .git && echo clean'
docker run --rm -v "$PWD/composer.phar:/tmp/composer.phar:ro" myapp:new php /tmp/composer.phar check-platform-reqs --no-dev
```

The last one needs a downloaded `composer.phar`; the image itself should not contain Composer. Then start the container, load a page, upload a file, generate a PDF or image if the app does that, and run one queue job. Missing runtime libraries appear only when a feature is used.

## Report

Give a before and after table (size, warm build time, scanner findings if a scanner was run), what was removed, any secret found and whether it was rotated, the feature checks passed, and the features you could not test. Pushing the image or changing a live tag needs the user's approval.
