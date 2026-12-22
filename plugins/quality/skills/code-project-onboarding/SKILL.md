---
name: code-project-onboarding
description: Builds a working understanding of an unfamiliar codebase fast, by running it, mapping entry points, data and deploys, reading history for hot spots, and writing a one-page map with open questions. Use when the user joins or inherits a project, asks "how does this app work", "where is X handled", needs to estimate a change in code they do not know, or before making the first change in a new repository.
license: MIT
---

# Understand an unfamiliar codebase quickly

Reading files from top to bottom is slow and forgets quickly. Start from what the system does for its users, follow a few real requests through the code, and write down what you learn as a map. The map is the deliverable; it saves the next person the same hours.

## 1. Read the outside first (15 minutes)

- `README`, `CONTRIBUTING`, `docs/`, ADRs, the wiki, `.env.example`.
- Manifests: `composer.json`, `package.json`, `Dockerfile`, `compose.yaml`, CI workflows. They tell you the language versions, the framework and its version, the tools, and how the project is really built and tested.
- The top-level folders, two levels deep. Note anything unusual for the framework.

```bash
git log --oneline -15
git shortlog -sn --since=1.year
ls -la; find . -maxdepth 2 -type d -not -path './vendor*' -not -path './node_modules*' -not -path './.git*'
```

## 2. Run it

Get the app running locally before reading much more. Follow the documented steps exactly, and note each step that was missing or wrong; that list is a useful first contribution. Run the tests too and note how many fail before you change anything.

If it will not start after a reasonable effort, stop and ask the user for a working environment or a database copy rather than inventing one.

## 3. Find the entry points

Every request, job and command starts somewhere. List them:

| Stack | Where to look |
| --- | --- |
| Laravel | `php artisan about`, `php artisan route:list`, `routes/`, `app/Console`, scheduled tasks in `routes/console.php` or the kernel, `app/Jobs`, `app/Listeners`, service providers |
| WordPress | The active theme's `functions.php`, active plugins, `add_action` and `add_filter` calls, custom post types, REST routes, WP-Cron events |
| Plain PHP | Files in the web root, `.htaccess` or Nginx rewrites, includes from `index.php` |
| Node | `main` and `scripts` in `package.json`, the server file, route definitions, workers |
| Front end | The router, the build entry, the API client |

Also find the outside triggers: cron entries, webhooks from providers, queues fed by other systems.

## 4. Follow two or three real paths

Pick the most important user actions, for example "customer places an order" and "admin exports a report". For each, trace from the route to the response: controller, validation, services, models, queries, events, jobs, emails. Use a debugger or temporary log lines if the flow is hard to follow statically. Write the chain down as a short list of files and functions.

This teaches the project's conventions faster than any folder tour: where logic lives, how errors are handled, how permissions work.

## 5. Map the data

- List the main tables and their relations. For Laravel, `php artisan model:show Order` shows columns and relations; the migrations show history.
- Find where money, stock, permissions and personal data are stored and changed.
- Note what is stored outside the database: files, caches, third-party systems.

## 6. Read history for hot spots and risk

```bash
git log --since=1.year --format= --name-only | grep -v '^$' | sort | uniq -c | sort -rn | head -20
git log --since=1.year --oneline -i --grep='fix\|bug\|hotfix' | wc -l
```

Files that change often and appear in many bug fixes are where changes are risky and tests matter most. Files nobody touched in years are either stable or abandoned; check which before relying on them.

## 7. Learn how it ships

Find out how code reaches production: CI workflow, deploy script, manual steps, who has access, where logs and error tracking are, how to roll back. If nobody knows how to roll back, note it as a risk.

## 8. Write the map

Keep it to one or two pages, in the repository so it is versioned:

```markdown
# Project map: shop-backend

Purpose: online shop with admin panel and courier integration.
Stack: PHP 8.4, Laravel 13, MySQL 8.4, Redis, Vue 3 admin. Tests: Pest, 412 tests, 3 failing on main.
Run: `cp .env.example .env`, `composer setup` (missing step: seed couriers table manually).

Entry points: web routes (storefront), /admin (Vue SPA + API), 6 scheduled commands, 2 webhooks (payments, courier).
Key paths:
- Checkout: CheckoutController@store -> PlaceOrder action -> PaymentService -> OrderPlaced event -> SendInvoice job.
Data: orders, order_items, products, stock_movements (stock is derived, never edited directly).
Hot spots: app/Services/PaymentService.php (38 changes, 11 fixes in a year).
Deploy: GitHub Actions to VPS, release folders, rollback with `release.sh rollback`.

Open questions:
1. Why are stock_movements soft-deleted?
2. Is the /api/v1 used by the old mobile app?
```

Put guesses under open questions, not in the map. Ask the user or the previous developer to answer them.

## Report

Deliver the map, the list of setup problems found, the failing tests that existed before your work, the riskiest areas, and the open questions. For an estimate, name the files the change will touch and the unknowns. Changing shared configuration, data or deployments while exploring needs the user's approval.
