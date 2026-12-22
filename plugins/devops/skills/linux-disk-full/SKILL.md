---
name: linux-disk-full
description: Recovers a Linux server whose disk or inodes are full, frees space safely and stops it from filling again. Use for "No space left on device", ENOSPC, "Read-only file system", MySQL or Nginx refusing to start, sites failing after logs or Docker images grew, or df and du showing different numbers. For a shared hosting account use cpanel-disk-cleanup.
license: MIT
---

# Linux disk full

The danger is not the full disk but the hurried `rm` that follows: deleting a database file, or deleting a log that is still open and gaining nothing.

## 1. Diagnose in one minute

```bash
df -hT
df -i
mount | grep ' / '
sudo lsof -nP +L1 2>/dev/null | sort -k7 -n | tail
```

| Result | Meaning | Go to |
| --- | --- | --- |
| `df -h` shows 100% on `/` or `/var` | Space is used up | Step 2 |
| `df -h` is fine, `df -i` shows 100% | Too many small files | Step 4 |
| `df` full, `du` finds much less | Deleted files still open, or files hidden under a mount point | Step 3 |
| Filesystem mounted `ro` | Disk error, not lack of space | `dmesg -T`, take a backup, do not force writes |
| Only one container or service complains | Its own volume, quota or `tmpfs` is full | Check that mount |

`df` also reserves blocks for root on ext4 (5% by default), so applications stop before 100%.

## 2. Find what is large

```bash
sudo du -xh --max-depth=1 / 2>/dev/null | sort -rh | head
sudo du -xh --max-depth=2 /var /home /srv /opt 2>/dev/null | sort -rh | head -n 25
sudo find / -xdev -type f -size +200M -printf '%s\t%TY-%Tm-%Td\t%p\n' 2>/dev/null | sort -rn | head -n 25
```

`-x` keeps the search on one filesystem. Look for what changed: a file of 40 GB written today is the incident, an old 5 GB archive is not.

**Get breathing room first,** 500 MB is enough for services to start again. Safe candidates, in order:

```bash
sudo apt-get clean
sudo journalctl --vacuum-size=200M
sudo truncate -s 0 /var/log/nginx/huge.access.log
```

If a log may explain the incident, copy it off the server or compress its tail before truncating.

## 3. Deleted but still open

A process that holds a deleted file keeps its space. `lsof +L1` lists them with the process.

- Restart or reload that service: `sudo systemctl reload nginx`, or restart PHP-FPM or the worker.
- If it cannot be restarted now, empty the file through its descriptor: `sudo truncate -s 0 /proc/<pid>/fd/<fd>`. Only do this for a log, never for a database file.
- For the future: **truncate an open log, do not remove it.**

If nothing is listed, a directory may have been filled before a disk was mounted over it. Look underneath with `sudo mount --bind / /mnt && sudo du -xsh /mnt/*`, then unmount.

## 4. Out of inodes

```bash
sudo find / -xdev -type f -printf '%h\n' 2>/dev/null | sort | uniq -c | sort -rn | head -n 20
```

Typical causes are PHP session files, file caches, mail queue files from cron, and build caches. Delete by age with `find DIR -type f -mtime +7 -delete`, after listing the count. If PHP sessions pile up, garbage collection is not running for that folder: a custom `session.save_path` is not covered by Debian and Ubuntu's cleanup timer.

## 5. What may be removed

| Path | Rule |
| --- | --- |
| `/var/cache/apt`, old journal | Safe |
| Rotated logs (`*.gz`, `*.1`) | Safe once nobody needs them. Check any retention duty first |
| Old kernels | Only through `sudo apt autoremove --purge`. Never delete files in `/boot` |
| Docker | `docker system df` first. `docker image prune -a` removes images without a container. **Never add `--volumes` without checking**: volumes hold databases |
| Old release folders | Keep the current one and at least one for rollback |
| `/tmp`, `/var/tmp` | By age only. Sockets and uploads in progress live there |
| `/var/lib/mysql`, `/var/lib/postgresql` | **Never by hand**, whatever the file is called |

**MySQL binary logs** (`binlog.000123`) are a common cause. Remove them only through SQL, after checking that no replica or point-in-time backup needs them:

```sql
SHOW BINARY LOGS;
PURGE BINARY LOGS BEFORE NOW() - INTERVAL 3 DAY;
```

Then lower `binlog_expire_logs_seconds` (30 days by default). Deleting the files in the shell breaks the index and can stop MySQL from starting.

**A large table** does not get smaller when rows are deleted. It needs a rebuild, which needs room for a second copy.

**PostgreSQL** `pg_wal` growing means a failed archive command or an abandoned replication slot. Fix that; deleting WAL files destroys the database.

## 6. Bring services back

```bash
systemctl --failed
sudo systemctl start mysql && sudo journalctl -u mysql -n 50 --no-pager
```

Start the database first and read its log before the web tier. Then look for damage from the full period: truncated uploads, zero-byte config or cache files, a half-written dump that replaced a good backup, failed jobs.

```bash
sudo find /srv /var/www -xdev -type f -size 0 -mmin -720 2>/dev/null | head -n 50
```

## 7. Fix the cause

- Rotate application logs with `logrotate`. Use `copytruncate` only for programs that cannot reopen their log.
- Limit the journal with `SystemMaxUse=500M` in a drop-in under `/etc/systemd/journald.conf.d/`.
- Limit container logs: Docker's default `json-file` driver has no size limit.
- Keep backups on other storage, and make the backup script check free space first.
- Alert at 80% for space and inodes.
- Growing the disk is a valid fix. After resizing at the provider and taking a snapshot: `growpart /dev/sda 1`, then `resize2fs` for ext4 or `xfs_growfs` for XFS. Check device names with `lsblk`; they differ per provider.

## Report

State the cause, not only the symptom, what was freed with sizes, usage before and after, services restarted, any data written badly during the outage, and the prevention. Ask before deleting backups, releases, Docker volumes, binary logs or user files.
