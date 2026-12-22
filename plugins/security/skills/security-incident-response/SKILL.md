---
name: security-incident-response
description: Guides the first hours after a suspected breach of the user's own website or app, keeping evidence while stopping the damage, then cleaning, recovering and notifying in the right order. Use when a site is hacked or defaced, unknown admin users or files appear, customers report fraud or spam from the site, data appears for sale, or the host suspends the account. For WordPress cleanup details use wordpress-hacked-site-recovery; for one leaked key use security-secrets-leak.
license: MIT
---

# Incident response

Panic makes people delete the strange files, restore last night's backup and change one password. The hole stays open, the evidence is gone, and the attacker returns through the same door or a second one left behind. Keep a record, contain, then clean.

## 1. Start the record and the team

- Open a timeline document now. Every entry gets a UTC time, who did it, and what was seen or changed.
- Name one person who decides (usually the owner) and one who does the technical work. Use a channel the attacker cannot read: if the email server or admin panel may be compromised, use phones.
- Do not contact or pay the attacker, and do not post publicly yet.
- Ask the user whether insurance, a lawyer or a hosting provider must be told early. Some insurers require it before any cleanup.

## 2. Confirm and measure in the first hour

Collect facts before changing anything:

- What was noticed, when, and by whom.
- Which systems: web server, database, email, DNS, payment, admin accounts, code repository, CI.
- What data those systems hold: customer data, passwords, card data, health or identity data. This decides the legal steps.

## 3. Preserve evidence before cleaning

Copy first, to storage the server cannot reach:

```bash
mkdir -p ~/ir && cd ~/ir
date -u > started.txt
tar czf weblogs.tgz /var/log/nginx /var/log/apache2 /var/log/httpd 2>/dev/null
tar czf systemlogs.tgz /var/log/auth.log* /var/log/secure* 2>/dev/null
tar czf webroot.tgz /var/www
mysqldump --single-transaction --routines --triggers app_db | gzip > db.sql.gz
ps auxww > processes.txt; ss -tunap > connections.txt
crontab -l > crontab.txt 2>&1; ls -la /etc/cron.* > cron-dirs.txt
cat ~/.ssh/authorized_keys /root/.ssh/authorized_keys > ssh-keys.txt 2>/dev/null
last -F > logins.txt
find /var/www -type f -newermt "$(date -d '-14 days' +%F)" -printf '%TY-%Tm-%Td %TH:%TM %p\n' | sort > changed-files.txt
sha256sum * > SHA256SUMS
```

Adjust paths to the host. On shared hosting, download the account backup and the raw access logs from the control panel. Also export: the users table (admin accounts and recent changes), the cloud provider's activity log, the hosting control panel's login history, and the repository's audit log.

A cloud server can be snapshotted as a whole, which is the best copy. Do not power it off before that: running processes and open connections are lost.

## 4. Contain

Stop further damage while keeping the system for analysis:

- Put the site in maintenance mode, or block traffic except your own IP at the firewall or CDN.
- Change passwords and keys an attacker may have, **from a clean device**: hosting panel, SSH, database, admin accounts, email, DNS registrar, payment and mail providers, CI and repository tokens. Enable 2FA where missing.
- End all sessions and API tokens (see `security-session-hardening`).
- If payments may be affected, tell the payment provider now. They can watch for fraud.

## 5. Find the way in and everything left behind

From the logs and file dates, find the first suspicious event, then work forward:

- POST requests to unusual files, uploads, plugin or theme installs, admin logins from new places.
- Outdated plugins or packages with known holes, leaked credentials, a reused password.
- Persistence: extra admin users, unknown PHP files (in uploads, `mu-plugins`, cache folders), changed core files, `.htaccess` or `.user.ini` changes, `auto_prepend_file`, cron entries, SSH keys, database triggers, injected options or widgets, webhooks and API keys created at the provider.

If you cannot find the entry point with reasonable confidence, say so. Then the safe path is a rebuild, not a cleanup, and a specialist may be worth paying for.

## 6. Eradicate and recover

- Prefer rebuilding: a fresh server or fresh core, framework and plugins from official sources, the application code from the repository at a known good commit, and only data (database content, uploaded media) carried over after it is checked.
- Restore from a backup only if it is from before the first malicious event, and patch the entry point before going live.
- Check the database for injected content: script tags in posts and options, unknown users, changed email or payout settings.
- Bring the site back under watch: extra logging, daily file integrity checks, alerts on admin changes for at least a month.

## 7. Notify

The owner decides with legal advice, but give the facts that drive the decision:

- **GDPR** (people in the EU or UK, or an EU business): the controller notifies the supervisory authority within 72 hours of becoming aware, unless the breach is unlikely to put people at risk. People affected must be told without undue delay when the risk is high. A service provider must notify its client (the controller) without undue delay.
- **Other countries** have their own rules and deadlines; tell the user to check the law where they and their customers are.
- **Card data:** follow the payment provider's or bank's procedure.
- **Customers and partners:** plain language, what happened, what data, what they should do (change a password used elsewhere, watch for phishing), and a contact.

Record when awareness began, because deadlines run from then.

## Report

Deliver the timeline, systems and data affected, the entry point (or the statement that it is unknown), what was changed, what was rebuilt, evidence copies and where they are stored, notifications due with dates, and lessons with owners and dates.

Every destructive step (deleting files, restoring, rebuilding, revoking production keys) and every notification needs the owner's approval. Containment that cuts off revenue, such as taking a shop offline, is the owner's call; present the risk of waiting.
