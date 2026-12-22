---
name: wordpress-plugin-review
description: Reviews a WordPress plugin for security holes, slow code and conflicts, and reports findings by real reachability. Use when the user asks to review, audit or check a plugin before installing, shipping or taking it over, asks "is this plugin safe", or suspects a plugin of slowing or breaking a site. For the WordPress.org rules use wordpress-plugin-directory-submit; for a site already infected use wordpress-hacked-site-recovery.
license: MIT
---

# WordPress plugin review

Reading files top to bottom produces a list of style complaints and misses the one handler any subscriber can call. Start from the entry points and follow the data.

## 1. Set the scope

Find out: own plugin or third party, version, lowest supported WordPress and PHP, active on a live site or not, and whether changes are wanted or only a report. Work on a copy. Review only code the user owns or is allowed to run.

Get the size first, and separate bundled libraries from the plugin's own code:

```bash
git ls-files | grep -vE '^(vendor|node_modules|build)/' | grep -E '\.(php|js)$' | xargs wc -l | tail -1
```

## 2. List every entry point

```bash
grep -rnE "wp_ajax_|admin_post_|register_rest_route|add_shortcode|register_block_type|render_callback" --include='*.php' --exclude-dir={vendor,node_modules} .
grep -rnE "add_action\( *['\"](init|wp|wp_loaded|admin_init|template_redirect|parse_request|plugins_loaded)['\"]" --include='*.php' --exclude-dir={vendor,node_modules} .
grep -rnE "\\\$_(GET|POST|REQUEST|COOKIE|FILES|SERVER)|php://input" --include='*.php' --exclude-dir={vendor,node_modules} .
```

Build a table and fill every cell. An empty cell is a finding.

| Entry point | Who can reach it | Capability check | Nonce | Input cleaned | Output escaped |
| --- | --- | --- | --- | --- | --- |

Who can reach it is where reviews go wrong:

- `wp_ajax_x` means **any logged-in user**, including subscribers and shop customers.
- `wp_ajax_nopriv_x`, `admin_post_nopriv_x`, shortcodes and `init` handlers mean anyone.
- `admin_init` also fires for visitors, through `admin-ajax.php` and `admin-post.php`. `is_admin()` is true there too. Neither one is a permission check.
- A REST route without `permission_callback` only logs a notice. The route stays public.

## 3. Security checks that find real holes

- **Nonce without capability.** A nonce proves intent, not permission. If the nonce is printed on a page subscribers can see, they pass the check.
- **Capability without object.** `current_user_can( 'edit_posts' )` followed by editing the post ID from the request lets a contributor edit other people's posts. It must be `current_user_can( 'edit_post', $id )`.
- **Request-controlled names.** `update_option( $_POST['key'], ... )` or `update_user_meta( $id, $_POST['key'], ... )` can switch on open registration with the administrator role, or write `wp_capabilities`. Demand a fixed list of keys.
- **SQL.** Look for variables inside the string given to `$wpdb`. `esc_sql()` does nothing without quotes around the value. `ORDER BY` and column names need an allow list, table and column names can use `%i` (6.2 and later), and `LIKE` needs `$wpdb->esc_like()`.
- **Late escaping.** Data saved safely still needs `esc_html`, `esc_attr` or `esc_url` where it is printed. Check shortcode and block attributes: contributors control them.
- **Files.** Uploads must go through `wp_handle_upload()` with an allowed type list. Paths from requests need `realpath()` and a check that they stay inside the folder.
- **Requests to user-supplied URLs** need `wp_safe_remote_get()`, or the server can be made to call internal addresses.
- **`unserialize()` / `maybe_unserialize()`** on anything a visitor can influence.
- **Redirects** use `wp_safe_redirect()` followed by `exit`. A missing `exit` lets the rest of a "blocked" handler run.
- **Secrets**: API keys in code, in JavaScript data, in autoloaded options shown by a REST setting, or in log files inside the uploads folder.
- **Remote code**: updates or scripts from an unknown host, `eval`, `base64_decode` fed into execution.

## 4. Speed checks

Look at what the plugin does on a front-end page that does not use it:

- Scripts and styles loaded on every page instead of only where needed.
- `wp_remote_get()` during page load with no cache. One slow API then slows the whole site.
- Large or growing values in autoloaded options.
- Queries in a loop, `posts_per_page => -1`, `orderby => rand`, `meta_query` on an unindexed value over many rows.
- `flush_rewrite_rules()` or `update_option()` on every request.
- Cron events added again on each load without `wp_next_scheduled()`.

Measure with Query Monitor or `SAVEQUERIES`, plugin on versus off, on the same page with a warm cache. Give numbers, not impressions.

## 5. Conflict checks

Unprefixed functions, classes, constants, option names, script handles and post types; a bundled jQuery or a library core already ships; unprefixed Composer packages; `query_posts()`; `pre_get_posts` without `is_main_query()`; output buffering left open; filters that return nothing; notices on every admin screen.

Test on the site's PHP version. Current WordPress always loads the post editor in an iframe, so editor scripts that touch the global `document` need a look.

## 6. Run the tools, then judge

```bash
wp plugin install plugin-check --activate
wp plugin check acme-stock-alerts --format=csv --fields=file,line,type,code,message
vendor/bin/phpcs --standard=WordPress-Extra --extensions=php --ignore='*/vendor/*,*/node_modules/*' .
```

Run these on a test site, not production. Tools flag missing escapes well and cannot see a wrong capability. Confirm every tool finding by reading the code, and drop the false ones.

## 7. Rank by who can use it

| Level | Meaning |
| --- | --- |
| Critical | Anyone, or any logged-in user, can take over, read private data or run code |
| High | Contributor or author can go beyond their role; stored XSS that an admin will view |
| Medium | Needs a tricked admin (missing nonce), or a serious slowdown |
| Low | Only admins can trigger it, or a hardening gap |

An administrator who can save HTML is not an XSS finding on a single site: they already have `unfiltered_html`.

## Report

For each finding: file and line, who can reach it, what happens, the smallest fix, and how you confirmed it. State what you did not review. Say clearly if it is safe to keep running today.

Prove security findings only on a local copy. If the plugin is someone else's, advise private disclosure to the author or the plugin directory security contact, not a public issue. Get approval before deactivating or patching anything on a live site.
