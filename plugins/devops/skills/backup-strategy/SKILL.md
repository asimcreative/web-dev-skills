---
name: backup-strategy
description: Plans what to back up, how often, where to keep it, for how long and how to prove it restores, for a website or business application. Use when the user asks "do we have backups", has only the host's snapshots, needs a recovery time target, found that a nightly backup was empty or months old, or is about to launch. For dump commands see mysql-backup-restore; for attackers deleting backups see security-backup-ransomware.
license: MIT
---

# Backup strategy

Nobody needs backups. They need restores. Most plans fail at restore time for boring reasons: the dump was empty, the uploads were never included, or the only copy was on the server that died. Begin with the recovery and work back.

## 1. Agree two numbers with the owner

- **How much work can be lost?** (recovery point) An online shop may accept 15 minutes, a brochure site one week.
- **How long may the restore take?** (recovery time) Include finding a person, a server, the files and the passwords.

Ask in business words: "If the server disappears at 5 pm, which orders may be gone, and when must you sell again?" Smaller numbers cost more, so show the price of each option and let the owner choose. If they cannot answer, propose daily with 24 hours and write it down as an assumption.

## 2. List everything needed to rebuild

Walk through a rebuild on an empty server and note each thing you would miss:

| Item | Often forgotten because |
| --- | --- |
| Database, with triggers, events and routines | `mysqldump` leaves out events and routines unless asked |
| Uploads and generated files | They are not in Git and not in the database dump |
| `.env`, and above all Laravel's `APP_KEY` | Without it, encrypted columns are lost although the database is restored |
| Server config: Nginx, PHP, cron, workers, firewall | "It is only set up once" |
| DNS zone, domain registrar login | It lives at another company |
| TLS keys, DKIM keys, signing keys | Some cannot be reissued quickly |
| Git repository, with issues and releases | The host is a single account that can be locked |
| Third-party data: email lists, payment settings, SaaS records | The provider's backup protects the provider, not your mistakes |
| Mailboxes on the same hosting account | The migration showed they were there |

Also list what **not** to back up: caches, `vendor`, `node_modules`, logs beyond legal needs. They slow the restore.

## 3. Choose methods

| Need | Method |
| --- | --- |
| Lose at most a day | Nightly logical dump plus file copy |
| Lose minutes | Binary logs or a managed database with point-in-time recovery |
| Fast full rebuild | Provider snapshot, **plus** the dump |
| Undo one user's mistake | Frequent dumps, soft deletes, or an audit trail |
| Large upload folder | Incremental tool such as `restic`, or object storage with versioning |

Things that are not a backup:

- **A replica or RAID.** A wrong `DELETE` arrives there at once.
- **A sync** (`rsync --delete`, a cloud drive). It copies the deletion too.
- **A snapshot in the same provider account.** A closed account or a stolen login takes both. It can also catch a database in the middle of a write.
- **The hosting company's promise.** Read their terms, and ask for a test restore.

## 4. Copies and retention

Keep at least three copies, on two different systems, one of them with another provider and another login. The server that is backed up must not be able to delete old copies.

Retention must be longer than the time it takes to notice a problem. Silent corruption or a bug that deletes rows is often found weeks later. A common start is 7 daily, 5 weekly and 12 monthly copies. Then check the other side: personal data deleted on request should also expire from backups, and local tax rules may require longer storage. Tell the user to confirm legal periods with their accountant or lawyer.

Match database and files. A dump from 02:00 and uploads from 03:00 give rows without files or files without rows. Dump the database first, then copy the files: extra files are harmless, missing ones are not.

Encrypt before upload, and store the key outside the backed-up server, in two places. An encrypted backup without its key is lost.

## 5. Make failure loud

Each run must fail visibly on any of these. Do not trust the exit code of a pipeline alone:

```bash
#!/usr/bin/env bash
set -euo pipefail
file=${1:?dump file}
min_bytes=${2:?smallest believable size}

gzip -t "$file"
size=$(wc -c < "$file")
[ "$size" -ge "$min_bytes" ] || { echo "too small: $size bytes" >&2; exit 1; }
gzip -dc "$file" | tail -n 5 | grep -q 'Dump completed' || { echo "dump is cut off" >&2; exit 1; }
echo "ok: $file, $size bytes"
```

The last check works because `mysqldump` writes that line only when it reaches the end (it is absent with `--skip-comments` or `--compact`). Set the minimum to about 80% of a recent good file. Then report success to a heartbeat monitor, so a job that never started is noticed as well. Check the **remote** copy's date and size, not the local one.

## 6. Prove it with a restore drill

Do this before launch, after large changes, and at least every three months:

1. Take a random date from the retention, not the newest file. Use only the remote copy.
2. Restore on a separate server or container. Never over production.
3. Block outgoing mail, SMS, payments and webhooks there first. Restored queues and cron jobs will otherwise contact real customers.
4. Follow the written steps exactly. Fix the document wherever you had to improvise.
5. Check the content: row counts of the main tables, the newest order's date, ten random uploads opened, a login, one encrypted field.
6. Write down the time from "start" to "usable", and compare it with the agreed number.
7. Delete the copy. It holds real customer data.

If possible, let someone who did not build the system do it.

## 7. Write the one-page plan

Store it where it can be read when the server and its mail are down:

- What is backed up, when, to where, and the retention.
- Who gets the failure alert, and who may restore.
- Where the keys and logins are kept, without the values.
- Restore steps, with commands.
- Date and duration of the last drill.

## Report

Give the two agreed numbers, a table of items with method, frequency, location and retention, the gaps found today in order of risk, the result and time of the restore drill, and the date of the next one. If no restore was tested, say plainly that the backup is unproven. New storage costs, deleting old backups and any restore onto a live system need the user's approval.
