---
name: cpanel-disk-cleanup
description: Finds what fills a cPanel account and frees space or inodes without deleting live data. Use when cPanel shows disk usage near 100 percent, "Disk quota exceeded", "No space left on device" on shared hosting, an inode or file count limit, mail bouncing with "mailbox is full", or uploads and sessions failing. For a full disk on your own server use linux-disk-full.
license: MIT
---

# Free space in a cPanel account

A full account breaks more than uploads: mail bounces, sessions fail, and databases can stop accepting writes. Deleting quickly under pressure is how backups and uploads get lost, so measure first.

## 1. Space or file count?

```bash
quota -s 2>/dev/null
du -xsh ~ 2>/dev/null
find ~ -xdev -printf '.' 2>/dev/null | wc -c
```

Hosts limit both size and number of files (inodes). With an inode limit, one 4 GB archive costs a single inode, while a cache of 200,000 tiny files is the whole problem. Read both numbers in cPanel Statistics.

If `du` shows much less than cPanel does, the rest is databases (some hosts count them), mail, or files owned by another user. Look in Disk Usage, Email Disk Usage and MySQL Databases.

## 2. Find it

```bash
du -xh --max-depth=2 ~ 2>/dev/null | sort -rh | head -n 30
find ~ -xdev -type f -size +100M -printf '%s\t%TY-%Tm-%Td\t%p\n' 2>/dev/null | sort -rn | head -n 30
```

For inodes, count files per directory:

```bash
find ~ -xdev -type f -printf '%h\n' 2>/dev/null | sort | uniq -c | sort -rn | head -n 30
```

Do not use `du -sh ~/*`. The shell pattern skips hidden folders, and `~/.trash` and `~/.cache` are often the largest.

## 3. Decide by type

| Found | Safe to remove? | How |
| --- | --- | --- |
| `error_log` files | Yes, after reading the last lines | Truncate, then fix the error that fills it |
| `~/.trash` (File Manager trash) | Usually | Ask, then empty it in File Manager |
| Old full backups, `backup-*.tar.gz`, `softaculous_backups/` | After a copy exists elsewhere | Download, test that it opens, then delete |
| Backup plugin folders in `wp-content` | Same | Delete through the plugin, then move its target off the server |
| `node_modules` of a site built elsewhere | Yes, if the app does not run on Node here | Delete |
| `~/.cache`, `~/.npm`, Composer cache | Yes | `composer clear-cache`, `npm cache clean --force` |
| Laravel logs, `storage/framework/cache` | Yes, with care | Artisan commands and log rotation |
| `storage/app`, `wp-content/uploads` | **No** | These are customer files. Only remove proven orphans |
| Mail folders under `~/mail` | **No**, not by hand | Email Disk Usage, or an IMAP client |
| `public_html_old`, `site-backup`, `test` | Ask | Often still a document root of some domain |

Check a folder before calling it unused. Compare it with the document roots on the Domains screen, with `crontab -l`, and with symlinks:

```bash
find ~ -maxdepth 4 -type l -printf '%p -> %l\n' 2>/dev/null
```

Old copies of a site inside a web root are also a security problem. They run old code that nobody updates.

## 4. Clean in this order

**Emergency room first.** When the account is at 100%, even saving a dump fails. Truncate one large log to get working space:

```bash
tail -n 200 ~/public_html/error_log > ~/tmp/error_log.tail
: > ~/public_html/error_log
```

Truncate, do not delete, a file a process may hold open.

**Move archives off the server.** A backup on the same account is not a backup. Download it, check it with `gzip -t file.tar.gz` and a checksum on both sides, and only then remove it.

**Preview every bulk delete.** Print the list and the total, show the user, then repeat the same command with `-delete`:

```bash
find ~/laravel-app/storage/logs -name 'laravel-*.log' -mtime +14 -printf '%s %p\n' | awk '{s+=$1; print} END {printf "total %.1f MB\n", s/1048576}'
find ~/laravel-app/storage/logs -name 'laravel-*.log' -mtime +14 -delete
```

Put `-delete` last. Placed before the name test, it deletes everything it walks through. For a directory with hundreds of thousands of files, `find -delete` works where `rm *` fails with "Argument list too long".

**Databases.** Look for tables that only grow: sessions, logs, transients, action scheduler, failed jobs, telescope.

```sql
SELECT table_schema, table_name, table_rows,
       ROUND((data_length + index_length) / 1048576) AS mb,
       ROUND(data_free / 1048576) AS free_mb
FROM information_schema.tables
WHERE table_schema NOT IN ('mysql', 'information_schema', 'performance_schema', 'sys')
ORDER BY data_length + index_length DESC
LIMIT 20;
```

Deleting rows does not shrink an InnoDB file. `OPTIMIZE TABLE` rebuilds it, needs free space for a second copy, and can lock the table, so do it after other space is free and at a quiet time.

**Mail.** Ask each owner before removing messages. Sent and Trash folders are often the largest. Deleting files in `cur/` by hand leaves the mailbox index and quota wrong.

## 5. Stop it from coming back

- Rotate logs: the `daily` channel in Laravel with a limit on days, and log size limits for cron output.
- Fix the warning that writes to `error_log` thousands of times a day.
- Move sessions and cache from files to the database or Redis when inodes are the limit.
- Limit backup plugins to a few copies in remote storage.
- Schedule cleanup of temporary exports, and set a mailbox quota per user.
- Add a weekly cron job that mails the size when it passes 80%.

If real data has simply outgrown the plan, say so. Endless cleaning costs more than a larger plan or object storage for uploads.

## Report

Give usage before and after in both size and files, a table of what was removed with sizes and where copies are, what was left alone and why, the cause, and the prevention added. Delete backups, uploads, mail, old sites or database rows only after the user approves the exact list.
