---
name: code-dead-code-removal
description: Proves that code, routes, files, packages or database columns are really unused before deleting them, using static analysis, text search for string references, production usage evidence and a reversible removal. Use when the user wants to clean up old features, shrink a codebase, remove unused Composer or npm packages, delete old endpoints, templates or options, or asks "is this still used?". Covers PHP, Laravel, WordPress and JavaScript.
license: MIT
---

# Remove dead code safely

"No references found" in an editor proves little in PHP and JavaScript. Code is called through strings, configuration, the database, cron, other services and old bookmarks. Collect three kinds of evidence, then delete in a way that is easy to undo.

## 1. List the candidates

Start with tools, then confirm each candidate by hand:

| Target | Tool |
| --- | --- |
| PHP classes, methods, constants | PHPStan with `shipmonk/dead-code-detector`. Analyse `src`, `app` and `tests` together |
| Composer packages | `composer-unused` for declared but unused; `composer-require-checker` for the opposite |
| JavaScript files, exports, packages | `npx knip` |
| Routes | `php artisan route:list` compared with access logs |
| Views, templates, partials | Search for their names; compare with logs or view render counts |
| CSS | Coverage tab in the browser's developer tools, across the main pages |
| Database columns and tables | Search the code for the name; check the column's last written values |
| Feature flags | Flags that are fully on or off for months |

Write each candidate in a list with its type and the reason it looks dead.

## 2. Search for string references

For each candidate, search its name as plain text across the whole repository, including tests, config, templates, JSON, YAML and SQL:

```bash
git grep -n -i 'legacy_export' -- . ':!vendor' ':!node_modules'
```

Also search for parts of the name, because code builds names: `'export_' . $type`, `` `${prefix}Handler` ``, `$method = 'handle' . ucfirst($action)`. If any dynamic construction could produce the name, the candidate is not proven dead.

Places outside normal calls:

- **Laravel:** routes by name in Blade and JavaScript, scheduled commands, event and listener maps, morph map values stored in `*_type` columns, queued job classes in the `jobs` and `failed_jobs` tables, config files, service providers, `composer.json` `extra.laravel`.
- **WordPress:** hook callbacks as strings, shortcodes in post content (search the database: `SELECT ID FROM wp_posts WHERE post_content LIKE '%[old_shortcode%'`), widgets, options, cron events in the `cron` option, page templates chosen in post meta.
- **Outside the repository:** cron entries on servers, mobile apps and partner systems calling an API, webhooks registered at providers, links in old emails and PDFs, search engine results.

## 3. Get usage evidence from production

Static analysis cannot see the outside world. For anything reachable from outside (routes, API endpoints, commands, public pages), look at real use:

- Search access logs for the path over a long enough period, at least one full business cycle such as a month end or a yearly report season.
- If logs are not enough, add a tombstone: a log line or metric in the candidate code that records each call with its caller, then wait.

```php
Log::warning('tombstone: LegacyExportController@download', [
    'ip' => request()->ip(),
    'user' => auth()->id(),
    'referer' => request()->headers->get('referer'),
]);
```

Agree the waiting time with the user. Anything that runs yearly (tax reports, renewals) needs a year of evidence or an explicit decision by the owner.

## 4. Decide

| Evidence | Action |
| --- | --- |
| No references, no production use, owner agrees | Delete |
| Used by tests only | Delete code and those tests together |
| Used rarely by a real caller | Keep, or replace with a supported path and tell the caller |
| External API endpoint | Announce, return a deprecation header, then remove after the agreed date |
| Unknown | Keep the tombstone longer. Do not delete on a guess |

## 5. Delete in reversible steps

- One kind of removal per commit or pull request: code, then packages, then database objects. A revert then affects only one thing.
- Remove routes and entry points first, then the code behind them, then the data.
- **Database columns and tables last**, in a later release, after a backup, and only when no deployed version reads them. Rename a table instead of dropping it if unsure, and drop it after a waiting period.
- For packages, run `composer remove` or `npm uninstall`, then a full install from scratch, the test suite and a production build.
- Clear caches that may hold old names: route and config caches, the optimized autoloader, compiled views.

## 6. Verify after release

Watch error logs and 404 counts for the removed paths for some days. A rise in 404s for a removed URL may need a redirect. Errors about a missing class point to a reference you missed: restore it from the revert, add the reference to your notes, and try again later.

## Report

Give a table of candidates with the evidence for each (static, text search, production use), the decision, what was removed in which commit, what was kept and why, and anything still waiting on a tombstone. Deleting public endpoints, database columns or tables, and production data needs the user's approval.
