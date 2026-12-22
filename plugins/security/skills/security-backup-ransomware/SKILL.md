---
name: security-backup-ransomware
description: Designs backups that survive an attacker who has full control of the server, using separate credentials, append-only or object-locked storage and tested restores. Use when backups live on the same server or hosting account, the backup script holds keys that can delete old copies, a client asks "what if we get ransomware", or after an incident where backups were wiped. For general schedules and restore drills see backup-strategy.
license: MIT
---

# Backups that an attacker cannot erase

Ransomware groups and vandals delete backups before they do anything visible. If the web server can delete its own backups, so can whoever takes over the web server. The test is simple: with full root on production, could you destroy every copy? If yes, it is not yet a backup for this purpose.

## 1. Map the current setup

For each backup (database, uploads, code, server configuration, email, DNS records):

- Where it is stored, and in which account (same server, same hosting account, same cloud account, separate account).
- Which credentials write it, and whether those can also delete, overwrite or change retention.
- How long copies are kept, and whether anyone has restored from it in the last three months.
- Whether it is encrypted, and where the key is. A key stored only on the server is lost with the server.

Common weak setups: cPanel or plugin backups stored in the same account, a sync folder that mirrors deletions, a bucket key with full rights in `.env`, snapshots in the same cloud account as the server.

## 2. Requirements

1. **At least one copy the production server cannot delete or change** during its retention period.
2. **Separate credentials** for administration (deleting, changing retention), not stored on any production machine, protected with 2FA.
3. **Retention longer than discovery time.** Breaches are often found weeks later. Keep at least 30 days of daily copies plus monthly ones for longer.
4. **Encryption** with the key stored outside the production systems, in two places.
5. **A tested restore**, timed, into a clean environment.

## 3. Ways to make copies immutable

| Option | How it protects |
| --- | --- |
| S3 Object Lock, compliance mode | Nobody can delete a locked version early, not even the root user of the AWS account |
| S3 Object Lock, governance mode | Users with a special permission can bypass it. Good for testing the setup first |
| Other S3-compatible providers | Several offer object lock; check the provider's documentation for the exact behaviour |
| restic with `rest-server --append-only` | The client can add snapshots but not delete or change existing ones |
| Pull backups | A separate backup server logs in and pulls; production has no credentials for it |

**S3 Object Lock.** Versioning is required, and once Object Lock is on it cannot be turned off for that bucket. Set a default retention:

```bash
aws s3api put-object-lock-configuration --bucket example-backups \
  --object-lock-configuration '{"ObjectLockEnabled":"Enabled","Rule":{"DefaultRetention":{"Mode":"GOVERNANCE","Days":35}}}'
```

Start in governance mode, check that costs and restores work, then switch to compliance mode. Compliance retention cannot be shortened, so a wrong value means paying for storage until it ends. Agree the number with the owner first.

Give the server's backup key only these rights:

```json
{
    "Version": "2012-10-17",
    "Statement": [
        {
            "Effect": "Allow",
            "Action": ["s3:PutObject", "s3:ListBucket"],
            "Resource": ["arn:aws:s3:::example-backups", "arn:aws:s3:::example-backups/*"]
        }
    ]
}
```

With versioning, an upload under the same name creates a new version and keeps the old one. A delete only adds a delete marker; the locked versions remain.

Run one real backup with exactly these rights before relying on them. Some backup tools also delete their own lock or temporary files, and they fail or leave errors without that right. Choose a tool that works write-only, or use the append-only server below.

**restic append-only.** The production client cannot delete snapshots, so `forget` and `prune` run from a separate admin machine. Use `--keep-within` there, not only `--keep-last` or `--keep-daily`: an intruder can add fake snapshots so that a count-based rule throws away the real ones.

## 4. Watch the backups

- Alert when a backup is missing, much smaller than usual, or fails to decrypt.
- Alert on any change to the bucket's retention, lifecycle rules, versioning or access policy.
- Check that the content is real: a database dump of 2 KB is an error page, not a backup.

## 5. Prove it

1. **Deletion test.** With the production server's credentials, try to delete a test object version in the backup store. Expect access denied. Do the same for changing the lifecycle rules. Use a test object you created for this, not a real backup.
2. **Restore test.** Restore the latest backup into a fresh, isolated server: database, uploads, configuration. Start the app, log in, open a recent order. Write down how long it took; that is the real recovery time.
3. **Old restore.** Restore a copy from 30 days ago, to prove retention works.
4. **Key test.** Decrypt a backup using only the key from its off-server location.

Repeat the restore test every quarter and after major changes.

## Report

The map before and after, which copies are now immutable and for how long, where credentials and keys are, the alerts, and test results with restore times. Note costs: object lock and longer retention increase storage bills.

Ask for approval before enabling compliance mode (cannot be undone), changing retention, deleting old backups, or restoring into any system that serves real users.
