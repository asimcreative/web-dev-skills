---
name: security-app-review
description: Runs a full defensive security review of a web application the user owns, from route inventory to verified and ranked findings with fixes. Use when asked to "check my site for security problems", do a security audit before launch, review an inherited or freelancer-built codebase, or prepare for a client's penetration test. For one known weakness such as SQL injection or file uploads, use that specific skill instead.
license: MIT
---

# Security review of your own web app

Reviews fail in two ways: they list scanner noise nobody can act on, or they check injection carefully and never ask whether customer A can open customer B's invoice. Start from the routes and the data, not from a checklist of attack names.

## 1. Agree the scope

- Confirm the user owns the application or is employed to maintain it. Review source code and a local or staging copy. Send test requests to production only with written approval, and never to third-party services the app uses.
- Ask what would hurt most: stolen customer data, changed payment details, a defaced site, orders tampered with. Rank findings against that answer.
- Ask for two ordinary accounts, plus one admin, on staging. Without two accounts you cannot test access control.

## 2. Build the inventory first

You cannot review an entry point you did not list.

| Stack | List entry points |
| --- | --- |
| Laravel | `php artisan route:list --json --except-vendor`, then again without the flag for package routes |
| WordPress | Search for `register_rest_route`, `wp_ajax_`, `admin_post_`, `add_shortcode`, `template_redirect` |
| Next.js | Every `route.*` file, `pages/api`, and every export of a `'use server'` file |
| Express | Search for `.get(`, `.post(`, `.put(`, `.patch(`, `.delete(`, `.all(`, `.use(` |
| Any | Scheduled jobs, queue consumers, webhooks, import scripts, old PHP files in the web root |

A Next.js server action is a public POST endpoint even if no page links to it. A `wp_ajax_nopriv_` hook is public by design. A PHP file in the web root runs without the framework's middleware.

Mark each entry: public, logged in, or admin; what it reads; what it changes; which untrusted input it takes. Untrusted includes headers, cookies, file names, webhook bodies, imported CSV cells and data another user saved earlier.

## 3. Review in this order

The order puts the checks that need human judgement first, because tools and framework defaults cover the later ones better.

1. **Access control.** For each entry, find the line that checks this user may touch this record. No line means a finding. See `security-access-control-check`.
2. **Exposed files and settings.** Debug mode on, `.env`, `.git`, `storage/logs`, database dumps, `phpinfo`, admin tools and backups under the web root. Test by requesting the user's own URLs.
3. **Login, reset and session.** Throttling, enumeration, token lifetime, session regeneration, second factor on admin accounts.
4. **Injection.** SQL built from strings, shell commands (`exec`, `proc_open`, `child_process.exec`), `unserialize` and template rendering on user input, output printed without encoding.
5. **Files and outbound requests.** Uploads, downloads by path, anything that fetches a URL a user gave.
6. **Business rules.** Price, quantity, discount, role or status accepted from the client. Two requests at once spending the same balance or coupon. Skipping a step in checkout.
7. **Third parties.** Webhooks without signature checks, vulnerable packages, keys with too much access.
8. **Errors and logs.** What happens when a check throws? Code that catches an exception and continues has turned a failed check into a pass. Are failed logins and admin changes recorded?

If the client wants a standard to refer to, map findings to the OWASP Top 10:2025, or to the OWASP API Security Top 10 (2023) for an API.

## 4. Search, then read

Use searches to find places to read, not as findings:

```bash
git grep -nE 'DB::raw|(where|orderBy|select|having|groupBy)Raw|->unprepared\(' -- '*.php'
git grep -nE '\{!!|dangerouslySetInnerHTML|innerHTML|v-html' -- '*.php' '*.js' '*.jsx' '*.tsx' '*.vue'
git grep -nE '\b(unserialize|exec|shell_exec|system|passthru|proc_open|eval)\s*\(' -- '*.php'
git grep -nE 'forceFill|\$guarded\s*=\s*\[\s*\]|\$request->all\(\)' -- '*.php'
git grep -nE 'withoutVerifying|CURLOPT_SSL_VERIFY|rejectUnauthorized|sslverify'
```

`git grep` skips ignored folders such as `vendor` and `node_modules`, and also uncommitted new files; add `--untracked` for those. For each hit, trace the value back to where it enters. If it is a constant, move on and do not report it.

## 5. Prove each finding

A finding needs three things: the file and line, the input that reaches it, and a harmless demonstration on staging or in a test. Good demonstrations: user B gets a 200 for user A's order; a name containing an apostrophe causes a database error; a plain `<b>` tag renders bold. Stop there. Do not extract data or go deeper to make the point.

If you cannot prove it, keep it in a separate "to verify" list and say what is missing. Drop it if a framework default already covers it.

## 6. Rank

| Level | Meaning | Example |
| --- | --- | --- |
| Critical | Anyone on the internet can take data, money or the server | Unauthenticated export of customers |
| High | Any ordinary account can reach others' data or admin functions | Invoice opens by changing its ID |
| Medium | Needs a special condition, or limits the damage of something else | No login throttling, session not rotated |
| Low | Hardening | Missing `Permissions-Policy` |

Missing headers, version banners and flags on harmless cookies are Low, even when a scanner prints them in red.

## 7. Fix

Fix the cause in one place where possible: a policy, a middleware, a query helper. Then search for the same pattern elsewhere, because one missing check usually has relatives. Add a test per fix that fails on the old code.

If the review shows signs that someone already used a hole (unknown admin users, odd files, strange logins), stop editing and move to `security-incident-response`. Cleaning up first destroys the evidence.

## Report

- What was reviewed, on which commit, and what was not looked at. Silence about a gap reads as "it is fine".
- Findings by rank: title, location, who can use it, the harmless proof, the fix, and the test that covers it.
- What is already done well, so it is not removed later.
- The "to verify" list.

Ask for approval before deploying fixes, rotating keys, logging users out, or sending any request to production. Keep the report private until the fixes are live. Suggest an independent test if the app holds payment, health or identity data; a review by its own developers does not replace one.
