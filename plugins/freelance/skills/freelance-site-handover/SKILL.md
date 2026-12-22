---
name: freelance-site-handover
description: Hands a finished website to the client with every account in their name, working access, a short owner's guide, training and a signed checklist, so the client can run it without the freelancer. Use when finishing a project, when a client asks "what do I need to keep?", when domains or hosting sit in the developer's account, when a client is leaving for another developer, or when passwords live in a chat. For notes to the next developer use docs-developer-handover.
license: MIT
---

# Freelance site handover

The site works on launch day. The trouble comes a year later: the domain expires on the developer's card, the payment account is in the developer's name, and nobody knows the hosting password. A handover is about ownership, not about files.

## 1. List every account

Go through the project and fill one table. Search the code and settings for outside services, because people forget the small ones.

```bash
grep -rhoE "https?://[a-z0-9.-]+\.(com|net|io|pk|org|dev)" --include=*.php --include=*.js --include=*.env.example --include=*.json . | sort -u
grep -rhoE "^[A-Z0-9_]*(KEY|SECRET|TOKEN|ID|DSN|HOST)=" .env.example 2>/dev/null | sort -u
```

| Service | Owner today | Login email | Paid by | Renews on | 2FA on | Moved to client |
| --- | --- | --- | --- | --- | --- | --- |
| Domain registrar | | | | | | |
| DNS (if elsewhere) | | | | | | |
| Hosting or server | | | | | | |
| Code repository | | | | | | |
| Email sending service | | | | | | |
| Payment provider | | | | | | |
| Analytics, search console, tag manager | | | | | | |
| Maps, SMS, WhatsApp, other APIs | | | | | | |
| Paid themes, plugins, fonts, images | | | | | | |
| Backups and monitoring | | | | | | |

Use **work** addresses of the company, best a shared one (`it@`, `admin@`), not the personal Gmail of one employee who may leave.

## 2. Move ownership the right way

- **Transfer, do not share.** Most services have a transfer or "add owner" step. Make the client the owner, then lower or remove yourself.
- A domain transfer can lock the domain for some time and may need an auth code. Check the registrar's rules first. Never transfer a domain a few days before it expires.
- Payment and merchant accounts must be opened by the business itself, with its own documents. If one was opened in the developer's name, open a new one in the client's name and switch over. Do not hand over an account in your name.
- Licences bought by the developer: check whether the licence allows a transfer. Otherwise the client buys their own, and you switch the key.
- API keys: create new keys in the client's account, put them in the site, then delete yours. Keys that only change owner were still seen by the developer.
- Set the renewal card and the billing email to the client in every account. Write the renewal dates in the guide.

## 3. Passwords

Never in email, chat or the guide. Use a shared vault in a password manager, owned by the client, or a one-time secret link that expires.

After the transfer, ask the client to change the main passwords themselves and to turn on two-factor login. Give them the backup codes to keep offline. The developer keeps no admin account unless a care plan was agreed. Then it is a named account, not the owner's.

## 4. The owner's guide

Three to five pages, for a person who is not a developer. Screenshots with arrows beat paragraphs.

```text
1. What you have        Site, shop, which services, what each costs per year
2. Accounts table       From step 1, without passwords
3. Daily tasks          Add a product, change opening times, answer an order
4. Do not touch         Settings or plugins that break things, and why
5. When it breaks       What to check first, whom to call, which details to send
6. Renewals             Date, service, amount, who pays
7. Backups              Where they are, how often, how to ask for a restore
8. Rules               Data protection page, cookie banner, payment terms: who keeps them current
```

Write tasks as steps that start where the client starts: "Log in at example.com/wp-admin. Left menu: Products. Button: Add new." Test each step on the live site with a client role, not as admin.

## 5. Code and data

- Repository moved to the client's account, or a full copy given with history. Default branch matches what is live.
- `README` with how to run it, deploy, and where settings are. Notes for a future developer belong in docs-developer-handover.
- A fresh backup of files and database, stored by the client, restore tested once.
- Test data and test users removed. Staging locked with a password or switched off.
- Any personal data the developer held on their own machine deleted, and the client told.

## 6. Training

One session of about an hour, recorded if the client agrees. The client's staff use the mouse, the developer watches. Cover the three tasks they do most, then "what to do when". Ask them to do one task alone at the end.

Write down the questions they asked and add the answers to the guide. Questions show what the guide missed.

## 7. Close it

Send the checklist and ask for a written confirmation:

```text
Handover for www.example.com, 20 June

[x] Domain, hosting, repository, payment, email service in your company's name
[x] Renewal card and billing email changed to yours
[x] New API keys in your accounts, old keys deleted
[x] Passwords in your vault. Please change the main ones this week
[x] Owner's guide and training recording
[x] Backup on your drive, restore tested on 18 June
[x] My access removed, except: none
Warranty for faults: until 20 July. After that, hourly or the care plan.

Please confirm with "received" or tell me what is missing.
```

Remove your own access on the agreed date, and say that you did. Keep your copy of the checklist and the confirmation.

Is the client moving to a new developer while invoices are open? Ownership of accounts the client pays for is still theirs. Unpaid work is a separate matter, see freelance-late-payment. Never use access as pressure.

## Report

Give the accounts table with status, items not yet moved and who must act, the guide, the checklist with the client's confirmation, and access that still remains. Ask for approval before transferring a domain, deleting keys or accounts, or removing anything from a live site.
