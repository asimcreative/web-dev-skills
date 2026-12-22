---
name: wordpress-speed-audit
description: Finds why a WordPress site is slow and fixes the causes in order of impact, with before and after numbers. Use when pages take seconds to start loading, wp-admin or WooCommerce is slow, PageSpeed or Core Web Vitals fail, hosting reports high CPU, or a client asks for "speed optimization". Covers server time, queries, plugins, autoload, cache and front-end weight. For a single front-end metric, use performance-lcp-fix or performance-inp-fix.
license: MIT
---

# WordPress speed audit

The common failure is installing another optimization plugin before knowing where the time goes. Measure each layer, fix the largest cost first, and measure again after each change.

## 1. Split the problem

Measure the same three URLs (home, a typical inner page, the slowest important page) in four ways:

```bash
for u in https://example.com/ https://example.com/shop/ https://example.com/?nocache=$RANDOM; do
  curl -s -o /dev/null -w "%{http_code} ttfb=%{time_starttransfer}s total=%{time_total}s $u\n" "$u"
done
curl -sI https://example.com/ | grep -iE 'cache|age|x-litespeed|cf-cache|server'
```

| Result | Where to look |
| --- | --- |
| Cached pages fast, uncached slow (over about 0.8 s) | PHP and database: steps 2 to 4 |
| Everything slow, even static files | Server, network, DNS, CDN, TLS |
| Server fast, browser slow | Front end: step 5 |
| Only logged-in users or admin slow | Plugins on admin hooks, Heartbeat, autoload, no object cache |
| Slow at certain hours | Cron, backups, bots. Read the access log |

Repeat each measurement three times. One request means nothing.

## 2. Profile PHP

On a staging copy, or briefly on live with the user's approval, install Query Monitor and open the slow page as an administrator. Record: total time, query count and time, slowest queries with their caller, duplicate queries, HTTP API calls, and the component (plugin) with the most time.

From the command line:

```bash
wp package install wp-cli/profile-command
wp profile stage --url=https://example.com/shop/ --fields=stage,time,query_time,query_count
wp profile stage bootstrap --url=https://example.com/shop/ --spotlight
wp profile hook init --url=https://example.com/shop/ --fields=callback,location,time,query_count --orderby=time --order=DESC
```

`bootstrap` is plugin loading and `init`. `template` is the theme. A plugin taking 0.5 s on every page, including pages that never use it, is a finding by itself.

Compare with plugins skipped, on staging only:

```bash
wp profile stage --url=https://example.com/ --skip-plugins
wp profile stage --url=https://example.com/ --skip-plugins=$(wp plugin list --status=active --field=name | grep -v -x woocommerce | paste -sd, -)
```

## 3. Usual causes, by how often they matter

1. **Remote calls during page build.** License checks, feeds, currency rates, `wp_remote_get()` without a cache. One timeout stalls every page. Query Monitor's HTTP panel shows them.
2. **Heavy autoload.** Check total size; see wordpress-autoload-options.
3. **Slow queries.** `meta_query` on values, `LIKE '%x%'`, `orderby => rand`, `posts_per_page => -1`, sorting by meta on large tables. Run `EXPLAIN` on the slow SQL and fix the query, not the server.
4. **Plugin doing site-wide work.** Page builders, security scanners, and stats plugins that write to the database on every visit.
5. **No persistent object cache** on a site with many logged-in users or a shop. See wordpress-object-cache.
6. **WP-Cron on visits**, with long jobs. See wordpress-cron-jobs.
7. **Old PHP or a small OPcache.** `wp cli info` shows the CLI version, which may differ from the web version. Check Site Health.
8. **Bots.** Thousands of hits on search, filters, `wp-login.php` or `xmlrpc.php` in the access log. Block or rate limit at the server or CDN.

```bash
awk '{print $7}' access.log | cut -d'?' -f1 | sort | uniq -c | sort -rn | head -20
```

## 4. Database checks

```bash
wp db size --tables --orderby=size --order=desc --human-readable | head -15
wp db query "SELECT COUNT(*) FROM $(wp db prefix)postmeta"
wp db query "SHOW INDEX FROM $(wp db prefix)postmeta"
```

Large `postmeta`, `options`, `actionscheduler_*`, or log tables from plugins point to cleanup (see wordpress-database-cleanup). Enable the slow query log at 0.5 seconds for a day if the host allows it. Adding indexes to core tables is possible but must be tested against updates; prefer changing the query.

## 5. Front end

Run PageSpeed Insights or Lighthouse on mobile, and check the field data (real users) separately from the lab score.

- Count CSS and JS files and total weight on a simple page. Builders and sliders often load everything everywhere. Remove assets per page with the plugin's own settings, or dequeue them in code by handle where unused.
- The largest image above the fold must not be lazy loaded, and should have `fetchpriority="high"`.
- Fonts: fewer families and weights, `font-display: swap`, self-hosted.
- Third-party tags (chat, pixels, maps) cost most on interaction. Load them after consent or interaction.

Avoid "combine and minify everything" switches on HTTP/2 sites without testing: they often break scripts and rarely help much.

## 6. Change one thing at a time

For each fix: what changed, the measurement before and after (same URL, same state, three runs), and how to undo it. Turn on a page cache last, after PHP is fast; a cache hides slowness from visitors but not from carts, search, checkout or admin.

Never test cache or minify settings for the first time on live. Clear all cache layers (plugin, server, CDN) after changes, or old files will mislead you.

## Report

Give a table: cause, evidence (numbers, screenshots, query or callback), fix, effect, risk. Order by impact. Separate quick wins from work that needs a developer or a host change. Removing or replacing plugins, changing PHP versions and editing the live database need the user's approval.
