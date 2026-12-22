---
name: security-privacy-data-map
description: Builds a map of the personal data a web application stores, where copies go, who can read it and how long it stays, then sets retention and a working delete or export process. Use when a user asks "delete my data" or for a copy of it, before writing a privacy policy, when preparing for GDPR or a client's privacy questionnaire, or when staging, logs and backups hold real customer data. Not legal advice; it gives the owner facts to decide with.
license: MIT
---

# Personal data map

Teams can usually name the `users` table. They forget the copies: logs, error trackers, email providers, exports on laptops, staging databases and backups. A delete request handled only in the main table is not handled.

## 1. Find the data in the database

Start with column names, then confirm by looking at a few rows (with the user's approval, and never printing more than needed):

```sql
SELECT table_name, column_name, data_type
FROM information_schema.columns
WHERE table_schema = DATABASE()
  AND column_name REGEXP 'name|email|phone|mobile|address|city|zip|postcode|birth|dob|gender|cnic|ssn|passport|national|tax|iban|account|card|ip|lat|lng|location|user_agent|note|comment|message|meta|payload|data'
ORDER BY table_name, column_name;
```

Free-text and JSON columns (`notes`, `meta`, `payload`, `data`) often hold more than their name says, such as order notes with phone numbers or webhook payloads with full addresses. Look at samples. For WordPress, check `wp_usermeta`, `wp_postmeta` (orders, form submissions), `wp_comments` (IP and email) and plugin tables.

## 2. Find the copies outside it

| Place | What to check |
| --- | --- |
| Logs and error tracker | IPs, emails, request bodies, URLs with personal data |
| Email, SMS, chat providers | Contact lists, message history |
| Analytics and ads tags | What is sent, consent |
| Payment, shipping, CRM, accounting | What is sent and who controls it |
| File storage | Uploaded IDs, CVs, invoices; public or private |
| Staging and developer machines | Real database copies |
| Exports and spreadsheets | Downloads by staff, shared drives |
| Backups | How long they are kept, who can read them |
| Search indexes and caches | Copies that outlive deletes |

## 3. Write the map

One row per kind of data:

| Data | Where | Why needed | Legal basis or reason | Who can read | Kept for | Shared with |
| --- | --- | --- | --- | --- | --- | --- |
| Customer email | `users`, mail provider | Login, order mail | Contract | Support, admin | Account life + 2 years | Mail provider |
| Delivery address | `orders` | Shipping | Contract | Support | Tax period | Courier |
| IP address | Access logs | Security | Legitimate interest | Developers | 90 days | Hosting |

The legal basis and retention periods are the owner's decision with advice. Your part is making the facts complete. Under GDPR, written records like this are required for most organisations; firms under 250 staff are exempt only in limited cases.

## 4. Reduce

Each row should answer "why". When it cannot:

- Stop collecting it (birth date "for marketing" with no campaign, full ID numbers where the last digits suffice).
- Shorten it: keep the city instead of the GPS point, the year instead of the date.
- Restrict who can see it: mask phone numbers in lists, show in full on click, and log that click.
- Encrypt high-risk fields at application level, so a database dump alone is not enough.
- Replace real data in staging with generated or masked data. Note that hashing an email is pseudonymisation, not anonymisation: it is still personal data.

## 5. Retention that runs by itself

A schedule nobody runs is a wish. Add a scheduled job per rule, in small batches, and log counts:

```sql
DELETE FROM login_attempts WHERE created_at < NOW() - INTERVAL 90 DAY LIMIT 5000;
UPDATE orders SET phone = NULL, address_line = NULL, delivery_note = NULL
WHERE status IN ('delivered', 'cancelled') AND updated_at < NOW() - INTERVAL 2 YEAR AND phone IS NOT NULL
LIMIT 5000;
```

Keep what tax and accounting law requires (invoices) and remove the rest of the record around it.

## 6. Handle requests from people

Under GDPR, answer access, correction and deletion requests within one month (extendable by two months for complex cases, with notice). Other laws differ.

1. **Verify identity** proportionately: a request from the account's own login or email is usually enough. Do not demand an ID scan by default; that creates new sensitive data.
2. **Export**: one machine-readable file (JSON or CSV) with everything from the map for that person, including data held by your processors where you can fetch it.
3. **Delete**: run one function that walks the map. Delete or anonymise in every table, remove files, call provider APIs (mail list, CRM), and write a deletion record containing only an internal ID and date.
4. **Exceptions**: records the law requires you to keep (invoices), or that are needed for an open dispute. Restrict them instead of deleting, and say so in the answer.
5. **Backups**: usually not edited. Record deletions so they can be re-applied if a backup is restored, and let backups expire on schedule.

Soft delete (`deleted_at`) is not deletion. If the app uses it, the erase function must remove or overwrite the personal fields.

## 7. Prove it

A test that creates a user with orders, uploads, comments and a newsletter subscription, runs the erase function, and then searches every mapped table and folder for the email and phone. The expected result is no matches outside records the law requires. Run the export for the same user before erasing and compare it with the map.

## Report

Give the map, the gaps found (copies nobody knew about, data with no reason), changes made, retention jobs and their schedule, the request process, and test results. Decisions on legal basis, retention periods and exceptions belong to the owner. Get approval before running any delete or anonymise job on production, and take a backup first.
