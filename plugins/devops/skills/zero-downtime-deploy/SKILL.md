---
name: zero-downtime-deploy
description: Sets up release folders, shared files, an atomic symlink switch and rollback on one server, so visitors never see a half-updated site. Use when git pull or FTP deploys cause errors for a minute, old code keeps running after a deploy, OPcache serves a previous release, uploads vanish after deploying, asset files return 404 during a release, or the user needs a rollback. Works for Laravel, plain PHP and Node behind Nginx.
license: MIT
---

# Zero-downtime deploy with release folders

Switching a symlink is the easy part. Deploys still break because OPcache remembers the old path, the database changed before the code did, or a browser holds a page that asks for files the new release deleted. Plan those three first.

## 1. Learn the facts first

- Web server, PHP version, and the exact PHP-FPM service name.
- `opcache.validate_timestamps` in production, and whether preloading is used.
- Folders users write to: uploads, `storage`, generated PDFs, SQLite files.
- Long-running processes: queue workers, Horizon, Octane, websockets, Node.
- The migrations in this release, and whether old code can run on the new schema.
- Disk space for about five copies of the app.

On cPanel or without SSH, this layout may not be possible. Check that symlinks are followed, or use the shared hosting skill.

## 2. Layout

```text
/var/www/shop/
  current -> releases/20261221134248
  releases/20261221134248/
  releases/20261220090112/
  shared/.env
  shared/storage/
```

Everything that must survive a deploy lives in `shared` and is linked into each release. Move existing uploads there once, by hand, with a backup.

## 3. The script

[scripts/release.sh](scripts/release.sh) unpacks a build, links shared paths, prepares the release, switches, checks a URL and goes back if the check fails. It needs GNU tools and `curl`.

```bash
export BASE=/var/www/shop
export BEFORE_SWITCH='php artisan migrate --force && php artisan optimize && php artisan storage:link'
export AFTER_SWITCH='sudo systemctl reload php8.4-fpm && php artisan queue:restart'
export HEALTH_URL=https://shop.example.com/up
release.sh deploy build.tar.gz
release.sh list
release.sh rollback
```

The build must be complete, with `vendor` and compiled assets inside. If you write your own version, keep these properties:

- **Switch with a rename.** `ln -sfn new current` deletes the link and creates it again, so a request in between fails. Create `current.new` and run `mv -Tf current.new current`.
- **Everything that can fail happens before the switch.**
- **One run at a time**, enforced by a lock.
- **Cleanup never removes the live or the previous release.**

## 4. Make PHP follow the switch

With the usual config, PHP-FPM receives a path containing `current`. OPcache and the realpath cache may keep serving files from the old target. Pass the resolved path instead:

```nginx
location ~ \.php$ {
    fastcgi_pass unix:/run/php/php8.4-fpm.sock;
    include fastcgi_params;
    fastcgi_param SCRIPT_FILENAME $realpath_root$fastcgi_script_name;
    fastcgi_param DOCUMENT_ROOT $realpath_root;
}
```

Put the two `fastcgi_param` lines after the `include`, or the included defaults can win. Now a running request finishes in the old release and a new one starts in the new release.

Still reload PHP-FPM after the switch. Old scripts otherwise stay in OPcache until it is full, and preloaded code never changes without it. Use `reload`, not `restart`, and set `process_control_timeout` in the FPM config (for example `10s`), because the default does not wait for running requests. `opcache_reset()` from the command line does nothing for the website; the CLI has its own cache.

Laravel's config and route caches contain absolute paths. Build them inside each release, never copy them between releases.

## 5. Database changes

During the switch, and after any rollback, old code runs on the new schema.

| Change | Rule |
| --- | --- |
| Add a table or nullable column, add an index | Same deploy is fine |
| Rename, drop, retype, add NOT NULL | Split over several deploys: add, move the data, remove later |
| Long data backfill | Separate command, not in the deploy |

If a release breaks this rule, it cannot be deployed without downtime or rolled back by a symlink. Say so, and plan a short maintenance window instead of pretending.

## 6. Assets, workers and Node

- **Hashed assets:** a visitor with the old page asks for `app-abc123.js` after the switch and gets a 404. Keep files of the last releases available: copy the previous release's `public/build/assets` into the new one without overwriting (`cp -an old/. new/`), or serve assets from a shared folder or a CDN.
- **Queue workers** hold old code in memory. `queue:restart` lets them finish the current job and exit. A process manager must start them again, with `current` as its working directory, not a release path.
- **Queued jobs** made by old code are read by new code. Do not rename a job class or its properties in one step.
- **Node apps** need a real restart. Run two instances and restart them one by one, with a health check between, or use `pm2 reload` in cluster mode. A symlink switch alone changes nothing for a running process.
- **Cron:** point it at `/var/www/shop/current`.

## 7. Prove it

Send steady traffic during a deploy and count failures:

```bash
end=$((SECONDS + 60))
while [ $SECONDS -lt $end ]; do
  curl -s -o /dev/null --max-time 5 -w '%{http_code}\n' https://shop.example.com/
  sleep 0.2
done | sort | uniq -c
```

Every line should be 200. Then run, on staging or in a quiet hour:

1. A deploy whose health check fails. The old release must be live again by itself.
2. A manual rollback, timed.
3. An upload before a deploy, still there after it.
4. A page left open in the browser across the deploy. It must still load its lazy files.

Send the health check through the real domain, and let it test the database, not only return "ok".

## Report

Give the layout, the deploy and rollback commands, the failure count during the traffic test, the time a rollback takes, and what a rollback does not undo: migrations, sent mail, changed uploads. Moving uploads, editing the live Nginx config and the first switch need the user's approval.
