---
name: nginx-caching-compression
description: Sets browser cache headers, gzip or Brotli, and a short-lived FastCGI or proxy cache in Nginx without serving one visitor's page to another. Use for slow anonymous pages, traffic spikes, "Serve static assets with an efficient cache policy", assets that stay old after a deploy, uncompressed JSON or SVG, a cache that is always MISS, or logged-in users seeing the wrong content.
license: MIT
---

# Nginx caching and compression

A cache that never hits wastes an afternoon. A cache that stores a logged-in page leaks a customer's data. Do the safe parts first, and add page caching only after proving which responses are public.

## 1. Measure what exists

```bash
curl -s -o /dev/null -D - -H 'Accept-Encoding: br, gzip' https://example.com/
curl -s -o /dev/null -D - -H 'Accept-Encoding: br, gzip' https://example.com/build/app.js
sudo nginx -T | grep -nE 'gzip|brotli|expires|Cache-Control|_cache'
nginx -V 2>&1 | tr ' ' '\n' | grep -iE 'brotli|gzip_static'
```

Note `Cache-Control`, `Set-Cookie`, `Vary`, `Content-Encoding`, `Age` and any CDN cache header. If a CDN compresses and caches already, configure the headers here and leave the rest to it.

## 2. Browser caching

| Response | Header |
| --- | --- |
| Files with a hash in the name (`app-4f3a9c.js`) | `public, max-age=31536000, immutable` |
| Files without a hash (`logo.png`, `style.css`) | `public, max-age=3600`, or add a version to the URL first |
| HTML | `no-cache`: may be stored, must be checked each time |
| Account, cart, checkout, API with user data | `private, no-store` |

```nginx
location /build/ {
    try_files $uri =404;
    access_log off;
    add_header Cache-Control "public, max-age=31536000, immutable";
}
```

- A year on a file without a hash cannot be called back. Browsers that have it will not ask again.
- Never cache a service worker file (`sw.js`) for long.
- `add_header` in a location drops security headers set in the server block. Repeat them, or use `add_header_inherit merge;` on 1.29.3 or later.
- `expires 1y;` and `add_header Cache-Control` together send two headers. Use one.
- Avoid one regex location for all image extensions. It also catches `/reports/chart.png` made by PHP and answers 404.

## 3. Compression

```nginx
gzip on;
gzip_comp_level 5;
gzip_min_length 1024;
gzip_proxied any;
gzip_vary on;
gzip_types text/plain text/css text/xml application/javascript text/javascript application/json
           application/manifest+json application/xml application/rss+xml image/svg+xml;
```

- `text/html` is always included, and nothing else is until listed. Ubuntu's stock file leaves `gzip_types` commented out, so CSS and JavaScript go uncompressed.
- `gzip_proxied any` is needed when a CDN or proxy in front adds a `Via` header.
- Do not list JPEG, PNG, WebP, WOFF2 or ZIP. They are compressed already.
- For files built at deploy time, create `.gz` once at the highest level and set `gzip_static on;`.
- Brotli is a separate module, not part of standard Nginx. Install it from a package built for the same Nginx version, or let the CDN do it. A module built for another version stops Nginx from starting after an upgrade.
- Compressing a page that holds both a secret and text the visitor controls can leak the secret (the BREACH attack). A CSRF token that stays the same for a whole session is such a secret, so keep long-lived tokens out of pages that echo input.

## 4. Page cache: is it allowed?

Answer these before writing config:

1. Is the page the same for every anonymous visitor? Cart counters, language or currency by cookie, A/B tests and location all say no.
2. Does it contain a CSRF token? A cached form gives everyone the same token, and submits fail with 419.
3. Which cookies mean "this visitor is known"?
4. How old may the page be? Even 5 to 30 seconds removes most of the load in a spike.

**Nginx refuses to store a response with `Set-Cookie`,** and it obeys `Cache-Control: private` and `no-cache`. Laravel sends both on every route in the `web` group, so the result is always MISS. **Do not fix that with `fastcgi_ignore_headers Set-Cookie`**: the first visitor's session cookie would be stored and given to everyone. Serve public pages from routes without session middleware, and let them send `Cache-Control: public, s-maxage=30`.

## 5. Micro cache for PHP

In the `http` context:

```nginx
fastcgi_cache_path /var/cache/nginx/pages levels=1:2 keys_zone=pages:20m max_size=1g inactive=10m use_temp_path=off;

map $request_method $skip_method { default 1; GET 0; HEAD 0; }
map $http_cookie $skip_cookie {
    default 0;
    ~*(session|remember_|wordpress_logged_in|wp-postpass|woocommerce_items_in_cart|comment_author) 1;
}
map $request_uri $skip_uri {
    default 0;
    ~*^/(admin|login|account|cart|checkout|api|wp-admin|wp-login) 1;
}
map $http_authorization $skip_auth { default 1; "" 0; }
```

In the PHP location:

```nginx
set $skip "$skip_method$skip_cookie$skip_uri$skip_auth";
if ($skip = "0000") { set $skip 0; }

fastcgi_cache pages;
fastcgi_cache_key "$scheme$request_method$host$request_uri";
fastcgi_cache_valid 200 30s;
fastcgi_cache_valid 404 10s;
fastcgi_cache_bypass $skip;
fastcgi_no_cache $skip;
fastcgi_cache_lock on;
fastcgi_cache_use_stale error timeout updating http_500 http_503;
fastcgi_cache_background_update on;
add_header X-Cache $upstream_cache_status always;
```

- **Set both** `bypass` (do not read) and `no_cache` (do not store). With only one, a private page is stored, or a known visitor gets a public one.
- `$skip` counts as "no" only when it is empty or `0`, which is why `0000` is turned into `0`.
- Keep `$host` in the key, or two sites on one server share pages.
- `fastcgi_cache_lock` lets one request build the page while others wait. This is what saves the server when a popular page expires.
- `use_stale` shows the last good page while PHP is down. That is good for a blog and wrong for prices or stock.
- `$request_uri` includes `utm_` and `fbclid` parameters, so each ad click is a new entry. Accept it, or build the key from a cleaned URL.
- For a Node or other HTTP upstream use the same directives with the `proxy_` prefix.

**Purging.** Selective purge is a feature of the commercial version. With 30 seconds you do not need it. For longer times, add a version string to the key and change it on deploy.

## 6. Prove it

```bash
U=https://example.com/blog
for i in 1 2 3; do curl -s -o /dev/null -D - "$U" | grep -i x-cache; done
curl -s -o /dev/null -D - -H 'Cookie: shop_session=abc' "$U" | grep -i x-cache
curl -s -o /dev/null -D - -X POST "$U" | grep -i x-cache
curl -s -o /dev/null -D - "$U" | grep -i set-cookie
```

Expect MISS then HIT, BYPASS with the cookie, no HIT for POST, and **no `Set-Cookie` on a HIT**. Then log in as two different users in two browsers and compare account pages. Use the project's real cookie name: Laravel builds it from the app name.

Always MISS? Check in this order: `Set-Cookie` or `Cache-Control` from the app, `Vary: *`, a skip rule that always matches, the directory not writable by the Nginx user, or a changing query string.

Compare time to first byte and requests per second before and after, on the same page.

## Report

Give the headers per type of file, compressed sizes before and after, what is page-cached and for how long, the skip rules, the privacy tests with their results, and how to clear the cache. Ask before enabling a page cache on a site with logins or payments.
