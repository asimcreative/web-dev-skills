---
name: test-manual-qa-checklist
description: Builds and runs a practical manual QA pass before a release, focused on the changed areas and the paths automated tests miss, such as real devices, emails, payments in test mode, slow networks and odd inputs. Use when the user asks for a QA checklist, a smoke test, "test the site before launch", user acceptance testing, or a check after a deploy. Produces findings with steps, evidence and severity.
license: MIT
---

# Manual QA before a release

Manual testing is worth its time only where automation is weak: how things look and feel, real devices and mail clients, flows that cross systems, and inputs nobody thought of. Do not spend it re-checking what CI already proves.

## 1. Scope the pass

Ask for or read:

- The change list for this release and the tickets behind it.
- The main paths that earn money or cause calls: for a shop, browse, cart, checkout, payment, order email, admin order view.
- The audience: devices, browsers, languages, slow connections, older phones.
- The environment to use. Staging with production-like data is best. Payments in test mode only.

Time-box it. A pass with 30 well-chosen checks that is done is better than 300 that are half done.

## 2. Build the checklist from three sources

**The change itself.** For each ticket: the happy path, one wrong input, one permission check, and what the change could break nearby.

**The main paths**, every release, short:

- Home, search, a listing and a detail page load without errors in the console.
- Sign up, log in, log out, password reset email arrives and its link works once.
- The main transaction end to end, including the confirmation email and the admin view of it.
- A contact or lead form arrives where it should.

**Things automation usually misses:**

| Area | Check |
| --- | --- |
| Devices | One real Android phone and one iPhone, one small laptop screen |
| Input | Very long names, emojis, Urdu or Arabic text, pasted text with spaces, leading zeros in phone numbers |
| Behavior | Double click on submit, browser back after submit, refresh on a confirmation page, two tabs open |
| Network | Throttled to a slow connection: buttons give feedback, nothing is submitted twice |
| Email | Arrives, not in spam, renders in a phone client, links point to production domain names on production |
| Errors | 404 page, a server error page, an expired session in the middle of a form |
| Accessibility | Use the main flow with the keyboard only, zoom to 200%, check focus is visible |
| Content | Prices, dates and currency in the local format, no test text, no broken images |
| SEO and sharing | Page title, no `noindex` copied from staging, a link preview looks right |

## 3. Run it with evidence

Work in a private window, start each area logged out, and record as you go. For each finding write:

```text
Title: Checkout accepts a phone number with spaces, then SMS fails
Steps: 1. Add any item. 2. Enter "0300 1234567" in Phone. 3. Place order.
Expected: Number is accepted and normalized, or refused with a message.
Actual: Order is placed; SMS log shows "invalid number".
Where: staging, Chrome 160 on Android, 21 Dec 14:20, order #10234
Severity: High (customers get no confirmation)
Evidence: screenshot, SMS log line
```

Severity scale, agreed with the user:

- **Blocker:** a main path fails, data is lost or wrong, private data is exposed. Do not release.
- **High:** a frequent case fails with a workaround, or money is shown wrong somewhere.
- **Medium:** a rare case fails, or a clear visual fault.
- **Low:** cosmetic, wording.

Check what you find twice before reporting. Note the exact build or commit, because "it worked yesterday" depends on it.

## 4. After the deploy

Run a short smoke test on production within minutes, without creating fake orders that ship:

- Main pages load, no errors in the console, correct domain in links and emails.
- Login works with a real test account.
- The transaction path up to the last step before payment, or a real low-value payment that is refunded, if the user agrees.
- Background jobs run: a queued email arrives.
- Monitoring and error tracking show nothing new.

## 5. Keep improving the list

For each bug found manually, ask if an automated test could find it next time and add it to the test plan. For each bug that reached users, add the missing check here. Remove checks that have not found anything in a long time and are covered by automation.

## Report

Give the scope and environment, the checklist with pass or fail per line, the findings sorted by severity with evidence, what was not tested and why, and a clear release recommendation. Placing real orders, sending emails to real customers or making real payments needs the user's approval.
