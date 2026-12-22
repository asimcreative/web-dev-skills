---
name: seo-redirect-map
description: Builds a one-to-one list of old URLs to new URLs, turns it into server rules and tests every line for status, chains, loops and wrong targets. Use when URLs change after a redesign or platform move, for "redirect map", ERR_TOO_MANY_REDIRECTS, redirect chains, many 404s after launch, or bulk 301 rules in Apache, Nginx, Laravel or WordPress. For the whole launch plan use seo-site-migration.
license: MIT
---

# Redirect map

A redirect map fails quietly. A wrong line still sends visitors somewhere, so nobody complains while the page loses its place in search. Treat the map as data with tests, not as a config file edited by hand.

## 1. Collect every old URL

No single source is complete. Merge and remove duplicates from:

- the old sitemap and a crawl of the old site
- the CMS or shop database, including images and PDFs
- Search Console pages and linked pages, analytics landing pages
- 90 days or more of server logs, filtered to status 200 and 3xx
- redirect rules that already exist. They must be updated to the new target, or they become chains.

Keep query strings that select content (`?id=12`). Drop tracking ones (`utm_*`, `gclid`, `fbclid`).

## 2. Match each URL

| Old page | Do |
| --- | --- |
| Same content exists | 301 to it |
| Merged into a bigger page | 301 to that page |
| Product replaced by a new model | 301 only if a buyer would accept it as the replacement |
| Product gone, narrow category exists | 301 to the category if it still answers the search, otherwise 410 |
| No equivalent | 410 or 404. This is correct and does no harm |
| Never existed, spam or attack paths | Leave as 404 |

Never send leftovers to the home page. Google treats that as a soft 404, and visitors cannot find what they wanted.

Match in passes: identical slug or SKU, then a pattern, then title similarity. Similarity only suggests. A person checks the top URLs by traffic and links, line by line.

## 3. Write it as a CSV and check it

```text
old,new,status
https://www.example.com/shoes.php?id=12,https://www.example.com/shoes/trail-runner,301
https://www.example.com/old-offer,,410
```

[scripts/check-redirects.mjs](scripts/check-redirects.mjs) needs Node 20 or later and no packages:

```bash
# Before launch: duplicates, loops, chains and dumping on the home page, without any request
node check-redirects.mjs map.csv --static
# On staging, with the live URLs still in the CSV
node check-redirects.mjs map.csv --old-origin https://staging.example.com --new-origin https://staging.example.com
# After launch, on the real hosts
node check-redirects.mjs map.csv
```

It fails unless each old URL answers with the listed status, in one hop, at exactly the listed URL, and that URL returns 200. Fix chains by editing the map so A points to C.

## 4. Turn it into rules

Put exact matches in a lookup, and use patterns only for true patterns. Hundreds of regular expressions are slow and shadow each other.

**Nginx**, in the `http` block, with a file generated from the CSV:

```nginx
map_hash_bucket_size 256;
map $request_uri $redirect_to {
    default "";
    include /etc/nginx/redirects.map;   # lines like: /old-path /new-path;
}
server {
    if ($redirect_to) { return 301 $redirect_to; }
}
```

`$request_uri` includes the query string, so `/old-path?utm_source=x` does not match an entry for `/old-path`. Map on `$uri` when the query should be ignored, and return `$redirect_to$is_args$args` if parameters must survive.

**Apache:** `Redirect` and `RedirectMatch` cannot match a query string. Use `mod_rewrite`:

```apache
RewriteEngine On
RewriteCond %{QUERY_STRING} ^id=12$
RewriteRule ^shoes\.php$ /shoes/trail-runner [R=301,L,QSD]
RewriteRule ^old-offer$ - [G,L]
```

These lines belong **above** the front controller block of WordPress or Laravel, or they never run. `QSD` drops the old query. For long lists use `RewriteMap`; it must be declared in the server config, not in `.htaccess`.

**In the application** (a table checked when no route matches) suits editors, and live pages pay nothing for it. Allow only relative targets or a list of your own hosts, or the table becomes an open redirect.

## 5. Traps

- **Test with 302, then switch to 301 or 308.** Browsers cache a permanent redirect hard, and a wrong one stays with visitors after you fix it.
- Solve host, HTTPS and path in **one** response. `http://example.com/old` going to https, then www, then the new path is three hops.
- Trailing slash and letter case rules in the framework can add a hop, or loop with the server rule.
- `301` may turn a `POST` into a `GET`. For API or form endpoints use `308`.
- A CDN can keep serving the old redirect. Purge it after changes.
- Do not block old URLs in robots.txt; crawlers must reach them to see the redirect.
- A loop behind a proxy often means the app sees plain HTTP and redirects to HTTPS for ever. Make it trust the proxy's `X-Forwarded-Proto` header instead of adding another rule.
- JavaScript and meta refresh redirects are a last resort.

## 6. After launch

Read the 404 log daily for two weeks, sorted by hits, and add missing lines to the CSV, not directly to the server. Change internal links, canonicals and the sitemap to the final URLs, so visitors rarely need a redirect at all. Keep the rules at least a year.

## Report

Give the counts by result (301, 410, unmatched), the test output, the lines a person must decide with your suggestion for each, and where the rules live. Ask for approval before enabling permanent redirects on the live site.
