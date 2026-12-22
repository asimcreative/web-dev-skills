---
name: php-legacy-to-modern
description: Turns an old include-based PHP site (page scripts, global variables, SQL mixed with HTML, no Composer) into structured, testable code one page at a time without a rewrite. Use when the user inherited spaghetti PHP, asks to modernize or refactor a legacy site, wants to add Composer, autoloading, a front controller or classes to old scripts, or gets "headers already sent" and undefined globals after moving files. For the version jump itself use php-version-upgrade.
license: MIT
---

# PHP legacy to modern

Rewrites of old PHP fail because nobody knows all the rules the old pages contain. Keep the site running, put new structure beside it, and move one page at a time. Every step must be deployable on its own.

## 1. Map what exists

Do not judge the code yet. Find out what is alive:

```bash
grep -rnE '\b(include|require)(_once)?\b' --include='*.php' --exclude-dir=vendor .
grep -rnE '\bglobal \$|\$GLOBALS|\bextract\(|\$_REQUEST|\beval\(|\bmysql_[a-z_]+\(' --include='*.php' --exclude-dir=vendor .
awk '{print $7}' access.log | cut -d'?' -f1 | grep '\.php' | sort | uniq -c | sort -rn | head -50
```

- The access log shows which scripts are entry points. Many files are never requested; confirm with cron and with the include list before calling one dead.
- Write down for each entry point: URL, inputs, tables written, mail or payments triggered, and what it includes.
- Look for files changed only on the server. If production differs from the repository, commit the production copy first.

## 2. Make a safety net

1. Put the code in Git, with uploads, config and dumps ignored. Move passwords out of the repository, and rotate any that were committed.
2. Log all errors with file and line; show none to visitors.
3. Save the HTML of the main pages for a fixed test account and a fixed database copy. After each step fetch them again and diff. This catches more than unit tests at this stage.

```bash
curl -s -b cookies.txt "https://staging.example.com/orders.php?id=15" | sed -E 's/[0-9a-f]{32,}/TOKEN/g' > after/orders-15.html
diff -u before/orders-15.html after/orders-15.html
```

## 3. Add one bootstrap file

Replace the different headers at the top of each page with one include:

```php
<?php
// bootstrap.php: included first by every entry point
require __DIR__ . '/vendor/autoload.php';

ini_set('display_errors', '0');
date_default_timezone_set('Asia/Karachi');
mb_internal_encoding('UTF-8');

$config = require __DIR__ . '/config/app.php';
```

- Keep the old time zone, session name and database charset exactly as they were. Changing the connection charset from latin1 to utf8mb4 "while we are here" corrupts text on the next save.
- Relative includes resolve against the current directory first. Convert them to `__DIR__ . '/file.php'` before moving any file.
- A blank line or a byte order mark outside `<?php` sends output and breaks `header()` and `session_start()`. Drop the closing `?>` in files that hold only PHP.

## 4. Load classes with Composer

```json
{
    "require": { "php": ">=8.3" },
    "autoload": {
        "psr-4": { "App\\": "src/" },
        "files": ["legacy/functions.php"]
    }
}
```

`files` loads the old helper functions on every request, so existing calls keep working while new code goes to `src/`. For old classes without namespaces, use `classmap`. Do not add namespaces to a legacy file until every caller is found: `new User` inside a namespace stops finding the global class, and so do class names stored in strings.

## 5. Move one page

Pick a page that is used, changes often and is not checkout. Split it in this order, checking the diff after each:

1. **Input at the top.** Read `$_GET` and `$_POST` once into typed local variables.
2. **Queries into a class.** Pass `PDO` in the constructor. Rewrite string-built SQL as prepared statements in the same move.
3. **Decisions into a class** that takes values and returns values, with no `echo`, `$_SESSION`, `header()` or `exit`.
4. **HTML into a template** that only prints, with every value escaped.

The old file shrinks to this and its URL stays the same:

```php
<?php
require __DIR__ . '/bootstrap.php';

$user = require_login();
$id = filter_input(INPUT_GET, 'id', FILTER_VALIDATE_INT);
if (!$id) {
    http_response_code(404);
    exit;
}

$order = (new App\Orders\OrderRepository($pdo))->findForUser($id, $user->id);
if ($order === null) {
    http_response_code(404);
    exit;
}
render('orders/show', ['order' => $order]);
```

Old pages often trust the `id` in the URL. Add the ownership check while the query is open in front of you, and tell the user, because it is a security fix and not a refactor.

## 6. Add a front controller last

When a good share of the pages is thin, send new URLs to `index.php` with a router and leave the old files reachable:

```text
RewriteCond %{REQUEST_FILENAME} !-f
RewriteRule ^ index.php [L]
```

Existing `.php` files still answer; everything else goes to the router. Never build an include path from the URL, such as `include $_GET['page'] . '.php'`. Map names to files in an array. Redirect old URLs with 301 only once the new page is proven.

## Traps

- **Variables leak through includes.** `header.php` may set `$id` that the page uses 300 lines later. Before moving an include into a function, list the variables it reads and writes.
- **`exit` inside an included file** ends the whole request, so code after it never ran. Moving it can switch that code on.
- **Copied functions differ.** Two `format_price()` functions are rarely identical. Diff them before merging.
- **Loose comparisons hide rules.** Changing `==` to `===` changes behavior. Do it in its own commit.
- **Reformatting hides the real change.** Run the code formatter in a separate commit per folder.

## When a rewrite is right

Only when the rules are few and written down, the user can freeze features, and old and new can run side by side on the same data. Otherwise say no and give the page-by-page plan.

## Report

Give the entry points found and which look unused, the page moved and its before and after diff result, security problems found on the way, and the next three pages in order with reasons. Deleting old files, changing the database charset and deploying need the user's approval.
