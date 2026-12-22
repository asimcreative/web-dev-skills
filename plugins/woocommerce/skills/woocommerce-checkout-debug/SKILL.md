---
name: woocommerce-checkout-debug
description: Finds why customers cannot place WooCommerce orders and fixes the cause, in the block checkout or the shortcode checkout. Use when the Place order button spins forever, shows "There was an error processing your order", "We were unable to process your order, please try again", "Sorry, your session has expired", "No shipping options were found", an invalid JSON error, or when payments are taken but no order appears. For building new checkout features, use woocommerce-checkout-blocks or woocommerce-checkout-fields.
license: MIT
---

# WooCommerce checkout debug

Checkout problems are rarely in WooCommerce itself. The usual causes are a cache, a firewall, a plugin's PHP warning in the JSON response, or a payment step that fails after the order was created. Reproduce it first, then read the one response that failed.

## 1. Collect facts

- The exact message, the time, and the steps. A screenshot of the browser console and network tab is worth more than a description.
- Which checkout: Checkout block or `[woocommerce_checkout]`. Which payment method and shipping method.
- All customers or some? Guests only, one country, one browser, mobile only, one product?
- When did it start? Compare with plugin updates, cache or CDN changes, and new security rules.

## 2. Reproduce

1. Use a private window, a test product and the same payment method. Turn on the payment gateway's test mode on staging, not on live.
2. Open the browser developer tools on the Network tab before pressing Place order.
3. Find the request that failed:
   - Block checkout: `POST /wp-json/wc/store/v1/checkout`
   - Shortcode checkout: `POST /?wc-ajax=checkout`
4. Read its status code and response body. That body names the problem in most cases.

## 3. Read the response

| Response | Likely cause |
| --- | --- |
| HTML page, or JSON with text before it | A PHP notice or a plugin printing output; check the PHP error log |
| 403 from a firewall or CDN | Security rule blocks the request or the Store API |
| 401 or 403 with a nonce code, "session has expired" | Cached page with an old nonce, or the session cookie is not kept |
| `woocommerce_rest_checkout_*` code with message | WooCommerce refused it; the message says why (missing payment method, totals changed, invalid address) |
| Error with a payment gateway name | The gateway refused or timed out; check its log |
| 500 | Fatal error; read WooCommerce > Status > Logs, source `fatal-errors`, and the server log |
| 429 | Rate limiting, from the server or from the Store API settings |
| Request never sent | JavaScript error on the page; read the console |

## 4. Logs

- WooCommerce > Status > Logs: `fatal-errors`, the gateway's own source, and recent versions also write place-order steps.
- The PHP error log, with `WP_DEBUG_LOG` on staging. On live, log without displaying errors.
- The web server and CDN or firewall logs for the time of the failure.

## 5. Common causes in order of likelihood

1. **Page cache on checkout or cart.** Exclude them and the WooCommerce cookies; see woocommerce-performance.
2. **Security plugin or CDN** blocking `/wp-json/` or `wc-ajax`. Allow those paths, do not turn the firewall off.
3. **A plugin conflict.** On staging, switch to a default theme and disable plugins except WooCommerce and the gateway. Add them back one at a time. The Health Check plugin can do this for one admin session on live.
4. **Required field hidden by custom code**, so validation fails with no visible field. Look for removed fields in the code.
5. **Shipping**: no method for the address. See woocommerce-shipping-method.
6. **Payment gateway** keys, webhooks or currency not supported. Read the gateway log, then the provider dashboard.
7. **Session or cookies**: a different domain for `www` and non-`www`, mixed HTTP and HTTPS, or cookies blocked by a consent tool.
8. **Server limits**: PHP memory, execution time, or outgoing HTTP blocked so the gateway cannot reach its provider.

## 6. Money taken, no order

- In the gateway dashboard, find the payment and its metadata: order ID and site URL.
- In WooCommerce, search for that order ID in all statuses, including drafts and trash.
- If the order exists as pending or failed: the callback did not arrive or was rejected. Check the callback URL, firewall and signature errors. Fix it, then use the gateway's lookup to complete the order.
- If no order exists: the payment was made outside a WooCommerce order (express button on a staging copy, wrong site). Refund or create the order by hand, after the user agrees.

## 7. Confirm the fix

Place real test orders for every payment method and both guest and logged-in customers, on desktop and mobile. Watch the logs while doing so. Then keep an eye on the failed and pending order counts for a day.

## Report

Give the failing request, the cause with evidence (log line, response body), the fix, the test orders placed and any customers affected with their order or payment IDs. Disabling plugins on live, changing firewall rules, refunding or creating orders for customers all need the user's approval.
