---
name: woocommerce-performance
description: Measures and speeds up a WooCommerce store's slow parts (shop and category pages, product pages, cart, checkout, admin order screens) without breaking carts or prices through wrong caching. Use when add to cart or checkout takes seconds, the admin orders list is slow, admin-ajax or wc-ajax calls are heavy, the database or Action Scheduler tables are huge, or a cache plugin shows one customer's cart to another. For a general WordPress speed audit, use a WordPress speed skill first.
license: MIT
---

# WooCommerce performance

A store has two kinds of pages: catalogue pages that can be cached for everyone, and cart, checkout and account pages that are personal and cannot. Most "slow store" reports concern the second kind, where a page cache does not help and the time goes into PHP and the database.

## 1. Measure first

- Name the slow action exactly: "add to cart on a variable product takes 4 seconds", not "the site is slow".
- Time the server response for a guest and for a logged-in customer with items in the cart. The difference shows what caching hides.
- On staging, profile the request with Query Monitor or a PHP profiler. Note the slowest queries, the number of queries, slow HTTP calls made during the request, and the plugin that owns each.
- Check sizes:

```bash
wp db size --tables --human-readable | sort -k2 -h | tail -15
wp action-scheduler action list --status=pending --format=count
wp action-scheduler action list --status=failed --format=count
wp option list --autoload=on --fields=option_name,size_bytes --orderby=size_bytes --order=desc | head -15
```

## 2. Cache only what is the same for everyone

| Page or request | Full-page cache |
| --- | --- |
| Home, shop, category, product, blog | Yes, for visitors without a cart |
| Cart, checkout, My Account, order received | Never |
| `?add-to-cart=`, `?wc-ajax=`, `/wc-api/`, `/wp-json/wc/store/` | Never |
| Any request with `woocommerce_items_in_cart`, `woocommerce_cart_hash` or `wp_woocommerce_session_` cookies | Skip the cache, or vary on them |

A cache that ignores these cookies shows one shopper's mini cart or prices to the next. Geolocation with a cached page shows one country's tax and currency to all. If prices depend on location, either turn on "Geolocate (with page caching support)" or vary the cache by country.

## 3. Common causes and fixes

| Finding | Fix |
| --- | --- |
| Orders still on posts storage | Move to HPOS; see woocommerce-hpos-migration |
| No persistent object cache | Redis or Memcached through a drop-in, after testing that sessions and carts behave |
| Thousands of pending scheduled actions | Fix the failing job, make cron real (`DISABLE_WP_CRON` plus a server cron), then clean old completed and failed actions |
| `wc_sessions` table very large | Check session expiry and bots that create carts; block bot add-to-cart links |
| Big autoloaded options | Find the plugin that writes them; transients set to autoload are a common cause |
| Variation price ranges rebuilt on every view | A price filter or hash that changes per request; see woocommerce-variable-products |
| Remote calls during checkout (shipping rates, address checks, fraud scoring) | Timeouts of a few seconds, caching, and a fallback |
| Hooks on `woocommerce_before_calculate_totals` that query per item | Load data once per request |
| Slow admin orders list | Custom columns that load each order or each product; use data from the order object |
| Filters by attribute are slow | Regenerate the attribute lookup table and use it |

Check the Features screen under WooCommerce > Settings > Advanced. Recent versions offer caching options for products and HPOS orders. Read each description on that store's version and test before turning one on.

## 4. Front end

- Recent versions load the cart fragments script only where the classic mini cart widget needs it. If it still loads on every page, find the theme or plugin that requires it.
- The block cart and checkout load more JavaScript than the shortcode pages. Measure on a real mid-range phone before deciding which is faster for this store.
- Product images: correct sizes with `srcset`, modern formats, lazy loading below the first screen, never on the main product image.
- Fewer extensions on checkout pages is the cheapest gain. Each payment and marketing plugin adds scripts.

## 5. Database work

- Add indexes only for queries you have measured, and test on a copy. Large `ALTER TABLE` runs can lock live tables.
- Clean old data with care. Expired sessions and old completed scheduled actions can go; orders, refunds and notes are legal records.
- After cleaning, check that cron is healthy, or the tables will fill again.

## Traps

- "Minify and combine" settings in cache plugins often break checkout scripts. Exclude checkout and payment scripts and test a real payment.
- A CDN that caches the Store API shares carts. Check response headers on `/wp-json/wc/store/v1/cart`.
- Disabling the WooCommerce admin features to "save resources" can break analytics and marketing tasks. Measure their cost first.
- Load tests against a live store create real carts and sometimes real orders. Use staging.

## Prove it

Repeat the first measurements under the same conditions: guest page, cart page with three items, checkout with a test payment, admin order list. Report before and after numbers side by side.

## Report

Give the measured slow actions, the cause of each with evidence, the changes made, the before and after timings, and what is left. Cache rules on the live store, object cache installation, deleting data and changing cron need the user's approval, and a backup first.
