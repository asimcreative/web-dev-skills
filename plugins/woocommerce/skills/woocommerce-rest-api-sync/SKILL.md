---
name: woocommerce-rest-api-sync
description: Designs and repairs a sync between WooCommerce and another system (ERP, POS, accounting, marketplace, mobile app) through the REST API, covering keys, paging, batches, change detection, ID mapping and retries. Use when products or orders must flow both ways, when a sync creates duplicates or misses changes, or on "woocommerce_rest_cannot_view", 401 errors, timeouts on big batches or wrong totals in synced orders. For event pushes from the store, see woocommerce-webhooks.
license: MIT
---

# WooCommerce REST API sync

A sync goes wrong quietly. It misses records that changed during a run, creates a second copy after a timeout, or lets two systems overwrite each other. Decide who owns each field and how changes are found before writing the client.

## 1. Learn the facts first

- For every field: which system is the owner? Price from the ERP, description from the shop, stock from the warehouse. Write it down as a table.
- Volume: products, variations, orders per day, and the busiest hour.
- How fresh must it be: seconds (stock), minutes (orders), nightly (catalogue)?
- What the other system can do: webhooks, a change feed, an idempotency key, a sandbox.

## 2. Access

- Create a key in WooCommerce > Settings > Advanced > REST API for a **dedicated user** with the lowest role that works, with read or write as needed. Never use the owner's account, and store the key outside the code.
- Use HTTPS with Basic authentication (`ck_...` as user, `cs_...` as password). Plain HTTP needs OAuth 1.0a signing; do not build that, fix HTTPS.
- 401 or `woocommerce_rest_cannot_view` with a correct key usually means the server stripped the `Authorization` header, or WordPress behind a proxy thinks the request is HTTP. Test with `curl -u ck:cs https://shop.example.com/wp-json/wc/v3/system_status` and look at the server and proxy config.
- Use `/wc/v3/`. The old legacy API is no longer part of WooCommerce, and the Store API (`/wc/store/`) is for shoppers' carts, not for back-office sync.

## 3. Find changes reliably

```bash
curl -s -u "$WC_KEY:$WC_SECRET" \
  "https://shop.example.com/wp-json/wc/v3/orders?modified_after=2026-12-20T10:00:00&dates_are_gmt=true&orderby=modified&order=asc&per_page=100&page=1" \
  -D headers.txt -o page1.json
grep -i "x-wp-totalpages" headers.txt
```

- Save a high-water mark: the newest `date_modified_gmt` you processed. On the next run start a few minutes **before** it, and skip records you already have at the same modified time. Clocks and long transactions make an exact boundary lose records.
- Page by modified date in ascending order. Pages shift while you read them, so a record can appear twice; handle it by ID.
- `per_page` is at most 100. Read `X-WP-TotalPages` instead of guessing.
- Variations have their own endpoint: `/products/{id}/variations`.
- Deletions are not visible in a modified list. Use webhooks for deletes, or compare full ID lists weekly.

## 4. Write without duplicates

- Keep a mapping: WooCommerce ID to the other system's ID, stored on both sides. On the WooCommerce side use a meta key such as `_erp_id`. Look it up before every create.
- Creating is the risky call. After a timeout, search by SKU or by the mapping meta before trying again, because the first request may have succeeded.
- Batch endpoints (`/products/batch`) take up to 100 items in total across create, update and delete. They answer **200 even when items fail**; each item has its own `error`. Read every item.
- Send money as strings with the shop's decimals: `"1999.00"`. Floating point rounding shows up in totals.

## 5. Orders are special

- Creating an order with `set_paid: true` runs the full payment-complete path: stock goes down, emails go out, and the order counts as paid. For historic imports use `set_paid: false` and the final status, and switch off customer emails for the run.
- Orders created by REST are not cancelled automatically when unpaid, and they do not hold stock first.
- Send line items with `product_id` or `variation_id` and quantity, then let WooCommerce calculate. Sending your own totals makes taxes disagree.
- Reading orders: refunds are a separate list (`/orders/{id}/refunds`). An accounting sync that ignores them overstates revenue.

## 6. Run it like a job

- Use a queue with retries and back-off, not one long request. A 30 second web timeout ends a big sync in the middle.
- Log every run: start mark, records read, created, updated, failed, and the new mark.
- Respect limits on both sides. Hosting firewalls often block bursts to `/wp-json/`; agree on an allowlist.
- On the WooCommerce side, slow syncs often come from plugins hooked on each product save. Measure one update before blaming the network.

## 7. Prove it

Run a reconciliation that compares counts and a checksum of the owned fields for a sample, every day. A sync is correct only when this report is empty, not when the job says "finished".

## Traps

- Updating `stock_quantity` with an absolute number undoes sales made since you read it. See woocommerce-stock-management.
- The `modified` date of an order changes on every save, including notes added by plugins. Expect more changes than you think.
- `date_created` without `_gmt` is in the shop's time zone.
- Product images by URL are downloaded on every update that sends them. Send images only when they changed.
- Two-way sync of the same field loops forever. Mark changes made by the sync user and skip them on the way back.

## Report

Hand back the ownership table, the change-detection method, the mapping storage, the reconciliation result and the error log of the last run. Writing to the live store, creating orders and sending customer emails need the user's approval.
