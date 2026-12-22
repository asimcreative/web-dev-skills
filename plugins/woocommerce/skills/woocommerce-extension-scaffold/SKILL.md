---
name: woocommerce-extension-scaffold
description: Starts a WooCommerce extension that loads in the right order, declares HPOS and cart and checkout blocks support honestly, and survives WooCommerce being inactive. Use when creating a new WooCommerce plugin or add-on, or when an extension shows "incompatible with currently enabled WooCommerce features", throws "Class WC_Payment_Gateway not found" or breaks on activation. For a plugin with no store features, use a plain WordPress plugin scaffold.
license: MIT
---

# WooCommerce extension scaffold

New extensions usually fail in three places: they touch WooCommerce classes before those classes exist, they declare compatibility that nobody tested, or they do nothing at all in the block checkout. Settle those three points in the first commit.

## 1. Learn the facts first

- Which WooCommerce and PHP versions must be supported. WooCommerce ships about once a month and supports the latest version and the one before it, so "latest minus one" is a sensible minimum for a new plugin.
- Does the target store use the block checkout or the `[woocommerce_checkout]` shortcode? For a plugin that will be distributed, assume both.
- Does the plugin read or write orders? If so, build on order objects from the first line.
- Is it private (one store) or public (WordPress.org or the WooCommerce Marketplace)? Public plugins need a unique prefix, a text domain that matches the slug, and a readme.

## 2. The main file

```php
<?php
/**
 * Plugin Name: Acme Delivery Notes
 * Description: Adds a printable delivery note to each order.
 * Version: 0.1.0
 * Requires at least: 6.8
 * Requires PHP: 8.1
 * Requires Plugins: woocommerce
 * WC requires at least: 11.3
 * WC tested up to: 11.4
 * Text Domain: acme-delivery-notes
 * License: GPL-2.0-or-later
 */

defined( 'ABSPATH' ) || exit;

define( 'ACME_DN_FILE', __FILE__ );

add_action( 'before_woocommerce_init', static function () {
	$features = '\Automattic\WooCommerce\Utilities\FeaturesUtil';
	if ( class_exists( $features ) ) {
		$features::declare_compatibility( 'custom_order_tables', ACME_DN_FILE, true );
		$features::declare_compatibility( 'cart_checkout_blocks', ACME_DN_FILE, true );
	}
} );

add_action( 'woocommerce_loaded', static function () {
	require_once __DIR__ . '/includes/class-acme-dn-plugin.php';
	Acme_DN_Plugin::instance()->register();
} );
```

Why it is shaped this way:

- `Requires Plugins` makes WordPress block activation without WooCommerce and block deactivating WooCommerce first. It does not protect against someone deleting the folder, so still load code from a WooCommerce hook.
- `woocommerce_loaded` never fires when WooCommerce is missing. No fatal error, no `class_exists` check in every file.
- The declaration must run on `before_woocommerce_init` with the path of the **main plugin file**. From another file, pass the main file path, not `__FILE__`.
- WooCommerce lists a plugin on its compatibility screens only when the `WC tested up to` header is present. Update it after each test run, not automatically.

## 3. Declare only what you tested

| Value passed | Meaning | Use it when |
| --- | --- | --- |
| `true` | Works with the feature on | You ran the test list in step 5 |
| `false` | Known to break | You need the store warned while a fix is written |
| No declaration | Unknown | Never on purpose; stores see the plugin as uncertain |

A false `true` is worse than none: a store owner switches the feature on, and orders lose data without an error.

## 4. Put code in the right hook

| You are adding | Load it on |
| --- | --- |
| Payment gateway class | `woocommerce_payment_gateways` filter; define the class inside or after `woocommerce_loaded` |
| Shipping method class | `woocommerce_shipping_init` |
| Email class | `woocommerce_email_classes` filter |
| Block checkout field | `woocommerce_init` or later |
| Store API data or a block script | `woocommerce_blocks_loaded` |
| Product or order admin UI | Only when `is_admin()` |
| Scheduled work | Action Scheduler (`as_schedule_single_action`), bundled with WooCommerce |

Register provider callbacks and scheduled actions **outside** gateway and shipping classes. WooCommerce builds those objects only when it needs them, so a hook added in their constructor is often missing on a cron or callback request.

## 5. Folder layout and tooling

```text
acme-delivery-notes/
  acme-delivery-notes.php     header, compatibility, bootstrap only
  uninstall.php               options and tables, only if the user chose to delete data
  includes/                   one class per file, no work at file load
  assets/src/  assets/build/  only if there is block or admin JavaScript
  languages/
```

For an extension with block or admin screens, the official generator gives a working build setup: `npx @wordpress/create-block@latest -t @woocommerce/create-woo-extension acme-delivery-notes`. Check that package's README for current options before running it, then delete the sample screens you do not need.

Keep custom data on the object it belongs to: `$order->update_meta_data()` or `$product->update_meta_data()` followed by one `save()`. Create a custom table only when rows are many per order, or must be searched and joined.

## 6. Prove it works

Run this list with `WP_DEBUG_LOG` on, and read the log afterwards:

1. Activate with WooCommerce inactive, then active. Deactivate WooCommerce by renaming its folder. No fatal error in any case.
2. HPOS on, compatibility mode off: create, edit, refund and trash an order. Your order data survives a reload.
3. HPOS off: repeat the same steps.
4. Buy once through the block checkout and once through the shortcode checkout.
5. `wp wc hpos compatibility-info` lists the plugin as compatible.
6. Uninstall. Nothing is left behind except what the settings say is kept.

## Traps

- `add_action( 'plugins_loaded', ... )` with `new WC_...` depends on plugin load order. Use `woocommerce_loaded`.
- Calling `WC()->cart` in admin, cron or REST requests returns null. Check it first.
- `wc_get_product()` and `wc_get_order()` can return `false`. Guard every call that starts from a stored ID.
- Translation calls at file load trigger a "translation loading was triggered too early" notice. Build labels inside `init` or later.
- Composer packages shared with other plugins cause version clashes. Prefix the namespaces or avoid the package.

## Report

List the files created, the minimum versions chosen and why, which compatibility declarations are backed by a test you ran, and which are not tested yet. Ask for approval before installing the plugin on a live store or publishing it.
