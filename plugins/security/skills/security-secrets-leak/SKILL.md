---
name: security-secrets-leak
description: Handles a leaked API key, password, token or .env file in the right order, then stops the next leak. Use when a key was pushed to GitHub, "GitGuardian" or "secret scanning alert" mail arrives, .env opens in the browser, a secret is visible in the front-end bundle or a log, or a provider reports unusual usage. To rewrite the repository history afterwards, use git-remove-secret-history.
license: MIT
---

# Leaked secret response

The first instinct is to delete the commit. That does not help: copies exist in clones, forks, caches and scanners within minutes. The key is safe only when it no longer works.

## 1. Classify in five minutes

Never paste the secret into the chat, a ticket or a command that is logged. Refer to it by name and last four characters.

Ask: which system does it open, with what rights, where was it visible, since when, and is there any sign of use?

| Secret | Worst case | First action |
| --- | --- | --- |
| Cloud root or admin key | Servers, data and bill | Disable now, even if something breaks |
| Payment secret key | Refunds, customer data | Roll it in the provider dashboard |
| Database password | All data | Change it, and close remote access to the port |
| Mail or SMS key | Spam and fraud from the domain, large bill | Revoke, check the sending log |
| Laravel `APP_KEY`, WordPress salts, JWT secret | Forged cookies, tokens or signed links | Replace and end all sessions |
| SSH key or deploy token | Code changes | Remove the public key from every server and repository |
| Publishable key meant for browsers | Usually none | Check its restrictions (domain, API), no emergency |

## 2. Stop it working

- **Signs of abuse, or an admin-level key:** revoke immediately. Accept the outage.
- **No signs of abuse:** create the new key, deploy it, confirm traffic uses it, then revoke the old one. Do this within the hour, not next week.

Before revoking, list where the key is used: production, staging, workers, cron, CI variables, mobile app, partner systems and old servers. Restart long-running processes. In Laravel run `php artisan config:cache` and `php artisan queue:restart`, or workers keep the old value.

Give the new key less power: only the permissions needed, an IP or domain restriction, an expiry, and a separate key per environment.

**Special case, `APP_KEY`:** Laravel can keep old keys in `APP_PREVIOUS_KEYS` so existing data still decrypts. A leaked key left in that list still accepts values forged with it. Keep it only while a script re-encrypts the stored columns, then remove it. Passwords are hashed and not affected.

Check that the old secret is dead by calling the provider with it and expecting a refusal.

## 3. Find out if it was used

For the time between first exposure and revocation, look at:

- Provider logs: API calls, new users or keys, new webhooks, exports, refunds, messages sent, regions never used before.
- Your own logs: database connections from unknown addresses, admin logins, new SSH keys, changed DNS.
- New access that survives the rotation. Someone who had an admin key may have created a second one.

If customer data was reachable, move to `security-incident-response`. There may be a legal deadline for notifying people.

## 4. Find the other copies

If one secret was exposed, the others beside it were too. A public `.env` means every value in it must be changed.

```bash
gitleaks git -v --redact .     # history of the repository
gitleaks dir -v --redact .     # files on disk, including ignored ones
git log --all --oneline --name-only -- .env '*.pem' '*.sql' '*credentials*.json'
```

`gitleaks` 8.19 replaced `detect` and `protect` with `git` and `dir`. Search in places it does not see:

- The built front end. Anything named `NEXT_PUBLIC_*` or `VITE_*` is public by design. Search the build folder for the first characters of each server key.
- CI logs and artifacts, Docker image layers (`docker history --no-trunc IMAGE`), backups in the web root, error tracker events, chat and shared documents.
- The user's own live site: `/.env`, `/.git/HEAD`, `/storage/logs/laravel.log`, `/wp-config.php.bak`. All must give 403 or 404. A 200 with an HTML page is usually the normal not-found page, so look at the body.

## 5. Close the cause

| Cause | Fix |
| --- | --- |
| `.env` committed | Add it to `.gitignore`, `git rm --cached .env`, commit an `.env.example` with empty values |
| `.env` reachable by browser | Point the web root to `public/`. A deny rule is only the second layer |
| Key in browser code | Move the call to the server and expose a small endpoint with login and limits |
| Key in logs or error reports | Redact by field name in the logger, purge old entries |
| Shared by chat or email | Use a password manager or the host's secret store |

Clean the git history last, after the key is dead, and only if there is a reason, such as personal data or a rule of the company. It rewrites every commit ID and needs all clones to be replaced.

## 6. Prevent the next one

- Turn on secret scanning and push protection for the repository. GitHub blocks known key formats at push time and is free for public repositories. For private ones, check the plan.
- Add a pre-commit hook and a CI job with the same scanner. The hook is quick feedback; CI is the control, because hooks can be skipped.
- Keep a short register: secret name, system, owner, where it is stored, last rotated. It turns the next rotation from a hunt into a checklist.
- Use short-lived credentials where offered, such as OIDC from CI to the cloud, so there is no stored key to leak.
- Set spending and usage alerts at the provider.

## Report

Give a timeline (exposed, noticed, revoked), the secrets affected by name only, evidence of use or "no sign in these logs, which cover these dates", what was rotated, the cause and its fix, and what remains.

Ask before revoking a key that production uses, ending all sessions, or rewriting history. If abuse is running now, say that every minute matters and ask for that approval first.
