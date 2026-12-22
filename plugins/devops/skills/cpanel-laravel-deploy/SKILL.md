---
name: cpanel-laravel-deploy
description: Deploys and updates a Laravel app on cPanel shared hosting without exposing the .env file or breaking the live site. Use when Laravel goes to public_html, a deploy ends in a 500 error, "Vite manifest not found", "symlink() has been disabled", missing storage images or old config values, or when there is no SSH, Composer or Node on the host. For release folders and symlink switching use zero-downtime-deploy.
license: MIT
---

# Laravel on cPanel

The two costly mistakes are putting the whole project inside `public_html`, where `.env` can be downloaded, and running commands with a different PHP version than the website uses.

## 1. Learn the account first

```bash
php -v; which composer git rsync; pwd
ls -d /opt/cpanel/ea-php*/root/usr/bin/php /opt/alt/php*/usr/bin/php 2>/dev/null
grep -E '"php":|"laravel/framework"' composer.json
```

- The website version is set in MultiPHP Manager or Select PHP Version. The `php` in the shell and in cron may be older. Pick one full path and use it for every command below as `$PHP`.
- Laravel 12 needs PHP 8.2 or newer, Laravel 13 needs 8.3 or newer. `composer.lock` can demand more.
- Is there Terminal or SSH? If not, use cPanel Git Version Control with `.cpanel.yml`, or a one-time cron job that is deleted afterwards.
- Can the document root of this domain be changed (Domains, Manage)? That decides the layout.

## 2. Choose the layout

The project always lives beside `public_html`, for example in `~/laravel-app`. A rewrite rule that hides a project inside `public_html` is one failed `.htaccess` away from leaking `.env`.

| Situation | Layout |
| --- | --- |
| Subdomain, addon domain, or editable document root | Point the document root at `laravel-app/public`. Nothing is copied |
| Primary domain fixed to `public_html` | Copy `public/` into `public_html` and change the paths in its `index.php` |

For the copied layout, `public_html/index.php` becomes:

```php
<?php

use Illuminate\Http\Request;

define('LARAVEL_START', microtime(true));

$root = dirname(__DIR__).'/laravel-app';

if (file_exists($maintenance = $root.'/storage/framework/maintenance.php')) {
    require $maintenance;
}

require $root.'/vendor/autoload.php';

$app = require_once $root.'/bootstrap/app.php';

$app->handleRequest(Request::capture());
```

Consequences of the copy that surprise people:

- `public_path()` still means `laravel-app/public`. Code that writes uploads there saves files no browser can reach. Store them on the `public` disk instead.
- Laravel reads `laravel-app/public/build/manifest.json`, while browsers fetch `public_html/build/`. Both must come from the same build.
- Later deploys must never overwrite the edited `index.php`, `.htaccess`, `storage` or `.well-known` in `public_html`.

## 3. First deploy

1. Upload or clone the code. Never upload `bootstrap/cache/*.php` or `public/hot` from a laptop: the first carries local paths, the second makes Laravel load assets from a dev server.
2. Run `$PHP "$(command -v composer)" install --no-dev --optimize-autoloader --no-interaction`. The plain `composer` command uses whichever PHP comes first in `PATH`. If the host's `composer` is a shell wrapper, call a private `composer.phar` the same way. With no Composer on the host, set `config.platform.php` to the server's version, build `vendor/` locally and upload it.
3. Create `.env` on the server with `APP_ENV=production`, `APP_DEBUG=false`, the real `APP_URL`, and the prefixed names cPanel gives (`user_dbname`, `user_dbuser`). Run `chmod 600 .env`.
4. Run `artisan key:generate` once only. A new key on a live app makes encrypted columns and sessions unreadable.
5. Build assets locally or in CI with `npm run build` and ship `public/build`. Most shared plans have no usable Node.
6. Link storage. If `artisan storage:link` fails because `symlink()` is disabled, the shell still works: `ln -s ~/laravel-app/storage/app/public ~/public_html/storage`. In the copied layout the link belongs in `public_html`, not where artisan puts it.
7. Use `755` for directories and `644` for files. PHP runs as the account user, so `777` is never needed, and some handlers answer 500 because of it.

## 4. Every later deploy

Take a database dump before a release with migrations, and ask before running it.

```bash
set -euo pipefail
PHP=/opt/cpanel/ea-php84/root/usr/bin/php
cd ~/laravel-app
test -z "$(git status --porcelain --untracked-files=no)"
git fetch origin
"$PHP" artisan down --retry=60
git merge --ff-only origin/main
"$PHP" "$(command -v composer)" install --no-dev --optimize-autoloader --no-interaction
"$PHP" artisan migrate --force
"$PHP" artisan optimize
"$PHP" artisan queue:restart
rsync -a --exclude=index.php --exclude=.htaccess --exclude=storage --exclude=.well-known public/ ~/public_html/
"$PHP" artisan up
```

- The `test` line stops the deploy when tracked files were edited on the server. Save that diff and show the user before going on.
- `--ff-only` stops instead of merging on a live server. Do not swap it for `git reset --hard` to get past the error.
- If a step fails, the site stays in maintenance mode. That is better than half an update. Fix it, then run `artisan up`.
- Drop the `rsync` line when the document root is `laravel-app/public`.

With `.cpanel.yml`, deployment needs a clean working tree and the file committed at the top level. cPanel warns against deploying with a wildcard, because it can copy `.git` into the web root.

## 5. When it breaks

| Symptom | Look at first |
| --- | --- |
| 500 with nothing in `laravel.log` | `error_log` in the web root, cPanel Errors, PHP version, missing `vendor/` |
| `Composer detected issues in your platform` | The site or the CLI runs an older PHP than `composer.lock` allows |
| `.env` changes are ignored | Cached config. Run `artisan config:cache` again |
| A setting is `null` only in production | `env()` called outside `config/`. It returns null once config is cached |
| `Vite manifest not found` | `public/build` was not shipped, or only reached `public_html` |
| `/storage` images give 403 or 404 | Link missing, a real folder in its place, or `APP_URL` wrong |
| 419 on every form | Secure cookie on plain HTTP, wrong `SESSION_DOMAIN`, or a CDN caching HTML |

Read the log before changing anything. Do not set `APP_DEBUG=true` on a public site to see an error.

## 6. Prove it

```bash
for p in .env .git/HEAD composer.json storage/logs/laravel.log vendor/autoload.php; do
  printf '%s %s\n' "$(curl -s -o /dev/null -w '%{http_code}' "https://example.com/$p")" "$p"
done
curl -sI https://example.com/ | head -n 1
```

Every private path must be 403 or 404. A 200 means opening it to see whether it is the real file or the app's own page. If `.env` was ever public, every secret in it must be replaced, not just hidden. Then log in, submit one form, open one uploaded image and check that one queued job ran.

## Report

Give the layout and PHP path used, the commit now live, whether migrations ran, the result of the private-path check, the cron lines still needed, and how to go back (previous commit plus the database dump). Deploying, migrating and rotating keys need the user's approval.
