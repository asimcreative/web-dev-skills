---
name: docs-developer-handover
description: Prepares a complete handover of a web project to the next developer or agency, covering access, environments, deploys, scheduled jobs, third parties, known problems and a supervised first deploy, then removes the old access. Use when a freelancer or employee leaves, a client moves to another agency, a project is inherited without documentation, or the user asks for a handover document or checklist. Never puts secrets in the document itself.
license: MIT
---

# Developer handover

Handovers fail on what nobody thought to mention: a cron job on a forgotten server, a domain renewing on the old developer's card, an API key in their personal account. The document matters less than two checks: everything is listed, and the new person has deployed once while the old one could still help.

## 1. Agree the basics

- Who hands over, who receives, who owns the accounts (the client or company, never a person if avoidable).
- The date when the old developer's access ends.
- Time for a supervised deploy and questions, ideally a week of overlap.

## 2. Inventory access and accounts

Make a table. For each item: what it is, the login URL, who owns the account, how access is given to the new person, and the renewal date if it costs money.

| Group | Items |
| --- | --- |
| Code | Git host organization and repositories, CI, package registries, private Composer or npm packages |
| Servers | Hosting panel, SSH users and keys, cloud console, database servers, backups storage |
| Domains | Registrar, DNS host, TLS certificates, email routing |
| Services | Payment gateways, SMS and email providers, maps and other APIs, analytics, error tracking, uptime monitors, CDN |
| App stores and marketplaces | Developer accounts, Shopify partner or WordPress.org accounts |
| Business | Who pays each bill, which card, and when it renews |

**Secrets never go into the handover document.** Transfer them through a password manager shared with the owner, or let the new developer create new credentials. Any account that is in the old developer's personal name must be moved to the owner, not shared.

## 3. Describe how the system runs

Keep it practical:

- **Environments:** local, staging, production. URLs, servers, how data flows between them.
- **Local setup:** the exact steps, tested (see docs-readme-writing).
- **Deploy:** how code reaches production, who can do it, how to roll back, how long it takes.
- **Background work:** every cron entry, queue worker, scheduled task and webhook, with what it does and what breaks if it stops. Check the servers with `crontab -l` for each user and the process manager config; documentation is often incomplete.
- **Data:** where the database and uploaded files live, backups, how to restore, last restore test.
- **Monitoring:** where errors and alerts go. Change the recipients to the new team.
- **Integrations:** each external service, what it is used for, test or sandbox accounts, webhook URLs registered on their side.

## 4. Share the knowledge that is not in the code

- Known bugs and workarounds that people use every day.
- Fragile areas: what breaks when touched, and why.
- Technical debt with its cost: outdated framework versions, end-of-life PHP, unpatched packages. Run `composer outdated --direct` and `npm outdated` and include the result.
- Decisions and their reasons (link ADRs if they exist).
- Promises made to the client that are not yet done.
- Contacts: client people, hosting support, other agencies.

## 5. Supervised first tasks

Before the old developer leaves:

1. The new developer sets up locally from the document alone, and fixes every gap they hit in the document.
2. They deploy a small, harmless change to staging and then to production, with the old developer watching.
3. They restore a backup to a test environment.
4. They change one scheduled job or setting and confirm it works.

Anything they could not do is not handed over yet.

## 6. Close the old access

On the agreed date, with the owner:

- Remove the old developer from the Git host, CI, hosting panel, cloud console, services and the server (`authorized_keys`, system users, database users).
- Rotate every shared secret they knew: database passwords, API keys, `APP_KEY` only if a plan for encrypted data exists, deploy keys, SMTP passwords. Update the app and redeploy after each.
- Transfer billing to the owner's card and check upcoming renewals.
- Keep a dated record of what was removed and rotated.

## 7. The document

Store it in the repository or the owner's document system, not in someone's personal drive. Structure: summary, access table (without secrets), how it runs, knowledge, open risks, checklist of the supervised tasks with dates and names.

## Report

Give the handover document, the access table, the results of the supervised tasks, the list of items still in a personal account or not yet transferred, and the plan with dates for removing old access and rotating secrets. Removing access, rotating secrets in production and moving billing need the user's approval.
