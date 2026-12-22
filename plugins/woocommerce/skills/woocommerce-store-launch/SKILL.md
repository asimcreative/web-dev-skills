---
name: woocommerce-store-launch
description: Runs a complete pre-launch test of a WooCommerce store, covering real payments and refunds, emails, taxes, shipping, stock, legal pages, caching, cron, backups, security and the switch from coming soon to live. Use before opening a new store, after moving a store to new hosting or a new domain, after a redesign, or when the owner asks "is the shop ready to go live?". For finding the cause of one failing checkout, use woocommerce-checkout-debug.
license: MIT
---

# WooCommerce store launch

Stores rarely fail on launch day because of the design. They fail because live payment keys were never tested, emails go to spam, cart pages are cached, or cron does not run. Test each part with a real order and keep the evidence.

## 1. Facts and access

- Launch date and time, and who can approve going live.
- Admin access, hosting panel, DNS, payment provider dashboards and mail provider, all on the owner's accounts.
- The list of payment methods, shipping zones, countries sold to, and the tax position confirmed by the accountant.
- Who answers customer emails and order notifications from day one.

## 2. Configuration review

| Area | Check |
| --- | --- |
| General | Store address, selling and shipping countries, currency, decimals, default customer location |
| Products | Prices, sale dates, stock settings, weights, images, categories, no test products left |
| Tax | Rates entered per the accountant, display settings, one test per region |
| Shipping | Each zone has methods, rates match the price list, free shipping thresholds |
| Payments | Live keys, test mode off, webhooks or callbacks registered to the live URL |
| Accounts | Guest checkout choice, account creation, privacy texts |
| Emails | From name and address on the store's domain, logo, footer, each email enabled as intended |
| Pages | Cart, checkout, My Account and terms pages assigned in the settings |
| Legal | Terms, privacy, refunds and returns, shipping policy, business details required by local law |

## 3. Test orders on the live site

With live payments, place small real orders and refund them:

1. Each payment method once, guest and logged in, desktop and mobile.
2. A coupon, a variable product, an out-of-stock product, a sale item.
3. An address in each shipping zone, and one outside all zones.
4. For each order check: status, stock change, customer email received (and not in spam), admin email, order details in the admin, and the payment in the provider dashboard.
5. Refund each order from WooCommerce and confirm the money returns and stock is handled as expected.

Record order numbers, payment IDs and refund IDs in the report.

## 4. Technical checks

- **Caching**: cart, checkout and My Account excluded; WooCommerce cookies respected; test two browsers at once with different carts.
- **Cron**: scheduled actions run. `wp action-scheduler action list --status=pending --format=count` stays low, and failed actions are explained.
- **Email delivery**: SPF, DKIM and DMARC pass for the From domain.
- **HTTPS everywhere**, one host name (with or without `www`), redirects from the old site if replacing one.
- **Backups**: automatic, stored off the server, and one restore tested.
- **Security**: admin accounts reviewed, strong passwords with two-factor sign-in, plugins and themes updated, unused ones removed, file editing in the admin disabled, a firewall that allows the Store API and payment callbacks.
- **Speed**: product, shop and checkout pages measured on a mid-range phone.
- **Search**: the site is not blocked from search engines, sitemap submitted, product structured data valid.
- **Monitoring**: uptime check, error logs readable, someone receives failed order and low stock emails.
- **Webhooks and integrations**: pointing to production endpoints, test data cleared from connected systems.

## 5. Go live

- Coming soon mode is under WooCommerce > Settings > Site visibility on current versions. Switch it off only after the checks above pass.
- Clear all caches and the CDN after switching.
- Place one more real order right after launch.
- Watch orders, logs and the payment dashboard closely for the first day.

## 6. If moving an existing store

Also check: old order and customer data present, order numbers continue, product URLs redirect, payment tokens and subscriptions still work, the old site is closed or protected so it cannot take orders or send emails, and scheduled jobs on the old server are stopped.

## Report

Hand back the checklist with pass or fail per line, the test order, payment and refund IDs, open issues with their risk, and a clear go or no-go recommendation. Going live, real test charges and refunds, DNS changes and closing an old site all need the owner's approval at the time they happen.
