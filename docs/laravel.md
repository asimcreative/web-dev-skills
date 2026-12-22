# Laravel skills for AI coding agents

Build, review, speed up and ship Laravel 12 and 13 applications. This category has 55 free, open-source agent skills. Each one is a plain `SKILL.md` file you can read before you install it.

Install one skill, for example the first in the list:

```bash
npx skills add asimcreative/web-dev-skills --skill laravel-code-review
```

Install the whole category in Claude Code:

```text
/plugin marketplace add asimcreative/web-dev-skills
/plugin install laravel@web-dev-skills
```

## All 55 Laravel skills

| Skill | What it does |
| --- | --- |
| [laravel-code-review](../plugins/laravel/skills/laravel-code-review/SKILL.md) | Review a Laravel diff or module for real defects, ranked by impact |
| [laravel-slow-query-fix](../plugins/laravel/skills/laravel-slow-query-fix/SKILL.md) | Find and fix N+1, missing eager loads and heavy Eloquent queries, with measured proof |
| [laravel-safe-migrations](../plugins/laravel/skills/laravel-safe-migrations/SKILL.md) | Schema changes on live tables without downtime or data loss |
| [laravel-upgrade](../plugins/laravel/skills/laravel-upgrade/SKILL.md) | Move an app between major versions step by step |
| [laravel-auth-setup](../plugins/laravel/skills/laravel-auth-setup/SKILL.md) | Choose and set up login: starter kits, Fortify, session vs token |
| [laravel-policy-authorization](../plugins/laravel/skills/laravel-policy-authorization/SKILL.md) | Gates, policies and closing insecure direct object references |
| [laravel-roles-permissions](../plugins/laravel/skills/laravel-roles-permissions/SKILL.md) | Role and permission model design, with or without a package |
| [laravel-form-requests](../plugins/laravel/skills/laravel-form-requests/SKILL.md) | Validation rules, authorization and messages in Form Requests |
| [laravel-api-resources](../plugins/laravel/skills/laravel-api-resources/SKILL.md) | JSON shape with API resources, conditional fields and pagination |
| [laravel-sanctum-api](../plugins/laravel/skills/laravel-sanctum-api/SKILL.md) | Token and SPA cookie auth with Sanctum, abilities and expiry |
| [laravel-queued-jobs](../plugins/laravel/skills/laravel-queued-jobs/SKILL.md) | Design jobs that are safe to retry, time out and run twice |
| [laravel-failed-jobs-triage](../plugins/laravel/skills/laravel-failed-jobs-triage/SKILL.md) | Diagnose failed, stuck or duplicated queue jobs in production |
| [laravel-task-scheduler](../plugins/laravel/skills/laravel-task-scheduler/SKILL.md) | Scheduled tasks: overlaps, time zones, monitoring and cron entry |
| [laravel-caching](../plugins/laravel/skills/laravel-caching/SKILL.md) | Cache keys, invalidation, stampedes and what not to cache |
| [laravel-file-uploads](../plugins/laravel/skills/laravel-file-uploads/SKILL.md) | Validated, private and streamed uploads on local or S3 disks |
| [laravel-multi-tenancy](../plugins/laravel/skills/laravel-multi-tenancy/SKILL.md) | Tenant isolation in a shared database, and tests that prove it |
| [laravel-action-classes](../plugins/laravel/skills/laravel-action-classes/SKILL.md) | Move business logic out of controllers into small actions |
| [laravel-events-listeners](../plugins/laravel/skills/laravel-events-listeners/SKILL.md) | When events help, queued listeners and after-commit dispatch |
| [laravel-notifications](../plugins/laravel/skills/laravel-notifications/SKILL.md) | Multi-channel notifications, preferences and throttling |
| [laravel-mail-delivery](../plugins/laravel/skills/laravel-mail-delivery/SKILL.md) | Mail that arrives: transport, queues, previews and failures |
| [laravel-blade-components](../plugins/laravel/skills/laravel-blade-components/SKILL.md) | Reusable Blade components, slots, props and attribute merging |
| [laravel-livewire-component](../plugins/laravel/skills/laravel-livewire-component/SKILL.md) | Livewire components with validation, loading states and safe properties |
| [laravel-inertia-page](../plugins/laravel/skills/laravel-inertia-page/SKILL.md) | Inertia pages, shared props, partial reloads and forms |
| [laravel-filament-resource](../plugins/laravel/skills/laravel-filament-resource/SKILL.md) | Filament admin resources, tables, forms and access rules |
| [laravel-pest-feature-tests](../plugins/laravel/skills/laravel-pest-feature-tests/SKILL.md) | Feature tests in Pest or PHPUnit for real user flows |
| [laravel-model-factories](../plugins/laravel/skills/laravel-model-factories/SKILL.md) | Factories, states and relations that keep tests readable |
| [laravel-http-client](../plugins/laravel/skills/laravel-http-client/SKILL.md) | Call third-party APIs with timeouts, retries and fakes |
| [laravel-webhook-receiver](../plugins/laravel/skills/laravel-webhook-receiver/SKILL.md) | Signed, idempotent and fast webhook endpoints |
| [laravel-cashier-billing](../plugins/laravel/skills/laravel-cashier-billing/SKILL.md) | Subscriptions with Cashier: plans, trials, webhooks and proration |
| [laravel-pdf-documents](../plugins/laravel/skills/laravel-pdf-documents/SKILL.md) | Invoices and reports as PDF, fonts and page breaks included |
| [laravel-excel-import](../plugins/laravel/skills/laravel-excel-import/SKILL.md) | Large CSV and Excel imports with row errors and restarts |
| [laravel-search](../plugins/laravel/skills/laravel-search/SKILL.md) | Choose and build search: LIKE, full-text or Scout |
| [laravel-filter-sort-lists](../plugins/laravel/skills/laravel-filter-sort-lists/SKILL.md) | Safe filterable, sortable and paginated index pages |
| [laravel-eloquent-relationships](../plugins/laravel/skills/laravel-eloquent-relationships/SKILL.md) | Pick and define the right relationship, pivots and polymorphs |
| [laravel-query-scopes-builders](../plugins/laravel/skills/laravel-query-scopes-builders/SKILL.md) | Reusable scopes and custom query builders |
| [laravel-attribute-casts](../plugins/laravel/skills/laravel-attribute-casts/SKILL.md) | Casts, value objects and accessors for money, dates and JSON |
| [laravel-status-workflow](../plugins/laravel/skills/laravel-status-workflow/SKILL.md) | Order or approval states with enums and guarded transitions |
| [laravel-audit-log](../plugins/laravel/skills/laravel-audit-log/SKILL.md) | Record who changed what, without leaking private data |
| [laravel-soft-delete-archive](../plugins/laravel/skills/laravel-soft-delete-archive/SKILL.md) | Soft deletes, unique indexes, pruning and restore |
| [laravel-package-development](../plugins/laravel/skills/laravel-package-development/SKILL.md) | Build and test a reusable package with Testbench |
| [laravel-artisan-command](../plugins/laravel/skills/laravel-artisan-command/SKILL.md) | Custom commands with options, progress, dry run and exit codes |
| [laravel-error-handling](../plugins/laravel/skills/laravel-error-handling/SKILL.md) | Exception rendering, reporting and useful error pages |
| [laravel-logging](../plugins/laravel/skills/laravel-logging/SKILL.md) | Structured logs, context, channels and redaction |
| [laravel-rate-limiting](../plugins/laravel/skills/laravel-rate-limiting/SKILL.md) | Limiters for login, API and expensive actions |
| [laravel-localization](../plugins/laravel/skills/laravel-localization/SKILL.md) | Translated apps, plural rules, dates and right-to-left layouts |
| [laravel-config-env](../plugins/laravel/skills/laravel-config-env/SKILL.md) | Correct env and config use, and bugs caused by config caching |
| [laravel-production-readiness](../plugins/laravel/skills/laravel-production-readiness/SKILL.md) | Pre-launch check of an app: caches, workers, debug, backups |
| [laravel-octane-readiness](../plugins/laravel/skills/laravel-octane-readiness/SKILL.md) | Find state leaks before running under Octane |
| [laravel-reverb-realtime](../plugins/laravel/skills/laravel-reverb-realtime/SKILL.md) | Live updates with broadcasting, Reverb and private channels |
| [laravel-static-analysis](../plugins/laravel/skills/laravel-static-analysis/SKILL.md) | Add Larastan and Pint to an old codebase with a baseline |
| [laravel-legacy-refactor](../plugins/laravel/skills/laravel-legacy-refactor/SKILL.md) | Improve an untested old Laravel module in safe steps |
| [laravel-demo-data-seeding](../plugins/laravel/skills/laravel-demo-data-seeding/SKILL.md) | Realistic seeders for demos that never touch production |
| [laravel-transactions-locking](../plugins/laravel/skills/laravel-transactions-locking/SKILL.md) | Race conditions, transactions, deadlocks and row locks |
| [laravel-idempotent-checkout](../plugins/laravel/skills/laravel-idempotent-checkout/SKILL.md) | Stop double orders and double charges on retry |
| [laravel-dashboard-reports](../plugins/laravel/skills/laravel-dashboard-reports/SKILL.md) | Dashboard totals and reports that stay fast and correct |

[All categories](../README.md#skill-categories)
