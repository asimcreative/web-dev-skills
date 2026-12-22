---
name: linux-permissions-fix
description: Corrects file ownership and modes for PHP, WordPress, Laravel and Node apps on Linux without using 777. Use for "Permission denied", "failed to open stream", "The stream or file laravel.log could not be opened", Nginx 403 with (13 Permission denied), WordPress asking for FTP details, git "dubious ownership", or after a recursive chmod or chown broke a server.
license: MIT
---

# Linux permissions for web apps

`chmod -R 777` makes the error go away by letting every process on the server change the code. The real question is always the same: which user needs to do what, to which directory?

## 1. Identify the users

```bash
ps -eo user,group,comm | grep -E 'nginx|apache2|httpd|php-fpm|node' | sort | uniq -c
grep -rE '^(user|group|listen\.(owner|group|mode)) *=' /etc/php/*/fpm/pool.d/
namei -l /var/www/shop/storage/logs/laravel.log
sudo -u www-data test -w /var/www/shop/storage/logs && echo writable || echo "not writable"
```

- **The PHP-FPM pool user runs the code.** Nginx only reads static files. With mod_php, Apache does both.
- `namei -l` prints every parent directory. One directory without `x` for that user blocks everything below it. A project in `/home/deploy` often fails because the home is `750`.
- `test -w` as the real user answers the question directly. Do not reason from `ls` output alone.

## 2. Choose one model

| Model | Owner and group | Fits |
| --- | --- | --- |
| **A. One user per site** | Pool runs as `shop`, files `shop:shop`, Nginx in the group or files readable | New servers, several sites. Simplest |
| **B. Deploy user plus web group** | Code `deploy:www-data`, only some folders writable by the group | Existing servers with one shared `www-data` pool |

With model A, code the app can write is code an attacker can change. With model B, the web user cannot change the code at all, which is safer for Laravel but stops WordPress from updating itself.

## 3. Apply it

Write down the current state first, so it can be put back:

```bash
cd /var/www/shop
sudo getfacl -R . > "$HOME/shop-permissions.acl"
```

To go back, run `sudo setfacl --restore="$HOME/shop-permissions.acl"` from the same directory. It restores modes, owners and ACLs.

**Model B for Laravel:**

```bash
APP=/var/www/shop
sudo chown -R deploy:www-data "$APP"
sudo find "$APP" -path "$APP/node_modules" -prune -o -type d -exec chmod 750 {} +
sudo find "$APP" -path "$APP/node_modules" -prune -o -type f -exec chmod u=rwX,g=rX,o= {} +
sudo find "$APP/storage" "$APP/bootstrap/cache" -type d -exec chmod 2770 {} +
sudo find "$APP/storage" "$APP/bootstrap/cache" -type f -exec chmod 660 {} +
sudo setfacl -R -m g:www-data:rwX -m d:g:www-data:rwX -m d:u:deploy:rwX "$APP/storage" "$APP/bootstrap/cache"
sudo chmod 640 "$APP/.env"
```

- **Capital `X`** adds execute only to directories and to files that already have it. `chmod -R 755` marks every file as a program, and `chmod -R 644` removes `x` from directories and breaks the site.
- **The leading 2 (setgid)** makes new files take the directory's group. The **default ACL** (`d:`) makes them group-writable whatever the umask is. Without both, the fix works today and fails when the next daily log file is created by the other user.
- `vendor/bin` and `node_modules/.bin` must keep `x`.
- With release folders, apply this to `shared/`. `chown -R` does not follow symlinks into it.

**WordPress.** Core, themes and plugins owned by the deploy user, with only `wp-content/uploads` (and cache folders) writable, is the safe setup, with updates done by WP-CLI. If the client must update from the dashboard, use model A. The FTP prompt appears because the PHP user does not own the files; setting `FS_METHOD` to `direct` helps only when that user can also write them. Set `wp-config.php` to `640`.

**Uploads must never execute.** Deny PHP in the upload directory in the web server config. Modes cannot do this, because PHP only needs to read a file to run it.

## 4. When modes look right and it still fails

- **Root created the file.** `sudo php artisan ...` or a root cron job leaves log and cache files the app cannot write. Fix the owner, then run it as the right user: `sudo -u www-data php artisan ...`.
- **Which process writes?** Queue workers and cron can run as a different user than FPM. Check their service files.
- **Group membership is read at login.** After `usermod -aG`, log in again and restart the service.
- **SELinux** (AlmaLinux, Rocky): `getenforce`, then `sudo ausearch -m avc -ts recent`. Use `semanage fcontext` and `restorecon -Rv`, not `setenforce 0`.
- **AppArmor** (Ubuntu): `sudo journalctl -k | grep DENIED`. A MySQL data directory moved to another path fails this way.
- **systemd sandboxing:** `ProtectHome=`, `ProtectSystem=` and `ReadOnlyPaths=` in the unit give "Read-only file system" or "Permission denied" whatever the modes are.
- **`open_basedir`** in PHP names itself in the message.
- **Read-only mount or full disk** can look the same to an application. Check `mount` and `df -i`.
- **Git "dubious ownership"** means the repository belongs to another user. Run git as the owner. Do not add `safe.directory '*'` for root.

## 5. After a bad recursive command

If someone ran `chmod -R 777 /` or `chown -R www-data /etc`, stop. Do not log out: SSH refuses keys when the home, `.ssh` or host key files are too open.

1. Fix login first: `/etc/ssh` host keys `600`, the user's home not group-writable, `.ssh` `700`, `authorized_keys` `600`, owned by the user. Test in a second session.
2. `sudo` needs its setuid bit and `/etc/sudoers` at `440`.
3. For system paths, reinstalling packages restores the modes of packaged files. A server where `/usr` or `/etc` was changed is better rebuilt from backup than repaired.

## 6. Prove it

```bash
sudo find "$APP" -xdev -perm -o+w ! -type l | head
sudo -u www-data sh -c "test ! -w '$APP/app' && echo 'code is protected'"
sudo -u www-data sh -c "touch '$APP/storage/logs/.probe' && rm '$APP/storage/logs/.probe' && echo 'storage works'"
```

The first command must print nothing. Then upload a file, write a log line, run one cron task and one queue job, and check that a file made by each can be written by the others.

## Report

Name the users involved, the model chosen, the exact directories that are writable and why, what had caused the wrong owner, and where the saved permissions are. Ask before a recursive change on a live server.
